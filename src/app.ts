import { Hono, type Context } from "hono";
import * as QRCode from "qrcode";
import type { CloudflareBindings } from "./bindings";
import { createAppContext } from "./container";
import type { AppContext, DeliveryListQuery, DeliveryStatus } from "./contracts";
import { timingSafeEqualText } from "./lib/crypto";
import { renderDashboardPage } from "./lib/dashboard-page";
import { AppError, isAppError, isIlinkApiError, toErrorDetails, toErrorMessage } from "./lib/errors";
import { renderDeliveryLogPage } from "./lib/delivery-log-page";
import { ADMIN_HTML_HEADERS } from "./lib/html";
import { getQrcodeRenderContent } from "./lib/ilink-qrcode";
import { renderQrcodeLoginPage } from "./lib/qrcode-page";
import { parseJsonBody, validateIncomingMessage, validateSource, validateVerifyCode } from "./lib/validation";

const extractBearerToken = (authorizationHeader: string | null): string | null => {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return null;
  }

  return authorizationHeader.slice("Bearer ".length).trim();
};

const ALLOWED_DELIVERY_STATUSES = new Set<DeliveryStatus>(["queued", "retrying", "delivered", "failed"]);
const MAX_BATCH_DELIVERY_IDS = 100;
const DELIVERY_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const extractAdminToken = (request: Request): string | null => {
  const bearerToken = extractBearerToken(request.headers.get("Authorization"));
  if (bearerToken) {
    return bearerToken;
  }

  const url = new URL(request.url);
  const queryToken = url.searchParams.get("token")?.trim();
  return queryToken || null;
};

const parseDeliveryListQuery = (request: Request): DeliveryListQuery => {
  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const rawPage = url.searchParams.get("page");
  const rawStatus = url.searchParams.get("status");
  const rawSource = url.searchParams.get("source")?.trim();

  let limit = 20;
  if (rawLimit) {
    limit = Number.parseInt(rawLimit, 10);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new AppError(400, "invalid_limit", "limit 必须是 1-100 之间的整数。");
    }
  }

  let page = 1;
  if (rawPage) {
    page = Number.parseInt(rawPage, 10);
    if (!/^[1-9]\d*$/.test(rawPage) || !Number.isSafeInteger(page)) {
      throw new AppError(400, "invalid_page", "page 必须是大于等于 1 的整数。");
    }
  }

  if (rawStatus && !ALLOWED_DELIVERY_STATUSES.has(rawStatus as DeliveryStatus)) {
    throw new AppError(400, "invalid_status", "status 仅支持 queued、retrying、delivered、failed。");
  }

  if (rawSource) {
    validateSource(rawSource);
  }

  return {
    limit,
    page,
    status: rawStatus ? (rawStatus as DeliveryStatus) : undefined,
    source: rawSource || undefined
  };
};

const parseRefreshSeconds = (request: Request, fallback: number): number => {
  const url = new URL(request.url);
  const refreshRaw = url.searchParams.get("refresh");
  if (!refreshRaw) {
    return fallback;
  }

  const refreshSeconds = Number.parseInt(refreshRaw, 10);
  if (!Number.isInteger(refreshSeconds) || refreshSeconds < 0 || refreshSeconds > 300) {
    throw new AppError(400, "invalid_refresh", "refresh 必须是 0-300 之间的整数秒。");
  }

  return refreshSeconds;
};

const parseReplayQuery = (request: Request): { limit: number; source?: string } => {
  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const rawSource = url.searchParams.get("source")?.trim();

  let limit = 20;
  if (rawLimit) {
    limit = Number.parseInt(rawLimit, 10);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new AppError(400, "invalid_limit", "limit 必须是 1-100 之间的整数。");
    }
  }

  if (rawSource) {
    validateSource(rawSource);
  }

  return {
    limit,
    source: rawSource || undefined
  };
};

const parseQueuedCompensationQuery = (request: Request): { limit: number; olderThanMinutes: number; source?: string } => {
  const url = new URL(request.url);
  const rawOlderThanMinutes = url.searchParams.get("olderThanMinutes");
  const replayQuery = parseReplayQuery(request);

  let olderThanMinutes = 10;
  if (rawOlderThanMinutes) {
    olderThanMinutes = Number.parseInt(rawOlderThanMinutes, 10);
    if (!Number.isInteger(olderThanMinutes) || olderThanMinutes < 1 || olderThanMinutes > 1440) {
      throw new AppError(400, "invalid_older_than_minutes", "olderThanMinutes 必须是 1-1440 之间的整数。");
    }
  }

  return {
    ...replayQuery,
    olderThanMinutes
  };
};

const parseOptionalVerifyPin = (request: Request): boolean | undefined => {
  const raw = new URL(request.url).searchParams.get("verifyPin")?.trim().toLowerCase();
  if (!raw) {
    return undefined;
  }
  if (raw === "1" || raw === "true") {
    return true;
  }
  if (raw === "0" || raw === "false") {
    return false;
  }
  throw new AppError(400, "invalid_verify_pin", "verifyPin 必须是 true/false 或 1/0。");
};

const parseBatchDeliveryIds = async (request: Request): Promise<string[]> => {
  const input = await parseJsonBody(request);
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new AppError(400, "invalid_delivery_ids", "deliveryIds 必须是非空 UUID 数组。");
  }

  const deliveryIdsInput = (input as Record<string, unknown>).deliveryIds;
  if (
    !Array.isArray(deliveryIdsInput) ||
    deliveryIdsInput.length === 0 ||
    deliveryIdsInput.length > MAX_BATCH_DELIVERY_IDS ||
    deliveryIdsInput.some((deliveryId) => typeof deliveryId !== "string")
  ) {
    throw new AppError(400, "invalid_delivery_ids", "deliveryIds 必须是 1-100 条 UUID 组成的数组。");
  }

  const deliveryIds = Array.from(new Set(deliveryIdsInput.map((deliveryId) => (deliveryId as string).trim())));
  if (deliveryIds.some((deliveryId) => !DELIVERY_ID_PATTERN.test(deliveryId))) {
    throw new AppError(400, "invalid_delivery_ids", "deliveryIds 必须是 1-100 条 UUID 组成的数组。");
  }

  return deliveryIds;
};

const registerAppRoutes = <E extends { Bindings?: CloudflareBindings; Variables?: { appContext?: AppContext } }>(
  app: Hono<E>,
  resolveContext: (c: Context<E>) => AppContext
): void => {
  app.onError((error, c) => {
    const pathname = new URL(c.req.url).pathname;

    if (isAppError(error)) {
      if (error.status >= 500) {
        console.error("[http] app_error", {
          component: "http-app",
          event: "app_error",
          method: c.req.method,
          path: pathname,
          status: error.status,
          code: error.code,
          message: error.message
        });
      }

      return new Response(
        JSON.stringify({
          code: error.status,
          error: error.code,
          message: error.message,
          details: error.details ?? null
        }),
        {
          status: error.status,
          headers: {
            "Content-Type": "application/json; charset=utf-8"
          }
        }
      );
    }

    if (isIlinkApiError(error)) {
      const status = error.category === "retryable" ? 502 : 500;
      console.error("[http] upstream_error", {
        component: "http-app",
        event: "upstream_error",
        method: c.req.method,
        path: pathname,
        status,
        message: error.message,
        details: toErrorDetails(error)
      });

      return new Response(
        JSON.stringify({
          code: status,
          error: "upstream_error",
          message: error.message,
          details: toErrorDetails(error)
        }),
        {
          status,
          headers: {
            "Content-Type": "application/json; charset=utf-8"
          }
        }
      );
    }

    console.error("[http] internal_error", {
      component: "http-app",
      event: "internal_error",
      method: c.req.method,
      path: pathname,
      message: toErrorMessage(error),
      details: toErrorDetails(error)
    });

    return new Response(
      JSON.stringify({
        code: 500,
        error: "internal_error",
        message: "服务内部错误，请稍后重试。",
        details: null
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json; charset=utf-8"
        }
      }
    );
  });

  app.notFound(() =>
    new Response(
      JSON.stringify({
        code: 404,
        error: "not_found",
        message: "Route not found."
      }),
      {
        status: 404,
        headers: {
          "Content-Type": "application/json; charset=utf-8"
        }
      }
    )
  );

  app.use("/admin/*", async (c, next) => {
    const context = resolveContext(c);
    const token = extractAdminToken(c.req.raw);
    if (!(await timingSafeEqualText(token, context.config.adminToken))) {
      throw new AppError(401, "unauthorized", "缺少有效的 ADMIN_TOKEN。");
    }

    await next();
  });

  app.use("/api/*", async (c, next) => {
    const context = resolveContext(c);
    const token = extractBearerToken(c.req.header("Authorization") ?? null);
    if (!(await timingSafeEqualText(token, context.config.adminToken))) {
      throw new AppError(401, "unauthorized", "缺少有效的 ADMIN_TOKEN。");
    }

    await next();
  });

  app.use("/webhook/*", async (c, next) => {
    const context = resolveContext(c);
    const token = c.req.header("X-Webhook-Token") ?? "";
    if (!(await timingSafeEqualText(token, context.config.webhookSharedToken))) {
      throw new AppError(401, "unauthorized", "缺少有效的 X-Webhook-Token。");
    }

    await next();
  });

  app.get("/healthz", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.health.probe();
    const status = data.database === "ok" ? 200 : 503;
    return c.json(
      {
        code: status,
        data
      },
      status
    );
  });

  app.get("/admin/dashboard", async (c) => {
    const token = c.req.query("token")?.trim();
    if (!token) {
      throw new AppError(400, "missing_page_token", "总览页需要通过 ?token=ADMIN_TOKEN 打开。");
    }

    const url = new URL(c.req.url);
    const logsLimitRaw = url.searchParams.get("logsLimit");
    let logsLimit = 8;
    if (logsLimitRaw) {
      logsLimit = Number.parseInt(logsLimitRaw, 10);
      if (!Number.isInteger(logsLimit) || logsLimit < 1 || logsLimit > 50) {
        throw new AppError(400, "invalid_logs_limit", "logsLimit 必须是 1-50 之间的整数。");
      }
    }

    return new Response(
      renderDashboardPage({
        adminToken: token,
        refreshSeconds: parseRefreshSeconds(c.req.raw, 5),
        logsLimit
      }),
      {
        headers: ADMIN_HTML_HEADERS
      }
    );
  });

  app.post("/admin/bot/login/qrcode", async (c) => {
    const context = resolveContext(c);
    const verifyPin = parseOptionalVerifyPin(c.req.raw);
    const data = await context.services.admin.createLoginQrcode(verifyPin === undefined ? undefined : { verifyPin });
    return c.json(
      {
        code: 201,
        data
      },
      201
    );
  });

  app.get("/admin/bot/login/qrcode/page", async (c) => {
    const context = resolveContext(c);
    const token = c.req.query("token")?.trim();
    if (!token) {
      throw new AppError(400, "missing_page_token", "二维码页面需要通过 ?token=ADMIN_TOKEN 打开。");
    }

    const verifyPin = parseOptionalVerifyPin(c.req.raw);
    const data = await context.services.admin.createLoginQrcode(verifyPin === undefined ? undefined : { verifyPin });
    const svgMarkup = await QRCode.toString(getQrcodeRenderContent(data), {
      type: "svg",
      margin: 1,
      width: 320,
      errorCorrectionLevel: "M",
      color: {
        dark: "#17202d",
        light: "#ffffff"
      }
    });

    return new Response(
      renderQrcodeLoginPage({
        sessionId: data.sessionId,
        expiresAt: data.expiresAt,
        svgMarkup,
        adminToken: token
      }),
      {
        headers: ADMIN_HTML_HEADERS
      }
    );
  });

  app.get("/admin/bot/login/status/:sessionId", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.admin.getLoginStatus(c.req.param("sessionId"));
    return c.json({
      code: 200,
      data
    });
  });

  app.post("/admin/bot/login/verify/:sessionId", async (c) => {
    const context = resolveContext(c);
    const verifyCode = validateVerifyCode(await parseJsonBody(c.req.raw));
    const data = await context.services.admin.verifyLoginCode(c.req.param("sessionId"), verifyCode);
    return c.json({
      code: 200,
      data
    });
  });

  app.post("/admin/bot/activate", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.admin.activateBot();
    return c.json({
      code: 200,
      data
    });
  });

  app.get("/admin/bot/status", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.admin.getBotStatus();
    return c.json({
      code: 200,
      data
    });
  });

  app.get("/admin/deliveries", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.delivery.listDeliveries(parseDeliveryListQuery(c.req.raw));
    return c.json({
      code: 200,
      data
    });
  });

  app.get("/admin/deliveries/page", async (c) => {
    const token = c.req.query("token")?.trim();
    if (!token) {
      throw new AppError(400, "missing_page_token", "日志页面需要通过 ?token=ADMIN_TOKEN 打开。");
    }

    const filters = parseDeliveryListQuery(c.req.raw);
    return new Response(
      renderDeliveryLogPage({
        adminToken: token,
        initialStatus: filters.status,
        initialSource: filters.source,
        initialLimit: filters.limit,
        initialPage: filters.page,
        initialRefreshSeconds: parseRefreshSeconds(c.req.raw, 5)
      }),
      {
        headers: ADMIN_HTML_HEADERS
      }
    );
  });

  app.post("/admin/deliveries/replay-ret2", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.delivery.replayFailedRetMinusTwo(parseReplayQuery(c.req.raw));
    return c.json(
      {
        code: 202,
        data
      },
      202
    );
  });

  app.post("/admin/deliveries/compensate-queued", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.delivery.compensateStaleQueued(parseQueuedCompensationQuery(c.req.raw));
    return c.json(
      {
        code: 202,
        data
      },
      202
    );
  });

  app.post("/admin/deliveries/batch/replay", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.delivery.replayDeliveries(await parseBatchDeliveryIds(c.req.raw));
    return c.json(
      {
        code: 202,
        data
      },
      202
    );
  });

  app.post("/admin/deliveries/batch/delete", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.delivery.deleteCompletedDeliveries(await parseBatchDeliveryIds(c.req.raw));
    return c.json({
      code: 200,
      data
    });
  });

  app.post("/admin/deliveries/:deliveryId/replay", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.delivery.replayDelivery(c.req.param("deliveryId"));
    return c.json(
      {
        code: 202,
        data
      },
      202
    );
  });

  app.get("/admin/deliveries/:deliveryId", async (c) => {
    const context = resolveContext(c);
    const data = await context.services.delivery.getDelivery(c.req.param("deliveryId"));
    if (!data) {
      throw new AppError(404, "delivery_not_found", "未找到对应的投递记录。");
    }

    return c.json({
      code: 200,
      data
    });
  });

  app.post("/api/send", async (c) => {
    const context = resolveContext(c);
    const input = validateIncomingMessage(await parseJsonBody(c.req.raw));
    const data = await context.services.delivery.enqueueDelivery("admin", input);
    return c.json(
      {
        code: 202,
        data
      },
      202
    );
  });

  app.post("/webhook/:source", async (c) => {
    const context = resolveContext(c);
    const source = validateSource(c.req.param("source"));
    const input = validateIncomingMessage(await parseJsonBody(c.req.raw));
    const data = await context.services.delivery.enqueueDelivery(source, input);
    return c.json(
      {
        code: 202,
        data
      },
      202
    );
  });
};

export const createApp = (context: AppContext): Hono => {
  const app = new Hono();
  registerAppRoutes(app, () => context);
  return app;
};

export const createWorkerApp = (): Hono<{ Bindings: CloudflareBindings; Variables: { appContext: AppContext } }> => {
  const app = new Hono<{ Bindings: CloudflareBindings; Variables: { appContext: AppContext } }>();
  app.use("*", async (c, next) => {
    c.set("appContext", createAppContext(c.env));
    await next();
  });
  registerAppRoutes(app, (c) => c.get("appContext"));
  return app;
};
