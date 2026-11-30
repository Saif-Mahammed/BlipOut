import { Pool } from "pg";
import fs from "node:fs";
import { env } from "../config/env.js";
import { recordCriticalError } from "../services/alert-service.js";

let pool;

export function getPool() {
  if (!pool) {
    const ssl = env.nodeEnv === "production"
      ? {
          rejectUnauthorized: true,
          ...(env.databaseSslServername ? { servername: env.databaseSslServername } : {}),
          ...(env.databaseSslCaFile ? { ca: fs.readFileSync(env.databaseSslCaFile, "utf8") } : {}),
        }
      : false;
    pool = new Pool({
      connectionString: env.databaseUrl,
      max: env.nodeEnv === "production" ? 5 : 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 30000,
      idle_in_transaction_session_timeout: 60000,
      query_timeout: 30000,
      ssl,
    });

    pool.on("error", (error) => {
      console.error("Postgres pool error.", error);
      recordCriticalError({ message: error?.message, stack: error?.stack, source: "postgres_pool", code: error?.code || "POSTGRES_POOL_ERROR" }).catch(() => {});
    });
  }

  return pool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function verifyDatabaseConnection() {
  await query("select 1");
}

export async function closeDatabasePool() {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
}

process.on("uncaughtException", (err) => {
  const transient = err.code === "EADDRNOTAVAIL" || err.code === "ECONNRESET" || err.code === "ECONNREFUSED"
    || err.code === "ETIMEDOUT" || (err.message && err.message.includes("Connection terminated"));
  const report = recordCriticalError({ message: err?.message, stack: err?.stack, source: "uncaught_exception", code: err?.code || "UNCAUGHT_EXCEPTION" });
  if (
    transient
  ) {
    console.error("[DB Pool] Transient connection error (server stays up):", err.code, err.message);
  } else {
    console.error("[Uncaught Exception]", err);
    report.catch(() => {}).finally(() => process.exit(1));
  }
});

process.on("unhandledRejection", (reason) => {
  console.error("[Unhandled Rejection]", reason);
  recordCriticalError({ message: reason?.message || String(reason), stack: reason?.stack, source: "unhandled_rejection", code: reason?.code || "UNHANDLED_REJECTION" }).catch(() => {});
});
