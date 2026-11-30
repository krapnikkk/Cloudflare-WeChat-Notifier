import { describe, expect, it, vi } from "vitest";
import type { BotState, DeliveryLog } from "../src/contracts";
import { IlinkClient } from "../src/ilink/client";
import { IlinkApiError } from "../src/lib/errors";
import { DefaultDeliveryService } from "../src/services/delivery-service";
import { BotStateRepository } from "../src/storage/bot-state-repository";
import { DeliveryLogRepository } from "../src/storage/delivery-log-repository";

describe("delivery replay", () => {
  it("requeues any failed delivery", async () => {
    const delivery: DeliveryLog = {
      deliveryId: "delivery-1",
      source: "github",
      traceId: null,
      dedupeKey: null,
      idempotencyKey: null,
      text: "deploy failed",
      meta: null,
      status: "failed",
      attempts: 3,
      error: "iLink API network failure",
      responseCode: null,
      createdAt: "2026-07-20T00:00:00.000Z",
      updatedAt: "2026-07-20T00:00:00.000Z"
    };
    const repository = {
      getById: vi.fn().mockResolvedValue(delivery),
      markQueuedForReplay: vi.fn().mockResolvedValue(undefined)
    } as unknown as DeliveryLogRepository;
    const queue = { send: vi.fn().mockResolvedValue(undefined) } as unknown as Queue<{ deliveryId: string }>;
    const service = new DefaultDeliveryService(
      queue,
      repository,
      {} as BotStateRepository,
      {} as IlinkClient
    );

    await expect(service.replayDelivery("delivery-1")).resolves.toMatchObject({
      deliveryId: "delivery-1",
      status: "queued",
      replayed: true
    });
    expect(repository.markQueuedForReplay).toHaveBeenCalledWith("delivery-1");
    expect(queue.send).toHaveBeenCalledWith({ deliveryId: "delivery-1" }, { contentType: "json" });
  });

  it("replays only failed deliveries in a selected batch", async () => {
    const failedDelivery: DeliveryLog = {
      deliveryId: "failed-delivery",
      source: "github",
      traceId: null,
      dedupeKey: null,
      idempotencyKey: null,
      text: "deploy failed",
      meta: null,
      status: "failed",
      attempts: 3,
      error: "network failure",
      responseCode: null,
      createdAt: "2026-07-20T00:00:00.000Z",
      updatedAt: "2026-07-20T00:00:00.000Z"
    };
    const deliveredDelivery: DeliveryLog = {
      ...failedDelivery,
      deliveryId: "delivered-delivery",
      status: "delivered",
      error: null
    };
    const repository = {
      getById: vi.fn().mockResolvedValueOnce(failedDelivery).mockResolvedValueOnce(deliveredDelivery),
      markQueuedForReplay: vi.fn().mockResolvedValue(undefined)
    } as unknown as DeliveryLogRepository;
    const queue = { send: vi.fn().mockResolvedValue(undefined) } as unknown as Queue<{ deliveryId: string }>;
    const service = new DefaultDeliveryService(
      queue,
      repository,
      {} as BotStateRepository,
      {} as IlinkClient
    );

    await expect(service.replayDeliveries(["failed-delivery", "delivered-delivery"])).resolves.toMatchObject({
      items: [
        { deliveryId: "failed-delivery", replayed: true, status: "queued" },
        { deliveryId: "delivered-delivery", replayed: false, status: "delivered" }
      ]
    });
    expect(repository.markQueuedForReplay).toHaveBeenCalledTimes(1);
    expect(queue.send).toHaveBeenCalledTimes(1);
  });

  it("deletes only the completed records reported by the repository", async () => {
    const repository = {
      deleteCompletedByIds: vi.fn().mockResolvedValue(1)
    } as unknown as DeliveryLogRepository;
    const service = new DefaultDeliveryService(
      {} as Queue<{ deliveryId: string }>,
      repository,
      {} as BotStateRepository,
      {} as IlinkClient
    );

    await expect(service.deleteCompletedDeliveries(["delivery-1", "delivery-2"])).resolves.toEqual({
      selected: 2,
      deleted: 1,
      skipped: 1
    });
    expect(repository.deleteCompletedByIds).toHaveBeenCalledWith(["delivery-1", "delivery-2"]);
  });
});

describe("delivery list pagination", () => {
  it("returns the requested page together with the matching total", async () => {
    const repository = {
      count: vi.fn().mockResolvedValue(41),
      list: vi.fn().mockResolvedValue([])
    } as unknown as DeliveryLogRepository;
    const service = new DefaultDeliveryService(
      {} as Queue<{ deliveryId: string }>,
      repository,
      {} as BotStateRepository,
      {} as IlinkClient
    );

    await expect(service.listDeliveries({ limit: 20, page: 3, status: "failed", source: "github" })).resolves.toMatchObject({
      page: 3,
      limit: 20,
      total: 41,
      totalPages: 3,
      status: "failed",
      source: "github"
    });
    expect(repository.count).toHaveBeenCalledWith({ limit: 20, page: 3, status: "failed", source: "github" });
    expect(repository.list).toHaveBeenCalledWith({ limit: 20, page: 3, status: "failed", source: "github" });
  });

  it("falls back to the last available page when the requested page is out of range", async () => {
    const repository = {
      count: vi.fn().mockResolvedValue(25),
      list: vi.fn().mockResolvedValue([])
    } as unknown as DeliveryLogRepository;
    const service = new DefaultDeliveryService(
      {} as Queue<{ deliveryId: string }>,
      repository,
      {} as BotStateRepository,
      {} as IlinkClient
    );

    await expect(service.listDeliveries({ limit: 20, page: 9 })).resolves.toMatchObject({
      page: 2,
      total: 25,
      totalPages: 2
    });
    expect(repository.list).toHaveBeenCalledWith({ limit: 20, page: 2 });
  });
});

describe("delivery processing, compensation, and keepalive", () => {
  const baseDelivery: DeliveryLog = {
    deliveryId: "delivery-1",
    source: "github",
    traceId: "trace-1",
    dedupeKey: null,
    idempotencyKey: null,
    text: "deploy succeeded",
    meta: null,
    status: "queued",
    attempts: 0,
    error: null,
    responseCode: null,
    createdAt: "2026-07-20T00:00:00.000Z",
    updatedAt: "2026-07-20T00:00:00.000Z"
  };

  const readyBot: BotState = {
    botId: "bot-1",
    botToken: "bot-token",
    ilinkUserId: "user-1",
    contextToken: "ctx-1",
    getUpdatesBuf: "buf-1",
    status: "ready",
    lastError: null,
    updatedAt: "2026-07-20T00:00:00.000Z"
  };

  it("skips resending when delivery is already marked delivered", async () => {
    const repository = {
      getById: vi.fn().mockResolvedValue({ ...baseDelivery, status: "delivered", responseCode: 200 })
    } as unknown as DeliveryLogRepository;
    const ilinkClient = { sendMessage: vi.fn() } as unknown as IlinkClient;
    const service = new DefaultDeliveryService(
      {} as Queue<{ deliveryId: string }>,
      repository,
      {} as BotStateRepository,
      ilinkClient
    );

    await expect(service.processQueuedDelivery("delivery-1", 2)).resolves.toEqual({
      outcome: "ack",
      deliveryStatus: "delivered",
      error: null,
      responseCode: 200
    });
    expect(ilinkClient.sendMessage).not.toHaveBeenCalled();
  });

  it("avoids unnecessary bot state writes when lastError is already null", async () => {
    const repository = {
      getById: vi.fn().mockResolvedValue(baseDelivery),
      markDelivered: vi.fn().mockResolvedValue(undefined)
    } as unknown as DeliveryLogRepository;
    const botRepository = {
      getCurrent: vi.fn().mockResolvedValue(readyBot),
      setLastError: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const ilinkClient = {
      sendMessage: vi.fn().mockResolvedValue({ messageId: "9007199254740993123" })
    } as unknown as IlinkClient;
    const service = new DefaultDeliveryService(
      {} as Queue<{ deliveryId: string }>,
      repository,
      botRepository,
      ilinkClient
    );

    await expect(service.processQueuedDelivery("delivery-1", 1)).resolves.toMatchObject({
      outcome: "ack",
      deliveryStatus: "delivered"
    });
    expect(botRepository.setLastError).not.toHaveBeenCalled();
    expect(repository.markDelivered).toHaveBeenCalledWith("delivery-1", 1, 200, "9007199254740993123");
  });

  it("transitions bot to needs_login when sendMessage fails with -14 unauthorized error", async () => {
    const repository = {
      getById: vi.fn().mockResolvedValue(baseDelivery),
      markFailed: vi.fn().mockResolvedValue(undefined)
    } as unknown as DeliveryLogRepository;
    const botRepository = {
      getCurrent: vi.fn().mockResolvedValue(readyBot),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const ilinkClient = {
      sendMessage: vi.fn().mockRejectedValue(
        new IlinkApiError("iLink ret=0 errcode=-14 (bot token expired)", {
          category: "unauthorized",
          httpStatus: 200,
          errcode: -14
        })
      )
    } as unknown as IlinkClient;
    const service = new DefaultDeliveryService(
      {} as Queue<{ deliveryId: string }>,
      repository,
      botRepository,
      ilinkClient
    );

    await expect(service.processQueuedDelivery("delivery-1", 1)).resolves.toMatchObject({
      outcome: "ack",
      deliveryStatus: "failed"
    });
    expect(botRepository.updateStatus).toHaveBeenCalledWith(
      "needs_login",
      "iLink ret=0 errcode=-14 (bot token expired)"
    );
    expect(repository.markFailed).toHaveBeenCalledWith(
      "delivery-1",
      1,
      "iLink ret=0 errcode=-14 (bot token expired)",
      200
    );
  });

  it("transitions bot to needs_activation on context errors and retries on retryable errors", async () => {
    const repository = {
      getById: vi.fn().mockResolvedValue(baseDelivery),
      markFailed: vi.fn().mockResolvedValue(undefined),
      markRetrying: vi.fn().mockResolvedValue(undefined)
    } as unknown as DeliveryLogRepository;
    const botRepository = {
      getCurrent: vi.fn().mockResolvedValue(readyBot),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const ilinkClient = {
      sendMessage: vi
        .fn()
        .mockRejectedValueOnce(new IlinkApiError("invalid context_token", { category: "context", httpStatus: 200 }))
        .mockRejectedValueOnce(new IlinkApiError("upstream 503", { category: "retryable", httpStatus: 503 }))
    } as unknown as IlinkClient;
    const service = new DefaultDeliveryService(
      {} as Queue<{ deliveryId: string }>,
      repository,
      botRepository,
      ilinkClient
    );

    await expect(service.processQueuedDelivery("delivery-1", 1)).resolves.toMatchObject({
      outcome: "ack",
      deliveryStatus: "failed"
    });
    expect(botRepository.updateStatus).toHaveBeenCalledWith("needs_activation", "invalid context_token");

    await expect(service.processQueuedDelivery("delivery-1", 2)).resolves.toMatchObject({
      outcome: "retry",
      delaySeconds: 10,
      deliveryStatus: "retrying"
    });
    expect(repository.markRetrying).toHaveBeenCalledWith("delivery-1", 2, "upstream 503", 503);
  });

  it("uses sendBatch when replaying multiple failed deliveries", async () => {
    const failedA = { ...baseDelivery, deliveryId: "failed-a", status: "failed" as const };
    const failedB = { ...baseDelivery, deliveryId: "failed-b", status: "failed" as const };
    const repository = {
      getByIds: vi.fn().mockResolvedValue([failedA, failedB]),
      markQueuedForReplayIfFailed: vi.fn().mockResolvedValue(true)
    } as unknown as DeliveryLogRepository;
    const queue = {
      send: vi.fn(),
      sendBatch: vi.fn().mockResolvedValue(undefined)
    } as unknown as Queue<{ deliveryId: string }>;
    const service = new DefaultDeliveryService(queue, repository, {} as BotStateRepository, {} as IlinkClient);

    await expect(service.replayDeliveries(["failed-a", "failed-b"])).resolves.toMatchObject({
      items: [
        { deliveryId: "failed-a", replayed: true, status: "queued" },
        { deliveryId: "failed-b", replayed: true, status: "queued" }
      ]
    });
    expect(queue.sendBatch).toHaveBeenCalledTimes(1);
    expect(queue.send).not.toHaveBeenCalled();
  });

  it("stops compensating stale queued deliveries older than 24 hours", async () => {
    const expiredQueued: DeliveryLog = {
      ...baseDelivery,
      deliveryId: "stale-old",
      createdAt: "2020-01-01T00:00:00.000Z",
      updatedAt: "2020-01-01T00:00:00.000Z"
    };
    const repository = {
      listStaleQueuedAttemptsZero: vi.fn().mockResolvedValue([expiredQueued]),
      markFailed: vi.fn().mockResolvedValue(undefined),
      markQueuedForCompensation: vi.fn()
    } as unknown as DeliveryLogRepository;
    const queue = { send: vi.fn() } as unknown as Queue<{ deliveryId: string }>;
    const service = new DefaultDeliveryService(queue, repository, {} as BotStateRepository, {} as IlinkClient);

    const result = await service.compensateStaleQueued({ limit: 10, olderThanMinutes: 10 });

    expect(result.items).toEqual([
      expect.objectContaining({
        deliveryId: "stale-old",
        status: "failed",
        replayed: false
      })
    ]);
    expect(repository.markFailed).toHaveBeenCalledTimes(1);
    expect(queue.send).not.toHaveBeenCalled();
  });

  it("skips keepalive when bot is not ready and queries latest record without count when ready", async () => {
    const botRepository = {
      getStatusView: vi
        .fn()
        .mockResolvedValueOnce({ status: "needs_activation", botId: "bot-1", updatedAt: null, lastError: null })
        .mockResolvedValueOnce({ status: "ready", botId: "bot-1", updatedAt: null, lastError: null })
    } as unknown as BotStateRepository;
    const repository = {
      getLatestBySource: vi.fn().mockResolvedValue({
        ...baseDelivery,
        source: "keepalive",
        createdAt: "2026-07-20T00:00:00.000Z"
      }),
      count: vi.fn()
    } as unknown as DeliveryLogRepository;
    const service = new DefaultDeliveryService(
      { send: vi.fn() } as unknown as Queue<{ deliveryId: string }>,
      repository,
      botRepository,
      {} as IlinkClient
    );
    const config = { enabled: true, source: "keepalive", intervalHours: 24, text: "ping" };

    await expect(service.enqueueKeepaliveIfDue(config, new Date("2026-07-20T12:00:00.000Z"))).resolves.toMatchObject({
      enqueued: false,
      reason: "bot_not_ready"
    });
    await expect(service.enqueueKeepaliveIfDue(config, new Date("2026-07-20T12:00:00.000Z"))).resolves.toMatchObject({
      enqueued: false,
      reason: "not_due"
    });
    expect(repository.getLatestBySource).toHaveBeenCalledWith("keepalive");
    expect(repository.count).not.toHaveBeenCalled();
  });
});
