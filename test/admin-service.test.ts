import { describe, expect, it, vi } from "vitest";
import type { BotState, LoginSession } from "../src/contracts";
import { IlinkClient } from "../src/ilink/client";
import { IlinkApiError } from "../src/lib/errors";
import { DefaultAdminService } from "../src/services/admin-service";
import { BotStateRepository } from "../src/storage/bot-state-repository";
import { LoginSessionRepository } from "../src/storage/login-session-repository";

const createBotState = (overrides: Partial<BotState> = {}): BotState => ({
  botId: "bot-1",
  botToken: "bot-token",
  ilinkUserId: "user-1",
  baseUrl: null,
  contextToken: null,
  getUpdatesBuf: null,
  status: "logged_in",
  lastError: null,
  updatedAt: "2026-07-20T00:00:00.000Z",
  ...overrides
});

const createLoginSession = (overrides: Partial<LoginSession> = {}): LoginSession => ({
  sessionId: "session-1",
  qrcodeToken: "qr-token",
  qrcodeImgContent: "https://liteapp.weixin.qq.com/q/example",
  status: "wait",
  pollingBaseUrl: null,
  expiresAt: "2099-01-01T00:00:00.000Z",
  botId: null,
  createdAt: "2026-07-20T00:00:00.000Z",
  updatedAt: "2026-07-20T00:00:00.000Z",
  ...overrides
});

describe("DefaultAdminService", () => {
  it("creates and stores a login qrcode session with local_token_list and verifyPin option", async () => {
    const ilinkClient = {
      getBotQrcode: vi.fn().mockResolvedValue({
        qrcode: "qr-token",
        qrcodeImgContent: "https://liteapp.weixin.qq.com/q/example"
      })
    } as unknown as IlinkClient;
    const botRepository = {
      getCurrent: vi.fn().mockResolvedValue(createBotState({ botToken: "current-bot-token" }))
    } as unknown as BotStateRepository;
    const loginSessionRepository = {
      create: vi.fn().mockResolvedValue(undefined)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService(ilinkClient, botRepository, loginSessionRepository, {
      defaultVerifyPin: false
    });

    const result = await service.createLoginQrcode({ verifyPin: true });

    expect(result.qrcode).toBe("qr-token");
    expect(result.qrcodeImgContent).toBe("https://liteapp.weixin.qq.com/q/example");
    expect(ilinkClient.getBotQrcode).toHaveBeenCalledWith({
      localTokenList: ["current-bot-token"],
      verifyPin: true
    });
    expect(loginSessionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        qrcodeToken: "qr-token",
        pollingBaseUrl: null
      })
    );
  });

  it("marks expired sessions locally without polling upstream", async () => {
    const expiredSession = createLoginSession({
      sessionId: "session-expired",
      expiresAt: "2020-01-01T00:00:00.000Z",
      createdAt: "2019-12-31T23:55:00.000Z",
      updatedAt: "2019-12-31T23:55:00.000Z"
    });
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

  it("persists bot credentials and dynamic baseUrl when qrcode status is confirmed", async () => {
    const activeSession = createLoginSession({ status: "scanned" });
    const ilinkClient = {
      getQrcodeStatus: vi.fn().mockResolvedValue({
        status: "confirmed",
        rawStatus: "confirmed",
        botToken: "secret-bot-token",
        botId: "bot-42",
        ilinkUserId: "user-42",
        baseUrl: "https://sh.ilinkai.weixin.qq.com",
        redirectHost: null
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
      ilinkUserId: "user-42",
      baseUrl: "https://sh.ilinkai.weixin.qq.com"
    });
    expect(loginSessionRepository.updateStatus).toHaveBeenCalledWith(
      "session-1",
      "confirmed",
      expect.any(String),
      "bot-42"
    );
  });

  it("persists pollingBaseUrl on scaned_but_redirect and ignores unsafe redirect hosts", async () => {
    const activeSession = createLoginSession();
    const ilinkClient = {
      getBaseUrl: vi.fn().mockReturnValue("https://ilinkai.weixin.qq.com"),
      getQrcodeStatus: vi
        .fn()
        .mockResolvedValueOnce({
          status: "scaned_but_redirect",
          rawStatus: "scaned_but_redirect",
          botToken: null,
          botId: null,
          ilinkUserId: null,
          baseUrl: null,
          redirectHost: "sz.ilinkai.weixin.qq.com"
        })
        .mockResolvedValueOnce({
          status: "scaned_but_redirect",
          rawStatus: "scaned_but_redirect",
          botToken: null,
          botId: null,
          ilinkUserId: null,
          baseUrl: null,
          redirectHost: "evil.example.com"
        })
    } as unknown as IlinkClient;
    const loginSessionRepository = {
      getById: vi.fn().mockResolvedValue(activeSession),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService(ilinkClient, {} as BotStateRepository, loginSessionRepository);

    await expect(service.getLoginStatus("session-1")).resolves.toMatchObject({
      sessionId: "session-1",
      status: "scanned"
    });
    expect(loginSessionRepository.updateStatus).toHaveBeenCalledWith(
      "session-1",
      "scanned",
      expect.any(String),
      null,
      "https://sz.ilinkai.weixin.qq.com"
    );

    await expect(service.getLoginStatus("session-1")).resolves.toMatchObject({
      sessionId: "session-1",
      status: "scanned"
    });
    expect(loginSessionRepository.updateStatus).toHaveBeenLastCalledWith(
      "session-1",
      "scanned",
      expect.any(String),
      null
    );
  });

  it("handles need_verifycode, PIN submission mismatch, redirect follow, and verify_code_blocked", async () => {
    const session = createLoginSession({
      status: "need_verifycode",
      pollingBaseUrl: "https://sz.ilinkai.weixin.qq.com"
    });
    const ilinkClient = {
      getBaseUrl: vi.fn().mockReturnValue("https://ilinkai.weixin.qq.com"),
      getQrcodeStatus: vi
        .fn()
        // 1. Poll returns need_verifycode
        .mockResolvedValueOnce({
          status: "need_verifycode",
          rawStatus: "confirmed_but_need_verifycode",
          botToken: null,
          botId: null,
          ilinkUserId: null,
          baseUrl: null,
          redirectHost: null
        })
        // 2. Submitting wrong PIN returns need_verifycode again
        .mockResolvedValueOnce({
          status: "need_verifycode",
          rawStatus: "need_verifycode",
          botToken: null,
          botId: null,
          ilinkUserId: null,
          baseUrl: null,
          redirectHost: null
        })
        // 3. Submitting PIN hits IDC redirect, then confirms on redirected host
        .mockResolvedValueOnce({
          status: "scaned_but_redirect",
          rawStatus: "scaned_but_redirect",
          botToken: null,
          botId: null,
          ilinkUserId: null,
          baseUrl: null,
          redirectHost: "sh.ilinkai.weixin.qq.com"
        })
        .mockResolvedValueOnce({
          status: "confirmed",
          rawStatus: "confirmed",
          botToken: "tok-pin",
          botId: "bot-pin",
          ilinkUserId: "user-pin",
          baseUrl: "https://sh.ilinkai.weixin.qq.com",
          redirectHost: null
        })
        // 4. Blocked state
        .mockResolvedValueOnce({
          status: "verify_code_blocked",
          rawStatus: "verify_code_blocked",
          botToken: null,
          botId: null,
          ilinkUserId: null,
          baseUrl: null,
          redirectHost: null
        })
    } as unknown as IlinkClient;
    const botRepository = {
      saveLoggedInBot: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const loginSessionRepository = {
      getById: vi.fn().mockResolvedValue(session),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService(ilinkClient, botRepository, loginSessionRepository);

    await expect(service.getLoginStatus("session-1")).resolves.toMatchObject({
      status: "need_verifycode",
      verifyCodeRequired: true,
      verifyCodeError: false
    });

    await expect(service.verifyLoginCode("session-1", "111111")).resolves.toMatchObject({
      status: "need_verifycode",
      verifyCodeRequired: true,
      verifyCodeError: true
    });
    expect(ilinkClient.getQrcodeStatus).toHaveBeenNthCalledWith(2, "qr-token", {
      baseUrl: "https://sz.ilinkai.weixin.qq.com",
      verifyCode: "111111"
    });

    await expect(service.verifyLoginCode("session-1", "654321")).resolves.toMatchObject({
      status: "confirmed",
      botId: "bot-pin"
    });
    expect(ilinkClient.getQrcodeStatus).toHaveBeenNthCalledWith(4, "qr-token", {
      baseUrl: "https://sh.ilinkai.weixin.qq.com",
      verifyCode: "654321"
    });
    expect(botRepository.saveLoggedInBot).toHaveBeenCalledWith({
      botId: "bot-pin",
      botToken: "tok-pin",
      ilinkUserId: "user-pin",
      baseUrl: "https://sh.ilinkai.weixin.qq.com"
    });

    await expect(service.verifyLoginCode("session-1", "000000")).resolves.toMatchObject({
      status: "verify_code_blocked"
    });
  });

  it("handles binded_redirect as alreadyConnected without overwriting existing credentials", async () => {
    const activeSession = createLoginSession();
    const ilinkClient = {
      getQrcodeStatus: vi.fn().mockResolvedValue({
        status: "binded_redirect",
        rawStatus: "binded_redirect",
        botToken: null,
        botId: null,
        ilinkUserId: null,
        baseUrl: null,
        redirectHost: null
      })
    } as unknown as IlinkClient;
    const botRepository = {
      getStatusView: vi.fn().mockResolvedValue({
        status: "ready",
        botId: "existing-bot",
        baseUrl: "https://ilinkai.weixin.qq.com",
        updatedAt: "2026-07-20T00:00:00.000Z",
        lastError: null
      }),
      saveLoggedInBot: vi.fn()
    } as unknown as BotStateRepository;
    const loginSessionRepository = {
      getById: vi.fn().mockResolvedValue(activeSession),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as LoginSessionRepository;
    const service = new DefaultAdminService(ilinkClient, botRepository, loginSessionRepository);

    await expect(service.getLoginStatus("session-1")).resolves.toMatchObject({
      sessionId: "session-1",
      status: "binded_redirect",
      botId: "existing-bot",
      alreadyConnected: true
    });
    expect(botRepository.saveLoggedInBot).not.toHaveBeenCalled();
  });

  it("activates bot when getUpdates yields a context_token", async () => {
    const bot = createBotState();
    const ilinkClient = {
      getUpdates: vi.fn().mockResolvedValue({
        getUpdatesBuf: "buf-2",
        longPollingTimeoutMs: 35000,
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

  it("marks bot as needs_login when activateBot receives -14 unauthorized error", async () => {
    const bot = createBotState();
    const ilinkClient = {
      getUpdates: vi.fn().mockRejectedValue(
        new IlinkApiError("iLink ret=0 errcode=-14 (bot token expired)", {
          category: "unauthorized",
          httpStatus: 200,
          errcode: -14
        })
      )
    } as unknown as IlinkClient;
    const botRepository = {
      getCurrent: vi.fn().mockResolvedValue(bot),
      updateStatus: vi.fn().mockResolvedValue(undefined)
    } as unknown as BotStateRepository;
    const service = new DefaultAdminService(ilinkClient, botRepository, {} as LoginSessionRepository);

    await expect(service.activateBot()).rejects.toBeInstanceOf(IlinkApiError);
    expect(botRepository.updateStatus).toHaveBeenCalledWith(
      "needs_login",
      "iLink ret=0 errcode=-14 (bot token expired)"
    );
  });

  it("marks bot as needs_activation when no context_token is available", async () => {
    const bot = createBotState();
    const ilinkClient = {
      getUpdates: vi.fn().mockResolvedValue({
        getUpdatesBuf: "buf-1",
        longPollingTimeoutMs: null,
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
        baseUrl: "https://ilinkai.weixin.qq.com",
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
