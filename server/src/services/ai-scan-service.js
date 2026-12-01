import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import {
  getConfigBoolean,
  getConfigNumber,
  getConfigValue,
} from "./platform-config-service.js";

function parseJsonPayload(text) {
  const cleaned = String(text || "").trim().replace(/^```json\s*|\s*```$/g, "");
  return JSON.parse(cleaned);
}

async function getVendorForActor(actor, storeId) {
  const { rows } = await query(
    `
      select *
      from stores
      where owner_user_id = $1
        and ($2::uuid is null or id = $2)
        and deleted_at is null
      order by created_at asc
      limit 1
    `,
    [actor.profile.id, storeId || null],
  );
  return rows[0] || null;
}

async function countMonthlyScans(vendorId) {
  const { rows } = await query(
    `
      select count(*)::int as n
      from vendor_scan_log
      where vendor_id = $1
        and scanned_at >= date_trunc('month', now())
    `,
    [vendorId],
  );
  return rows[0]?.n || 0;
}

async function callGeminiVision(imageBase64, mimeType) {
  if (!env.geminiApiKey) {
    throw new Error("Gemini is not configured.");
  }
  const model = process.env.GEMINI_VISION_MODEL || env.geminiModel;
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.geminiApiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [
            {
              text: "Read the visible product label for a store inventory draft. Return only JSON with fields name, brand, description, barcode, pack_size, unit, mrp_inr, price_suggestion_inr, category, tags, detected_text, confidence. Never invent a barcode, brand, MRP, or pack size; use null when unreadable. A retail price suggestion may be estimated only when MRP is not visible, and must remain a suggestion. Use confidence high, medium, or low. Do not infer stock quantity, tax, ingredients, expiry date, safety claims, or certifications from an image. Output raw JSON without markdown.",
            },
            { inline_data: { mime_type: mimeType, data: imageBase64 } },
          ],
        }],
      }),
    },
  );
  if (!response.ok) throw new Error("Gemini vision scan failed.");
  const data = await response.json();
  return parseJsonPayload(data?.candidates?.[0]?.content?.parts?.[0]?.text);
}

async function callOpenAIVision(imageBase64, mimeType) {
  if (!env.openaiApiKey) {
    throw new Error("OpenAI vision fallback is not configured.");
  }
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || "gpt-4o",
      messages: [{
        role: "user",
        content: [
          {
            type: "text",
            text: "Read a retail product label. Return JSON fields name, brand, description, barcode, pack_size, unit, mrp_inr, price_suggestion_inr, category, tags, detected_text, confidence. Never invent a barcode, brand, MRP, or pack size; use null if unreadable. Mark any estimated price only as a suggestion. Never infer stock, tax, ingredients, expiry, safety, or certifications from an image.",
          },
          {
            type: "image_url",
            image_url: { url: `data:${mimeType};base64,${imageBase64}` },
          },
        ],
      }],
    }),
  });
  if (!response.ok) throw new Error("OpenAI vision scan failed.");
  const data = await response.json();
  return parseJsonPayload(data?.choices?.[0]?.message?.content);
}

export async function getRemainingScans(vendorId) {
  const freeLimit = await getConfigNumber("ai_scan_free_scans_per_vendor_per_month", 10);
  const maxLimit = await getConfigNumber("ai_scan_max_scans_per_vendor_per_month", 500);
  const used = await countMonthlyScans(vendorId);
  return {
    used,
    freeLimit,
    maxLimit,
    freeRemaining: Math.max(0, freeLimit - used),
    remaining: Math.max(0, maxLimit - used),
  };
}

function normalizeScanResult(value) {
  const name = String(value?.name || "").trim().slice(0, 120);
  if (name.length < 2) throw new AppError("The product label could not be read clearly. Try a sharper photo.", 422, "AI_SCAN_PRODUCT_UNCLEAR");
  const numericOrNull = (candidate) => {
    const amount = Number(candidate);
    return candidate != null && Number.isFinite(amount) && amount >= 0 ? amount : null;
  };
  return {
    name,
    brand: String(value?.brand || "").trim().slice(0, 100) || null,
    description: String(value?.description || "").trim().slice(0, 500),
    barcode: String(value?.barcode || "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 80) || null,
    pack_size: String(value?.pack_size || "").trim().slice(0, 80) || null,
    unit: String(value?.unit || "unit").trim().slice(0, 32) || "unit",
    mrp_inr: numericOrNull(value?.mrp_inr),
    price_suggestion_inr: numericOrNull(value?.price_suggestion_inr),
    category: String(value?.category || "Other").trim().slice(0, 80),
    tags: Array.isArray(value?.tags) ? value.tags.map((tag) => String(tag).trim().slice(0, 40)).filter(Boolean).slice(0, 10) : [],
    detected_text: String(value?.detected_text || "").trim().slice(0, 1200),
    confidence: ["high", "medium", "low"].includes(value?.confidence) ? value.confidence : "low",
  };
}

export async function scanProduct({ actor, imageBase64, mimeType, storeId }) {
  if (storeId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(storeId))) {
    throw new AppError("Store ID must be a valid UUID.", 400, "STORE_ID_INVALID");
  }
  if (!(await getConfigBoolean("ai_scan_enabled", true))) {
    throw new AppError("AI product scan is disabled.", 403, "AI_SCAN_DISABLED");
  }
  const vendor = await getVendorForActor(actor, storeId);
  const vendorId = vendor?.id || (actor?.profile?.default_role === "thela_vendor" ? actor.profile.id : null);
  if (!vendorId) throw new AppError("Vendor profile not found.", 404, "VENDOR_NOT_FOUND");

  const normalizedImage = String(imageBase64 || "").replace(/^data:image\/[a-zA-Z+.-]+;base64,/i, "");
  if (!normalizedImage || normalizedImage.length > 12_000_000) {
    throw new AppError("The product image is empty or too large.", 413, "AI_SCAN_IMAGE_INVALID");
  }
  const usage = await getRemainingScans(vendorId);
  const paidEnabled = await getConfigBoolean("ai_scan_paid_enabled", true);
  if (usage.remaining <= 0 || (usage.freeRemaining <= 0 && !paidEnabled)) {
    throw new AppError("No AI product scans are available for this month.", 402, "AI_SCAN_LIMIT_REACHED");
  }

  const wasFree = usage.freeRemaining > 0;
  const amountCharged = wasFree ? 0 : await getConfigNumber("ai_scan_price_per_scan", 1);
  const provider = env.openaiApiKey ? "openai" : await getConfigValue("ai_scan_provider", "gemini");
  const fallback = await getConfigValue("ai_scan_fallback_provider", env.openaiApiKey ? "gemini" : "openai");
  const scanWithProvider = (selectedProvider) => selectedProvider === "openai"
    ? callOpenAIVision(normalizedImage, mimeType)
    : callGeminiVision(normalizedImage, mimeType);
  let providerUsed = provider;
  let result;
  let success = false;

  try {
    result = await scanWithProvider(provider);
    success = true;
  } catch (error) {
    if (["openai", "gemini"].includes(fallback) && fallback !== provider) {
      providerUsed = fallback;
      result = await scanWithProvider(fallback);
      success = true;
    } else {
      throw error;
    }
  } finally {
    await query(
      `
        insert into vendor_scan_log (
          vendor_id, vendor_type, provider_used, was_free, amount_charged,
          confidence, product_name_detected, success
        )
        values ($1,$2,$3,$4,$5,$6,$7,$8)
      `,
      [
        vendorId,
        vendor?.vendor_type || (actor?.profile?.default_role === "thela_vendor" ? "THELA" : "KIRANA"),
        providerUsed,
        wasFree,
        amountCharged,
        result?.confidence || null,
        result?.name || null,
        success,
      ],
    );
  }

  return normalizeScanResult(result);
}
