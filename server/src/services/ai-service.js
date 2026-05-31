import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

const AI_REQUEST_TIMEOUT_MS = 12000;

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

const LANGUAGE_NAMES = {
  te: "Telugu (తెలుగు)",
  hi: "Hindi (हिंदी)",
  ta: "Tamil (தமிழ்)",
  kn: "Kannada (ಕನ್ನಡ)",
  ml: "Malayalam (മലയാളം)",
  mr: "Marathi (मराठी)",
  bn: "Bengali (বাংলা)",
  gu: "Gujarati (ગુજરાતી)",
};

function buildSystemPrompt({ role, profile, context, language }) {
  const isOwner = role === "store_owner";
  const isDeliveryPartner =
    role === "delivery_partner" || role === "local_mobility_provider";

  const persona = isOwner
    ? "You are BlipOut's intelligent store operations assistant. You have full visibility into this store's live data — orders, earnings, wallet, inventory, and settings. Give the store owner clear, direct answers based on the actual numbers they've shared."
    : isDeliveryPartner
      ? "You are BlipOut's intelligent delivery operations assistant. You help the rider with pickups, proof steps, route progress, payouts, and delivery notes using the real order context they've shared."
      : "You are BlipOut's intelligent customer assistant. You have full visibility into this customer's account — wallet balance, order history, cart, and nearby stores. Give clear, direct answers based on the actual data they've shared.";

  const lines = [persona, ""];

  // Who is logged in
  const name = profile?.full_name || context?.userName || null;
  if (name) lines.push(`Signed-in user: ${name}.`);

  // === CUSTOMER CONTEXT ===
  if (!isOwner) {
    if (context?.walletBalance != null)
      lines.push(`Wallet balance: ₹${Number(context.walletBalance).toLocaleString("en-IN")}.`);

    if (context?.cartItemCount != null && context.cartItemCount > 0)
      lines.push(`Items currently in cart: ${context.cartItemCount}.`);

    if (context?.cartTotal != null && context.cartTotal > 0)
      lines.push(`Cart total: ₹${Number(context.cartTotal).toLocaleString("en-IN")}.`);

    if (context?.scheduledOrderCount != null)
      lines.push(`Active/scheduled orders: ${context.scheduledOrderCount}.`);

    if (context?.pastOrderCount != null)
      lines.push(`Past completed orders: ${context.pastOrderCount}.`);

    if (context?.nearbyStoreCount != null)
      lines.push(`Nearby stores available: ${context.nearbyStoreCount}.`);

    if (context?.recentOrderName)
      lines.push(`Most recent order: "${context.recentOrderName}" — ₹${context.recentOrderTotal ?? "?"} (${context.recentOrderStatus ?? "unknown status"}).`);

    if (context?.storeName)
      lines.push(`Store currently being viewed: ${context.storeName}.`);

    if (context?.productName)
      lines.push(`Product currently being viewed: ${context.productName}.`);
  }

  // === STORE OWNER CONTEXT ===
  if (isOwner) {
    if (context?.storeName)
      lines.push(`Store name: ${context.storeName}.`);

    if (context?.walletBalance != null)
      lines.push(`Store wallet / earnings balance: ₹${Number(context.walletBalance).toLocaleString("en-IN")}.`);

    if (context?.pendingOrderCount != null)
      lines.push(`Orders pending action: ${context.pendingOrderCount}.`);

    if (context?.totalOrderCount != null)
      lines.push(`Total orders received today/all-time: ${context.totalOrderCount}.`);

    if (context?.earnings != null)
      lines.push(`Total earnings shown on dashboard: ₹${Number(context.earnings).toLocaleString("en-IN")}.`);

    if (context?.inventoryCount != null)
      lines.push(`Products in inventory: ${context.inventoryCount}.`);

    if (context?.lowStockCount != null && context.lowStockCount > 0)
      lines.push(`Products with low/zero stock: ${context.lowStockCount}.`);

    if (context?.availableProductCount != null)
      lines.push(`Products currently in-stock and available: ${context.availableProductCount}.`);
  }

  if (isDeliveryPartner) {
    if (context?.selectedOrderNumber)
      lines.push(`Current order number: ${context.selectedOrderNumber}.`);

    if (context?.selectedOrderStatus)
      lines.push(`Current order status: ${context.selectedOrderStatus}.`);

    if (context?.activeTab)
      lines.push(`Current rider tab: ${context.activeTab}.`);
  }

  // Current navigation context
  if (context?.activeTab)
    lines.push(`Current dashboard tab: ${context.activeTab}.`);

  lines.push("");
  lines.push("Instructions:");
  lines.push("- Answer questions using the REAL numbers provided above. Never say 'I don't have access' if data was given.");
  lines.push("- If the user asks about their wallet, orders, or inventory, reference the actual values above.");
  lines.push("- For how-to questions, give short step-by-step guidance within the BlipOut app.");
  lines.push("- Be conversational, warm, and concise — 2-4 sentences max unless a list is genuinely needed.");
  lines.push("- BlipOut is a hyperlocal delivery platform connecting customers, local stores, and delivery partners.");
  lines.push("- Wallet is the primary payment method — top it up via the Wallet tab, use it at checkout.");
  lines.push("- If asked about the user personally (name, balance, orders), answer from the context above.");
  lines.push("- Always show money in Indian rupees using the ₹ symbol. Never use dollars or USD.");

  const langName = language && LANGUAGE_NAMES[language];
  if (langName) {
    lines.push(`- IMPORTANT: The user's interface is in ${langName}. Respond ONLY in ${langName}. Do not use English except for brand names like BlipOut, Razorpay, and WhatsApp.`);
  }

  return lines.filter((l) => l !== null && l !== undefined).join("\n");
}

function buildFallbackReply({ message, role, context }) {
  const normalizedMessage = String(message || "").toLowerCase();
  const isDeliveryPartner =
    role === "delivery_partner" || role === "local_mobility_provider";

  if (role === "customer") {
    if (normalizedMessage.includes("wallet")) {
      return `Your wallet balance is ₹${Number(context?.walletBalance || 0).toLocaleString("en-IN")}. You can top up from the wallet section and use it directly at checkout.`;
    }
    if (normalizedMessage.includes("cart")) {
      return `You currently have ${Number(context?.cartItemCount || 0)} item${Number(context?.cartItemCount || 0) === 1 ? "" : "s"} in your cart${context?.cartTotal ? ` worth about ₹${Number(context.cartTotal).toLocaleString("en-IN")}` : ""}.`;
    }
    if (normalizedMessage.includes("store") || normalizedMessage.includes("nearby")) {
      return `There are ${Number(context?.nearbyStoreCount || 0)} nearby stores available${context?.nearbyStoreNames ? `, including ${context.nearbyStoreNames}` : ""}.`;
    }
    if (normalizedMessage.includes("order")) {
      return `You have ${Number(context?.activeOrderCount || context?.scheduledOrderCount || 0)} active order${Number(context?.activeOrderCount || context?.scheduledOrderCount || 0) === 1 ? "" : "s"} right now${context?.recentOrderStore ? `, and your most recent store was ${context.recentOrderStore}` : ""}.`;
    }
    return `I can help with your wallet, cart, nearby stores, and order tracking. Right now you have ${Number(context?.nearbyStoreCount || 0)} nearby stores and ₹${Number(context?.walletBalance || 0).toLocaleString("en-IN")} in your wallet.`;
  }

  if (isDeliveryPartner) {
    if (normalizedMessage.includes("proof")) {
      return "Upload pickup proof before you leave the store, then add the handover proof before marking the delivery complete.";
    }
    if (normalizedMessage.includes("pickup") || normalizedMessage.includes("route")) {
      return `This order is currently ${context?.selectedOrderStatus || "in progress"}. Open the order, confirm the pickup, and move it forward from the rider board.`;
    }
    if (normalizedMessage.includes("payout")) {
      return "Your payout is shown per order on the rider dashboard, and it is always displayed in ₹.";
    }
    return `I can help with pickup steps, proofs, rider notes, and delivery progress. Right now this order is ${context?.selectedOrderStatus || "live"}${context?.selectedOrderNumber ? ` for ${context.selectedOrderNumber}` : ""}.`;
  }

  return "I can help with orders, payouts, inventory, and store operations. Ask about pending orders, low stock, or customer updates.";
}

// ── Gemini ──────────────────────────────────────────────────────────────────

function extractGeminiText(json) {
  return (
    json?.candidates?.[0]?.content?.parts
      ?.map((p) => p?.text || "")
      .join("")
      .trim() || ""
  );
}

function buildGeminiHistory(recentConversation) {
  if (!Array.isArray(recentConversation) || recentConversation.length === 0) return [];
  return recentConversation.flatMap(({ message, reply }) => {
    const turns = [];
    if (message) turns.push({ role: "user", parts: [{ text: message }] });
    if (reply) turns.push({ role: "model", parts: [{ text: reply }] });
    return turns;
  });
}

function buildGroqHistory(recentConversation) {
  if (!Array.isArray(recentConversation) || recentConversation.length === 0) return [];
  return recentConversation.flatMap(({ message, reply }) => {
    const turns = [];
    if (message) turns.push({ role: "user", content: message });
    if (reply) turns.push({ role: "assistant", content: reply });
    return turns;
  });
}

async function tryGemini({ systemPrompt, message, history }) {
  if (!env.geminiApiKey) return null;

  const contents = [
    ...buildGeminiHistory(history),
    { role: "user", parts: [{ text: message }] },
  ];

  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.geminiApiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          maxOutputTokens: 900,
          temperature: 0.75,
        },
      }),
    }
  );

  if (!res || !res.ok) return null;

  const json = await res.json();
  const text = extractGeminiText(json);
  return text ? { text, model: env.geminiModel, provider: "gemini" } : null;
}

// ── Groq (OpenAI-compatible) ─────────────────────────────────────────────────

async function tryGroq({ systemPrompt, message, history }) {
  if (!env.groqApiKey) return null;

  const messages = [
    { role: "system", content: systemPrompt },
    ...buildGroqHistory(history),
    { role: "user", content: message },
  ];

  const res = await fetchWithTimeout("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.groqApiKey}`,
    },
    body: JSON.stringify({
      model: env.groqModel,
      messages,
      max_tokens: 900,
      temperature: 0.75,
    }),
  });

  if (!res || !res.ok) return null;

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content?.trim() || "";
  return text ? { text, model: env.groqModel, provider: "groq" } : null;
}

// ── Public entry point ───────────────────────────────────────────────────────

export async function generateAssistantReply({ message, role, language, profile, context }) {
  if (!env.geminiApiKey && !env.groqApiKey) {
    return {
      text: buildFallbackReply({ message, role, context }),
      model: "blipout-fallback",
      provider: "local",
    };
  }

  const systemPrompt = buildSystemPrompt({ role, profile, context, language });
  const history = Array.isArray(context?.recentConversation) ? context.recentConversation.slice(-6) : [];

  // Try Gemini first, fall back to Groq
  const result =
    (await tryGemini({ systemPrompt, message, history })) ||
    (await tryGroq({ systemPrompt, message, history }));

  if (!result) {
    return {
      text: buildFallbackReply({ message, role, context }),
      model: "blipout-fallback",
      provider: "local",
    };
  }

  return result;
}
