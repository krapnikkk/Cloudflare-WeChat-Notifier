import type { CloudflareBindings } from "./bindings";
import { createWorkerApp } from "./app";
import { createAppContext } from "./container";
import type { AppContext } from "./contracts";
import { isAppError, isIlinkApiError, toErrorDetails, toErrorMessage } from "./lib/errors";
import { handleQueueBatch } from "./queue/consumer";

const STALE_QUEUED_COMPENSATION_LIMIT = 20;
const STALE_QUEUED_OLDER_THAN_MINUTES = 10;
const EXPIRED_LOGIN_SESSION_RETENTION_HOURS = 24;

const workerApp = createWorkerApp();

export const handleScheduled = async (controller: ScheduledController, context: AppContext): Promise<void> => {
  const scheduledTimeIso = new Date(controller.scheduledTime).toISOString();

  const compensation = await context.services.delivery.compensateStaleQueued({
    limit: STALE_QUEUED_COMPENSATION_LIMIT,
    olderThanMinutes: STALE_QUEUED_OLDER_THAN_MINUTES
  });

  console.log("[scheduled] stale_queued_compensation", {
    component: "scheduled-compensation",
    event: "stale_queued_compensation",
    cron: controller.cron,
    scheduledTime: scheduledTimeIso,
    limit: compensation.limit,
    olderThanMinutes: compensation.olderThanMinutes,
    total: compensation.items.length,
    replayed: compensation.items.filter((item) => item.replayed).length,
    failed: compensation.items.filter((item) => !item.replayed).length,
    deliveryIds: compensation.items.map((item) => item.deliveryId)
  });

  const keepalive = await context.services.delivery.enqueueKeepaliveIfDue(
    context.config.keepalive,
    new Date(controller.scheduledTime)
  );

  console.log("[scheduled] keepalive", {
    component: "scheduled-keepalive",
    event: "keepalive",
    cron: controller.cron,
    scheduledTime: scheduledTimeIso,
    enabled: context.config.keepalive.enabled,
    intervalHours: context.config.keepalive.intervalHours,
    source: context.config.keepalive.source,
    enqueued: keepalive.enqueued,
    reason: keepalive.reason,
    deliveryId: keepalive.deliveryId,
    lastDeliveryId: keepalive.lastDeliveryId,
    lastCreatedAt: keepalive.lastCreatedAt,
    nextDueAt: keepalive.nextDueAt
  });

  if (typeof context.services.admin.cleanupExpiredLoginSessions === "function") {
    try {
      const deletedSessions = await context.services.admin.cleanupExpiredLoginSessions(
        EXPIRED_LOGIN_SESSION_RETENTION_HOURS
      );
      console.log("[scheduled] login_session_cleanup", {
        component: "scheduled-cleanup",
        event: "login_session_cleanup",
        cron: controller.cron,
        scheduledTime: scheduledTimeIso,
        retentionHours: EXPIRED_LOGIN_SESSION_RETENTION_HOURS,
        deletedSessions
      });
    } catch (error) {
      console.error("[scheduled] login_session_cleanup_failed", {
        component: "scheduled-cleanup",
        event: "login_session_cleanup_failed",
        cron: controller.cron,
        scheduledTime: scheduledTimeIso,
        error: toErrorMessage(error)
      });
    }
  }
};

const toFailureResponse = (error: unknown): Response => {
  const status = isAppError(error) ? error.status : isIlinkApiError(error) ? 502 : 500;
  const code = isAppError(error) ? error.code : isIlinkApiError(error) ? "upstream_error" : "internal_error";
  const isUnexpected = !isAppError(error) && !isIlinkApiError(error);
  const message = isUnexpected ? "服务内部错误，请稍后重试。" : toErrorMessage(error);
  const details = isUnexpected ? null : toErrorDetails(error);

  if (status >= 500) {
    console.error("[worker] unhandled_fetch_error", {
      component: "worker-entry",
      event: "unhandled_fetch_error",
      status,
      code,
      message: toErrorMessage(error),
      details: toErrorDetails(error)
    });
  }

  return Response.json(
    {
      code: status,
      error: code,
      message,
      details
    },
    {
      status
    }
  );
};

export default {
  async fetch(request, env, executionContext): Promise<Response> {
    try {
      return await workerApp.fetch(request, env as CloudflareBindings, executionContext);
    } catch (error) {
      return toFailureResponse(error);
    }
  },

  async queue(batch, env): Promise<void> {
    const context = createAppContext(env as CloudflareBindings);
    await handleQueueBatch(batch as MessageBatch<{ deliveryId: string }>, context);
  },

  async scheduled(controller, env): Promise<void> {
    const context = createAppContext(env as CloudflareBindings);
    await handleScheduled(controller, context);
  }
} satisfies ExportedHandler<CloudflareBindings>;
