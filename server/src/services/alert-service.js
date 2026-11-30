import { FEATURE_FLAGS } from "../config/constants.js";
import { env } from "../config/env.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError } from "../utils/app-error.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { sendTelegramMessage } from "./telegram-service.js";
import crypto from "node:crypto";

const localAlertKeys = new Map();

export async function recordCriticalError({ message, stack = "", source = "backend", code = "CRITICAL_ERROR" }) {
  const safeMessage = redactAlertText(message).slice(0, 800);
  const safeStack = redactAlertText(stack).slice(0, 1200);
  const telegramAlert = notifyCriticalErrorTelegram({ source, code, message: safeMessage });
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
  await telegramAlert.catch((error) => {
    console.error("[alert-service:telegram-error]", error?.code || "TELEGRAM_ALERT_FAILED");
  });
}

function redactAlertText(value) {
  return String(value || "Unknown server error")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:\+?91[-\s]?)?[6-9]\d{9}\b/g, "[phone]")
    .replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[token]")
    .replace(/(password|secret|api[_-]?key|token|authkey)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 600);
}

export async function notifyCriticalErrorTelegram({ source = "http_api", code = "INTERNAL_SERVER_ERROR", message, method = "", path = "", requestId = "" }) {
  if (!env.telegramBotToken || !env.telegramAdminChatId) return { skipped: "not_configured" };
  const cleanSource = redactAlertText(source).slice(0, 80);
  const cleanCode = redactAlertText(code).slice(0, 100);
  const cleanPath = redactAlertText(path).slice(0, 160);
  const fingerprint = crypto.createHash("sha256").update(`${cleanSource}:${cleanCode}:${cleanPath}`).digest("hex").slice(0, 24);
  const redis = await ensureRedisConnection().catch(() => null);
  let useLocalDedupe = !redis;
  if (redis) {
    const accepted = await redis.set(`${env.redisPrefix}:telegram-error:${fingerprint}`, "1", "EX", 300, "NX").catch(() => null);
    if (accepted === "OK") {
      // Redis accepted the notification window.
    } else if (accepted !== null) {
      return { skipped: "duplicate" };
    } else useLocalDedupe = true;
  }
  if (useLocalDedupe) {
    const now = Date.now();
    for (const [key, expiresAt] of localAlertKeys) if (expiresAt <= now) localAlertKeys.delete(key);
    if (localAlertKeys.has(fingerprint)) return { skipped: "duplicate" };
    localAlertKeys.set(fingerprint, now + 300000);
  }
  const details = [
    `🚨 BlipOut app error`,
    `${redactAlertText(method)} ${cleanPath}`.trim(),
    `Code: ${cleanCode}`,
    `Message: ${redactAlertText(message)}`,
    requestId ? `Request: ${redactAlertText(requestId).slice(0, 100)}` : "",
    "The issue was logged. Automatic recovery will run only for supported, deterministic policies; code and data changes require an approved fix.",
  ].filter(Boolean).join("\n");
  return sendOperationsAlert(details);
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
