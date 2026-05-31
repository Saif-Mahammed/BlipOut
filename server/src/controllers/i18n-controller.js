import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import { getRedisClient } from "../lib/redis.js";

const SUPPORTED_LANGS = new Set(["te", "hi", "ta", "kn", "ml", "mr", "bn", "gu"]);
const CACHE_TTL = 60 * 60 * 24 * 30; // 30 days

const LANG_NAMES = {
  te: "Telugu",
  hi: "Hindi",
  ta: "Tamil",
  kn: "Kannada",
  ml: "Malayalam",
  mr: "Marathi",
  bn: "Bengali",
  gu: "Gujarati",
};

function cacheKey(lang, text) {
  // Simple hash: lang + base64 of text (truncated for key safety)
  const encoded = Buffer.from(text).toString("base64").slice(0, 40);
  return `i18n:${lang}:${encoded}`;
}

async function geminiTranslateBatch(texts, targetLang) {
  if (!env.geminiApiKey) return null;

  const langName = LANG_NAMES[targetLang] || targetLang;
  const numbered = texts.map((t, i) => `${i + 1}. ${t}`).join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.geminiApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Translate the following UI strings from English to ${langName}.
Rules:
- Keep brand names (BlipOut, Razorpay, WhatsApp, GST, UPI) unchanged
- Keep currency symbols (₹) unchanged
- Keep template variables like {{count}}, {{location}}, {{balance}} unchanged
- Return ONLY a numbered list matching the input numbering, nothing else
- Each line: "N. <translated text>"

Strings to translate:
${numbered}`,
            }],
          }],
          generationConfig: { maxOutputTokens: 2000, temperature: 0.1 },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;
    const json = await res.json();
    const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

    const lines = raw.split("\n").filter(Boolean);
    const result = {};
    for (const line of lines) {
      const match = line.match(/^(\d+)\.\s+(.+)/);
      if (match) {
        const idx = parseInt(match[1], 10) - 1;
        if (idx >= 0 && idx < texts.length) {
          result[texts[idx]] = match[2].trim();
        }
      }
    }
    return result;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

export async function translateBatch(req, res) {
  const { texts, lang } = req.body;

  if (!Array.isArray(texts) || texts.length === 0) throw new AppError("texts array required", 400);
  if (!lang || !SUPPORTED_LANGS.has(lang)) throw new AppError(`lang must be one of: ${[...SUPPORTED_LANGS].join(", ")}`, 400);
  if (texts.length > 200) throw new AppError("max 200 texts per request", 400);

  const redis = getRedisClient();
  const result = {};
  const uncached = [];

  // Check Redis cache for each string
  for (const text of texts) {
    if (!text || typeof text !== "string") continue;
    if (redis) {
      try {
        const cached = await redis.get(cacheKey(lang, text));
        if (cached) { result[text] = cached; continue; }
      } catch { /* cache miss */ }
    }
    uncached.push(text);
  }

  // Translate uncached strings in batches of 80 (Gemini context limit)
  const BATCH = 80;
  for (let i = 0; i < uncached.length; i += BATCH) {
    const batch = uncached.slice(i, i + BATCH);
    const translations = await geminiTranslateBatch(batch, lang);
    if (translations) {
      for (const [orig, translated] of Object.entries(translations)) {
        result[orig] = translated;
        // Cache each translation
        if (redis) {
          try { await redis.set(cacheKey(lang, orig), translated, "EX", CACHE_TTL); } catch { /* ok */ }
        }
      }
    } else {
      // Fallback: return originals for this batch
      for (const text of batch) result[text] = text;
    }
  }

  res.json({ success: true, data: result });
}
