import { spawnSync } from "node:child_process";
import { Client } from "pg";

const DEFAULT_LOCAL_DATABASE_URL =
  process.env.LOCAL_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@127.0.0.1:5432/blipout_local";

function runCommand(command, args) {
  return spawnSync(command, args, {
    stdio: "pipe",
    encoding: "utf8",
  });
}

export function getLocalDatabaseUrl() {
  return DEFAULT_LOCAL_DATABASE_URL;
}

export function isConnectionError(error) {
  return [
    "ECONNREFUSED",
    "ENOTFOUND",
    "ETIMEDOUT",
    "EAI_AGAIN",
  ].includes(error?.code);
}

export function getDockerStatus() {
  const dockerCheck = runCommand("docker", ["info"]);

  if (dockerCheck.error?.code === "ENOENT") {
    return {
      ok: false,
      reason: "missing",
      detail: "Docker CLI is not installed or not on PATH.",
    };
  }

  if (dockerCheck.status !== 0) {
    const detail =
      dockerCheck.stderr?.trim() ||
      dockerCheck.stdout?.trim() ||
      "Docker daemon is not available.";

    if (detail.includes("Cannot connect to the Docker daemon")) {
      return {
        ok: false,
        reason: "daemon",
        detail,
      };
    }

    return {
      ok: false,
      reason: "unknown",
      detail,
    };
  }

  return {
    ok: true,
    reason: "running",
    detail: "Docker daemon is reachable.",
  };
}

export function startDockerPostgres() {
  return runCommand("docker", ["compose", "up", "-d", "postgres"]);
}

export function stopDockerPostgres() {
  return runCommand("docker", ["compose", "stop", "postgres"]);
}

export function resetDockerPostgres() {
  return runCommand("docker", ["compose", "down", "-v"]);
}

export async function waitForLocalPostgres({
  connectionString = DEFAULT_LOCAL_DATABASE_URL,
  timeoutMs = 30000,
  intervalMs = 1000,
} = {}) {
  const startedAt = Date.now();
  let lastError = null;

  while (Date.now() - startedAt < timeoutMs) {
    const client = new Client({
      connectionString,
      ssl: false,
      connectionTimeoutMillis: 3000,
    });

    try {
      await client.connect();
      await client.query("select 1");
      await client.end();
      return true;
    } catch (error) {
      lastError = error;
      try {
        await client.end();
      } catch {
        // ignore cleanup failure during polling
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  }

  throw lastError || new Error("Postgres did not become ready in time.");
}

export function printLocalDbHelp({ includeDockerTip = true } = {}) {
  console.error("");
  console.error("BlipOut local database setup:");
  if (includeDockerTip) {
    console.error("1. Start Docker Desktop (or any Docker daemon).");
    console.error("2. Run `npm run localdb:start`.");
  }
  console.error("3. Run `npm run server:migrate`.");
  console.error("4. Run `npm run server`.");
  console.error("");
  console.error(
    `If you prefer a manual Postgres install, point DATABASE_URL or LOCAL_DATABASE_URL to:`
  );
  console.error(`  ${DEFAULT_LOCAL_DATABASE_URL}`);
}
