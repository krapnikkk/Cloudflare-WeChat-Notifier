import type { IncomingMessagePayload } from "../contracts";
import { AppError } from "./errors";

export const MAX_JSON_BODY_BYTES = 64 * 1024;
export const MAX_TEXT_LENGTH = 10_000;
export const MAX_KEY_LENGTH = 128;
export const MAX_META_JSON_BYTES = 16 * 1024;

const textEncoder = new TextEncoder();

export const parseJsonBody = async (request: Request): Promise<unknown> => {
  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
      throw new AppError(413, "payload_too_large", "请求体过大，最大支持 64KB。");
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch (error) {
    throw new AppError(400, "invalid_json", "请求体必须是合法 JSON。", {
      cause: error instanceof Error ? error.message : String(error)
    });
  }

  if (textEncoder.encode(rawText).byteLength > MAX_JSON_BODY_BYTES) {
    throw new AppError(413, "payload_too_large", "请求体过大，最大支持 64KB。");
  }

  try {
    return JSON.parse(rawText) as unknown;
  } catch (error) {
    throw new AppError(400, "invalid_json", "请求体必须是合法 JSON。", {
      cause: error instanceof Error ? error.message : String(error)
    });
  }
};

export const validateSource = (source: string): string => {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(source)) {
    throw new AppError(400, "invalid_source", "source 仅支持字母、数字、下划线和中划线，长度 1-64。");
  }

  return source;
};

export const validateIncomingMessage = (input: unknown): IncomingMessagePayload => {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new AppError(400, "invalid_payload", "请求体必须是对象。");
  }

  const payload = input as Record<string, unknown>;
  const text = typeof payload.text === "string" ? payload.text.trim() : "";
  const traceId = typeof payload.traceId === "string" && payload.traceId.trim() !== "" ? payload.traceId.trim() : undefined;
  const dedupeKey =
    typeof payload.dedupeKey === "string" && payload.dedupeKey.trim() !== "" ? payload.dedupeKey.trim() : undefined;
  const meta = payload.meta;

  if (!text) {
    throw new AppError(400, "missing_text", "text 不能为空。");
  }

  if (text.length > MAX_TEXT_LENGTH) {
    throw new AppError(400, "text_too_long", `text 长度不能超过 ${MAX_TEXT_LENGTH} 个字符。`);
  }

  if (traceId && traceId.length > MAX_KEY_LENGTH) {
    throw new AppError(400, "invalid_trace_id", `traceId 长度不能超过 ${MAX_KEY_LENGTH} 个字符。`);
  }

  if (dedupeKey && dedupeKey.length > MAX_KEY_LENGTH) {
    throw new AppError(400, "invalid_dedupe_key", `dedupeKey 长度不能超过 ${MAX_KEY_LENGTH} 个字符。`);
  }

  if (meta !== undefined) {
    if (typeof meta !== "object" || meta === null || Array.isArray(meta)) {
      throw new AppError(400, "invalid_meta", "meta 必须是对象。");
    }

    if (textEncoder.encode(JSON.stringify(meta)).byteLength > MAX_META_JSON_BYTES) {
      throw new AppError(400, "meta_too_large", "meta 序列化后不能超过 16KB。");
    }
  }

  return {
    text,
    traceId,
    dedupeKey,
    meta: meta as Record<string, unknown> | undefined
  };
};

export const validateVerifyCode = (input: unknown): string => {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new AppError(400, "invalid_verify_code", "请求体必须是包含 verifyCode 的对象。");
  }

  const rawCode = (input as Record<string, unknown>).verifyCode;
  if (typeof rawCode !== "string") {
    throw new AppError(400, "invalid_verify_code", "verifyCode 必须是非空字符串。");
  }

  const verifyCode = rawCode.trim();
  if (!/^[A-Za-z0-9-]{1,32}$/.test(verifyCode)) {
    throw new AppError(400, "invalid_verify_code", "verifyCode 必须是 1-32 位数字或字母。");
  }

  return verifyCode;
};
