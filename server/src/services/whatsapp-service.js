import dns from "node:dns";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

dns.setDefaultResultOrder("ipv4first");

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

function getProviderMessage(data) {
  if (!data || typeof data !== "object") return null;
  const raw = data.errors || data.error || data.message || data.apiError || data.description;
  if (Array.isArray(raw)) return raw.map((item) => String(item)).join(", ");
  if (raw && typeof raw === "object") return JSON.stringify(raw).slice(0, 500);
  return raw ? String(raw).slice(0, 500) : null;
}

function sanitizeProviderResponse(data) {
  if (!data || typeof data !== "object") return null;
  return {
    status: data.status || null,
    hasError: data.hasError ?? null,
    code: data.code || null,
    apiError: data.apiError || null,
    message: getProviderMessage(data),
  };
}

function buildWhatsAppError({ response, data }) {
  const statusCode = Number(response?.status || 502);
  const details = sanitizeProviderResponse(data);
  const providerMessage = details?.message;

  if (statusCode === 401 || statusCode === 403) {
    return new AppError(
      "WhatsApp OTP provider is not authorized. Please check MSG91 credentials.",
      503,
      "WHATSAPP_PROVIDER_UNAUTHORIZED",
      details,
    );
  }

  if (statusCode === 429) {
    return new AppError(
      "WhatsApp OTP provider is rate limited. Please try again shortly.",
      503,
      "WHATSAPP_PROVIDER_RATE_LIMITED",
      details,
    );
  }

  return new AppError(
    providerMessage || "Could not send WhatsApp message.",
    statusCode >= 500 ? 502 : 400,
    "WHATSAPP_SEND_FAILED",
    details,
  );
}

function buildTemplateComponents({ variables = [], button, buttonUrl }) {
  const components = {};
  variables.forEach((variable, index) => {
    if (variable == null || variable === "") return;
    components[`body_${index + 1}`] = {
      type: "text",
      value: String(variable),
    };
  });

  if (button) {
    components.button_1 = button;
  } else if (buttonUrl) {
    components.button_1 = { subtype: "url", type: "text", value: buttonUrl };
  }

  return components;
}

function createTimeoutSignal(timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => clearTimeout(timeout) };
}

async function postToMsg91(payload) {
  const attempts = Math.max(1, env.msg91WhatsAppRetries + 1);
  let lastError = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const timeout = createTimeoutSignal(env.msg91WhatsAppTimeoutMs);
    try {
      const response = await fetch(env.msg91WhatsAppBaseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authkey: env.msg91AuthKey,
        },
        body: JSON.stringify(payload),
        signal: timeout.signal,
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        return data;
      }

      lastError = buildWhatsAppError({ response, data });
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (error) {
      lastError = error;
    } finally {
      timeout.clear();
    }

    if (attempt < attempts) {
      await new Promise((resolve) => setTimeout(resolve, 180 * attempt));
    }
  }

  if (lastError?.name === "AbortError") {
    throw new AppError(
      "WhatsApp provider timed out.",
      504,
      "WHATSAPP_SEND_TIMEOUT",
    );
  }

  throw lastError instanceof AppError
    ? lastError
    : new AppError("Could not send WhatsApp message.", 502, "WHATSAPP_SEND_FAILED");
}

async function recipientAllowsWhatsApp(phone) {
  const recipient = normalizeMsg91Recipient(phone);
  if (!recipient) return false;

  const result = await query(
    `
      select coalesce(whatsapp_notifications_enabled, true) as enabled
      from profiles
      where regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = $1
      order by updated_at desc
      limit 1
    `,
    [recipient],
  );

  return result.rowCount ? result.rows[0].enabled !== false : true;
}

async function sendTemplateMessage({
  phone,
  templateId,
  language = "en",
  variables = [],
  buttonUrl,
  button,
  respectOptOut = true,
}) {
  if (templateId && !/^[A-Za-z0-9_-]{1,128}$/.test(templateId)) {
    throw new AppError("MSG91 WhatsApp template name is invalid.", 500, "MSG91_TEMPLATE_INVALID");
  }
  if (!assertWhatsAppConfig(templateId)) {
    return { sent: false, messageId: null, skipped: true };
  }

  const recipient = normalizeMsg91Recipient(phone);
  if (!recipient) {
    throw new AppError("WhatsApp recipient phone number is required.", 400, "WHATSAPP_PHONE_REQUIRED");
  }

  if (respectOptOut && !(await recipientAllowsWhatsApp(phone))) {
    return { sent: false, messageId: null, skipped: true, optOut: true };
  }

  const template = {
    name: templateId,
    language: {
      code: language === "hi" ? "hi" : "en",
      policy: "deterministic",
    },
    to_and_components: [
      {
        to: [recipient],
        components: buildTemplateComponents({ variables, button, buttonUrl }),
      },
    ],
  };

  if (env.msg91WhatsAppNamespace) {
    template.namespace = env.msg91WhatsAppNamespace;
  }

  const payload = {
    integrated_number: env.msg91WhatsAppSender,
    content_type: "template",
    payload: {
      messaging_product: "whatsapp",
      type: "template",
      template,
    },
  };

  const data = await postToMsg91(payload);

  return {
    sent: true,
    messageId: data.request_id || data.message_id || data.id || null,
  };
}

export async function sendWhatsAppOtp({ phone, otp, language = "en" }) {
  return sendTemplateMessage({
    phone,
    templateId: env.msg91WhatsAppOtpTemplateId,
    language,
    variables: [otp],
    button: { subtype: "url", type: "text", value: otp },
    respectOptOut: false,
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
