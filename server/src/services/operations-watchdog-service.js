import crypto from "node:crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { AppError } from "../utils/app-error.js";
import { sendOperationsAlert } from "./alert-service.js";
import { recordOperationsIncident } from "./operations-incident-service.js";
import { createOperationsAction } from "./operations-approval-service.js";
import { getReadinessStatus } from "./health-service.js";

const LOCK_KEY = `${env.redisPrefix}:operations-watchdog:lock`;
const ERROR_LOOKBACK_MINUTES = 60;
const ERROR_DEDUPE_SECONDS = 24 * 60 * 60;
const ORDER_DEDUPE_SECONDS = 30 * 60;
const REFUND_DEDUPE_SECONDS = 6 * 60 * 60;
const TICKET_DEDUPE_SECONDS = 6 * 60 * 60;
const DIGEST_INTERVAL_SECONDS = 6 * 60 * 60;
const DIGEST_KEY = `${env.redisPrefix}:operations-watchdog:last-digest`;
let localRunActive = false;

function redact(value) {
  return String(value || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:\+?91[-\s]?)?[6-9]\d{9}\b/g, "[phone]")
    .replace(/\bBearer\s+[A-Za-z0-9._~-]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[token]")
    .replace(/(password|secret|api[_-]?key|token)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 900);
}

function hash(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, 24);
}

async function summarizeErrors(events) {
  if (!env.geminiApiKey) throw new Error("Gemini is not configured");
  const model = encodeURIComponent(env.geminiModel);
  const prompt = [
    "Summarize these sanitized server errors for an on-call engineer.",
    "Give likely common root cause, evidence, and one concrete next check.",
    "Do not invent facts or repeat identifiers. Keep it under 500 characters.",
    JSON.stringify(events.map((event) => ({
      status: event.status_code,
      code: event.code,
      path: event.path,
      message: redact(event.message),
      stack: redact(event.stack).slice(0, 500),
    }))),
  ].join("\n\n");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.geminiApiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 220, temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw new Error(`Gemini returned ${response.status}`);
  const result = await response.json();
  const summary = result.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join(" ").trim();
  if (!summary) throw new Error("Gemini returned no summary");
  return redact(summary).slice(0, 650);
}

async function takeUnsent(redis, kind, rows, ttlSeconds) {
  const selected = [];
  for (const row of rows) {
    const key = `${env.redisPrefix}:operations-watchdog:${kind}:${hash(row.id)}`;
    if (!(await redis.get(key))) selected.push({ row, key });
  }
  return { selected, ttlSeconds };
}

async function sendAndRemember(redis, batch, message, options) {
  if (!batch.selected.length) return;
  await sendOperationsAlert(message, options);
  for (const { key } of batch.selected) {
    await redis.set(key, "1", "EX", batch.ttlSeconds);
  }
}

async function sendCriticalErrorSummary(redis) {
  const result = await query(
    `select id, method, status_code, code, path, message, stack, created_at
     from app_error_events
     where status_code >= 500
       and created_at >= now() - ($1 * interval '1 minute')
     order by created_at desc
     limit 50`,
    [ERROR_LOOKBACK_MINUTES],
  );
  const batch = await takeUnsent(redis, "error", result.rows, ERROR_DEDUPE_SECONDS);
  if (!batch.selected.length) return;

  const events = batch.selected.map(({ row }) => row);
  const incidents = await Promise.all(events.map((event) => recordOperationsIncident({
    source: "http_api",
    severity: "critical",
    code: event.code || "SERVER_ERROR",
    title: `${event.method || "API"} ${event.path || "request"} failed`,
    summary: event.message,
    details: { path: event.path, status: event.status_code },
  }).catch(() => null)));
  let summary;
  try {
    summary = await summarizeErrors(events);
  } catch {
    summary = "Gemini summary is unavailable; review the sanitized error details below.";
  }
  const details = events.slice(0, 8).map((event) =>
    `• ${event.status_code} ${redact(event.code || "SERVER_ERROR")} ${redact(event.path)} — ${redact(event.message).slice(0, 220)}`,
  );
  const keyboard = [];
  for (const incident of incidents.filter(Boolean).slice(0, 5)) {
    const action = await createOperationsAction({
      incidentId: incident.id,
      actionCode: "resolve_incident",
      resourceType: "incident",
      resourceId: incident.id,
    });
    keyboard.push([{ text: `Mark handled · ${incident.title.slice(0, 36)}`, callback_data: action }]);
  }
  await sendAndRemember(
    redis,
    batch,
    `🚨 BlipOut critical server errors (${events.length})\n\nGemini root-cause summary: ${summary}\n\n${details.join("\n")}`,
    keyboard.length ? { replyMarkup: { inline_keyboard: keyboard } } : undefined,
  );
}

async function sendStuckOrderAlerts(redis) {
  const result = await query(
    `select id, order_number, status,
            floor(extract(epoch from (now() - updated_at)) / 60)::integer as age_minutes
     from orders
     where status = any($1::text[])
       and updated_at <= now() - interval '30 minutes'
     order by updated_at asc
     limit 50`,
    [["pending", "confirmed", "preparing"]],
  );
  const batch = await takeUnsent(redis, "stuck-order", result.rows, ORDER_DEDUPE_SECONDS);
  const rows = batch.selected.map(({ row }) => row);
  const incidentRows = await Promise.all(rows.map((row) => recordOperationsIncident({
    source: "order_watchdog",
    severity: "warning",
    code: `STUCK_ORDER_${row.id}`,
    title: "Order has not progressed",
    summary: `Order ${row.order_number || row.id} remains ${row.status} after ${row.age_minutes} minutes.`,
    details: { status: row.status, ageMinutes: row.age_minutes },
  }).catch(() => null)));
  const keyboard = [];
  for (const incident of incidentRows.filter(Boolean).slice(0, 5)) {
    const action = await createOperationsAction({
      incidentId: incident.id,
      actionCode: "resolve_incident",
      resourceType: "incident",
      resourceId: incident.id,
    });
    keyboard.push([{ text: `Mark handled · ${incident.title.slice(0, 36)}`, callback_data: action }]);
  }
  await sendAndRemember(
    redis,
    batch,
    `⏱ BlipOut stuck orders (${rows.length})\n${rows.slice(0, 15).map((row) => `• ${redact(row.order_number || row.id)} · ${row.status} · ${row.age_minutes}m`).join("\n")}`,
    keyboard.length ? { replyMarkup: { inline_keyboard: keyboard } } : undefined,
  );
}

async function sendRefundApprovalAlerts(redis) {
  const result = await query(
    `select rr.id, rr.order_id, rr.refund_amount, rr.created_at, o.order_number
     from return_requests rr
     join orders o on o.id = rr.order_id
     where rr.status = 'pending'
     order by rr.created_at asc
     limit 50`,
  );
  const batch = await takeUnsent(redis, "refund-approval", result.rows, REFUND_DEDUPE_SECONDS);
  const rows = batch.selected.map(({ row }) => row);
  const keyboard = [];
  for (const row of rows.slice(0, 5)) {
    await recordOperationsIncident({
      source: "refund_queue",
      severity: "warning",
      code: `REFUND_PENDING_${row.id}`,
      title: "Refund request awaiting approval",
      summary: `Refund request ${row.id} for order ${row.order_number || row.order_id} awaits review.`,
      details: { orderNumber: row.order_number, amount: Number(row.refund_amount || 0) },
    }).catch(() => null);
    const approve = await createOperationsAction({ actionCode: "approve_return_refund", resourceType: "return_request", resourceId: row.id });
    const reject = await createOperationsAction({ actionCode: "reject_return_refund", resourceType: "return_request", resourceId: row.id });
    keyboard.push([
      { text: `Approve ₹${Number(row.refund_amount || 0).toFixed(2)} · ${row.order_number || "order"}`, callback_data: approve },
      { text: "Reject", callback_data: reject },
    ]);
  }
  await sendAndRemember(
    redis,
    batch,
    `💸 Refund approvals awaiting review (${rows.length})\n${rows.slice(0, 15).map((row) => `• ${redact(row.order_number || row.order_id)} · ₹${Number(row.refund_amount || 0).toFixed(2)} · request ${row.id}`).join("\n")}`,
    keyboard.length ? { replyMarkup: { inline_keyboard: keyboard } } : undefined,
  );
}

async function sendSellerAndTicketAlerts(redis) {
  const [kyc, tickets] = await Promise.all([
    query(`select id,business_name,created_at from stores where kyc_status='PENDING_VERIFICATION' and deleted_at is null order by created_at asc limit 50`),
    query(`select id,ticket_number,category,status,sla_deadline,created_at from support_tickets
      where order_id is not null and resolved_at is null
        and (status='escalated' or sla_deadline <= now())
      order by sla_deadline asc nulls first limit 50`),
  ]);
  const kycBatch = await takeUnsent(redis, "kyc-review", kyc.rows, TICKET_DEDUPE_SECONDS);
  const ticketBatch = await takeUnsent(redis, "ticket-escalation", tickets.rows, TICKET_DEDUPE_SECONDS);
  if (kycBatch.selected.length) {
    const keyboard = [];
    for (const { row } of kycBatch.selected.slice(0, 5)) {
      const approve = await createOperationsAction({ actionCode: "approve_seller_kyc", resourceType: "store_kyc", resourceId: row.id });
      const reject = await createOperationsAction({ actionCode: "reject_seller_kyc", resourceType: "store_kyc", resourceId: row.id });
      keyboard.push([
        { text: `Approve · ${String(row.business_name || row.id).slice(0, 24)}`, callback_data: approve },
        { text: "Reject", callback_data: reject },
      ]);
    }
    await sendAndRemember(redis, kycBatch,
      `🧾 Seller KYC applications awaiting review (${kycBatch.selected.length})\n${kycBatch.selected.slice(0, 15).map(({ row }) => `• ${redact(row.business_name || row.id)} · submitted ${row.created_at.toISOString?.() || row.created_at}`).join("\n")}`,
      keyboard.length ? { replyMarkup: { inline_keyboard: keyboard } } : undefined);
  }
  if (ticketBatch.selected.length) {
    const incidents = await Promise.all(ticketBatch.selected.map(({ row }) => recordOperationsIncident({
      source: "support_ticket_watchdog", severity: "critical", code: `TICKET_SLA_${row.id}`,
      title: row.status === "escalated" ? "Order issue escalated" : "Support ticket SLA breached",
      summary: `Ticket ${row.ticket_number} is ${row.status}; its response deadline was ${row.sla_deadline || "not set"}.`,
      details: { ticketNumber: row.ticket_number, category: row.category, status: row.status },
    }).catch(() => null)));
    const keyboard = [];
    for (const incident of incidents.filter(Boolean).slice(0, 5)) {
      const action = await createOperationsAction({ incidentId: incident.id, actionCode: "resolve_incident", resourceType: "incident", resourceId: incident.id });
      keyboard.push([{ text: `Review ticket · ${incident.title.slice(0, 36)}`, callback_data: action }]);
    }
    await sendAndRemember(redis, ticketBatch,
      `🚨 Order support tickets need admin review (${ticketBatch.selected.length})\n${ticketBatch.selected.slice(0, 15).map(({ row }) => `• ${redact(row.ticket_number)} · ${row.status} · due ${row.sla_deadline || "unknown"}`).join("\n")}`,
      keyboard.length ? { replyMarkup: { inline_keyboard: keyboard } } : undefined);
  }
}

async function sendSixHourDigest(redis) {
  if (await redis.get(DIGEST_KEY)) return;
  const { rows } = await query(
    `select source, severity, status, title, summary, occurrences, details_json
     from operations_incidents
     where last_seen_at >= now() - interval '6 hours'
     order by case severity when 'critical' then 0 when 'warning' then 1 else 2 end,
              last_seen_at desc
     limit 100`,
  );
  const readiness = await getReadinessStatus().catch((error) => ({
    ready: false,
    checks: { backend: { ready: false, status: "error", message: error?.message || "Readiness check failed." } },
  }));
  const failedChecks = Object.entries(readiness.checks || {}).filter(([, check]) => check.ready === false);
  for (const [name, check] of failedChecks) {
    await recordOperationsIncident({
      source: "readiness_check",
      severity: "critical",
      code: `READINESS_${name.toUpperCase()}`,
      title: `Service check failed: ${name}`,
      summary: check.message || check.status || "The service reported not ready.",
      details: { check: name, status: check.status },
    }).catch(() => null);
  }

  let aiSummary = "No new internal incidents were recorded in the last six hours.";
  if (rows.length || failedChecks.length) {
    try {
      aiSummary = await summarizeErrors(rows.map((row) => ({
        status_code: row.severity,
        code: row.source,
        path: row.title,
        message: row.summary,
        stack: JSON.stringify(row.details_json || {}),
      })));
    } catch {
      aiSummary = "AI summary is unavailable. Review the incident list and service checks below.";
    }
  }
  const openResult = await query("select count(*)::int as count from operations_incidents where status='open'");
  const issueLines = rows.slice(0, 12).map((row) =>
    `• ${redact(row.severity).toUpperCase()} ${redact(row.title)} · ${Number(row.occurrences || 1)} occurrence(s)`,
  );
  const readinessLine = readiness.ready
    ? "Service checks: database, Redis, and auth ready."
    : `Service checks need attention: ${failedChecks.map(([name]) => name).join(", ") || "backend readiness"}.`;
  const message = [
    "🧭 BlipOut six-hour operations summary",
    `Open issues: ${openResult.rows[0]?.count || 0} · New/updated in this window: ${rows.length}`,
    readinessLine,
    `AI root-cause summary: ${redact(aiSummary)}`,
    ...(issueLines.length ? ["Recent issues:", ...issueLines] : []),
  ].join("\n\n");
  await sendOperationsAlert(message);
  await redis.set(DIGEST_KEY, String(Date.now()), "EX", DIGEST_INTERVAL_SECONDS);
}

export async function runOperationsWatchdogOnce() {
  if (localRunActive) return { skipped: "already_running" };
  if (!env.telegramBotToken || !env.telegramAdminChatId) {
    return { skipped: "operations_alerts_not_configured" };
  }

  localRunActive = true;
  let redis;
  let lockToken;
  let acquired = false;
  try {
    redis = await ensureRedisConnection();
    if (!redis) {
      throw new AppError("Redis is required for the operations watchdog.", 503, "WATCHDOG_REDIS_UNAVAILABLE");
    }
    lockToken = crypto.randomUUID();
    acquired = (await redis.set(LOCK_KEY, lockToken, "PX", 300000, "NX")) === "OK";
    if (!acquired) return { skipped: "another_instance_holds_lock" };

    await Promise.all([
      sendCriticalErrorSummary(redis),
      sendStuckOrderAlerts(redis),
      sendRefundApprovalAlerts(redis),
      sendSellerAndTicketAlerts(redis),
      sendSixHourDigest(redis),
    ]);
    return { completed: true };
  } finally {
    if (acquired && redis) {
      await redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        1,
        LOCK_KEY,
        lockToken,
      ).catch(() => null);
    }
    localRunActive = false;
  }
}
