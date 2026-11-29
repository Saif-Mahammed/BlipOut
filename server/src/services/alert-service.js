import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError } from "../utils/app-error.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { sendTelegramMessage } from "./telegram-service.js";

export async function recordCriticalError({ message, stack = "", source = "backend", code = "CRITICAL_ERROR" }) {
  const safeMessage = String(message || "Unknown critical error")
    .replace(/\s+/g, " ")
    .replace(/(authorization|authkey|api[_-]?key|token|secret|password)\s*[:=]\s*[^,\s]+/gi, "$1=[redacted]")
    .slice(0, 800);
  const safeStack = String(stack || "").slice(0, 4000);
  try {
    await query(
      `insert into app_error_events (method, path, status_code, code, message, stack)
       values ($1,$2,500,$3,$4,$5)`,
      ["BACKGROUND_JOB", String(source).slice(0, 500), String(code).slice(0, 100), safeMessage, safeStack || null],
    );
  } catch (error) {
    console.error("[alert-service:error-event-store]", error?.message || error);
  }

  const redis = await ensureRedisConnection().catch(() => null);
  if (redis) {
    await redis.lpush("blipout:watchdog:critical-errors", JSON.stringify({
      source,
      code,
      message: safeMessage,
      stack: safeStack,
      at: new Date().toISOString(),
    })).catch((error) => console.error("[alert-service:error-cache]", error?.message || error));
    await redis.ltrim("blipout:watchdog:critical-errors", 0, 49).catch(() => {});
    await redis.expire("blipout:watchdog:critical-errors", 24 * 60 * 60).catch(() => {});
  }
}

export async function sendOperationsAlert(message, options) {
  return sendTelegramMessage(message, options);
}

export async function createBackInStockAlert(client, { actor, input }) {
  const config = await loadBusinessConfig(client);
  if (!config.featureFlags[FEATURE_FLAGS.NOTIFY_ME_ENABLED]) {
    throw new AppError("Notify me alerts are not enabled.", 409, "NOTIFY_ME_DISABLED");
  }
  const { rows } = await client.query(
    `
      insert into back_in_stock_alerts (user_id, product_id, store_id, alert_type)
      values ($1,$2,$3,$4)
      returning *
    `,
    [
      actor.profile.id,
      input.productId || null,
      input.storeId || null,
      input.alertType || "back_in_stock",
    ],
  );
  return rows[0];
}
