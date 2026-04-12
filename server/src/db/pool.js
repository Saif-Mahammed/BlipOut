import { Pool } from "pg";
import { env } from "../config/env.js";

let pool;

export function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: env.databaseUrl,
      ssl: env.databaseUrl.includes("supabase.co")
        ? { rejectUnauthorized: false }
        : env.nodeEnv === "production"
          ? { rejectUnauthorized: false }
          : false,
    });
  }

  return pool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}
