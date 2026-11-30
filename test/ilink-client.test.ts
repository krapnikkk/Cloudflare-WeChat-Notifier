import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ILINK_CHANNEL_VERSION,
  IlinkClient,
  STALE_TOKEN_ERRCODE,
  encodeBotSpamBusinessData,
  encodeIlinkClientVersion,
  parseIlinkJson,
  resolveSafeRedirectBaseUrl,
  resolveSafeUpstreamBaseUrl,
  sanitizeBotAgent
} from "../src/ilink/client";
import type { BotState } from "../src/contracts";
import { IlinkApiError } from "../src/lib/errors";

const createReadyBot = (overrides: Partial<BotState> = {}): BotState => ({
  botId: "bot-1",
  botToken: "bot-token",
  ilinkUserId: "user-1",
  baseUrl: null,
  contextToken: "context-token",
  getUpdatesBuf: "updates-buf",
  status: "ready",
  lastError: null,
  updatedAt: "2026-11-30T00:00:00.000Z",
  ...overrides
});

describe("iLink protocol helpers", () => {
  it("encodes semver into 0x00MMNNPP decimal iLink-App-ClientVersion", () => {
    expect(encodeIlinkClientVersion("1.0.11")).toBe("65547");
    expect(encodeIlinkClientVersion("2.4.10")).toBe("132106");
    expect(encodeIlinkClientVersion("3.0.0-beta-1")).toBe("196608");
  });

  it("sanitizes UA-style bot_agent and falls back to OpenClaw", () => {
    expect(sanitizeBotAgent(undefined)).toBe("OpenClaw");
    expect(sanitizeBotAgent("   ")).toBe("OpenClaw");
    expect(sanitizeBotAgent("MyApp/1.2.3 (Cloudflare Worker)")).toBe("MyApp/1.2.3 (Cloudflare Worker)");
    expect(sanitizeBotAgent("invalid token only")).toBe("OpenClaw");
  });

  it("encodes bot_spam_business_data matching official verify_pin base64", () => {
    expect(encodeBotSpamBusinessData({ verify_pin: 1 })).toBe("eyJ2ZXJpZnlfcGluIjoxfQ==");
  });

  it("losslessly preserves uint64 message identifiers and rejects empty JSON bodies", () => {
    const parsed = parseIlinkJson<{ ret: number; message_id: string; msgs: Array<{ svr_id: string }> }>(
      '{"ret":0,"message_id":9007199254740993123,"msgs":[{"svr_id":9007199254740993999}]}',
      "https://ilinkai.weixin.qq.com/ilink/bot/sendmessage"
    );
    expect(parsed.message_id).toBe("9007199254740993123");
    expect(parsed.msgs[0]?.svr_id).toBe("9007199254740993999");

    expect(() => parseIlinkJson("   ", "https://ilinkai.weixin.qq.com/ilink/bot/sendmessage")).toThrow(IlinkApiError);
  });

  it("validates redirect hosts and upstream base URLs against SSRF", () => {
    expect(resolveSafeRedirectBaseUrl("sz.ilinkai.weixin.qq.com", "https://ilinkai.weixin.qq.com")).toBe(
      "https://sz.ilinkai.weixin.qq.com"
    );
    expect(resolveSafeRedirectBaseUrl("127.0.0.1", "https://ilinkai.weixin.qq.com")).toBeNull();
    expect(resolveSafeRedirectBaseUrl("evil.example.com", "https://ilinkai.weixin.qq.com")).toBeNull();
    expect(resolveSafeRedirectBaseUrl("evil.com/path", "https://ilinkai.weixin.qq.com")).toBeNull();

    expect(resolveSafeUpstreamBaseUrl("https://sh.ilinkai.weixin.qq.com/", "https://ilinkai.weixin.qq.com")).toBe(
      "https://sh.ilinkai.weixin.qq.com"
    );
    expect(resolveSafeUpstreamBaseUrl("http://169.254.169.254", "https://ilinkai.weixin.qq.com")).toBeNull();
    expect(resolveSafeUpstreamBaseUrl("https://user:pass@ilinkai.weixin.qq.com", "https://ilinkai.weixin.qq.com")).toBeNull();
  });
});

describe("IlinkClient", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("should call global fetch via POST for get_bot_qrcode without triggering illegal invocation", async () => {
    globalThis.fetch = function (this: typeof globalThis, input: RequestInfo | URL, init?: RequestInit) {
      if (this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }

      expect(String(input)).toBe("https://ilinkai.weixin.qq.com/ilink/bot/get_bot_qrcode?bot_type=3");
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("iLink-App-Id")).toBe("bot");
      expect(headers.get("iLink-App-ClientVersion")).toBe(encodeIlinkClientVersion(DEFAULT_ILINK_CHANNEL_VERSION));
      expect(headers.get("AuthorizationType")).toBe("ilink_bot_token");
      expect(headers.get("X-WECHAT-UIN")).toBeTruthy();

      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body).toEqual({
        local_token_list: ["existing-token"],
        bot_spam_business_data: "eyJ2ZXJpZnlfcGluIjoxfQ=="
      });

      return Promise.resolve(
        new Response(
          JSON.stringify({
            ret: 0,
            qrcode: "qrcode-token",
            qrcode_img_content: "https://liteapp.weixin.qq.com/q/example"
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json"
            }
          }
        )
      );
    } as typeof fetch;

    const client = new IlinkClient({
      baseUrl: "https://ilinkai.weixin.qq.com"
    });

    await expect(
      client.getBotQrcode({
        localTokenList: ["existing-token", "  "],
        verifyPin: true
      })
    ).resolves.toEqual({
      qrcode: "qrcode-token",
      qrcodeImgContent: "https://liteapp.weixin.qq.com/q/example"
    });
  });

  it("should use the official lowercase sendmessage endpoint, required headers, dynamic baseUrl, and lossless message_id", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response('{"ret":0,"errcode":0,"message_id":9007199254740993123}', {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      })
    );

    const client = new IlinkClient({
      baseUrl: "https://ilinkai.weixin.qq.com",
      channelVersion: "2.4.10",
      botAgent: "CloudflareNotifier/1.0.0",
      routeTag: "gray-1",
      fetchImpl
    });

    const bot = createReadyBot({
      baseUrl: "https://sz.ilinkai.weixin.qq.com"
    });

    await expect(client.sendMessage(bot, "hello")).resolves.toEqual({
      messageId: "9007199254740993123"
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe("https://sz.ilinkai.weixin.qq.com/ilink/bot/sendmessage");
    const init = fetchImpl.mock.calls[0]?.[1];
    expect(init?.signal).toBeDefined();

    const headers = new Headers(init?.headers);
    expect(headers.get("iLink-App-Id")).toBe("bot");
    expect(headers.get("iLink-App-ClientVersion")).toBe("132106");
    expect(headers.get("SKRouteTag")).toBe("gray-1");
    expect(headers.get("Authorization")).toBe("Bearer bot-token");
    expect(headers.get("Content-Length")).toBeNull();

    const payload = JSON.parse(String(init?.body)) as {
      base_info: { channel_version: string; bot_agent: string };
      msg: { to_user_id: string; context_token: string };
    };
    expect(payload.base_info).toEqual({
      channel_version: "2.4.10",
      bot_agent: "CloudflareNotifier/1.0.0"
    });
    expect(payload.msg.to_user_id).toBe("user-1");
    expect(payload.msg.context_token).toBe("context-token");
  });

  it("should reject empty HTTP 200 response bodies from sendmessage instead of silently succeeding", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    const client = new IlinkClient({ fetchImpl });

    await expect(client.sendMessage(createReadyBot(), "hello")).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof IlinkApiError &&
        error.httpStatus === 200 &&
        error.message.includes("empty response body")
    );
  });

  it("should classify -14 stale token errors as unauthorized", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ret: 0, errcode: STALE_TOKEN_ERRCODE, errmsg: "session timeout" }), {
          status: 200
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ret: STALE_TOKEN_ERRCODE }), {
          status: 200
        })
      );
    const client = new IlinkClient({ fetchImpl });

    await expect(client.getUpdates(createReadyBot())).rejects.toSatisfy(
      (error: unknown) => error instanceof IlinkApiError && error.category === "unauthorized" && error.errcode === -14
    );
    await expect(client.sendMessage(createReadyBot(), "hi")).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof IlinkApiError &&
        error.category === "unauthorized" &&
        error.ret === -14 &&
        error.message.includes("expired")
    );
  });

  it("should preserve iLink ret=-2 prefix when upstream returns ret=-2 with errmsg", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ret: -2, errmsg: "prepare failed" }), { status: 200 })
    );
    const client = new IlinkClient({ fetchImpl });

    await expect(client.sendMessage(createReadyBot(), "hello")).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof IlinkApiError && error.ret === -2 && error.message === "iLink ret=-2: prepare failed"
    );
  });

  it("should classify context_token failures as context rather than unauthorized", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ret: -1,
          errmsg: "invalid context_token"
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      )
    );
    const client = new IlinkClient({ fetchImpl });

    await expect(client.sendMessage(createReadyBot({ contextToken: "stale-context" }), "hello")).rejects.toSatisfy(
      (error: unknown) => error instanceof IlinkApiError && error.category === "context"
    );
  });

  it("should handle extended get_qrcode_status states, verify_code query, redirect_host, baseurl, and long-poll timeout", async () => {
    const timeoutError = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "scaned_but_redirect", redirect_host: "sz.ilinkai.weixin.qq.com" }), {
          status: 200
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "confirmed_but_need_verifycode" }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "verify_code_blocked" }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "binded_redirect" }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "confirmed",
            bot_token: "tok-1",
            ilink_bot_id: "bot-1",
            ilink_user_id: "user-1",
            baseurl: "https://sh.ilinkai.weixin.qq.com"
          }),
          { status: 200 }
        )
      )
      .mockRejectedValueOnce(timeoutError)
      .mockResolvedValueOnce(new Response("gateway timeout", { status: 524 }));

    const client = new IlinkClient({ fetchImpl });

    await expect(client.getQrcodeStatus("qr-1")).resolves.toMatchObject({
      status: "scaned_but_redirect",
      redirectHost: "sz.ilinkai.weixin.qq.com"
    });

    await expect(
      client.getQrcodeStatus("qr-1", { baseUrl: "https://sz.ilinkai.weixin.qq.com", verifyCode: "123456" })
    ).resolves.toMatchObject({
      status: "need_verifycode",
      rawStatus: "confirmed_but_need_verifycode"
    });
    expect(String(fetchImpl.mock.calls[1]?.[0])).toBe(
      "https://sz.ilinkai.weixin.qq.com/ilink/bot/get_qrcode_status?qrcode=qr-1&verify_code=123456"
    );
    const qrHeaders = new Headers(fetchImpl.mock.calls[1]?.[1]?.headers);
    expect(qrHeaders.get("iLink-App-Id")).toBe("bot");
    expect(qrHeaders.get("iLink-App-ClientVersion")).toBe("132106");

    await expect(client.getQrcodeStatus("qr-1")).resolves.toMatchObject({ status: "verify_code_blocked" });
    await expect(client.getQrcodeStatus("qr-1")).resolves.toMatchObject({ status: "binded_redirect" });
    await expect(client.getQrcodeStatus("qr-1")).resolves.toMatchObject({
      status: "confirmed",
      botToken: "tok-1",
      botId: "bot-1",
      ilinkUserId: "user-1",
      baseUrl: "https://sh.ilinkai.weixin.qq.com"
    });

    await expect(client.getQrcodeStatus("qr-1")).resolves.toMatchObject({ status: "wait" });
    await expect(client.getQrcodeStatus("qr-1")).resolves.toMatchObject({ status: "wait" });
  });

  it("should treat getUpdates client-side abort/timeout as empty poll and expose longpolling_timeout_ms", async () => {
    const timeoutError = new DOMException("Timed out", "TimeoutError");
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          '{"ret":0,"get_updates_buf":"buf-2","longpolling_timeout_ms":45000,"msgs":[{"message_id":9007199254740993111,"context_token":"ctx-1"}]}',
          { status: 200 }
        )
      )
      .mockRejectedValueOnce(timeoutError);
    const client = new IlinkClient({ fetchImpl });

    await expect(client.getUpdates(createReadyBot())).resolves.toEqual({
      getUpdatesBuf: "buf-2",
      longPollingTimeoutMs: 45000,
      messages: [{ message_id: "9007199254740993111", context_token: "ctx-1" }]
    });

    await expect(client.getUpdates(createReadyBot({ getUpdatesBuf: "buf-2" }))).resolves.toEqual({
      getUpdatesBuf: "buf-2",
      longPollingTimeoutMs: null,
      messages: []
    });
  });

  it("should classify HTTP 429 and 401 appropriately", async () => {
    const rateLimitedClient = new IlinkClient({
      fetchImpl: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ errmsg: "too many requests" }), { status: 429 })
      )
    });
    const unauthorizedClient = new IlinkClient({
      fetchImpl: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ errmsg: "invalid context_token" }), { status: 401 })
      )
    });

    await expect(rateLimitedClient.getBotQrcode()).rejects.toSatisfy(
      (error: unknown) => error instanceof IlinkApiError && error.category === "retryable" && error.httpStatus === 429
    );
    await expect(unauthorizedClient.getBotQrcode()).rejects.toSatisfy(
      (error: unknown) => error instanceof IlinkApiError && error.category === "unauthorized" && error.httpStatus === 401
    );
  });

  it("should reject getBotQrcode responses with upstream business errors or missing fields", async () => {
    const errorClient = new IlinkClient({
      fetchImpl: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ret: -1, errmsg: "service busy" }), { status: 200 })
      )
    });
    const incompleteClient = new IlinkClient({
      fetchImpl: vi.fn().mockResolvedValue(new Response(JSON.stringify({ ret: 0 }), { status: 200 }))
    });

    await expect(errorClient.getBotQrcode()).rejects.toBeInstanceOf(IlinkApiError);
    await expect(incompleteClient.getBotQrcode()).rejects.toBeInstanceOf(IlinkApiError);
  });

  it("should support notifyStart and notifyStop lifecycle hooks", async () => {
    const fetchImpl = vi.fn().mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ ret: 0 }), { status: 200 }))
    );
    const client = new IlinkClient({ fetchImpl });
    const bot = createReadyBot({ baseUrl: "https://sz.ilinkai.weixin.qq.com" });

    await client.notifyStart(bot);
    await client.notifyStop(bot);

    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe("https://sz.ilinkai.weixin.qq.com/ilink/bot/msg/notifystart");
    expect(String(fetchImpl.mock.calls[1]?.[0])).toBe("https://sz.ilinkai.weixin.qq.com/ilink/bot/msg/notifystop");
  });
});
