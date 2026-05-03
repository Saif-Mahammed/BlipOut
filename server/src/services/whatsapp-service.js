import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

const MSG91_WHATSAPP_BULK_URL =
  "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/";

function hasWhatsAppConfig(templateId) {
  return Boolean(env.msg91AuthKey && env.msg91WhatsAppSender && templateId);
}

function assertWhatsAppConfig(templateId) {
  if (hasWhatsAppConfig(templateId)) {
    return true;
  }

  if (env.nodeEnv !== "production") {
    console.warn("[whatsapp] MSG91 WhatsApp credentials/template are not configured.");
    return false;
  }

  throw new AppError(
    "WhatsApp messaging is not configured.",
    503,
    "WHATSAPP_NOT_CONFIGURED",
  );
}

function normalizeMsg91Recipient(phone) {
  return String(phone || "").replace(/[^\d]/g, "");
}

async function sendTemplateMessage({ phone, templateId, language = "en", variables = [] }) {
  if (!assertWhatsAppConfig(templateId)) {
    return { sent: false, messageId: null, skipped: true };
  }

  const payload = {
    integrated_number: env.msg91WhatsAppSender,
    content_type: "template",
    payload: {
      messaging_product: "whatsapp",
      type: "template",
      template: {
        name: templateId,
        language: {
          code: language === "hi" ? "hi" : "en",
          policy: "deterministic",
        },
        namespace: null,
        to_and_components: [
          {
            to: [normalizeMsg91Recipient(phone)],
            components: {
              body_1: {
                type: "text",
                value: String(variables[0] ?? ""),
              },
              body_2: {
                type: "text",
                value: String(variables[1] ?? ""),
              },
              body_3: {
                type: "text",
                value: String(variables[2] ?? ""),
              },
              body_4: {
                type: "text",
                value: String(variables[3] ?? ""),
              },
              body_5: {
                type: "text",
                value: String(variables[4] ?? ""),
              },
            },
          },
        ],
      },
    },
  };

  const response = await fetch(MSG91_WHATSAPP_BULK_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      authkey: env.msg91AuthKey,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new AppError(
      "Could not send WhatsApp message.",
      502,
      "WHATSAPP_SEND_FAILED",
      data,
    );
  }

  return {
    sent: true,
    messageId: data.request_id || data.message_id || data.id || null,
  };
}

export async function sendWhatsAppOtp({ phone, otp, purpose, language = "en" }) {
  return sendTemplateMessage({
    phone,
    templateId: env.msg91WhatsAppOtpTemplateId || env.msg91OtpTemplateName,
    language,
    variables: [otp, purpose || "login"],
  });
}

export async function notifyOrderPlaced({ phone, customerName = "there", orderNumber, appUrl }) {
  return sendTemplateMessage({
    phone,
    templateId: "order_management_4",
    variables: [customerName, orderNumber],
    buttonUrl: `${appUrl || env.appUrl}/orders`,
  });
}

export async function notifyOrderConfirmed({ phone, customerName = "there", orderNumber }) {
  return sendTemplateMessage({
    phone,
    templateId: "order_confirmed",
    variables: [customerName, orderNumber],
  });
}

export async function notifyOutForDelivery({ phone, orderNumber, eta = "soon" }) {
  return sendTemplateMessage({
    phone,
    templateId: "delivery_update_3",
    variables: [orderNumber, eta],
  });
}

export async function notifyOrderDelivered({ phone, customerName = "there", orderNumber, appUrl }) {
  return sendTemplateMessage({
    phone,
    templateId: "delivery_confirmation_1",
    variables: [customerName, orderNumber],
    buttonUrl: `${appUrl || env.appUrl}/orders`,
  });
}

export async function notifyOrderCancelled({ phone, customerName = "there", orderNumber }) {
  return sendTemplateMessage({
    phone,
    templateId: "order_canceled_4",
    variables: [customerName, orderNumber],
  });
}

export async function notifyWalletTopup({ phone, customerName = "there", amount }) {
  return sendTemplateMessage({
    phone,
    templateId: env.msg91WhatsAppWalletTopupTemplateId || "payment_confirmation_1",
    variables: [customerName, `Rs ${Number(amount || 0).toFixed(2)}`, "BlipOut Wallet"],
  });
}

export async function sendReviewRequest({ phone, customerName = "there", deliveryDate }) {
  return sendTemplateMessage({
    phone,
    templateId: "feedback_collection",
    variables: [customerName, deliveryDate || new Date().toLocaleDateString("en-IN")],
  });
}

export async function notifyLowWalletBalance({ phone, customerName = "there" }) {
  return sendTemplateMessage({
    phone,
    templateId: "low_balance_warning_3",
    variables: [customerName],
  });
}

export async function notifyOrderDelay({ phone, customerName = "there", orderNumber }) {
  return sendTemplateMessage({
    phone,
    templateId: "order_delay_1",
    variables: [customerName, orderNumber],
  });
}

export async function sendOrderConfirmation({ phone, order, items = [], storeName }) {
  const itemSummary = items
    .map((item) => `${item.quantity || item.qty || 1} x ${item.name || item.product_name}`)
    .filter(Boolean)
    .join(", ")
    .slice(0, 900);

  return sendTemplateMessage({
    phone,
    templateId: env.msg91WhatsAppOrderConfirmedTemplateId,
    variables: [
      order.order_number || order.orderNumber || order.id,
      storeName || order.store_name || "your store",
      itemSummary || "Your items",
      `Rs ${Number(order.total_amount || order.total || 0).toFixed(2)}`,
      order.estimated_delivery_time || "soon",
    ],
  });
}

export async function sendOrderStatusUpdate({ phone, orderNumber, status, storeName }) {
  const statusMessages = {
    confirmed: `Your order #${orderNumber} has been confirmed by ${storeName} and is being prepared.`,
    out_for_delivery: `Your order #${orderNumber} is on the way.`,
    delivered: `Your order #${orderNumber} has been delivered. Rate your experience?`,
    cancelled: `Your order #${orderNumber} has been cancelled. Refund will reflect in 2-4 hours.`,
  };

  return sendTemplateMessage({
    phone,
    templateId: env.msg91WhatsAppOrderStatusTemplateId,
    variables: [
      orderNumber,
      storeName || "BlipOut",
      statusMessages[status] || `Your order #${orderNumber} is now ${status}.`,
    ],
  });
}

export async function sendCustomInvoice({ phone, order, items = [], store, gstDetails = {} }) {
  const invoiceNumber = `BLIP-${order.order_number || order.orderNumber || order.id}`;
  const lineItems = items
    .map((item) => `${item.name || item.product_name} x ${item.quantity || item.qty || 1}`)
    .join(", ")
    .slice(0, 900);

  return sendTemplateMessage({
    phone,
    templateId: env.msg91WhatsAppInvoiceTemplateId,
    variables: [
      invoiceNumber,
      new Date(order.created_at || Date.now()).toLocaleDateString("en-IN"),
      store?.business_name || store?.name || "BlipOut Store",
      lineItems || "Order items",
      `Rs ${Number(order.total_amount || order.total || 0).toFixed(2)} GST ${gstDetails.total || 0}`,
    ],
  });
}

export async function sendSupportReply({ phone, ticketId, message }) {
  if (!phone) {
    return { sent: false, skipped: true, messageId: null };
  }
  return sendTemplateMessage({
    phone,
    templateId: env.msg91WhatsAppOrderStatusTemplateId,
    variables: [
      ticketId,
      "BlipOut Support",
      String(message || "We have replied to your support ticket.").slice(0, 900),
    ],
  });
}
