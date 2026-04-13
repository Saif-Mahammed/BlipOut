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

function buildSystemPrompt({ role, profile, context }) {
  const isOwner = role === "store_owner";

  const persona = isOwner
    ? "You are BlipOut's intelligent store operations assistant. You have full visibility into this store's live data — orders, earnings, wallet, inventory, and settings. Give the store owner clear, direct answers based on the actual numbers they've shared."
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

  return lines.filter((l) => l !== null && l !== undefined).join("\n");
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

async function tryGemini({ systemPrompt, message }) {
  if (!env.geminiApiKey) return null;

  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.geminiApiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: message }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 768,
          temperature: 0.7,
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

async function tryGroq({ systemPrompt, message }) {
  if (!env.groqApiKey) return null;

  const res = await fetchWithTimeout("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.groqApiKey}`,
    },
    body: JSON.stringify({
      model: env.groqModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: message },
      ],
      max_tokens: 768,
      temperature: 0.7,
    }),
  });

  if (!res || !res.ok) return null;

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content?.trim() || "";
  return text ? { text, model: env.groqModel, provider: "groq" } : null;
}

// ── Public entry point ───────────────────────────────────────────────────────

export async function generateAssistantReply({ message, role, profile, context }) {
  if (!env.geminiApiKey && !env.groqApiKey) {
    throw new AppError(
      "No AI provider configured. Add GEMINI_API_KEY or GROQ_API_KEY to server/.env.",
      503,
      "AI_NOT_CONFIGURED"
    );
  }

  const systemPrompt = buildSystemPrompt({ role, profile, context });

  // Try Gemini first, fall back to Groq
  const result =
    (await tryGemini({ systemPrompt, message })) ||
    (await tryGroq({ systemPrompt, message }));

  if (!result) {
    throw new AppError(
      "Both Gemini and Groq returned empty responses. Check API keys and quota.",
      502,
      "AI_UPSTREAM_FAILED"
    );
  }

  return result;
}
