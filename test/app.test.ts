import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { AppContext, AppServices } from "../src/contracts";
import { IlinkApiError } from "../src/lib/errors";

const createServices = (): AppServices => ({
  admin: {
    createLoginQrcode: vi.fn().mockResolvedValue({
      sessionId: "session-1",
      qrcode: "qrcode-token",
      qrcodeImgContent: "data:image/png;base64,abc",
      expiresAt: "2026-03-26T00:00:00.000Z"
    }),
    getLoginStatus: vi.fn().mockResolvedValue({
      sessionId: "session-1",
      status: "wait",
      botId: null,
      expiresAt: "2026-03-26T00:00:00.000Z"
    }),
    verifyLoginCode: vi.fn().mockResolvedValue({
      sessionId: "session-1",
      status: "scanned",
      botId: null,
      expiresAt: "2026-03-26T00:00:00.000Z",
      message: "配对码校验通过，请在手机微信上点击确认登录。"
    }),
    activateBot: vi.fn().mockResolvedValue({
      status: "needs_activation",
      botId: "bot-1",
      updatedAt: "2026-03-26T00:00:00.000Z",
      message: "need activation"
    }),
    getBotStatus: vi.fn().mockResolvedValue({
      status: "ready",
      botId: "bot-1",
      updatedAt: "2026-03-26T00:00:00.000Z",
      lastError: null
    })
  },
  delivery: {
    enqueueDelivery: vi.fn().mockResolvedValue({
      deliveryId: "delivery-1",
      duplicate: false,
      status: "queued"
    }),
    listDeliveries: vi.fn().mockResolvedValue({
      items: [
        {
          deliveryId: "delivery-1",
          source: "github",
          traceId: "trace-1",
          dedupeKey: "build-1",
          idempotencyKey: "github:build-1",
          text: "build completed",
          meta: {
            env: "prod"
          },
          status: "delivered",
          attempts: 1,
          error: null,
          responseCode: 200,
          createdAt: "2026-03-26T00:00:00.000Z",
          updatedAt: "2026-03-26T00:00:00.000Z"
        }
      ],
      limit: 20,
      page: 1,
      total: 1,
      totalPages: 1,
      status: undefined,
      source: undefined
    }),
    getDelivery: vi.fn().mockResolvedValue({
      deliveryId: "delivery-1",
      source: "github",
      traceId: "trace-1",
      dedupeKey: "build-1",
      idempotencyKey: "github:build-1",
      text: "build completed",
      meta: {
        env: "prod"
      },
      status: "delivered",
      attempts: 1,
      error: null,
      responseCode: 200,
      createdAt: "2026-03-26T00:00:00.000Z",
      updatedAt: "2026-03-26T00:00:00.000Z"
    }),
    replayDelivery: vi.fn().mockResolvedValue({
      deliveryId: "delivery-1",
      status: "queued",
      replayed: true,
      error: null
    }),
    replayDeliveries: vi.fn().mockResolvedValue({
      items: [
        {
          deliveryId: "delivery-1",
          status: "queued",
          replayed: true,
          error: null
        }
      ]
    }),
    deleteCompletedDeliveries: vi.fn().mockResolvedValue({
      selected: 1,
      deleted: 1,
      skipped: 0
    }),
    replayFailedRetMinusTwo: vi.fn().mockResolvedValue({
      items: [
        {
          deliveryId: "delivery-1",
          status: "queued",
          replayed: true,
          error: null
        }
      ],
      limit: 20,
      source: undefined
    }),
    compensateStaleQueued: vi.fn().mockResolvedValue({
      items: [
        {
          deliveryId: "delivery-1",
          status: "queued",
          replayed: true,
          error: null
        }
      ],
      limit: 20,
      olderThanMinutes: 10,
      source: undefined
    }),
    enqueueKeepaliveIfDue: vi.fn().mockResolvedValue({
      enqueued: false,
      reason: "not_due",
      deliveryId: null,
      lastDeliveryId: "delivery-1",
      lastCreatedAt: "2026-03-26T00:00:00.000Z",
      nextDueAt: "2026-03-27T00:00:00.000Z"
    }),
    processQueuedDelivery: vi.fn().mockResolvedValue({
      outcome: "ack"
    }),
    handleQueueProcessingError: vi.fn().mockResolvedValue({
      outcome: "ack"
    })
  },
  health: {
    probe: vi.fn().mockResolvedValue({
      service: "ilink-cloudflare",
      timestamp: "2026-03-26T00:00:00.000Z",
      database: "ok",
      queue: "configured",
      botStatus: "ready"
    })
  }
});

const createContext = (): AppContext => ({
  config: {
    adminToken: "admin-token",
    webhookSharedToken: "webhook-token",
    keepalive: {
      enabled: true,
      source: "keepalive",
      intervalHours: 24,
      text: "keepalive"
    }
  },
  services: createServices()
});

describe("app routes", () => {
  it("should return health status", async () => {
    const app = createApp(createContext());
    const response = await app.request("http://localhost/healthz");
    const body = (await response.json()) as { code: number; data: { service: string } };

    expect(response.status).toBe(200);
    expect(body.code).toBe(200);
    expect(body.data.service).toBe("ilink-cloudflare");
  });

  it("should reject admin routes without bearer token", async () => {
    const app = createApp(createContext());
    const response = await app.request("http://localhost/admin/bot/status");
    const body = (await response.json()) as { code: number; error: string };

    expect(response.status).toBe(401);
    expect(body.error).toBe("unauthorized");
  });

  it("should accept webhook requests with shared token", async () => {
    const context = createContext();
    const app = createApp(context);

    const response = await app.request("http://localhost/webhook/github", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Token": "webhook-token"
      },
      body: JSON.stringify({
        text: "build completed",
        dedupeKey: "build-1"
      })
    });

    const body = (await response.json()) as { code: number; data: { deliveryId: string } };

    expect(response.status).toBe(202);
    expect(body.data.deliveryId).toBe("delivery-1");
    expect(context.services.delivery.enqueueDelivery).toHaveBeenCalledWith("github", {
      text: "build completed",
      dedupeKey: "build-1",
      traceId: undefined,
      meta: undefined
    });
  });

  it("should reject invalid webhook payloads", async () => {
    const app = createApp(createContext());

    const response = await app.request("http://localhost/webhook/github", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Token": "webhook-token"
      },
      body: JSON.stringify({
        text: ""
      })
    });

    const body = (await response.json()) as { code: number; error: string };
    expect(response.status).toBe(400);
    expect(body.error).toBe("missing_text");
  });

  it("should render qrcode page via query token", async () => {
    const app = createApp(createContext());
    const response = await app.request("http://localhost/admin/bot/login/qrcode/page?token=admin-token");
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(body).toContain("<svg");
    expect(body).toContain("session-1");
    expect(body).toContain("返回管理主页");
    expect(body).toContain("const schedulePoll");
    expect(body).not.toContain("setInterval(fetchStatus");
    expect(body).toContain('<meta name="color-scheme" content="light dark" />');
    expect(body).toContain('aria-current="page"');
    expect(body).toContain('id="qr-countdown"');
    expect(body).toContain('id="qr-expired-overlay"');
    expect(body).toContain('id="verify-pin-form"');
    expect(body).toContain('id="verify-pin-input"');
    expect(body).toContain('inputmode="numeric"');
    expect(body).toContain('autocomplete="one-time-code"');
    expect(body).toContain('pattern="[0-9]{1,16}"');
    expect(body).toContain("/admin/bot/login/verify/");
    expect(body).toContain("need_verifycode");
    expect(body).toContain("verify_code_blocked");
    expect(body).toContain("binded_redirect");
    const qrScript = body.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? "";
    expect(() => new Function(qrScript)).not.toThrow();
  });

  it("should forward verifyPin query parameter and verify login PIN via POST", async () => {
    const context = createContext();
    const app = createApp(context);

    const qrRes = await app.request("http://localhost/admin/bot/login/qrcode?verifyPin=1", {
      method: "POST",
      headers: {
        Authorization: "Bearer admin-token"
      }
    });
    expect(qrRes.status).toBe(201);
    expect(context.services.admin.createLoginQrcode).toHaveBeenCalledWith({ verifyPin: true });

    const verifyRes = await app.request("http://localhost/admin/bot/login/verify/session-1", {
      method: "POST",
      headers: {
        Authorization: "Bearer admin-token",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ verifyCode: "123456" })
    });
    const verifyBody = (await verifyRes.json()) as { code: number; data: { status: string } };
    expect(verifyRes.status).toBe(200);
    expect(verifyBody.data.status).toBe("scanned");
    expect(context.services.admin.verifyLoginCode).toHaveBeenCalledWith("session-1", "123456");

    const badVerifyRes = await app.request("http://localhost/admin/bot/login/verify/session-1", {
      method: "POST",
      headers: {
        Authorization: "Bearer admin-token",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ verifyCode: "   " })
    });
    expect(badVerifyRes.status).toBe(400);
    expect(((await badVerifyRes.json()) as { error: string }).error).toBe("invalid_verify_code");
  });

  it("should render dashboard page via query token", async () => {
    const app = createApp(createContext());
    const response = await app.request("http://localhost/admin/dashboard?token=admin-token&refresh=10&logsLimit=12");
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(body).toContain("iLink 管理总览");
    expect(body).toContain("手动发送测试");
    expect(body).toContain("10");
    expect(body).toContain("12");
    expect(body).toContain("const scheduleRefresh");
    expect(body).not.toContain("window.setInterval");
    expect(body).toContain('id="theme-toggle-btn"');
    expect(body).toContain('id="compensate-btn"');
    expect(body).toContain('id="step-ready"');
    expect(body).toContain('closedby="any"');
    const dashScript = body.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? "";
    expect(() => new Function(dashScript)).not.toThrow();
  });

  it("should list deliveries", async () => {
    const context = createContext();
    const app = createApp(context);

    const response = await app.request("http://localhost/admin/deliveries?token=admin-token&limit=10&page=2&status=delivered");
    const body = (await response.json()) as {
      code: number;
      data: { items: Array<{ deliveryId: string }>; page: number; total: number; totalPages: number };
    };

    expect(response.status).toBe(200);
    expect(body.data.items[0]?.deliveryId).toBe("delivery-1");
    expect(body.data).toMatchObject({ page: 1, total: 1, totalPages: 1 });
    expect(context.services.delivery.listDeliveries).toHaveBeenCalledWith({
      limit: 10,
      page: 2,
      status: "delivered",
      source: undefined
    });
  });

  it("should render delivery log page via query token", async () => {
    const app = createApp(createContext());
    const response = await app.request(
      "http://localhost/admin/deliveries/page?token=admin-token&status=failed&source=github&limit=50&page=2&refresh=10"
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(body).toContain("投递日志中心");
    expect(body).toContain("failed");
    expect(body).toContain("github");
    expect(body).toContain("10");
    expect(body).toContain("const initialPage = \"2\"");
    expect(body).toContain("复制含凭证地址");
    expect(body).toContain('data-label="消息预览"');
    expect(body).toContain("返回管理主页");
    expect(body).toContain('<dialog class="detail-dialog"');
    expect(body).toContain("detailDialog.showModal");
    expect(body).toContain("detailCloseBtn.addEventListener");
    const script = body.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? "";
    expect(() => new Function(script)).not.toThrow();
    expect(body).toContain('data-replay-delivery-id="');
    expect(body).toContain("const replayDelivery");
    expect(body).toContain('id="select-all-page-btn"');
    expect(body).toContain('id="bulk-replay-btn"');
    expect(body).toContain('id="bulk-delete-btn"');
    expect(body).toContain("const replaySelectedDeliveries");
    expect(body).toContain("const deleteSelectedDeliveries");
    expect(body).toContain('id="pagination-summary"');
    expect(body).toContain("const renderPagination");
    expect(body).toContain("prevPageBtn.addEventListener");
    expect(body).toContain('data-status-tab="failed"');
    expect(body).toContain('id="confirm-delete-dialog"');
    expect(body).toContain('closedby="any"');
    expect(body).toContain('class="api-disclosure"');
    expect(body).not.toContain("window.confirm(");
  });

  it("should reject invalid delivery page", async () => {
    const app = createApp(createContext());
    const response = await app.request("http://localhost/admin/deliveries?token=admin-token&page=0");
    const body = (await response.json()) as { code: number; error: string };

    expect(response.status).toBe(400);
    expect(body.error).toBe("invalid_page");
  });

  it("should replay a single failed delivery", async () => {
    const context = createContext();
    const app = createApp(context);

    const response = await app.request("http://localhost/admin/deliveries/delivery-1/replay?token=admin-token", {
      method: "POST"
    });
    const body = (await response.json()) as { code: number; data: { deliveryId: string; status: string } };

    expect(response.status).toBe(202);
    expect(body.data.deliveryId).toBe("delivery-1");
    expect(body.data.status).toBe("queued");
    expect(context.services.delivery.replayDelivery).toHaveBeenCalledWith("delivery-1");
  });

  it("should replay selected deliveries in a batch", async () => {
    const context = createContext();
    const app = createApp(context);
    const deliveryIds = ["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"];

    const response = await app.request("http://localhost/admin/deliveries/batch/replay?token=admin-token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ deliveryIds })
    });

    expect(response.status).toBe(202);
    expect(context.services.delivery.replayDeliveries).toHaveBeenCalledWith(deliveryIds);
  });

  it("should delete selected completed deliveries in a batch", async () => {
    const context = createContext();
    const app = createApp(context);
    const deliveryIds = ["11111111-1111-1111-1111-111111111111"];

    const response = await app.request("http://localhost/admin/deliveries/batch/delete?token=admin-token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ deliveryIds })
    });
    const body = (await response.json()) as { code: number; data: { selected: number; deleted: number; skipped: number } };

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({ selected: 1, deleted: 1, skipped: 0 });
    expect(context.services.delivery.deleteCompletedDeliveries).toHaveBeenCalledWith(deliveryIds);
  });

  it("should reject invalid delivery ids for batch operations", async () => {
    const app = createApp(createContext());
    const response = await app.request("http://localhost/admin/deliveries/batch/replay?token=admin-token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ deliveryIds: [] })
    });
    const body = (await response.json()) as { code: number; error: string };

    expect(response.status).toBe(400);
    expect(body.error).toBe("invalid_delivery_ids");
  });

  it("should replay failed ret -2 deliveries in batches", async () => {
    const context = createContext();
    const app = createApp(context);

    const response = await app.request("http://localhost/admin/deliveries/replay-ret2?token=admin-token&limit=5&source=github", {
      method: "POST"
    });
    const body = (await response.json()) as { code: number; data: { items: Array<{ deliveryId: string }> } };

    expect(response.status).toBe(202);
    expect(body.data.items[0]?.deliveryId).toBe("delivery-1");
    expect(context.services.delivery.replayFailedRetMinusTwo).toHaveBeenCalledWith({
      limit: 5,
      source: "github"
    });
  });

  it("should compensate stale queued deliveries", async () => {
    const context = createContext();
    const app = createApp(context);

    const response = await app.request(
      "http://localhost/admin/deliveries/compensate-queued?token=admin-token&limit=5&olderThanMinutes=30&source=github",
      {
        method: "POST"
      }
    );
    const body = (await response.json()) as { code: number; data: { items: Array<{ deliveryId: string }> } };

    expect(response.status).toBe(202);
    expect(body.data.items[0]?.deliveryId).toBe("delivery-1");
    expect(context.services.delivery.compensateStaleQueued).toHaveBeenCalledWith({
      limit: 5,
      olderThanMinutes: 30,
      source: "github"
    });
  });

  it("should return upstream diagnostics for ilink network failures", async () => {
    const context = createContext();
    context.services.admin.createLoginQrcode = vi.fn().mockRejectedValue(
      new IlinkApiError("iLink API network failure: fetch failed", {
        category: "retryable",
        upstreamUrl: "https://ilinkai.weixin.qq.com/ilink/bot/get_bot_qrcode?bot_type=3",
        cause: new Error("fetch failed")
      })
    );

    const app = createApp(context);
    const response = await app.request("http://localhost/admin/bot/login/qrcode", {
      method: "POST",
      headers: {
        Authorization: "Bearer admin-token"
      }
    });
    const body = (await response.json()) as {
      code: number;
      error: string;
      message: string;
      details: { category: string; upstreamUrl: string };
    };

    expect(response.status).toBe(502);
    expect(body.error).toBe("upstream_error");
    expect(body.details.category).toBe("retryable");
    expect(body.details.upstreamUrl).toContain("/ilink/bot/get_bot_qrcode");
  });

  it("should return 503 on /healthz when database reports error", async () => {
    const context = createContext();
    context.services.health.probe = vi.fn().mockResolvedValue({
      service: "ilink-cloudflare",
      timestamp: "2026-03-26T00:00:00.000Z",
      database: "error",
      queue: "configured",
      botStatus: "error"
    });

    const app = createApp(context);
    const response = await app.request("http://localhost/healthz");
    const body = (await response.json()) as { code: number; data: { database: string } };

    expect(response.status).toBe(503);
    expect(body.code).toBe(503);
    expect(body.data.database).toBe("error");
  });

  it("should set strict security headers and escape script tags on admin HTML pages", async () => {
    const context = createContext();
    context.config.adminToken = "</script><img src=x>";
    const app = createApp(context);

    const response = await app.request(
      "http://localhost/admin/dashboard?token=" + encodeURIComponent(context.config.adminToken)
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(body).not.toContain('const adminToken = "</script>');
    expect(body).toContain("\\u003c/script\\u003e");
  });

  it("should reject oversized text and payloads on webhook endpoints", async () => {
    const app = createApp(createContext());

    const longTextRes = await app.request("http://localhost/webhook/github", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Token": "webhook-token"
      },
      body: JSON.stringify({
        text: "x".repeat(10_001)
      })
    });
    expect(longTextRes.status).toBe(400);
    expect(((await longTextRes.json()) as { error: string }).error).toBe("text_too_long");

    const hugeBodyRes = await app.request("http://localhost/webhook/github", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Token": "webhook-token"
      },
      body: JSON.stringify({
        text: "ok",
        meta: { blob: "y".repeat(70_000) }
      })
    });
    expect(hugeBodyRes.status).toBe(413);
    expect(((await hugeBodyRes.json()) as { error: string }).error).toBe("payload_too_large");
  });

  it("should sanitize unexpected 500 error responses", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const context = createContext();
    context.services.delivery.enqueueDelivery = vi.fn().mockRejectedValue(new Error("SQLITE_ERROR: secret_column"));

    const app = createApp(context);
    const response = await app.request("http://localhost/webhook/github", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Token": "webhook-token"
      },
      body: JSON.stringify({ text: "hello" })
    });
    const body = (await response.json()) as { code: number; error: string; message: string; details: unknown };

    expect(response.status).toBe(500);
    expect(body.error).toBe("internal_error");
    expect(body.message).not.toContain("SQLITE_ERROR");
    expect(body.details).toBeNull();
    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
