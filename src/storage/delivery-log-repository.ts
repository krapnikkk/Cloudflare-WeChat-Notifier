import type { DeliveryListQuery, DeliveryLog, DeliveryStatus } from "../contracts";
import { createDeliveryId } from "../lib/id";
import { nowIso } from "../lib/time";

interface DeliveryLogRow {
  delivery_id: string;
  source: string;
  trace_id: string | null;
  dedupe_key: string | null;
  idempotency_key: string | null;
  text: string;
  meta_json: string | null;
  status: DeliveryStatus;
  attempts: number;
  error: string | null;
  response_code: number | null;
  upstream_message_id: string | null;
  created_at: string;
  updated_at: string;
}

const parseMeta = (raw: string | null): Record<string, unknown> | null => {
  if (!raw) {
    return null;
  }

  return JSON.parse(raw) as Record<string, unknown>;
};

const isUniqueConstraintError = (error: unknown): boolean =>
  error instanceof Error && error.message.includes("UNIQUE constraint failed: delivery_log.idempotency_key");

const buildDeliveryListFilter = (input: Pick<DeliveryListQuery, "status" | "source">) => {
  const filters: string[] = [];
  const bindings: Array<string | number> = [];

  if (input.status) {
    filters.push("status = ?");
    bindings.push(input.status);
  }

  if (input.source) {
    filters.push("source = ?");
    bindings.push(input.source);
  }

  return {
    whereClause: filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "",
    bindings
  };
};

export class DeliveryLogRepository {
  public constructor(private readonly db: D1Database) {}

  public async createQueued(input: {
    source: string;
    traceId: string;
    dedupeKey: string | null;
    text: string;
    meta: Record<string, unknown> | null;
  }): Promise<{ delivery: DeliveryLog; duplicate: boolean }> {
    const deliveryId = createDeliveryId();
    const idempotencyKey = input.dedupeKey ? `${input.source}:${input.dedupeKey}` : null;
    const now = nowIso();

    try {
      await this.db
        .prepare(
          `
            INSERT INTO delivery_log (
              delivery_id,
              source,
              trace_id,
              dedupe_key,
              idempotency_key,
              text,
              meta_json,
              status,
              attempts,
              error,
              response_code,
              upstream_message_id,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', 0, NULL, NULL, NULL, ?, ?)
          `
        )
        .bind(
          deliveryId,
          input.source,
          input.traceId,
          input.dedupeKey,
          idempotencyKey,
          input.text,
          input.meta ? JSON.stringify(input.meta) : null,
          now,
          now
        )
        .run();
    } catch (error) {
      if (!idempotencyKey || !isUniqueConstraintError(error)) {
        throw error;
      }

      const existing = await this.getByIdempotencyKey(idempotencyKey);
      if (!existing) {
        throw error;
      }

      return {
        delivery: existing,
        duplicate: true
      };
    }

    const created = await this.getById(deliveryId);
    if (!created) {
      throw new Error("Failed to read queued delivery");
    }

    return {
      delivery: created,
      duplicate: false
    };
  }

  public async getById(deliveryId: string): Promise<DeliveryLog | null> {
    const row = await this.db
      .prepare(
        `
          SELECT
            delivery_id,
            source,
            trace_id,
            dedupe_key,
            idempotency_key,
            text,
            meta_json,
            status,
            attempts,
            error,
            response_code,
            upstream_message_id,
            created_at,
            updated_at
          FROM delivery_log
          WHERE delivery_id = ?
        `
      )
      .bind(deliveryId)
      .first<DeliveryLogRow>();

    return row ? this.toEntity(row) : null;
  }

  public async getByIds(deliveryIds: string[]): Promise<DeliveryLog[]> {
    if (deliveryIds.length === 0) {
      return [];
    }

    const placeholders = deliveryIds.map(() => "?").join(", ");
    const result = await this.db
      .prepare(
        `
          SELECT
            delivery_id,
            source,
            trace_id,
            dedupe_key,
            idempotency_key,
            text,
            meta_json,
            status,
            attempts,
            error,
            response_code,
            upstream_message_id,
            created_at,
            updated_at
          FROM delivery_log
          WHERE delivery_id IN (${placeholders})
        `
      )
      .bind(...deliveryIds)
      .all<DeliveryLogRow>();

    return result.results.map((row) => this.toEntity(row));
  }

  public async getLatestBySource(source: string): Promise<DeliveryLog | null> {
    const row = await this.db
      .prepare(
        `
          SELECT
            delivery_id,
            source,
            trace_id,
            dedupe_key,
            idempotency_key,
            text,
            meta_json,
            status,
            attempts,
            error,
            response_code,
            upstream_message_id,
            created_at,
            updated_at
          FROM delivery_log
          WHERE source = ?
          ORDER BY created_at DESC, delivery_id DESC
          LIMIT 1
        `
      )
      .bind(source)
      .first<DeliveryLogRow>();

    return row ? this.toEntity(row) : null;
  }

  public async list(input: DeliveryListQuery): Promise<DeliveryLog[]> {
    const { whereClause, bindings } = buildDeliveryListFilter(input);
    const statement = this.db
      .prepare(
        `
          SELECT
            delivery_id,
            source,
            trace_id,
            dedupe_key,
            idempotency_key,
            text,
            meta_json,
            status,
            attempts,
            error,
            response_code,
            upstream_message_id,
            created_at,
            updated_at
          FROM delivery_log
          ${whereClause}
          ORDER BY created_at DESC, delivery_id DESC
          LIMIT ? OFFSET ?
        `
      )
      .bind(...bindings, input.limit, (input.page - 1) * input.limit);

    const result = await statement.all<DeliveryLogRow>();
    return result.results.map((row) => this.toEntity(row));
  }

  public async count(input: Pick<DeliveryListQuery, "status" | "source">): Promise<number> {
    const { whereClause, bindings } = buildDeliveryListFilter(input);
    const row = await this.db
      .prepare(
        `
          SELECT COUNT(*) AS total
          FROM delivery_log
          ${whereClause}
        `
      )
      .bind(...bindings)
      .first<{ total: number }>();

    return Number(row?.total ?? 0);
  }

  public async deleteCompletedByIds(deliveryIds: string[]): Promise<number> {
    if (deliveryIds.length === 0) {
      return 0;
    }

    const placeholders = deliveryIds.map(() => "?").join(", ");
    const result = await this.db
      .prepare(
        `
          DELETE FROM delivery_log
          WHERE delivery_id IN (${placeholders})
            AND status IN ('delivered', 'failed')
        `
      )
      .bind(...deliveryIds)
      .run();

    return Number(result.meta.changes ?? 0);
  }

  public async listFailedRetMinusTwo(input: {
    limit: number;
    source?: string;
  }): Promise<DeliveryLog[]> {
    const filters = ["status = 'failed'", "error LIKE 'iLink ret=-2%'"];
    const bindings: Array<string | number> = [];

    if (input.source) {
      filters.push("source = ?");
      bindings.push(input.source);
    }

    const result = await this.db
      .prepare(
        `
          SELECT
            delivery_id,
            source,
            trace_id,
            dedupe_key,
            idempotency_key,
            text,
            meta_json,
            status,
            attempts,
            error,
            response_code,
            upstream_message_id,
            created_at,
            updated_at
          FROM delivery_log
          WHERE ${filters.join(" AND ")}
          ORDER BY created_at DESC, delivery_id DESC
          LIMIT ?
        `
      )
      .bind(...bindings, input.limit)
      .all<DeliveryLogRow>();

    return result.results.map((row) => this.toEntity(row));
  }

  public async listStaleQueuedAttemptsZero(input: {
    limit: number;
    beforeIso: string;
    source?: string;
  }): Promise<DeliveryLog[]> {
    const filters = ["status = 'queued'", "attempts = 0", "updated_at <= ?"];
    const bindings: Array<string | number> = [input.beforeIso];

    if (input.source) {
      filters.push("source = ?");
      bindings.push(input.source);
    }

    const result = await this.db
      .prepare(
        `
          SELECT
            delivery_id,
            source,
            trace_id,
            dedupe_key,
            idempotency_key,
            text,
            meta_json,
            status,
            attempts,
            error,
            response_code,
            upstream_message_id,
            created_at,
            updated_at
          FROM delivery_log
          WHERE ${filters.join(" AND ")}
          ORDER BY updated_at ASC, delivery_id ASC
          LIMIT ?
        `
      )
      .bind(...bindings, input.limit)
      .all<DeliveryLogRow>();

    return result.results.map((row) => this.toEntity(row));
  }

  public async markRetrying(deliveryId: string, attempts: number, error: string, responseCode: number | null): Promise<void> {
    await this.update(deliveryId, "retrying", attempts, error, responseCode);
  }

  public async markDelivered(
    deliveryId: string,
    attempts: number,
    responseCode: number | null,
    upstreamMessageId: string | null = null
  ): Promise<void> {
    await this.db
      .prepare(
        `
          UPDATE delivery_log
          SET status = 'delivered', attempts = ?, error = NULL, response_code = ?, upstream_message_id = ?, updated_at = ?
          WHERE delivery_id = ?
        `
      )
      .bind(attempts, responseCode, upstreamMessageId, nowIso(), deliveryId)
      .run();
  }

  public async markFailed(deliveryId: string, attempts: number, error: string, responseCode: number | null): Promise<void> {
    await this.update(deliveryId, "failed", attempts, error, responseCode);
  }

  public async markQueuedForReplay(deliveryId: string): Promise<void> {
    await this.db
      .prepare(
        `
          UPDATE delivery_log
          SET status = 'queued', attempts = 0, error = NULL, response_code = NULL, upstream_message_id = NULL, updated_at = ?
          WHERE delivery_id = ?
        `
      )
      .bind(nowIso(), deliveryId)
      .run();
  }

  public async markQueuedForReplayIfFailed(deliveryId: string): Promise<boolean> {
    const result = await this.db
      .prepare(
        `
          UPDATE delivery_log
          SET status = 'queued', attempts = 0, error = NULL, response_code = NULL, upstream_message_id = NULL, updated_at = ?
          WHERE delivery_id = ? AND status = 'failed'
        `
      )
      .bind(nowIso(), deliveryId)
      .run();

    return Number(result.meta.changes ?? 0) > 0;
  }

  public async markQueuedForCompensation(deliveryId: string, beforeIso: string): Promise<boolean> {
    const result = await this.db
      .prepare(
        `
          UPDATE delivery_log
          SET status = 'queued', attempts = 0, error = NULL, response_code = NULL, upstream_message_id = NULL, updated_at = ?
          WHERE delivery_id = ? AND status = 'queued' AND attempts = 0 AND updated_at <= ?
        `
      )
      .bind(nowIso(), deliveryId, beforeIso)
      .run();

    return Number(result.meta.changes ?? 0) > 0;
  }

  private async getByIdempotencyKey(idempotencyKey: string): Promise<DeliveryLog | null> {
    const row = await this.db
      .prepare(
        `
          SELECT
            delivery_id,
            source,
            trace_id,
            dedupe_key,
            idempotency_key,
            text,
            meta_json,
            status,
            attempts,
            error,
            response_code,
            upstream_message_id,
            created_at,
            updated_at
          FROM delivery_log
          WHERE idempotency_key = ?
        `
      )
      .bind(idempotencyKey)
      .first<DeliveryLogRow>();

    return row ? this.toEntity(row) : null;
  }

  private async update(
    deliveryId: string,
    status: DeliveryStatus,
    attempts: number,
    error: string | null,
    responseCode: number | null
  ): Promise<void> {
    await this.db
      .prepare(
        `
          UPDATE delivery_log
          SET status = ?, attempts = ?, error = ?, response_code = ?, updated_at = ?
          WHERE delivery_id = ?
        `
      )
      .bind(status, attempts, error, responseCode, nowIso(), deliveryId)
      .run();
  }

  private toEntity(row: DeliveryLogRow): DeliveryLog {
    return {
      deliveryId: row.delivery_id,
      source: row.source,
      traceId: row.trace_id,
      dedupeKey: row.dedupe_key,
      idempotencyKey: row.idempotency_key,
      text: row.text,
      meta: parseMeta(row.meta_json),
      status: row.status,
      attempts: row.attempts,
      error: row.error,
      responseCode: row.response_code,
      upstreamMessageId: row.upstream_message_id ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}
