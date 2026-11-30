import { describe, expect, it, vi } from "vitest";
import type { BotState, LoginSession } from "../src/contracts";
import { IlinkClient } from "../src/ilink/client";
import { DefaultAdminService } from "../src/services/admin-service";
import { BotStateRepository } from "../src/storage/bot-state-repository";
import { LoginSessionRepository } from "../src/storage/login-session-repository";

const createBotState = (overrides: Partial<BotState> = {}): BotState => ({
  botId: "bot-1",
  botToken: "bot-token",
  ilinkUserId: "user-1",
  contextToken: null,
  getUpdatesBuf: null,
  status: "logged_in",
  lastError: null,
  updatedAt: "2026-07-20T00:00:00.000Z",
  ...overrides
});

describe("DefaultAdminService", () => {
  it("creates and stores a login qrcode session", async () => {
    const ilinkClient = {
      getBotQrcode: vi.fn().mockResolvedValue({
        qrcode: "qr-token",
        qrcodeImgContent: "https://liteapp.weixin.qq.com/q/example"
      })
    } as unknown as IlinkClient;
    const loginSessionRepository = {
      create: vi.fn().mockResolvedValue(undefined)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService(ilinkClient, {} as BotStateRepository, loginSessionRepository);

    const result = await service.createLoginQrcode();

    expect(result.qrcode).toBe("qr-token");
    expect(result.qrcodeImgContent).toBe("https://liteapp.weixin.qq.com/q/example");
    expect(loginSessionRepository.create).toHaveBeenCalledTimes(1);
  });

  it("marks expired sessions locally without polling upstream", async () => {
    const expiredSession: LoginSession = {
      sessionId: "session-expired",
      qrcodeToken: "qr-token",
      qrcodeImgContent: "https://liteapp.weixin.qq.com/q/example",
      status: "wait",
      expiresAt: "2020-01-01T00:00:00.000Z",
      botId: null,
      createdAt: "2019-12-31T23:55:00.000Z",
      updatedAt: "2019-12-31T23:55:00.000Z"
    };
    const ilinkClient = {
      getQrcodeStatus: vi.fn()
    } as unknown as IlinkClient;
    const loginSessionRepository = {
      getById: vi.fn().mockResolvedValue(expiredSession),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService(ilinkClient, {} as BotStateRepository, loginSessionRepository);

    await expect(service.getLoginStatus("session-expired")).resolves.toMatchObject({
      sessionId: "session-expired",
      status: "expired"
    });
    expect(ilinkClient.getQrcodeStatus).not.toHaveBeenCalled();
    expect(loginSessionRepository.updateStatus).toHaveBeenCalledWith(
      "session-expired",
      "expired",
      expect.any(String),
      null
    );
  });

  it("persists bot credentials when qrcode status is confirmed", async () => {
    const activeSession: LoginSession = {
      sessionId: "session-1",
      qrcodeToken: "qr-token",
      qrcodeImgContent: "https://liteapp.weixin.qq.com/q/example",
      status: "scanned",
      expiresAt: "2099-01-01T00:00:00.000Z",
      botId: null,
      createdAt: "2026-07-20T00:00:00.000Z",
      updatedAt: "2026-07-20T00:00:00.000Z"
    };
    const ilinkClient = {
      getQrcodeStatus: vi.fn().mockResolvedValue({
        status: "confirmed",
        botToken: "secret-bot-token",
        botId: "bot-42",
        ilinkUserId: "user-42"
      })
    } as unknown as IlinkClient;
    const botRepository = {
      saveLoggedInBot: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const loginSessionRepository = {
      getById: vi.fn().mockResolvedValue(activeSession),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService(ilinkClient, botRepository, loginSessionRepository);

    await expect(service.getLoginStatus("session-1")).resolves.toMatchObject({
      sessionId: "session-1",
      status: "confirmed",
      botId: "bot-42"
    });
    expect(botRepository.saveLoggedInBot).toHaveBeenCalledWith({
      botId: "bot-42",
      botToken: "secret-bot-token",
      ilinkUserId: "user-42"
    });
    expect(loginSessionRepository.updateStatus).toHaveBeenCalledWith(
      "session-1",
      "confirmed",
      expect.any(String),
      "bot-42"
    );
  });

  it("activates bot when getUpdates yields a context_token", async () => {
    const bot = createBotState();
    const ilinkClient = {
      getUpdates: vi.fn().mockResolvedValue({
        getUpdatesBuf: "buf-2",
        messages: [{ context_token: "ctx-123" }]
      })
    } as unknown as IlinkClient;
    const botRepository = {
      getCurrent: vi.fn().mockResolvedValue(bot),
      updateActivation: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const service = new DefaultAdminService(ilinkClient, botRepository, {} as LoginSessionRepository);

    await expect(service.activateBot()).resolves.toMatchObject({
      status: "ready",
      botId: "bot-1"
    });
    expect(botRepository.updateActivation).toHaveBeenCalledWith({
      contextToken: "ctx-123",
      getUpdatesBuf: "buf-2",
      status: "ready",
      lastError: null
    });
  });

  it("marks bot as needs_activation when no context_token is available", async () => {
    const bot = createBotState();
    const ilinkClient = {
      getUpdates: vi.fn().mockResolvedValue({
        getUpdatesBuf: "buf-1",
        messages: []
      })
    } as unknown as IlinkClient;
    const botRepository = {
      getCurrent: vi.fn().mockResolvedValue(bot),
      updateActivation: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const service = new DefaultAdminService(ilinkClient, botRepository, {} as LoginSessionRepository);

    await expect(service.activateBot()).resolves.toMatchObject({
      status: "needs_activation",
      botId: "bot-1"
    });
    expect(botRepository.updateActivation).toHaveBeenCalledWith(
      expect.objectContaining({
        contextToken: null,
        getUpdatesBuf: "buf-1",
        status: "needs_activation"
      })
    );
  });

  it("reads bot status view without triggering full credential decryption", async () => {
    const botRepository = {
      getStatusView: vi.fn().mockResolvedValue({
        status: "ready",
        botId: "bot-1",
        updatedAt: "2026-07-20T00:00:00.000Z",
        lastError: null
      }),
      getCurrent: vi.fn()
    } as unknown as BotStateRepository;
    const service = new DefaultAdminService({} as IlinkClient, botRepository, {} as LoginSessionRepository);

    await expect(service.getBotStatus()).resolves.toMatchObject({
      status: "ready",
      botId: "bot-1"
    });
    expect(botRepository.getStatusView).toHaveBeenCalledTimes(1);
    expect(botRepository.getCurrent).not.toHaveBeenCalled();
  });

  it("cleans up expired login sessions", async () => {
    const loginSessionRepository = {
      deleteExpiredBefore: vi.fn().mockResolvedValue(4)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService({} as IlinkClient, {} as BotStateRepository, loginSessionRepository);

    await expect(service.cleanupExpiredLoginSessions(24)).resolves.toBe(4);
    expect(loginSessionRepository.deleteExpiredBefore).toHaveBeenCalledWith(expect.any(String));
  });
});
