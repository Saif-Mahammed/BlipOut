import { query } from "../db/pool.js";
import { getCachedJson, setCachedJson, deleteCachedJson } from "./cache-service.js";

const CACHE_KEY = "platform-config:all";

function parseConfigRow(row) {
  if (!row) return null;
  if (row.value_type === "boolean") return row.value === "true";
  if (row.value_type === "number") return Number(row.value || 0);
  if (row.value_type === "json") return row.value_json;
  return row.value;
}

export async function getPlatformConfigMap() {
  const cached = await getCachedJson(CACHE_KEY);
  if (cached) return cached;

  const { rows } = await query("select * from platform_config order by category asc, key asc");
  const config = rows.reduce((accumulator, row) => {
    accumulator[row.key] = parseConfigRow(row);
    return accumulator;
  }, {});

  await setCachedJson(CACHE_KEY, config, 30);
  return config;
}

export async function getPlatformConfigRows(category) {
  const params = [];
  const where = category ? (params.push(category), "where category = $1") : "";
  const { rows } = await query(
    `select * from platform_config ${where} order by category asc, key asc`,
    params,
  );
  return rows.map((row) => ({
    ...row,
    parsed_value: parseConfigRow(row),
  }));
}

export async function getConfigValue(key, fallback = null) {
  const config = await getPlatformConfigMap();
  return Object.hasOwn(config, key) ? config[key] : fallback;
}

export async function getConfigNumber(key, fallback = 0) {
  const value = await getConfigValue(key, fallback);
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function getConfigBoolean(key, fallback = false) {
  const value = await getConfigValue(key, fallback);
  if (typeof value === "boolean") return value;
  return String(value).toLowerCase() === "true";
}

export async function updatePlatformConfig({ key, value, valueJson, comment, changedBy = "Saif" }) {
  const existing = await query("select * from platform_config where key = $1", [key]);
  if (!existing.rowCount) {
    const error = new Error("Config key not found.");
    error.statusCode = 404;
    throw error;
  }

  const row = existing.rows[0];
  const nextValue = row.value_type === "json" ? null : String(value ?? "");
  const nextJson = row.value_type === "json" ? JSON.stringify(valueJson ?? value ?? null) : null;
  const result = await query(
    `
      update platform_config
      set previous_value = value,
          previous_value_json = value_json,
          value = $2,
          value_json = $3::jsonb,
          updated_by = $4,
          updated_at = now()
      where key = $1
      returning *
    `,
    [key, nextValue, nextJson, changedBy],
  );

  await query(
    `
      insert into config_audit_logs (
        key, previous_value, next_value, previous_value_json, next_value_json, changed_by, comment
      )
      values ($1,$2,$3,$4,$5,$6,$7)
    `,
    [
      key,
      row.value,
      nextValue,
      row.value_json || null,
      nextJson ? JSON.parse(nextJson) : null,
      changedBy,
      comment || null,
    ],
  );

  await deleteCachedJson(CACHE_KEY);
  return {
    ...result.rows[0],
    parsed_value: parseConfigRow(result.rows[0]),
  };
}

export async function invalidatePlatformConfigCache() {
  await deleteCachedJson(CACHE_KEY);
}
