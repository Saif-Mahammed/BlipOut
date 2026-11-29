import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError } from "../utils/app-error.js";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";

const ALERT_DEDUPE_SECONDS = 6 * 60 * 60;
const WATCHDOG_ERRORS_KEY = "blipout:watchdog:critical-errors";
const memoryDedupe = new Map();

function truncate(value, limit = 500) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/(authorization|authkey|api[_-]?key|token|secret|password)\s*[:=]\s*[^,\s]+/gi, "$1=[redacted]")
    .slice(0, limit);
}

export async function recordCriticalError({ message, stack = "", source = "backend", code = "CRITICAL_ERROR" }) {
  const safeMessage = truncate(message, 800) || "Unknown critical error";
  const safeStack = truncate(stack, 4000);
  try {
    await query(
      `insert into app_error_events (method, path, status_code, code, message, stack)
       values ($1,$2,500,$3,$4,$5)`,
      ["BACKGROUND_JOB", source, truncate(code, 100), safeMessage, safeStack || null],
    );
  } catch (error) {
    console.error("[alert-service:error-event-store]", error?.message || error);
  }

  const redis = await ensureRedisConnection().catch(() => null);
  if (redis) {
    await redis.lpush(WATCHDOG_ERRORS_KEY, JSON.stringify({ source, code, message: safeMessage, stack: safeStack, at: new Date().toISOString() }));
    await redis.ltrim(WATCHDOG_ERRORS_KEY, 0, 49);
    await redis.expire(WATCHDOG_ERRORS_KEY, 24 * 60 * 60);
  }
}

async function markAlertOnce(key, ttlSeconds = ALERT_DEDUPE_SECONDS) {
  const redis = await ensureRedisConnection().catch(() => null);
  if (redis) return (await redis.set(key, "1", "EX", ttlSeconds, "NX")) === "OK";
  const expiry = memoryDedupe.get(key) || 0;
  if (expiry > Date.now()) return false;
  memoryDedupe.set(key, Date.now() + ttlSeconds * 1000);
  return true;
}

async function clearAlertDedupe(keys) {
  const redis = await ensureRedisConnection().catch(() => null);
  for (const key of keys) {
    if (redis) await redis.del(key).catch(() => {});
    else memoryDedupe.delete(key);
  }
}

async function sendTelegramMessage(text) {
  if (!env.telegramBotToken || !env.telegramAdminChatId) return false;
  const response = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ chat_id: env.telegramAdminChatId, text: truncate(text, 3900), disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true) {
    throw new Error(`Telegram alert delivery failed (${response.status}).`);
  }
  return true;
}

async function summarizeCriticalErrors(errors) {
  const lines = errors.map((error, index) =>
    `${index + 1}. ${truncate(error.code, 80)} at ${truncate(error.path || error.source, 180)}: ${truncate(error.message, 350)}\n${truncate(error.stack, 700)}`,
  );
  const fallback = `Found ${errors.length} critical backend error(s) in the last 5 minutes:\n${lines.join("\n")}`;
  if (!env.geminiApiKey) return fallback;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiApiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Summarize these production errors for an on-call engineer. Give the most likely shared root cause, evidence, and one next check. Do not invent facts. Keep it under 900 characters.\n\n${fallback}` }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 300 },
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    const result = await response.json().catch(() => null);
    const summary = result?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join(" ").trim();
    return response.ok && summary ? truncate(summary, 1800) : fallback;
  } catch {
    return fallback;
  }
}

async function sendDeduplicatedBatch(title, rows, getKey, formatRow) {
  const accepted = [];
  const dedupeKeys = [];
  for (const row of rows) {
    const key = getKey(row);
    if (await markAlertOnce(key)) {
      accepted.push(row);
      dedupeKeys.push(key);
    }
  }
  if (!accepted.length) return;
  try {
    await sendTelegramMessage(`${title}\n${accepted.slice(0, 10).map(formatRow).join("\n")}`);
  } catch (error) {
    await clearAlertDedupe(dedupeKeys);
    throw error;
  }
}

export async function runAlertWatchdog() {
  const { rows: errors } = await query(
    `select id, path, code, message, stack
     from app_error_events
     where created_at >= now() - interval '5 minutes'
       and (status_code >= 500 or code like 'FRONTEND_CRITICAL%')
     order by created_at desc
     limit 10`,
  );
  const newErrors = [];
  const errorDedupeKeys = [];
  for (const error of errors) {
    const key = `blipout:watchdog:error:${error.id}`;
    if (await markAlertOnce(key)) {
      newErrors.push(error);
      errorDedupeKeys.push(key);
    }
  }
  if (newErrors.length) {
    try {
      await sendTelegramMessage(`🚨 Critical errors\n${await summarizeCriticalErrors(newErrors)}`);
    } catch (error) {
      await clearAlertDedupe(errorDedupeKeys);
      throw error;
    }
  }

  const { rows: stuckOrders } = await query(
    `select id, order_number, status, updated_at
     from orders
     where deleted_at is null
       and status = any($1::text[])
       and updated_at < now() - interval '30 minutes'
     order by updated_at asc
     limit 25`,
    [["pending", "confirmed", "preparing", "ready_for_pickup", "assigned_to_partner", "out_for_delivery", "picked_up", "in_transit"]],
  );
  await sendDeduplicatedBatch(
    "⚠️ Stuck orders (unchanged for 30+ minutes)",
    stuckOrders,
    (order) => `blipout:watchdog:stuck-order:${order.id}`,
    (order) => `• #${truncate(order.order_number || order.id, 60)} — ${truncate(order.status, 40)} (updated ${new Date(order.updated_at).toISOString()})`,
  );

  const { rows: refundApprovals } = await query(
    `select rr.id, rr.order_id, rr.refund_amount, rr.created_at, o.order_number
     from return_requests rr
     join orders o on o.id = rr.order_id
     where rr.status = 'pending'
     order by rr.created_at asc
     limit 25`,
  );
  await sendDeduplicatedBatch(
    "💸 Refund approvals waiting",
    refundApprovals,
    (refund) => `blipout:watchdog:refund:${refund.id}`,
    (refund) => `• #${truncate(refund.order_number || refund.order_id, 60)} — ₹${Number(refund.refund_amount || 0).toLocaleString("en-IN")} requested`,
  );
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
