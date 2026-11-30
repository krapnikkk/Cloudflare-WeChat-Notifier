import type { BotStatus, HealthResponse } from "../contracts";
import { nowIso } from "../lib/time";
import { BotStateRepository } from "../storage/bot-state-repository";

export class DefaultHealthService {
  public constructor(
    private readonly db: D1Database,
    private readonly queue: Queue,
    private readonly botRepository: BotStateRepository
  ) {}

  public async probe(): Promise<HealthResponse> {
    let database: HealthResponse["database"] = "ok";
    try {
      await this.db.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    } catch {
      database = "error";
    }

    let botStatus: BotStatus = database === "ok" ? "not_logged_in" : "error";
    if (database === "ok") {
      try {
        const view = await this.botRepository.getStatusView();
        botStatus = view.status;
      } catch {
        botStatus = "error";
      }
    }

    return {
      service: "ilink-cloudflare",
      timestamp: nowIso(),
      database,
      queue: this.queue ? "configured" : "missing",
      botStatus
    };
  }
}

