import { describe, expect, it, vi } from "vitest";
import { DefaultHealthService } from "../src/services/health-service";
import { BotStateRepository } from "../src/storage/bot-state-repository";

describe("DefaultHealthService", () => {
  it("returns ok when database and bot status view succeed", async () => {
    const db = {
      prepare: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ ok: 1 })
      })
    } as unknown as D1Database;
    const botRepository = {
      getStatusView: vi.fn().mockResolvedValue({
        status: "ready",
        botId: "bot-1",
        updatedAt: "2026-07-20T00:00:00.000Z",
        lastError: null
      })
    } as unknown as BotStateRepository;
    const service = new DefaultHealthService(db, {} as Queue, botRepository);

    await expect(service.probe()).resolves.toMatchObject({
      service: "ilink-cloudflare",
      database: "ok",
      queue: "configured",
      botStatus: "ready"
    });
  });

  it("degrades gracefully without throwing when database probe fails", async () => {
    const db = {
      prepare: vi.fn().mockReturnValue({
        first: vi.fn().mockRejectedValue(new Error("D1 unavailable"))
      })
    } as unknown as D1Database;
    const botRepository = {
      getStatusView: vi.fn()
    } as unknown as BotStateRepository;
    const service = new DefaultHealthService(db, {} as Queue, botRepository);

    await expect(service.probe()).resolves.toMatchObject({
      database: "error",
      botStatus: "error"
    });
    expect(botRepository.getStatusView).not.toHaveBeenCalled();
  });

  it("degrades botStatus to error when bot_state query fails", async () => {
    const db = {
      prepare: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ ok: 1 })
      })
    } as unknown as D1Database;
    const botRepository = {
      getStatusView: vi.fn().mockRejectedValue(new Error("no such table: bot_state"))
    } as unknown as BotStateRepository;
    const service = new DefaultHealthService(db, {} as Queue, botRepository);

    await expect(service.probe()).resolves.toMatchObject({
      database: "ok",
      botStatus: "error"
    });
  });
});
