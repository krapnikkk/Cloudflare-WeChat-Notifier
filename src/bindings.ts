import type { QueueDeliveryMessage } from "./contracts";

export interface CloudflareBindings {
  DB: D1Database;
  NOTIFICATION_QUEUE: Queue<QueueDeliveryMessage>;
  ADMIN_TOKEN: string;
  WEBHOOK_SHARED_TOKEN: string;
  BOT_STATE_ENC_KEY: string;
  ILINK_BASE_URL?: string;
  ILINK_CHANNEL_VERSION?: string;
  ILINK_BOT_AGENT?: string;
  ILINK_ROUTE_TAG?: string;
  ILINK_VERIFY_PIN?: string;
  KEEPALIVE_ENABLED?: string;
  KEEPALIVE_INTERVAL_HOURS?: string;
  KEEPALIVE_TEXT?: string;
}
