import crypto from "node:crypto";
import { query } from "../db/pool.js";
import { notifyCriticalErrorTelegram } from "./alert-service.js";

function redact(value) {
  return String(value || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:\+?91[-\s]?)?[6-9]\d{9}\b/g, "[phone]")
    .replace(/\bBearer\s+[A-Za-z0-9._~-]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[token]")
    .replace(/(password|secret|api[_-]?key|token)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 1200);
}

export async function recordOperationsIncident({
  source,
  severity = "critical",
  code = "INTERNAL_ERROR",
  title,
  summary,
  details = {},
}) {
  const cleanSource = redact(source).slice(0, 80) || "unknown";
  const cleanCode = redact(code).slice(0, 100) || "INTERNAL_ERROR";
  const cleanTitle = redact(title || cleanCode).slice(0, 180);
  const fingerprint = crypto.createHash("sha256")
    .update(`${cleanSource}:${cleanCode}:${redact(details.path || "")}`)
    .digest("hex");
  const safeDetails = Object.fromEntries(Object.entries(details).slice(0, 20).map(([key, value]) => [
    redact(key).slice(0, 80),
    typeof value === "string" ? redact(value) : value,
  ]));

  const { rows } = await query(
    `insert into operations_incidents (
       fingerprint, source, severity, title, summary, details_json
     ) values ($1,$2,$3,$4,$5,$6::jsonb)
     on conflict (fingerprint) do update
       set severity=excluded.severity,
           title=excluded.title,
           summary=excluded.summary,
           details_json=excluded.details_json,
           occurrences=operations_incidents.occurrences + 1,
           last_seen_at=now(),
           status=case when operations_incidents.status='resolved' then 'open' else operations_incidents.status end,
           resolved_at=case when operations_incidents.status='resolved' then null else operations_incidents.resolved_at end,
           updated_at=now()
     returning *`,
    [fingerprint, cleanSource, severity, cleanTitle, redact(summary).slice(0, 1200), JSON.stringify(safeDetails)],
  );
  await notifyCriticalErrorTelegram({ source: cleanSource, code: cleanCode, message: `${cleanTitle}: ${redact(summary)}`,
    method: "OPERATIONS", path: details.path || "" }).catch((error) => {
    console.error("[operations-incident:telegram-alert]", error?.code || "TELEGRAM_ALERT_FAILED");
  });
  return rows[0];
}

export { redact as redactOperationsText };
