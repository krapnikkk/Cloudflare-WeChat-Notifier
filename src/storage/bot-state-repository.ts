import type { BotState, BotStatusView } from "../contracts";
import { decryptText, encryptText, importAesKey } from "../lib/crypto";
import { nowIso } from "../lib/time";

interface BotStateRow {
  bot_id: string;
  bot_token_ciphertext: string;
  ilink_user_id_ciphertext: string;
  base_url: string | null;
  context_token_ciphertext: string | null;
  get_updates_buf_ciphertext: string | null;
  status: BotState["status"];
  last_error: string | null;
  updated_at: string;
}

interface BotStatusRow {
  bot_id: string;
  base_url: string | null;
  status: BotState["status"];
  last_error: string | null;
  updated_at: string;
}

export class BotStateRepository {
  private keyPromise: Promise<CryptoKey> | null = null;

  public constructor(
    private readonly db: D1Database,
    private readonly encryptionSecret: string
  ) {}

  private getKey(): Promise<CryptoKey> {
    if (!this.keyPromise) {
      this.keyPromise = importAesKey(this.encryptionSecret);
    }
    return this.keyPromise;
  }

  public async getStatusView(): Promise<BotStatusView> {
    const row = await this.db
      .prepare(
        `
          SELECT
            bot_id,
            base_url,
            status,
            last_error,
            updated_at
          FROM bot_state
          WHERE singleton_key = 1
        `
      )
      .first<BotStatusRow>();

    if (!row) {
      return {
        status: "not_logged_in",
        botId: null,
        baseUrl: null,
        updatedAt: null,
        lastError: null
      };
    }

    return {
      status: row.status,
      botId: row.bot_id,
      baseUrl: row.base_url ?? null,
      updatedAt: row.updated_at,
      lastError: row.last_error
    };
  }

  public async getCurrent(): Promise<BotState | null> {
    const row = await this.db
      .prepare(
        `
          SELECT
            bot_id,
            bot_token_ciphertext,
            ilink_user_id_ciphertext,
            base_url,
            context_token_ciphertext,
            get_updates_buf_ciphertext,
            status,
            last_error,
            updated_at
          FROM bot_state
          WHERE singleton_key = 1
        `
      )
      .first<BotStateRow>();

    if (!row) {
      return null;
    }

    const key = await this.getKey();
    const [botToken, ilinkUserId, contextToken, getUpdatesBuf] = await Promise.all([
      decryptText(key, row.bot_token_ciphertext),
      decryptText(key, row.ilink_user_id_ciphertext),
      decryptText(key, row.context_token_ciphertext),
      decryptText(key, row.get_updates_buf_ciphertext)
    ]);

    return {
      botId: row.bot_id,
      botToken: botToken ?? "",
      ilinkUserId: ilinkUserId ?? "",
      baseUrl: row.base_url ?? null,
      contextToken,
      getUpdatesBuf,
      status: row.status,
      lastError: row.last_error,
      updatedAt: row.updated_at
    };
  }

  public async saveLoggedInBot(input: {
    botId: string;
    botToken: string;
    ilinkUserId: string;
    baseUrl?: string | null;
  }): Promise<void> {
    await this.upsert({
      botId: input.botId,
      botToken: input.botToken,
      ilinkUserId: input.ilinkUserId,
      baseUrl: input.baseUrl ?? null,
      contextToken: null,
      getUpdatesBuf: null,
      status: "logged_in",
      lastError: null,
      updatedAt: nowIso()
    });
  }

  public async updateActivation(input: {
    contextToken: string | null;
    getUpdatesBuf: string | null;
    status: Extract<BotState["status"], "needs_activation" | "ready">;
    lastError: string | null;
  }): Promise<void> {
    const key = await this.getKey();
    const [contextTokenCiphertext, getUpdatesBufCiphertext] = await Promise.all([
      encryptText(key, input.contextToken),
      encryptText(key, input.getUpdatesBuf)
    ]);

    await this.db
      .prepare(
        `
          UPDATE bot_state
          SET
            context_token_ciphertext = ?,
            get_updates_buf_ciphertext = ?,
            status = ?,
            last_error = ?,
            updated_at = ?
          WHERE singleton_key = 1
        `
      )
      .bind(contextTokenCiphertext, getUpdatesBufCiphertext, input.status, input.lastError, nowIso())
      .run();
  }

  public async updateStatus(
    status: Extract<BotState["status"], "needs_activation" | "needs_login" | "error" | "ready">,
    lastError: string | null
  ): Promise<void> {
    await this.db
      .prepare(
        `
          UPDATE bot_state
          SET status = ?, last_error = ?, updated_at = ?
          WHERE singleton_key = 1
        `
      )
      .bind(status, lastError, nowIso())
      .run();
  }

  public async setLastError(lastError: string | null): Promise<void> {
    await this.db
      .prepare(
        `
          UPDATE bot_state
          SET last_error = ?, updated_at = ?
          WHERE singleton_key = 1
        `
      )
      .bind(lastError, nowIso())
      .run();
  }

  private async upsert(state: BotState): Promise<void> {
    const key = await this.getKey();
    const [botTokenCiphertext, ilinkUserIdCiphertext, contextTokenCiphertext, getUpdatesBufCiphertext] =
      await Promise.all([
        encryptText(key, state.botToken),
        encryptText(key, state.ilinkUserId),
        encryptText(key, state.contextToken),
        encryptText(key, state.getUpdatesBuf)
      ]);

    await this.db
      .prepare(
        `
          INSERT INTO bot_state (
            singleton_key,
            bot_id,
            bot_token_ciphertext,
            ilink_user_id_ciphertext,
            base_url,
            context_token_ciphertext,
            get_updates_buf_ciphertext,
            status,
            last_error,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(singleton_key) DO UPDATE SET
            bot_id = excluded.bot_id,
            bot_token_ciphertext = excluded.bot_token_ciphertext,
            ilink_user_id_ciphertext = excluded.ilink_user_id_ciphertext,
            base_url = excluded.base_url,
            context_token_ciphertext = excluded.context_token_ciphertext,
            get_updates_buf_ciphertext = excluded.get_updates_buf_ciphertext,
            status = excluded.status,
            last_error = excluded.last_error,
            updated_at = excluded.updated_at
        `
      )
      .bind(
        1,
        state.botId,
        botTokenCiphertext,
        ilinkUserIdCiphertext,
        state.baseUrl ?? null,
        contextTokenCiphertext,
        getUpdatesBufCiphertext,
        state.status,
        state.lastError,
        state.updatedAt
      )
      .run();
  }
}

