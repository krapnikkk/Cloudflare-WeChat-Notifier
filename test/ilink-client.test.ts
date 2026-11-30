import { afterEach, describe, expect, it, vi } from "vitest";
import { IlinkClient } from "../src/ilink/client";
import type { BotState } from "../src/contracts";
import { IlinkApiError } from "../src/lib/errors";

describe("IlinkClient", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("should call global fetch without triggering illegal invocation", async () => {
    globalThis.fetch = function (this: typeof globalThis, input: RequestInfo | URL, _init?: RequestInit) {
      if (this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }

      expect(String(input)).toContain("/ilink/bot/get_bot_qrcode");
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

    await expect(client.getBotQrcode()).resolves.toEqual({
      qrcode: "qrcode-token",
      qrcodeImgContent: "https://liteapp.weixin.qq.com/q/example"
    });
  });

  it("should use the current camelCase sendMessage endpoint", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ret: 0,
          errcode: 0
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json"
          }
        }
      )
    );

    const client = new IlinkClient({
      baseUrl: "https://ilinkai.weixin.qq.com",
      fetchImpl
    });

    const bot: BotState = {
      botId: "bot-1",
      botToken: "bot-token",
      ilinkUserId: "user-1",
      contextToken: "context-token",
      getUpdatesBuf: "updates-buf",
      status: "ready",
      lastError: null,
      updatedAt: "2026-05-14T00:00:00.000Z"
    };

    await client.sendMessage(bot, "hello");

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe("https://ilinkai.weixin.qq.com/ilink/bot/sendMessage");
    expect(fetchImpl.mock.calls[0]?.[1]?.signal).toBeDefined();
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
    const bot: BotState = {
      botId: "bot-1",
      botToken: "bot-token",
      ilinkUserId: "user-1",
      contextToken: "stale-context",
      getUpdatesBuf: null,
      status: "ready",
      lastError: null,
      updatedAt: "2026-05-14T00:00:00.000Z"
    };

    await expect(client.sendMessage(bot, "hello")).rejects.toSatisfy(
      (error: unknown) => error instanceof IlinkApiError && error.category === "context"
    );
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
});
