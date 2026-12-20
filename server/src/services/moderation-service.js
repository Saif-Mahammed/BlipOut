import { sendTelegramMessage } from "./telegram-service.js";
import { query } from "../db/pool.js";

const OFF_APP_LEAK_RE = /(?:\+?\d[\d\s-]{8,}\d|whatsapp|whats\s*app|telegram|t\.me\/|wa\.me\/|@\w+(?:ybl|oksbi|okaxis|okicici|paytm|upi|ibl|axl)|pay\s*(?:me|directly|cash\s*outside|outside\s*app)|send\s*(?:gpay|phonepe|paytm)\s*(?:number|id)?)/i;

let flagCache = { at: 0, values: {} };

export async function getCallModerationConfig() {
  if (Date.now() - flagCache.at < 10_000) return flagCache.values;
  try {
    const { rows } = await query(
      `select key, value from platform_config
        where key in ('calls_enabled', 'video_calls_enabled', 'strict_chat_moderation')`,
    );
    const map = {};
    rows.forEach((r) => { map[r.key] = String(r.value); });
    flagCache = { at: Date.now(), values: map };
    return map;
  } catch {
    return flagCache.values;
  }
}

export function clearCallModerationConfigCache() {
  flagCache = { at: 0, values: {} };
}

export function moderateMessageText(raw) {
  const text = String(raw || "").trim();
  if (!text) return { status: "clear", note: null };
  if (OFF_APP_LEAK_RE.test(text)) {
    return {
      status: "blocked",
      note: "For your safety, phone numbers, WhatsApp/Telegram links, UPI IDs, and off-app payment requests are not allowed in BlipOut.",
    };
  }
  return { status: "clear", note: null };
}

export function alertTelegramModeration({ surface, actorName, role, snippet }) {
  const safeSnippet = String(snippet || "").slice(0, 180).replace(/[`*_]/g, "");
  void sendTelegramMessage(
    `🚨 *Aria Moderation Flag*\n• Surface: \`${surface}\`\n• User: ${actorName || "User"} (\`${role || "unknown"}\`)\n• Blocked: "${safeSnippet}"`,
  ).catch(() => null);
}
