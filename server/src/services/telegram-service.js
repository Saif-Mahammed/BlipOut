import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

const TELEGRAM_MESSAGE_LIMIT = 3800;

function splitMessage(message) {
  const lines = String(message || "").split("\n");
  const chunks = [];
  let current = "";

  for (const line of lines) {
    const next = current ? `${current}\n${line}` : line;
    if (next.length > TELEGRAM_MESSAGE_LIMIT && current) {
      chunks.push(current);
      current = line;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function callTelegram(method, payload) {
  if (!env.telegramBotToken || !env.telegramAdminChatId) {
    throw new AppError("Telegram operations alerting is not configured.", 503, "TELEGRAM_NOT_CONFIGURED");
  }

  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new AppError("Telegram delivery failed before confirmation.", 502, "TELEGRAM_DELIVERY_FAILED");
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) {
    throw new AppError("Telegram rejected an operations alert.", 502, "TELEGRAM_DELIVERY_FAILED", {
      providerStatus: response.status,
    });
  }
  return result.result;
}

export async function sendTelegramMessage(message, { replyMarkup } = {}) {
  for (const text of splitMessage(message)) {
    await callTelegram("sendMessage", {
      chat_id: env.telegramAdminChatId,
      text,
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }
  return { sent: true };
}

export async function answerTelegramCallback(callbackQueryId, text) {
  if (!callbackQueryId) return;
  await callTelegram("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text: String(text || "Recorded").slice(0, 180),
    show_alert: false,
  });
}
