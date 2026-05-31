import crypto from "crypto";
import { env } from "../config/env.js";
import { getCachedJson, setCachedJson } from "./cache-service.js";
import { normalizeLanguage } from "../middleware/language.js";

function cacheKey(lang, text) {
  const hash = crypto.createHash("sha256").update(String(text)).digest("hex");
  return `translate:${lang}:${hash}`;
}

export async function translateText(text, targetLang) {
  const lang = normalizeLanguage(targetLang);
  const source = String(text || "");

  if (!source || lang === "en" || !env.googleTranslateApiKey) {
    return source;
  }

  const key = cacheKey(lang, source);
  const cached = await getCachedJson(key);
  if (cached?.translatedText) {
    return cached.translatedText;
  }

  const url = new URL("https://translation.googleapis.com/language/translate/v2");
  url.searchParams.set("key", env.googleTranslateApiKey);

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      q: source,
      target: lang,
      format: "text",
    }),
  });

  if (!response.ok) {
    return source;
  }

  const payload = await response.json();
  const translatedText = payload?.data?.translations?.[0]?.translatedText || source;
  await setCachedJson(key, { translatedText }, 24 * 60 * 60);
  return translatedText;
}

export async function translateObject(obj, targetLang, fields = []) {
  const lang = normalizeLanguage(targetLang);
  if (!obj || lang === "en" || !fields.length) {
    return obj;
  }

  const translated = { ...obj };
  for (const field of fields) {
    if (translated[field]) {
      translated[field] = await translateText(translated[field], lang);
    }
  }
  return translated;
}

export async function translateArray(items, targetLang, fields = []) {
  const lang = normalizeLanguage(targetLang);
  if (!Array.isArray(items) || lang === "en") {
    return items;
  }
  return Promise.all(items.map((item) => translateObject(item, lang, fields)));
}
