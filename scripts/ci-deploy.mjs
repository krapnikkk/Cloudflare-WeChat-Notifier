import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCOUNT_ID_PATTERN = /^[0-9a-f]{32}$/i;
const PLACEHOLDER_UUID = "00000000-0000-0000-0000-000000000000";
const SAFE_RESOURCE_NAME = /^[a-z0-9][a-z0-9_-]{0,62}$/i;

export const redactSensitiveOutput = (text, secrets = []) => {
  let output = text;

  for (const secret of secrets) {
    if (typeof secret === "string" && secret.trim().length >= 4) {
      output = output.split(secret.trim()).join("***");
    }
  }

  output = output.replace(/https?:\/\/[a-z0-9.-]+\.workers\.dev\b/gi, "https://***.workers.dev");
  output = output.replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.workers\.dev\b/gi, "***.workers.dev");
  output = output.replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "***@***");
  return output;
};

export const buildDeployConfig = (templateToml, options) => {
  const databaseId = (options.databaseId ?? "").trim();
  if (!UUID_PATTERN.test(databaseId) || databaseId.toLowerCase() === PLACEHOLDER_UUID) {
    throw new Error("CLOUDFLARE_D1_DATABASE_ID must be a valid non-placeholder D1 database UUID.");
  }

  let rendered = templateToml;

  const databaseIdPattern = /^database_id\s*=\s*"[^"]*"/m;
  if (!databaseIdPattern.test(rendered)) {
    throw new Error("Could not find database_id field in wrangler.toml.");
  }
  rendered = rendered.replace(databaseIdPattern, `database_id = "${databaseId}"`);

  const workerName = (options.workerName ?? "").trim();
  if (workerName) {
    if (!SAFE_RESOURCE_NAME.test(workerName)) {
      throw new Error("CF_WORKER_NAME contains unsupported characters.");
    }
    rendered = rendered.replace(/^name\s*=\s*"[^"]*"/m, `name = "${workerName}"`);
  }

  const databaseName = (options.databaseName ?? "").trim();
  if (databaseName) {
    if (!SAFE_RESOURCE_NAME.test(databaseName)) {
      throw new Error("CF_D1_DATABASE_NAME contains unsupported characters.");
    }
    rendered = rendered.replace(/^database_name\s*=\s*"[^"]*"/m, `database_name = "${databaseName}"`);
  }

  const queueName = (options.queueName ?? "").trim();
  if (queueName) {
    if (!SAFE_RESOURCE_NAME.test(queueName)) {
      throw new Error("CF_QUEUE_NAME contains unsupported characters.");
    }
    rendered = rendered.replace(/^queue\s*=\s*"[^"]*"/gm, `queue = "${queueName}"`);
  }

  return rendered;
};

const runWrangler = (args, secrets, extraEnv = {}) => {
  const wranglerBin = resolve(process.cwd(), "node_modules/wrangler/bin/wrangler.js");
  if (!existsSync(wranglerBin)) {
    throw new Error("Local wrangler binary not found. Run npm ci first.");
  }

  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...extraEnv,
      CI: "true",
      WRANGLER_SEND_METRICS: "false"
    },
    encoding: "utf8"
  });

  if (result.stdout) {
    process.stdout.write(redactSensitiveOutput(result.stdout, secrets));
  }
  if (result.stderr) {
    process.stderr.write(redactSensitiveOutput(result.stderr, secrets));
  }

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

const main = () => {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const checkSecretsOnly = args.has("--check-secrets");

  const apiToken = (process.env.CLOUDFLARE_API_TOKEN ?? "").trim();
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID ?? "").trim();
  const databaseId = (process.env.CLOUDFLARE_D1_DATABASE_ID ?? "").trim();
  const workerName = (process.env.CF_WORKER_NAME ?? "").trim();
  const databaseName = (process.env.CF_D1_DATABASE_NAME ?? "").trim();
  const queueName = (process.env.CF_QUEUE_NAME ?? "").trim();

  const missing = [];
  if (!dryRun && !apiToken) missing.push("CLOUDFLARE_API_TOKEN");
  if (!dryRun && !accountId) missing.push("CLOUDFLARE_ACCOUNT_ID");
  if (!databaseId) missing.push("CLOUDFLARE_D1_DATABASE_ID");

  if (checkSecretsOnly) {
    if (missing.length > 0) {
      console.log(`Skipping deploy: missing required GitHub Secrets (${missing.join(", ")}).`);
      process.exit(0);
    }
    console.log("Deploy secrets detected.");
    process.exit(0);
  }

  if (missing.length > 0) {
    console.log(`Skipping deploy: missing required secrets (${missing.join(", ")}).`);
    process.exit(0);
  }

  if (!dryRun && !ACCOUNT_ID_PATTERN.test(accountId)) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID must be a valid 32-character hexadecimal account ID.");
  }

  const wranglerEnv = dryRun
    ? {}
    : {
        CLOUDFLARE_API_TOKEN: apiToken,
        CLOUDFLARE_ACCOUNT_ID: accountId
      };
  const secretsToMask = [apiToken, accountId, databaseId, workerName, databaseName, queueName];
  const sourcePath = resolve(process.cwd(), "wrangler.toml");
  const deployConfigPath = resolve(process.cwd(), "wrangler.deploy.toml");
  const templateToml = readFileSync(sourcePath, "utf8");
  const renderedConfig = buildDeployConfig(templateToml, {
    databaseId,
    workerName,
    databaseName,
    queueName
  });

  writeFileSync(deployConfigPath, renderedConfig, "utf8");

  try {
    if (dryRun) {
      console.log("Running wrangler deploy --dry-run with temporary deploy config...");
      runWrangler(["deploy", "--dry-run", "--config", "wrangler.deploy.toml"], secretsToMask, wranglerEnv);
      return;
    }

    console.log("Applying remote D1 migrations...");
    runWrangler(["d1", "migrations", "apply", "DB", "--remote", "--config", "wrangler.deploy.toml"], secretsToMask, wranglerEnv);

    const shortSha = (process.env.GITHUB_SHA ?? "").trim().slice(0, 7);
    const deployArgs = ["deploy", "--config", "wrangler.deploy.toml"];
    if (shortSha) {
      deployArgs.push("--message", `GitHub Actions ${shortSha}`);
    }

    console.log("Deploying Worker to Cloudflare...");
    runWrangler(deployArgs, secretsToMask, wranglerEnv);
  } finally {
    if (existsSync(deployConfigPath)) {
      rmSync(deployConfigPath, { force: true });
    }
  }
};

const isDirectExecution = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main();
}
