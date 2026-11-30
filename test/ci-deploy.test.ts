import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const scriptPath = resolve(process.cwd(), "scripts/ci-deploy.mjs");

const loadDeployHelpers = async (): Promise<{
  buildDeployConfig: (
    templateToml: string,
    options: {
      databaseId?: string;
      workerName?: string;
      databaseName?: string;
      queueName?: string;
    }
  ) => string;
  redactSensitiveOutput: (text: string, secrets?: string[]) => string;
}> => import("../scripts/ci-deploy.mjs" as string);

describe("ci-deploy script", () => {
  it("builds a temporary wrangler deploy config from wrangler.toml.example without mutating placeholders", async () => {
    const { buildDeployConfig } = await loadDeployHelpers();
    const template = readFileSync(resolve(process.cwd(), "wrangler.toml.example"), "utf8");

    const rendered = buildDeployConfig(template, {
      databaseId: "11111111-2222-3333-4444-555555555555",
      workerName: "custom-notifier",
      databaseName: "custom-db",
      queueName: "custom-queue"
    });

    expect(rendered).toContain('name = "custom-notifier"');
    expect(rendered).toContain('database_name = "custom-db"');
    expect(rendered).toContain('database_id = "11111111-2222-3333-4444-555555555555"');
    expect(rendered.match(/queue = "custom-queue"/g)).toHaveLength(2);
    expect(rendered).not.toContain("00000000-0000-0000-0000-000000000000");
  });

  it("rejects placeholder or malformed database IDs", async () => {
    const { buildDeployConfig } = await loadDeployHelpers();
    const template = readFileSync(resolve(process.cwd(), "wrangler.toml.example"), "utf8");

    expect(() =>
      buildDeployConfig(template, { databaseId: "00000000-0000-0000-0000-000000000000" })
    ).toThrow(/valid non-placeholder/i);
    expect(() => buildDeployConfig(template, { databaseId: "not-a-uuid" })).toThrow(/valid non-placeholder/i);
  });

  it("redacts workers.dev URLs, emails, and secrets from CI logs", async () => {
    const { redactSensitiveOutput } = await loadDeployHelpers();
    const raw = [
      "Author: alice.dev@example.com",
      "Account: 7291bc9164bb17c251890c1d443d6130",
      "env.DB (11111111-2222-3333-4444-555555555555)",
      "Deployed to https://ilink-cloudflare.alice123.workers.dev",
      "Host: ilink-cloudflare.alice123.workers.dev"
    ].join("\n");

    const sanitized = redactSensitiveOutput(raw, [
      "7291bc9164bb17c251890c1d443d6130",
      "11111111-2222-3333-4444-555555555555"
    ]);

    expect(sanitized).not.toContain("alice.dev@example.com");
    expect(sanitized).not.toContain("alice123");
    expect(sanitized).not.toContain("7291bc9164bb17c251890c1d443d6130");
    expect(sanitized).not.toContain("11111111-2222-3333-4444-555555555555");
    expect(sanitized).toContain("https://***.workers.dev");
    expect(sanitized).toContain("Host: ***.workers.dev");
    expect(sanitized).toContain("***@***");
  });

  it("exits cleanly and skips when deploy secrets are missing in forks", () => {
    const result = spawnSync(process.execPath, [scriptPath], {
      cwd: process.cwd(),
      env: {
        PATH: process.env.PATH
      },
      encoding: "utf8"
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Skipping deploy");
  });
});
