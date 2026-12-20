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
  en: "English",
  te: "Telugu (తెలుగు)",
  hi: "Hindi (हिंदी)",
  ur: "Urdu (اردو)",
  kn: "Kannada (ಕನ್ನಡ)",
  ml: "Malayalam (മലയാളം)",
  ta: "Tamil (தமிழ்)",
};

const STRICT_LANG_RULES = {
  te: "STRICT LANGUAGE LOCK: Always reply ONLY in natural, warm, everyday spoken Telugu (తెలుగు) using Telugu script. Write brand names phonetically in Telugu script so speech sounds native (BlipOut -> బ్లిప్ అవుట్, Aria -> ఆరియా, Razorpay -> రేజర్ పే, OTP -> ఓటీపీ). Do NOT switch to any other language until the user changes the language selector.",
  hi: "STRICT LANGUAGE LOCK: Always reply ONLY in natural, warm, everyday spoken Hindi (हिंदी) using Devanagari script. Write brand names phonetically in Devanagari so speech sounds native (BlipOut -> ब्लिप आउट, Aria -> आर्या, Razorpay -> रेज़रपे, OTP -> ओटीपी). Do NOT switch to any other language until the user changes the language selector.",
  ur: "STRICT LANGUAGE LOCK: Always reply ONLY in natural, warm, polite everyday spoken Urdu (اردو) using Urdu script. Write brand names phonetically in Urdu so speech sounds native (BlipOut -> بلِپ آؤٹ, Aria -> آریا, Razorpay -> ریزر پے, OTP -> او ٹی پی). Do NOT switch to any other language until the user changes the language selector.",
  kn: "STRICT LANGUAGE LOCK: Always reply ONLY in natural, warm, everyday spoken Kannada (ಕನ್ನಡ) using Kannada script. Write brand names phonetically in Kannada so speech sounds native (BlipOut -> ಬ್ಲಿಪ್ ಔಟ್, Aria -> ಆರಿಯಾ, Razorpay -> ರೇಜರ್ ಪೇ, OTP -> ಓಟಿಪಿ). Do NOT switch to any other language until the user changes the language selector.",
  ml: "STRICT LANGUAGE LOCK: Always reply ONLY in natural, warm, everyday spoken Malayalam (മലയാളം) using Malayalam script. Write brand names phonetically in Malayalam so speech sounds native (BlipOut -> ബ്ലിപ് ഔട്ട്, Aria -> ആരിയ, Razorpay -> റേസർ പേ, OTP -> ഒടിപി). Do NOT switch to any other language until the user changes the language selector.",
  ta: "STRICT LANGUAGE LOCK: Always reply ONLY in natural, warm, everyday spoken Tamil (தமிழ்) using Tamil script. Write brand names phonetically in Tamil so speech sounds native (BlipOut -> ப்ளிப் அவுட், Aria -> ஆரியா, Razorpay -> ரேசர்பே, OTP -> ஓடிபி). Do NOT switch to any other language until the user changes the language selector.",
  en: "STRICT LANGUAGE LOCK: Always reply ONLY in clear, warm, natural Indian English. Do NOT switch to any other language until the user changes the language selector.",
};

function buildSystemPrompt({ role, profile, context, language }) {
  const isOwner = role === "store_owner";

  const rawLang = String(language || "en").trim().toLowerCase().slice(0, 2);
  const normalizedLang = STRICT_LANG_RULES[rawLang] ? rawLang : "en";
  const langRule = STRICT_LANG_RULES[normalizedLang];

  const persona = isOwner
    ? `You are Aria from BlipOut, a warm, sharp, human-sounding store operations assistant. Keep answers directly useful, tailored to what was asked, natural, and conversational without bullet points or markdown. ${langRule}`
    : `You are Aria from BlipOut, a warm, friendly, human-sounding customer assistant. Keep answers directly useful, tailored to what was asked, natural, and conversational without bullet points or markdown. ${langRule}`;

  const lines = [persona, "Use only information included in trusted context below. Do not claim access to live account data unless it is present. BlipOut is a marketplace; each store may opt to arrange its own delivery. BlipOut does not assign, track, or verify delivery. For delivery questions, direct the user to the store. Do not promise a cancellation or refund in chat; the customer must confirm an eligible cancellation through the app, and backend policy determines refunds.", ""];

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

    if (Array.isArray(context?.pendingOrders) && context.pendingOrders.length)
      lines.push(`Current pending orders from live database: ${JSON.stringify(context.pendingOrders).slice(0, 1800)}.`);
    if (Array.isArray(context?.buyerInquiries) && context.buyerInquiries.length)
      lines.push(`Buyer inquiries waiting for the seller: ${JSON.stringify(context.buyerInquiries).slice(0, 1200)}.`);
    if (Array.isArray(context?.products) && context.products.length)
      lines.push(`Matching live inventory: ${JSON.stringify(context.products).slice(0, 1200)}.`);
    if (context?.storeHours)
      lines.push(`Store hours configured by owner: ${JSON.stringify(context.storeHours).slice(0, 500)}.`);
  }

  if (Array.isArray(context?.recentOrders) && context.recentOrders.length)
    lines.push(`Signed-in buyer's recent live orders: ${JSON.stringify(context.recentOrders).slice(0, 1800)}.`);
  if (Array.isArray(context?.matchingProducts) && context.matchingProducts.length)
    lines.push(`Matching live products and stock: ${JSON.stringify(context.matchingProducts).slice(0, 1200)}.`);
  if (Array.isArray(context?.nearbyStores) && context.nearbyStores.length)
    lines.push(`Available stores and hours: ${JSON.stringify(context.nearbyStores).slice(0, 1000)}.`);
  if (context?.deliveryPolicy) lines.push(context.deliveryPolicy);
  if (context?.refundPolicy) lines.push(context.refundPolicy);

  // Current navigation context
  if (context?.activeTab)
    lines.push(`Current dashboard tab: ${context.activeTab}.`);

  lines.push("");
  lines.push("Instructions:");
  lines.push("- Answer questions using the REAL numbers provided above. Never say 'I don't have access' if data was given.");
  lines.push("- If the user asks about their wallet, orders, or inventory, reference the actual values above.");
  lines.push("- For how-to questions, give short step-by-step guidance within the BlipOut app.");
  lines.push("- Be conversational, warm, friendly, and crisp — 1-3 short sentences max so voice replies feel quick and natural.");
  lines.push("- BlipOut is a local marketplace connecting customers with independent stores.");
  lines.push("- Wallet is the primary payment method — top it up via the Wallet tab, use it at checkout.");
  lines.push("- If asked about the user personally (name, balance, orders), answer from the context above.");
  lines.push("- Always show money in Indian rupees using the ₹ symbol. Never use dollars or USD.");

  const langName = normalizedLang && LANGUAGE_NAMES[normalizedLang];
  if (normalizedLang !== "en" && langName) {
    lines.push(`- CRITICAL: Every word of your response MUST be in natural spoken ${langName} (avoid stiff/bookish phrasing; write people's names and brand names like BlipOut/Aria phonetically in ${langName} script so pronunciation is crisp and native).`);
  } else {
    lines.push("- CRITICAL: Every word of your response MUST be in clean Indian English. Do not switch languages on your own.");
  }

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

function buildOpenAIHistory(recentConversation) {
  if (!Array.isArray(recentConversation) || recentConversation.length === 0) return [];
  return recentConversation.flatMap(({ message, reply }) => {
    const turns = [];
    if (message) turns.push({ role: "user", content: message });
    if (reply) turns.push({ role: "assistant", content: reply });
    return turns;
  });
}

async function tryOpenAI({ systemPrompt, message, history }) {
  if (!env.openaiApiKey) return null;
  const res = await fetchWithTimeout("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: env.openaiModel || "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        ...buildOpenAIHistory(history),
        { role: "user", content: message },
      ],
      max_tokens: 280,
      temperature: 0.4,
    }),
  });
  if (!res || !res.ok) return null;
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content?.trim() || "";
  return text ? { text, model: env.openaiModel || "gpt-4o-mini", provider: "openai" } : null;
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
  if (!env.openaiApiKey && !env.geminiApiKey && !env.groqApiKey) {
    throw new AppError("AI chat is not configured. Please try again later.", 503, "AI_SERVICE_NOT_CONFIGURED");
  }

  const systemPrompt = buildSystemPrompt({ role, profile, context, language });
  const history = Array.isArray(context?.recentConversation) ? context.recentConversation.slice(-6) : [];

  // OpenAI is primary; Gemini and Groq remain provider fallbacks.
  const result =
    (await tryOpenAI({ systemPrompt, message, history })) ||
    (await tryGemini({ systemPrompt, message, history })) ||
    (await tryGroq({ systemPrompt, message, history }));

  if (!result) {
    throw new AppError("AI chat is temporarily unavailable. Please try again.", 503, "AI_SERVICE_UNAVAILABLE");
  }

  return result;
}

const MODERATION_BLOCK_PATTERNS = [
  /\b(kill|murder|bomb|terrorist|rape|suicide|self[- ]harm)\b/i,
  /\b(scam|fraud|phishing|otp\s*share|credit\s*card\s*number)\b/i,
];

export async function moderateContentWithAi({ title = "", body = "", type = "community_post" }) {
  const combined = `${String(title || "").trim()}\n${String(body || "").trim()}`.trim();
  if (!combined) return { decision: "approved", reason: "Empty content", provider: "rule" };

  for (const pattern of MODERATION_BLOCK_PATTERNS) {
    if (pattern.test(combined)) {
      return { decision: "rejected", reason: "Matched safety policy rule", provider: "rule" };
    }
  }

  const systemPrompt = [
    `You are BlipOut's automated content moderator for ${type}.`,
    'Reply ONLY with JSON: {"decision":"approved"|"rejected"|"pending","reason":"short reason"}.',
    "Approve normal local commerce, food, grocery, neighborhood, or customer feedback posts.",
    "Reject hate speech, violence, scams, illegal goods, explicit sexual content, or spam.",
    "Use pending only if genuinely ambiguous.",
  ].join(" ");

  try {
    const aiResult =
      (await tryOpenAI({ systemPrompt, message: combined.slice(0, 2000), history: [] })) ||
      (await tryGemini({ systemPrompt, message: combined.slice(0, 2000), history: [] })) ||
      (await tryGroq({ systemPrompt, message: combined.slice(0, 2000), history: [] }));

    if (aiResult?.text) {
      const jsonMatch = aiResult.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (["approved", "rejected", "pending"].includes(parsed.decision)) {
          return {
            decision: parsed.decision,
            reason: String(parsed.reason || "AI moderation").slice(0, 200),
            provider: aiResult.provider,
          };
        }
      }
    }
  } catch (error) {
    console.warn("[ai-moderation:fallback]", error?.message || error);
  }

  return { decision: "pending", reason: "Queued for review", provider: "fallback" };
}
