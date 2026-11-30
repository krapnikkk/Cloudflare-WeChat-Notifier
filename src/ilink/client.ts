import type { BotState } from "../contracts";
import { IlinkApiError, toErrorMessage } from "../lib/errors";
import { createIlinkClientId, createWechatUin, encodeBytesToBase64 } from "../lib/id";

export const DEFAULT_ILINK_BASE_URL = "https://ilinkai.weixin.qq.com";
export const DEFAULT_ILINK_APP_ID = "bot";
export const DEFAULT_ILINK_CHANNEL_VERSION = "2.4.10";
export const DEFAULT_ILINK_BOT_AGENT = "OpenClaw";
export const DEFAULT_ILINK_BOT_TYPE = "3";
export const STALE_TOKEN_ERRCODE = -14;

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_LONG_POLL_TIMEOUT_MS = 35_000;
const DEFAULT_QR_POLL_TIMEOUT_MS = 35_000;
const DEFAULT_CONFIG_TIMEOUT_MS = 10_000;
const BOT_AGENT_MAX_BYTES = 256;
const LOSSLESS_ID_FIELDS = new Set(["message_id", "msg_id", "svr_id"]);
const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const textEncoder = new TextEncoder();

export interface IlinkClientOptions {
  baseUrl?: string;
  appId?: string;
  channelVersion?: string;
  botAgent?: string;
  routeTag?: string;
  fetchImpl?: typeof fetch;
  requestTimeoutMs?: number;
  longPollTimeoutMs?: number;
  qrPollTimeoutMs?: number;
  configTimeoutMs?: number;
}

interface IlinkApiBaseResponse {
  ret?: number;
  errcode?: number;
  errmsg?: string;
  err_msg?: string;
  error?: string;
}

interface GetBotQrcodeResponse extends IlinkApiBaseResponse {
  qrcode?: string;
  qrcode_img_content?: string;
}

interface GetQrcodeStatusResponse extends IlinkApiBaseResponse {
  status?: string;
  bot_token?: string;
  ilink_bot_id?: string;
  ilink_user_id?: string;
  baseurl?: string;
  redirect_host?: string;
}

export interface MessageItem {
  type: number;
  text_item?: {
    text?: string;
  };
}

export interface UpdateMessage {
  message_id?: string;
  from_user_id?: string;
  context_token?: string;
  item_list?: MessageItem[];
}

interface GetUpdatesResponse extends IlinkApiBaseResponse {
  get_updates_buf?: string;
  longpolling_timeout_ms?: number;
  msgs?: UpdateMessage[];
}

interface SendMessageResponse extends IlinkApiBaseResponse {
  message_id?: string;
}
interface SendTypingResponse extends IlinkApiBaseResponse {}
interface GetConfigResponse extends IlinkApiBaseResponse {
  typing_ticket?: string;
}
interface NotifyLifecycleResponse extends IlinkApiBaseResponse {}

export type IlinkQrcodePollStatus =
  | "wait"
  | "scanned"
  | "scaned_but_redirect"
  | "need_verifycode"
  | "verify_code_blocked"
  | "binded_redirect"
  | "confirmed"
  | "expired";

export interface IlinkQrcodeStatusResult {
  status: IlinkQrcodePollStatus;
  rawStatus: string;
  botToken: string | null;
  botId: string | null;
  ilinkUserId: string | null;
  baseUrl: string | null;
  redirectHost: string | null;
}

export interface IlinkSendMessageResult {
  messageId: string | null;
}

export interface IlinkGetUpdatesResult {
  getUpdatesBuf: string | null;
  longPollingTimeoutMs: number | null;
  messages: UpdateMessage[];
}

/**
 * Encode semver as uint32 `0x00MMNNPP` decimal string for `iLink-App-ClientVersion`.
 * Example: `"2.4.10"` -> `0x0002040A` -> `"132106"`.
 */
export const encodeIlinkClientVersion = (version: string): string => {
  const parts = version.split(".").map((part) => Number.parseInt(part, 10));
  const major = Number.isFinite(parts[0]) ? parts[0] : 0;
  const minor = Number.isFinite(parts[1]) ? parts[1] : 0;
  const patch = Number.isFinite(parts[2]) ? parts[2] : 0;
  return String(((major & 0xff) << 16) | ((minor & 0xff) << 8) | (patch & 0xff));
};

/**
 * Sanitize an optional UA-style `bot_agent` string according to the official iLink grammar.
 */
export const sanitizeBotAgent = (raw: string | undefined): string => {
  if (!raw || typeof raw !== "string") {
    return DEFAULT_ILINK_BOT_AGENT;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return DEFAULT_ILINK_BOT_AGENT;
  }

  const productRe = /^[A-Za-z0-9_.\-]{1,32}\/[A-Za-z0-9_.+\-]{1,32}$/;
  const commentCharRe = /^[\x20-\x27\x2A-\x7E]{1,64}$/;
  const rawTokens = trimmed.split(/\s+/);
  const tokens: string[] = [];

  for (let i = 0; i < rawTokens.length; i += 1) {
    const token = rawTokens[i];
    if (token.startsWith("(") && !token.endsWith(")")) {
      let acc = token;
      while (i + 1 < rawTokens.length && !acc.endsWith(")")) {
        i += 1;
        acc += ` ${rawTokens[i]}`;
      }
      tokens.push(acc);
    } else {
      tokens.push(token);
    }
  }

  const accepted: string[] = [];
  let pendingProduct: string | null = null;
  for (const token of tokens) {
    if (token.startsWith("(") && token.endsWith(")")) {
      const inner = token.slice(1, -1);
      if (pendingProduct && commentCharRe.test(inner)) {
        accepted.push(`${pendingProduct} (${inner})`);
        pendingProduct = null;
      } else if (pendingProduct) {
        accepted.push(pendingProduct);
        pendingProduct = null;
      }
      continue;
    }

    if (pendingProduct) {
      accepted.push(pendingProduct);
      pendingProduct = null;
    }

    if (productRe.test(token)) {
      pendingProduct = token;
    }
  }

  if (pendingProduct) {
    accepted.push(pendingProduct);
  }

  if (accepted.length === 0) {
    return DEFAULT_ILINK_BOT_AGENT;
  }

  const joined = accepted.join(" ");
  if (textEncoder.encode(joined).byteLength <= BOT_AGENT_MAX_BYTES) {
    return joined;
  }

  const truncated: string[] = [];
  let byteLength = 0;
  for (const token of accepted) {
    const addBytes = (truncated.length === 0 ? 0 : 1) + textEncoder.encode(token).byteLength;
    if (byteLength + addBytes > BOT_AGENT_MAX_BYTES) {
      break;
    }
    truncated.push(token);
    byteLength += addBytes;
  }

  return truncated.length > 0 ? truncated.join(" ") : DEFAULT_ILINK_BOT_AGENT;
};

/**
 * Encode `bot_spam_business_data` JSON as standard base64 UTF-8.
 * Example: `{ verify_pin: 1 }` -> `"eyJ2ZXJpZnlfcGluIjoxfQ=="`.
 */
export const encodeBotSpamBusinessData = (data: { verify_pin: 0 | 1 }): string =>
  encodeBytesToBase64(textEncoder.encode(JSON.stringify(data)));

const isAllowedWeixinHost = (hostname: string, referenceBaseUrl: string): boolean => {
  const normalized = hostname.toLowerCase();
  if (normalized === "weixin.qq.com" || normalized.endsWith(".weixin.qq.com") || normalized.endsWith(".qq.com")) {
    return true;
  }

  try {
    const referenceHost = new URL(referenceBaseUrl).hostname.toLowerCase();
    if (normalized === referenceHost) {
      return true;
    }

    const refParts = referenceHost.split(".");
    if (refParts.length >= 2) {
      const parentDomain = refParts.slice(-2).join(".");
      if (normalized.endsWith(`.${parentDomain}`)) {
        return true;
      }
    }
  } catch {
    return false;
  }

  return false;
};

export const resolveSafeRedirectBaseUrl = (
  redirectHost: string | undefined | null,
  referenceBaseUrl: string
): string | null => {
  if (!redirectHost || typeof redirectHost !== "string") {
    return null;
  }

  const host = redirectHost.trim().toLowerCase();
  if (!host || !HOSTNAME_RE.test(host) || IPV4_RE.test(host)) {
    return null;
  }

  if (!isAllowedWeixinHost(host, referenceBaseUrl)) {
    return null;
  }

  return `https://${host}`;
};

export const resolveSafeUpstreamBaseUrl = (
  rawUrl: string | undefined | null,
  fallbackBaseUrl: string
): string | null => {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const fallbackAllowsHttp = fallbackBaseUrl.startsWith("http://");
  if (parsed.protocol !== "https:" && !(fallbackAllowsHttp && parsed.protocol === "http:")) {
    return null;
  }

  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || (!fallbackAllowsHttp && (!HOSTNAME_RE.test(host) || IPV4_RE.test(host)))) {
    return null;
  }

  if (!isAllowedWeixinHost(host, fallbackBaseUrl)) {
    return null;
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${normalizedPath}`;
};

/**
 * Quote uint64 identifiers (`message_id`, `msg_id`, `svr_id`) before `JSON.parse`
 * to prevent precision loss, and reject blank HTTP 200 bodies.
 */
export const parseIlinkJson = <T>(rawText: string, upstreamUrl: string, httpStatus = 200): T => {
  if (!rawText.trim()) {
    throw new IlinkApiError("iLink API returned an empty response body.", {
      category: "unknown",
      httpStatus,
      upstreamUrl
    });
  }

  let output = "";
  let index = 0;

  while (index < rawText.length) {
    if (rawText[index] !== '"') {
      output += rawText[index++];
      continue;
    }

    const stringStart = index;
    index += 1;
    let escaped = false;
    while (index < rawText.length) {
      const char = rawText[index++];
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        break;
      }
    }

    const stringToken = rawText.slice(stringStart, index);
    output += stringToken;

    let cursor = index;
    while (/\s/.test(rawText[cursor] ?? "")) {
      cursor += 1;
    }
    if (rawText[cursor] !== ":") {
      continue;
    }

    let key: unknown;
    try {
      key = JSON.parse(stringToken);
    } catch {
      continue;
    }

    if (typeof key !== "string" || !LOSSLESS_ID_FIELDS.has(key)) {
      continue;
    }

    output += rawText.slice(index, cursor + 1);
    cursor += 1;
    while (/\s/.test(rawText[cursor] ?? "")) {
      output += rawText[cursor++];
    }

    const numberStart = cursor;
    if (rawText[cursor] === "-") {
      cursor += 1;
    }
    while (/\d/.test(rawText[cursor] ?? "")) {
      cursor += 1;
    }

    if (cursor > numberStart && !(cursor === numberStart + 1 && rawText[numberStart] === "-")) {
      output += `"${rawText.slice(numberStart, cursor)}"`;
      index = cursor;
    } else {
      index = numberStart;
    }
  }

  try {
    return JSON.parse(output) as T;
  } catch (error) {
    throw new IlinkApiError("iLink API returned invalid JSON.", {
      category: "unknown",
      httpStatus,
      upstreamUrl,
      cause: error
    });
  }
};

const readErrorMessage = (responseBody: Record<string, unknown>): string => {
  const values = [responseBody.error, responseBody.errmsg, responseBody.err_msg]
    .filter((value): value is string => typeof value === "string" && value.trim() !== "")
    .map((value) => value.trim());

  return values[0] ?? "iLink API request failed";
};

const classifyErrorCategory = (
  httpStatus: number | undefined,
  message: string,
  ret?: number,
  errcode?: number
): "unauthorized" | "context" | "retryable" | "unknown" => {
  const normalized = message.toLowerCase();

  if (httpStatus === 401 || httpStatus === 403) {
    return "unauthorized";
  }

  if (ret === STALE_TOKEN_ERRCODE || errcode === STALE_TOKEN_ERRCODE) {
    return "unauthorized";
  }

  if (normalized.includes("context")) {
    return "context";
  }

  if (normalized.includes("unauthorized") || normalized.includes("token")) {
    return "unauthorized";
  }

  if (
    httpStatus === 408 ||
    httpStatus === 429 ||
    (httpStatus !== undefined && httpStatus >= 500) ||
    normalized.includes("timeout") ||
    normalized.includes("timed out")
  ) {
    return "retryable";
  }

  return "unknown";
};

const isAbortOrTimeoutError = (error: unknown): boolean => {
  const candidate = error instanceof IlinkApiError && error.cause ? error.cause : error;
  if (candidate instanceof Error) {
    return candidate.name === "AbortError" || candidate.name === "TimeoutError";
  }

  if (typeof candidate === "object" && candidate !== null && "name" in candidate) {
    const name = String((candidate as { name?: unknown }).name);
    return name === "AbortError" || name === "TimeoutError";
  }

  return false;
};

const mapQrcodeStatus = (rawStatus: string): IlinkQrcodePollStatus | null => {
  if (rawStatus === "wait") {
    return "wait";
  }
  if (rawStatus === "scaned" || rawStatus === "scanned") {
    return "scanned";
  }
  if (rawStatus === "scaned_but_redirect") {
    return "scaned_but_redirect";
  }
  if (rawStatus.includes("need_verifycode")) {
    return "need_verifycode";
  }
  if (rawStatus === "verify_code_blocked") {
    return "verify_code_blocked";
  }
  if (rawStatus === "binded_redirect") {
    return "binded_redirect";
  }
  if (rawStatus === "confirmed") {
    return "confirmed";
  }
  if (rawStatus === "expired") {
    return "expired";
  }
  return null;
};

export class IlinkClient {
  private readonly baseUrl: string;
  private readonly appId: string;
  private readonly channelVersion: string;
  private readonly clientVersion: string;
  private readonly botAgent: string;
  private readonly routeTag?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly requestTimeoutMs: number;
  private readonly longPollTimeoutMs: number;
  private readonly qrPollTimeoutMs: number;
  private readonly configTimeoutMs: number;

  public constructor(options: IlinkClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_ILINK_BASE_URL).replace(/\/+$/, "");
    this.appId = options.appId?.trim() || DEFAULT_ILINK_APP_ID;
    this.channelVersion = options.channelVersion?.trim() || DEFAULT_ILINK_CHANNEL_VERSION;
    this.clientVersion = encodeIlinkClientVersion(this.channelVersion);
    this.botAgent = sanitizeBotAgent(options.botAgent);
    this.routeTag = options.routeTag?.trim() || undefined;
    // Cloudflare Workers 的原生 fetch 依赖正确的调用上下文。
    // 这里用箭头函数包一层，避免作为对象属性调用时触发 Illegal invocation。
    this.fetchImpl =
      options.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.longPollTimeoutMs = options.longPollTimeoutMs ?? DEFAULT_LONG_POLL_TIMEOUT_MS;
    this.qrPollTimeoutMs = options.qrPollTimeoutMs ?? DEFAULT_QR_POLL_TIMEOUT_MS;
    this.configTimeoutMs = options.configTimeoutMs ?? DEFAULT_CONFIG_TIMEOUT_MS;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public async getBotQrcode(options: {
    localTokenList?: string[];
    verifyPin?: boolean;
    botType?: string;
  } = {}): Promise<{ qrcode: string; qrcodeImgContent: string }> {
    const botType = options.botType?.trim() || DEFAULT_ILINK_BOT_TYPE;
    const path = `/ilink/bot/get_bot_qrcode?bot_type=${encodeURIComponent(botType)}`;
    const upstreamUrl = `${this.baseUrl}${path}`;
    const localTokenList = (options.localTokenList ?? [])
      .map((token) => token.trim())
      .filter((token) => token !== "")
      .slice(0, 10);

    const body: Record<string, unknown> = {
      local_token_list: localTokenList
    };
    if (options.verifyPin) {
      body.bot_spam_business_data = encodeBotSpamBusinessData({ verify_pin: 1 });
    }

    const response = await this.request<GetBotQrcodeResponse>("POST", path, {
      body
    });

    this.assertIlinkBody(response, 200, upstreamUrl);

    if (
      typeof response.qrcode !== "string" ||
      response.qrcode.trim() === "" ||
      typeof response.qrcode_img_content !== "string" ||
      response.qrcode_img_content.trim() === ""
    ) {
      throw new IlinkApiError("iLink 返回了不完整的二维码数据。", {
        category: "unknown",
        httpStatus: 200,
        upstreamUrl
      });
    }

    return {
      qrcode: response.qrcode,
      qrcodeImgContent: response.qrcode_img_content
    };
  }

  public async getQrcodeStatus(
    qrcode: string,
    options: {
      baseUrl?: string | null;
      verifyCode?: string;
      timeoutMs?: number;
    } = {}
  ): Promise<IlinkQrcodeStatusResult> {
    const effectiveBaseUrl = resolveSafeUpstreamBaseUrl(options.baseUrl, this.baseUrl) ?? this.baseUrl;
    const encodedQrcode = encodeURIComponent(qrcode);
    const trimmedVerifyCode = options.verifyCode?.trim();
    const path = trimmedVerifyCode
      ? `/ilink/bot/get_qrcode_status?qrcode=${encodedQrcode}&verify_code=${encodeURIComponent(trimmedVerifyCode)}`
      : `/ilink/bot/get_qrcode_status?qrcode=${encodedQrcode}`;
    const upstreamUrl = `${effectiveBaseUrl}${path}`;

    let response: GetQrcodeStatusResponse;
    try {
      response = await this.request<GetQrcodeStatusResponse>("GET", path, {
        baseUrl: effectiveBaseUrl,
        timeoutMs: options.timeoutMs ?? this.qrPollTimeoutMs,
        suppressTimeoutLog: true
      });
    } catch (error) {
      if (isAbortOrTimeoutError(error) || (error instanceof IlinkApiError && error.httpStatus === 524)) {
        return {
          status: "wait",
          rawStatus: "wait",
          botToken: null,
          botId: null,
          ilinkUserId: null,
          baseUrl: null,
          redirectHost: null
        };
      }
      throw error;
    }

    this.assertIlinkBody(response, 200, upstreamUrl);

    const rawStatus = typeof response.status === "string" ? response.status.trim() : "";
    const mappedStatus = mapQrcodeStatus(rawStatus);
    if (!mappedStatus) {
      throw new IlinkApiError(`iLink 返回了未知的扫码状态: ${rawStatus || "(empty)"}`, {
        category: "unknown",
        httpStatus: 200,
        upstreamUrl
      });
    }

    return {
      status: mappedStatus,
      rawStatus,
      botToken: response.bot_token ?? null,
      botId: response.ilink_bot_id ?? null,
      ilinkUserId: response.ilink_user_id ?? null,
      baseUrl: resolveSafeUpstreamBaseUrl(response.baseurl, effectiveBaseUrl),
      redirectHost: typeof response.redirect_host === "string" && response.redirect_host.trim() !== ""
        ? response.redirect_host.trim()
        : null
    };
  }

  public async getUpdates(
    bot: BotState,
    options: { timeoutMs?: number } = {}
  ): Promise<IlinkGetUpdatesResult> {
    const effectiveBaseUrl = this.resolveBotBaseUrl(bot);
    const path = "/ilink/bot/getupdates";
    const upstreamUrl = `${effectiveBaseUrl}${path}`;

    let response: GetUpdatesResponse;
    try {
      response = await this.request<GetUpdatesResponse>("POST", path, {
        baseUrl: effectiveBaseUrl,
        token: bot.botToken,
        timeoutMs: options.timeoutMs ?? this.longPollTimeoutMs,
        suppressTimeoutLog: true,
        body: {
          get_updates_buf: bot.getUpdatesBuf ?? "",
          base_info: this.buildBaseInfo()
        }
      });
    } catch (error) {
      if (isAbortOrTimeoutError(error)) {
        return {
          getUpdatesBuf: bot.getUpdatesBuf ?? null,
          longPollingTimeoutMs: null,
          messages: []
        };
      }
      throw error;
    }

    this.assertIlinkBody(response, 200, upstreamUrl);

    return {
      getUpdatesBuf: response.get_updates_buf ?? null,
      longPollingTimeoutMs:
        typeof response.longpolling_timeout_ms === "number" && response.longpolling_timeout_ms > 0
          ? response.longpolling_timeout_ms
          : null,
      messages: response.msgs ?? []
    };
  }

  public async sendMessage(bot: BotState, text: string): Promise<IlinkSendMessageResult> {
    const effectiveBaseUrl = this.resolveBotBaseUrl(bot);
    const path = "/ilink/bot/sendmessage";
    const upstreamUrl = `${effectiveBaseUrl}${path}`;

    const response = await this.request<SendMessageResponse>("POST", path, {
      baseUrl: effectiveBaseUrl,
      token: bot.botToken,
      body: {
        msg: {
          from_user_id: "",
          to_user_id: bot.ilinkUserId,
          client_id: createIlinkClientId(),
          message_type: 2,
          message_state: 2,
          context_token: bot.contextToken,
          item_list: [
            {
              type: 1,
              text_item: {
                text
              }
            }
          ]
        },
        base_info: this.buildBaseInfo()
      }
    });

    this.assertIlinkBody(response, 200, upstreamUrl);

    return {
      messageId:
        typeof response.message_id === "string" && response.message_id.trim() !== ""
          ? response.message_id.trim()
          : null
    };
  }

  public async sendTyping(bot: BotState, status: 1 | 2): Promise<void> {
    const effectiveBaseUrl = this.resolveBotBaseUrl(bot);
    const configPath = "/ilink/bot/getconfig";
    const config = await this.request<GetConfigResponse>("POST", configPath, {
      baseUrl: effectiveBaseUrl,
      token: bot.botToken,
      timeoutMs: this.configTimeoutMs,
      body: {
        ilink_user_id: bot.ilinkUserId,
        context_token: bot.contextToken,
        base_info: this.buildBaseInfo()
      }
    });

    this.assertIlinkBody(config, 200, `${effectiveBaseUrl}${configPath}`);

    const typingPath = "/ilink/bot/sendtyping";
    const response = await this.request<SendTypingResponse>("POST", typingPath, {
      baseUrl: effectiveBaseUrl,
      token: bot.botToken,
      timeoutMs: this.configTimeoutMs,
      allowEmptyResponse: true,
      body: {
        ilink_user_id: bot.ilinkUserId,
        typing_ticket: config.typing_ticket,
        status,
        base_info: this.buildBaseInfo()
      }
    });

    this.assertIlinkBody(response, 200, `${effectiveBaseUrl}${typingPath}`);
  }

  public async notifyStart(bot: BotState): Promise<void> {
    const effectiveBaseUrl = this.resolveBotBaseUrl(bot);
    const path = "/ilink/bot/msg/notifystart";
    const response = await this.request<NotifyLifecycleResponse>("POST", path, {
      baseUrl: effectiveBaseUrl,
      token: bot.botToken,
      timeoutMs: this.configTimeoutMs,
      allowEmptyResponse: true,
      body: {
        base_info: this.buildBaseInfo()
      }
    });

    this.assertIlinkBody(response, 200, `${effectiveBaseUrl}${path}`);
  }

  public async notifyStop(bot: BotState): Promise<void> {
    const effectiveBaseUrl = this.resolveBotBaseUrl(bot);
    const path = "/ilink/bot/msg/notifystop";
    const response = await this.request<NotifyLifecycleResponse>("POST", path, {
      baseUrl: effectiveBaseUrl,
      token: bot.botToken,
      timeoutMs: this.configTimeoutMs,
      allowEmptyResponse: true,
      body: {
        base_info: this.buildBaseInfo()
      }
    });

    this.assertIlinkBody(response, 200, `${effectiveBaseUrl}${path}`);
  }

  private resolveBotBaseUrl(bot: BotState): string {
    return resolveSafeUpstreamBaseUrl(bot.baseUrl, this.baseUrl) ?? this.baseUrl;
  }

  private buildBaseInfo(): { channel_version: string; bot_agent: string } {
    return {
      channel_version: this.channelVersion,
      bot_agent: this.botAgent
    };
  }

  private buildCommonHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "iLink-App-Id": this.appId,
      "iLink-App-ClientVersion": this.clientVersion
    };

    if (this.routeTag) {
      headers.SKRouteTag = this.routeTag;
    }

    return headers;
  }

  private async request<T extends object>(
    method: "GET" | "POST",
    path: string,
    options: {
      baseUrl?: string;
      token?: string;
      body?: Record<string, unknown>;
      extraHeaders?: Record<string, string>;
      timeoutMs?: number;
      allowEmptyResponse?: boolean;
      suppressTimeoutLog?: boolean;
    } = {}
  ): Promise<T> {
    const baseUrl = (options.baseUrl ?? this.baseUrl).replace(/\/+$/, "");
    const upstreamUrl = `${baseUrl}${path}`;
    const timeoutMs = options.timeoutMs ?? this.requestTimeoutMs;
    const headers = new Headers(this.buildCommonHeaders());

    if (options.extraHeaders) {
      for (const [key, value] of Object.entries(options.extraHeaders)) {
        headers.set(key, value);
      }
    }

    let body: string | undefined;
    if (method === "POST") {
      headers.set("Content-Type", "application/json");
      headers.set("AuthorizationType", "ilink_bot_token");
      headers.set("X-WECHAT-UIN", createWechatUin());

      if (options.token?.trim()) {
        headers.set("Authorization", `Bearer ${options.token.trim()}`);
      }

      if (options.body) {
        body = JSON.stringify(options.body);
      }
    } else if (options.token?.trim()) {
      headers.set("AuthorizationType", "ilink_bot_token");
      headers.set("Authorization", `Bearer ${options.token.trim()}`);
    }

    const signal =
      timeoutMs > 0 && typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(timeoutMs)
        : undefined;

    let response: Response;
    try {
      response = await this.fetchImpl(upstreamUrl, {
        method,
        headers,
        body,
        signal
      });
    } catch (error) {
      if (!(options.suppressTimeoutLog && isAbortOrTimeoutError(error))) {
        console.error("[iLink] network failure", {
          component: "ilink-client",
          event: "network_failure",
          upstreamUrl,
          method,
          timeoutMs,
          error:
            error instanceof Error
              ? {
                  name: error.name,
                  message: error.message,
                  cause: error.cause
                }
              : error
        });
      }

      throw new IlinkApiError(`iLink API network failure: ${toErrorMessage(error)}`, {
        category: "retryable",
        upstreamUrl,
        cause: error
      });
    }

    const text = await response.text();
    if (!response.ok) {
      const parsedError = text ? this.safeParseJson(text) : {};
      const message = readErrorMessage(parsedError);
      throw new IlinkApiError(message, {
        category: classifyErrorCategory(response.status, message),
        httpStatus: response.status,
        upstreamUrl
      });
    }

    if (!text.trim()) {
      if (options.allowEmptyResponse) {
        return {} as T;
      }

      throw new IlinkApiError("iLink API returned an empty response body.", {
        category: "unknown",
        httpStatus: response.status,
        upstreamUrl
      });
    }

    return parseIlinkJson<T>(text, upstreamUrl, response.status);
  }

  private assertIlinkBody(response: IlinkApiBaseResponse, httpStatus: number, upstreamUrl: string): void {
    const ret = response.ret ?? 0;
    const errcode = response.errcode ?? 0;
    if (ret === 0 && errcode === 0) {
      return;
    }

    const rawMessage = [response.errmsg, response.err_msg, response.error]
      .filter((value): value is string => typeof value === "string" && value.trim() !== "")
      .map((value) => value.trim())[0];

    let message: string;
    if (rawMessage) {
      message = ret === -2 && !rawMessage.startsWith("iLink ret=-2") ? `iLink ret=-2: ${rawMessage}` : rawMessage;
    } else if (ret === STALE_TOKEN_ERRCODE || errcode === STALE_TOKEN_ERRCODE) {
      message = `iLink ret=${ret} errcode=${errcode} (bot token expired)`;
    } else {
      message = `iLink ret=${ret} errcode=${errcode}`;
    }

    throw new IlinkApiError(message, {
      category: classifyErrorCategory(httpStatus, message, ret, errcode),
      httpStatus,
      ret,
      errcode,
      upstreamUrl
    });
  }

  private safeParseJson(input: string): Record<string, unknown> {
    try {
      return JSON.parse(input) as Record<string, unknown>;
    } catch {
      return {
        error: input
      };
    }
  }
}
