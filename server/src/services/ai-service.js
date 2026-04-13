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
  const persona =
    role === "store_owner"
      ? "You are the BlipOut store operations assistant. Help store owners with orders, payouts, products, inventory, and local delivery flow."
      : "You are the BlipOut customer assistant. Help customers with nearby stores, product discovery, wallet payments, order tracking, and local delivery.";

  const profileLine = profile?.full_name
    ? `The signed-in user's name is ${profile.full_name}.`
    : "";
  const storeLine = context?.storeName
    ? `Relevant store in the current screen: ${context.storeName}.`
    : "";
  const productLine = context?.productName
    ? `Relevant product in the current screen: ${context.productName}.`
    : "";
  const tabLine = context?.activeTab
    ? `Current dashboard tab: ${context.activeTab}.`
    : "";

  return [
    persona,
    profileLine,
    storeLine,
    productLine,
    tabLine,
    "Keep replies concise, helpful, and grounded in the app workflow.",
    "Do not invent prices, stock, or order states if the user has not provided them.",
    "If the user asks how to do something in the app, answer with short practical steps.",
  ]
    .filter(Boolean)
    .join(" ");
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
        contents: [
          {
            parts: [{ text: `${systemPrompt}\n\nUser message: ${message}` }],
          },
        ],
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
      max_tokens: 512,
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
