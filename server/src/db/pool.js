import { env } from "../config/env.js";

// PGLITE_DATA_DIR → embedded PostgreSQL (no external DB).
// DATABASE_URL    → standard pg.Pool connection.
const USE_PGLITE = Boolean(process.env.PGLITE_DATA_DIR);

let _pool = null;
let _pglite = null;
let _pgModule = null;

async function ensurePg() {
  if (!_pgModule) {
    _pgModule = await import("pg");
  }
  if (!_pool) {
    _pool = new _pgModule.Pool({
      connectionString: env.databaseUrl,
      max: env.nodeEnv === "production" ? 5 : 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 30000,
      idle_in_transaction_session_timeout: 60000,
      query_timeout: 30000,
      ssl: env.nodeEnv === "production" ? { rejectUnauthorized: false } : false,
    });
    _pool.on("error", (err) => console.error("Postgres pool error.", err));
  }
  return _pool;
}

async function ensurePglite() {
  if (!_pglite) {
    const { PGlite } = await import("@electric-sql/pglite");
    _pglite = await PGlite.create(process.env.PGLITE_DATA_DIR);
    console.log(`[db] PGlite embedded PostgreSQL at ${process.env.PGLITE_DATA_DIR}`);
  }
  return _pglite;
}

// getPool() kept for backward compatibility — callers that need the raw pool object
export function getPool() {
  if (USE_PGLITE) return null; // pglite is accessed async only
  return _pool; // may be null until first query(); that's fine for callers that check
}

export async function query(text, params = []) {
  if (USE_PGLITE) {
    const db = await ensurePglite();
    const result = await db.query(text, params ?? []);
    // Normalize pglite result shape to match pg shape
    return {
      rows: result.rows ?? [],
      rowCount: result.affectedRows ?? result.rows?.length ?? 0,
    };
  }
  const pool = await ensurePg();
  return pool.query(text, params);
}

export async function verifyDatabaseConnection() {
  await query("select 1");
}

export async function closeDatabasePool() {
  if (USE_PGLITE) {
    if (_pglite) { await _pglite.close(); _pglite = null; }
    return;
  }
  if (!_pool) return;
  const p = _pool;
  _pool = null;
  await p.end();
}

process.on("uncaughtException", (err) => {
  if (
    err.code === "EADDRNOTAVAIL" ||
    err.code === "ECONNRESET" ||
    err.code === "ECONNREFUSED" ||
    err.code === "ETIMEDOUT" ||
    (err.message && err.message.includes("Connection terminated"))
  ) {
    console.error("[DB] Transient connection error (server stays up):", err.code, err.message);
  } else {
    console.error("[Uncaught Exception]", err);
    process.exit(1);
  }
});

process.on("unhandledRejection", (reason) => {
  console.error("[Unhandled Rejection]", reason);
});
