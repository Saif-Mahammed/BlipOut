import { sendTelegramMessage } from "./telegram-service.js";
import { query } from "../db/pool.js";

const OTP_SOLICITATION_RE = /\b(?:send|share|tell|give|forward|text|message|type|read|confirm|drop)\b.{0,28}\b(?:otp|one[\s-]?time\s*(?:code|password|pin)|4[\s-]?digit\s*(?:code|pin|otp)|delivery\s*(?:code|pin|otp)|handover\s*(?:code|pin|otp)|verification\s*code)\b|\b(?:what(?:'s|\s+is)|need|want)\s+(?:your|the)\s+(?:otp|4[\s-]?digit|delivery\s*code|handover\s*code)\b/i;
const OFF_APP_CONTACT_RE = /(?:\+?\d[\d\s().-]{8,}\d|whatsapp|whats\s*app|telegram|t\.me\/|wa\.me\/|insta(?:gram)?\s*(?:id|handle)?\s*:)/i;
const OFF_APP_PAYMENT_RE = /(?:[a-z0-9._-]+@(?:ybl|oksbi|okaxis|okicici|okhdfcbank|paytm|upi|ibl|axl|idfcbank|icici|sbi|hdfc)\b|pay\s*(?:me|directly|cash\s*outside|outside\s*app)|send\s*(?:gpay|phonepe|paytm)\s*(?:number|id)?|transfer\s*outside)/i;
const ABUSE_THREAT_RE = /\b(?:scam(?:mer)?\s+i(?:'ll| will)\s+(?:find|hurt|kill)|i\s+will\s+(?:kill|beat|hurt|come\s+to\s+your\s+house)|fucking\s+(?:idiot|bitch|bastard)|motherfucker|madarchod|bhenchod|chutiya)\b/i;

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
  if (!text) return { status: "clear", category: null, note: null };

  const compactDigits = text.replace(/[\s().-]+/g, "");
  if (OTP_SOLICITATION_RE.test(text)) {
    return {
      status: "blocked",
      category: "otp_solicitation",
      note: "For buyer safety, never ask for or share a delivery OTP in chat or calls. Confirm OTP only in person at handover.",
    };
  }
  if (OFF_APP_PAYMENT_RE.test(text)) {
    return {
      status: "blocked",
      category: "off_app_payment",
      note: "For your safety, UPI IDs and off-app payment requests are not allowed in BlipOut.",
    };
  }
  if (OFF_APP_CONTACT_RE.test(text) || /(?:\+?91)?[6-9]\d{9}/.test(compactDigits)) {
    return {
      status: "blocked",
      category: "off_app_contact",
      note: "For your safety, phone numbers, WhatsApp, and Telegram links are not allowed in BlipOut.",
    };
  }
  if (ABUSE_THREAT_RE.test(text)) {
    return {
      status: "blocked",
      category: "abuse_threat",
      note: "Please keep communication respectful. Abusive or threatening messages are blocked.",
    };
  }
  return { status: "clear", category: null, note: null };
}

export function alertTelegramModeration({ surface, actorName, role, category = "policy", snippet }) {
  const safeSnippet = String(snippet || "").slice(0, 180).replace(/[`*_]/g, "");
  void sendTelegramMessage(
    `🚨 *Aria Moderation Flag*\n• Surface: \`${surface}\`\n• Category: \`${category}\`\n• User: ${actorName || "User"} (\`${role || "unknown"}\`)\n• Blocked: "${safeSnippet}"`,
  ).catch(() => null);
}
