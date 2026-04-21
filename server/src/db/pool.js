import { Pool } from "pg";
import { env } from "../config/env.js";

let pool;

export function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: env.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: env.databaseUrl.includes("supabase.co")
        ? { rejectUnauthorized: false }
        : env.nodeEnv === "production"
          ? { rejectUnauthorized: false }
          : false,
    });

    pool.on("error", (error) => {
      console.error("Postgres pool error.", error);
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
  if (!pool) {
    return;
  }

  const currentPool = pool;
  pool = null;
  await currentPool.end();
}

process.on("uncaughtException", (err) => {
  if (
    err.code === "EADDRNOTAVAIL" ||
    err.code === "ECONNRESET" ||
    err.code === "ECONNREFUSED" ||
    err.code === "ETIMEDOUT" ||
    (err.message && err.message.includes("Connection terminated"))
  ) {
    console.error(
      "[DB Pool] Transient connection error (server stays up):",
      err.code,
      err.message
    );
  } else {
    console.error("[Uncaught Exception]", err);
    process.exit(1);
  }
});

process.on("unhandledRejection", (reason) => {
  console.error("[Unhandled Rejection]", reason);
});
