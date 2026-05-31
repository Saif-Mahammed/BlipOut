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

async function getVendorForActor(actor) {
  const { rows } = await query(
    `
      select *
      from stores
      where owner_user_id = $1
        and deleted_at is null
      order by created_at asc
      limit 1
    `,
    [actor.profile.id],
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
  const model = process.env.GEMINI_VISION_MODEL || "gemini-2.5-pro";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.geminiApiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [
            {
              text: "You are a product cataloguing AI for BlipOut, an Indian hyperlocal commerce app. Analyze this product image and return ONLY valid JSON with these fields: { \"name\": string, \"description\": string (max 100 chars), \"price_suggestion\": number (INR), \"category\": string, \"tags\": string[], \"detected_text\": string, \"confidence\": \"high\"|\"medium\"|\"low\" }. Do not include markdown. Output raw JSON only.",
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
            text: "Analyze this product for BlipOut and return raw JSON only with name, description, price_suggestion, category, tags, detected_text, confidence.",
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

export async function scanProduct({ actor, imageBase64, mimeType }) {
  if (!(await getConfigBoolean("ai_scan_enabled", true))) {
    throw new AppError("AI product scan is disabled.", 403, "AI_SCAN_DISABLED");
  }
  const vendor = await getVendorForActor(actor);
  if (!vendor) throw new AppError("Vendor profile not found.", 404, "VENDOR_NOT_FOUND");

  const usage = await getRemainingScans(vendor.id);
  const paidEnabled = await getConfigBoolean("ai_scan_paid_enabled", true);
  if (usage.remaining <= 0 || (usage.freeRemaining <= 0 && !paidEnabled)) {
    throw new AppError("No AI product scans are available for this month.", 402, "AI_SCAN_LIMIT_REACHED");
  }

  const wasFree = usage.freeRemaining > 0;
  const amountCharged = wasFree ? 0 : await getConfigNumber("ai_scan_price_per_scan", 1);
  const provider = await getConfigValue("ai_scan_provider", "gemini");
  const fallback = await getConfigValue("ai_scan_fallback_provider", "openai");
  let providerUsed = provider;
  let result;
  let success = false;

  try {
    result = provider === "gemini"
      ? await callGeminiVision(imageBase64, mimeType)
      : await callOpenAIVision(imageBase64, mimeType);
    success = true;
  } catch (error) {
    if (fallback === "openai" && provider !== "openai") {
      providerUsed = "openai";
      result = await callOpenAIVision(imageBase64, mimeType);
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
        vendor.id,
        vendor.vendor_type || "KIRANA",
        providerUsed,
        wasFree,
        amountCharged,
        result?.confidence || null,
        result?.name || null,
        success,
      ],
    );
  }

  return result;
}
