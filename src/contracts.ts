export type BotStatus = "not_logged_in" | "logged_in" | "needs_activation" | "ready" | "needs_login" | "error";
export type LoginSessionStatus =
  | "wait"
  | "scanned"
  | "need_verifycode"
  | "verify_code_blocked"
  | "binded_redirect"
  | "confirmed"
  | "expired";
export type DeliveryStatus = "queued" | "retrying" | "delivered" | "failed";

export interface BotState {
  botId: string;
  botToken: string;
  ilinkUserId: string;
  baseUrl?: string | null;
  contextToken: string | null;
  getUpdatesBuf: string | null;
  status: Exclude<BotStatus, "not_logged_in">;
  lastError: string | null;
  updatedAt: string;
}

export interface BotStatusView {
  status: BotStatus;
  botId: string | null;
  baseUrl?: string | null;
  updatedAt: string | null;
  lastError: string | null;
}

export interface LoginSession {
  sessionId: string;
  qrcodeToken: string;
  qrcodeImgContent: string;
  status: LoginSessionStatus;
  pollingBaseUrl?: string | null;
  expiresAt: string;
  botId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryLog {
  deliveryId: string;
  source: string;
  traceId: string | null;
  dedupeKey: string | null;
  idempotencyKey: string | null;
  text: string;
  meta: Record<string, unknown> | null;
  status: DeliveryStatus;
  attempts: number;
  error: string | null;
  responseCode: number | null;
  upstreamMessageId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IncomingMessagePayload {
  text: string;
  traceId?: string;
  dedupeKey?: string;
  meta?: Record<string, unknown>;
}

export interface QueueDeliveryMessage {
  deliveryId: string;
}

export interface LoginQrcodeResponse {
  sessionId: string;
  qrcode: string;
  qrcodeImgContent: string;
  expiresAt: string;
}

export interface LoginStatusResponse {
  sessionId: string;
  status: LoginSessionStatus;
  botId: string | null;
  expiresAt: string;
  alreadyConnected?: boolean;
  verifyCodeRequired?: boolean;
  verifyCodeError?: boolean;
  message?: string;
}

export interface ActivateBotResponse {
  status: BotStatus;
  botId: string | null;
  updatedAt: string | null;
  message: string;
}

export interface EnqueueDeliveryResult {
  deliveryId: string;
  duplicate: boolean;
  status: DeliveryStatus;
}

export interface DeliveryListQuery {
  limit: number;
  page: number;
  status?: DeliveryStatus;
  source?: string;
}

export interface DeliveryListResult {
  items: DeliveryLog[];
  limit: number;
  page: number;
  total: number;
  totalPages: number;
  status?: DeliveryStatus;
  source?: string;
}

export interface QueueProcessResult {
  outcome: "ack" | "retry";
  delaySeconds?: number;
  deliveryStatus?: DeliveryStatus | "not_found";
  error?: string | null;
  responseCode?: number | null;
}

export interface ReplayDeliveryResult {
  deliveryId: string;
  status: DeliveryStatus;
  replayed: boolean;
  error?: string | null;
}

export interface ReplayDeliveriesResult {
  items: ReplayDeliveryResult[];
}

export interface DeleteDeliveriesResult {
  selected: number;
  deleted: number;
  skipped: number;
}

export interface ReplayFailedRetMinusTwoResult {
  items: ReplayDeliveryResult[];
  limit: number;
  source?: string;
}

export interface CompensateStaleQueuedResult {
  items: ReplayDeliveryResult[];
  limit: number;
  olderThanMinutes: number;
  source?: string;
}

export interface KeepaliveConfig {
  enabled: boolean;
  source: string;
  intervalHours: number;
  text: string;
}

export interface ScheduledKeepaliveResult {
  enqueued: boolean;
  reason: "disabled" | "bot_not_ready" | "not_due" | "queued" | "duplicate";
  deliveryId: string | null;
  lastDeliveryId: string | null;
  lastCreatedAt: string | null;
  nextDueAt: string | null;
}

export interface HealthResponse {
  service: string;
  timestamp: string;
  database: "ok" | "error";
  queue: "configured" | "missing";
  botStatus: BotStatus;
}

export interface AdminService {
  createLoginQrcode(options?: { verifyPin?: boolean }): Promise<LoginQrcodeResponse>;
  getLoginStatus(sessionId: string): Promise<LoginStatusResponse>;
  verifyLoginCode(sessionId: string, verifyCode: string): Promise<LoginStatusResponse>;
  activateBot(): Promise<ActivateBotResponse>;
  getBotStatus(): Promise<BotStatusView>;
  cleanupExpiredLoginSessions?(olderThanHours?: number): Promise<number>;
}

export interface DeliveryService {
  enqueueDelivery(source: string, payload: IncomingMessagePayload): Promise<EnqueueDeliveryResult>;
  listDeliveries(query: DeliveryListQuery): Promise<DeliveryListResult>;
  getDelivery(deliveryId: string): Promise<DeliveryLog | null>;
  replayDelivery(deliveryId: string): Promise<ReplayDeliveryResult>;
  replayDeliveries(deliveryIds: string[]): Promise<ReplayDeliveriesResult>;
  deleteCompletedDeliveries(deliveryIds: string[]): Promise<DeleteDeliveriesResult>;
  replayFailedRetMinusTwo(query: { limit: number; source?: string }): Promise<ReplayFailedRetMinusTwoResult>;
  compensateStaleQueued(query: { limit: number; olderThanMinutes: number; source?: string }): Promise<CompensateStaleQueuedResult>;
  enqueueKeepaliveIfDue(config: KeepaliveConfig, now?: Date): Promise<ScheduledKeepaliveResult>;
  processQueuedDelivery(deliveryId: string, attempts: number): Promise<QueueProcessResult>;
  handleQueueProcessingError(deliveryId: string, attempts: number, error: unknown): Promise<QueueProcessResult>;
}

export interface HealthService {
  probe(): Promise<HealthResponse>;
}

export interface RuntimeConfig {
  adminToken: string;
  webhookSharedToken: string;
  keepalive: KeepaliveConfig;
}

export interface AppServices {
  admin: AdminService;
  delivery: DeliveryService;
  health: HealthService;
}

export interface AppContext {
  config: RuntimeConfig;
  services: AppServices;
}
