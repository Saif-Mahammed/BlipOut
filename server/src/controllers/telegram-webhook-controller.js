import crypto from "node:crypto";
import { env } from "../config/env.js";
import { sendOperationsAlert } from "../services/alert-service.js";
import { answerTelegramCallback, sendTelegramMessage } from "../services/telegram-service.js";
import { executeOperationsAction } from "../services/operations-approval-service.js";
import { handleAdminTelegramCallback, handleAdminTelegramMessage } from "../services/telegram-admin-service.js";
import {
  handleSupportTelegramCallback,
  handleSupportTelegramMessage,
  isAuthorizedSupportChat,
} from "../services/telegram-support-service.js";
import { sendNotification } from "../services/notification-service.js";
import { AppError } from "../utils/app-error.js";

function isValidSecret(received) {
  if (!env.telegramWebhookSecret || !received) return false;
  const expectedBuffer = Buffer.from(env.telegramWebhookSecret);
  const receivedBuffer = Buffer.from(String(received));
  return expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

export async function receiveTelegramUpdate(req, res) {
  if (!isValidSecret(req.get("x-telegram-bot-api-secret-token"))) {
    return res.status(401).json({ success: false });
  }

  const message = req.body?.message;
  if (message) {
    try {
      const handledBySupport = await handleSupportTelegramMessage(message);
      if (!handledBySupport) {
        await handleAdminTelegramMessage(message);
      }
    } catch (error) {
      if (error instanceof AppError && error.statusCode < 500 && isAuthorizedSupportChat(message?.chat?.id)) {
        await sendTelegramMessage(`⚠️ ${error.message}`, { chatId: message.chat.id }).catch(() => {});
      } else {
        console.error("[telegram-message:error]", error?.code || "TELEGRAM_CMD_FAILED", error?.message || error);
      }
    }
    return res.json({ success: true });
  }

  const callback = req.body?.callback_query;
  if (callback) {
    const chatId = callback.message?.chat?.id;
    const isAdminChat = String(chatId) === String(env.telegramAdminChatId);
    const isSupportChat = isAuthorizedSupportChat(chatId);
    if (!isAdminChat && !isSupportChat) {
      return res.json({ success: true });
    }
    try {
      if (String(callback.data || "").startsWith("sup:")) {
        const msg = await handleSupportTelegramCallback(callback.data, chatId);
        await answerTelegramCallback(callback.id, msg || "Done").catch(() => {});
        return res.json({ success: true });
      }
      if (!isAdminChat) {
        await answerTelegramCallback(callback.id, "Admin chat only.").catch(() => {});
        return res.json({ success: true });
      }
      if (String(callback.data || "").startsWith("adm:")) {
        const msg = await handleAdminTelegramCallback(callback.data);
        await answerTelegramCallback(callback.id, msg || "Done").catch(() => {});
        return res.json({ success: true });
      }
      const result = await executeOperationsAction({ callbackData: callback.data, chatId });
      await answerTelegramCallback(callback.id, "Action completed.").catch(() => {});
      await sendOperationsAlert(`✅ Operations action completed\n${result.action}${result.businessName ? ` · ${result.businessName}` : ""}${result.payoutSetupStatus === "pending" ? " · payout setup pending" : ""}${result.requestId ? ` · request ${result.requestId}` : ""}${result.incidentId ? ` · incident ${result.incidentId}` : ""}`).catch(() => {});
      if (result.userId && ["refund_approved", "refund_rejected"].includes(result.action)) {
        const approved = result.action === "refund_approved";
        await sendNotification("USER", result.userId, {
          title: approved ? "Refund approved" : "Refund request update",
          body: approved
            ? `Your return request for order ${result.orderNumber || ""} was approved. The refund of ₹${Number(result.amount || 0).toFixed(2)} is being processed.`
            : `Your return request for order ${result.orderNumber || ""} was reviewed and declined. Contact support if you need help.`,
          type: approved ? "refund_approved" : "refund_rejected",
          data: { event: approved ? "refund_approved" : "refund_rejected", returnRequestId: result.requestId },
        }).catch(() => {});
      }
      if (result.userId && ["seller_kyc_approved", "seller_kyc_rejected"].includes(result.action)) {
        const approved = result.action === "seller_kyc_approved";
        await sendNotification("VENDOR", result.userId, {
          title: approved ? "Seller application approved" : "Seller application declined",
          body: approved
            ? result.payoutSetupStatus === "pending"
              ? "Your seller verification has been approved. Payout setup is still pending and must be completed before seller payouts can be enabled."
              : "Your seller verification has been approved. You can continue setting up your store."
            : "Your seller application was reviewed and declined. Contact support if you need help.",
          type: approved ? "STORE_APPROVED" : "STORE_REJECTED",
          data: { event: approved ? "STORE_APPROVED" : "STORE_REJECTED", storeId: result.storeId },
        }).catch(() => {});
      }
    } catch (error) {
      await answerTelegramCallback(callback.id, error instanceof AppError ? error.message : "Action failed; check the operations log.").catch(() => {});
      if (!(error instanceof AppError && error.statusCode < 500)) {
        console.error("[telegram-approval:error]", error?.code || "TELEGRAM_ACTION_FAILED", error?.message || error);
      }
    }
  }

  return res.json({ success: true });
}
