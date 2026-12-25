import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

const STORE_UPLOAD_DIR = path.resolve(process.cwd(), "server/uploads/stores");

function buildPrompt({ store, assetType, style, customPrompt }) {
  const name = String(store.business_name || "Neighborhood Store").trim();
  const category = String(store.category || "local retail and groceries").trim();
  const city = String(store.city || store.locality_name || "").trim();
  const styleDesc = String(style || "clean, bright, modern, welcoming commercial photography").trim();
  const extra = String(customPrompt || "").trim().slice(0, 260);

  if (assetType === "logo") {
    return [
      `Design a crisp, professional square brand logo icon for a local store called "${name}" selling ${category}.`,
      `Visual style: ${styleDesc}. Flat modern vector-like emblem centered on a solid bright background with generous padding, balanced colors, high contrast, easy to recognize at 48x48px.`,
      extra ? `Additional direction: ${extra}.` : "",
      "No watermarks, no tiny unreadable text, no cluttered background.",
    ].filter(Boolean).join(" ");
  }

  return [
    `Create a wide, inviting, high-resolution storefront banner photograph for a local shop called "${name}" offering ${category}${city ? ` in ${city}` : ""}.`,
    `Visual style: ${styleDesc}. Natural daylight, clean shelves or fresh display, vibrant appetizing colors, neat composition with clear center focus suitable for a 16:7 marketplace header.`,
    extra ? `Additional direction: ${extra}.` : "",
    "No distorted text, no watermarks, no logos overlaid in corners.",
  ].filter(Boolean).join(" ");
}

async function generateWithOpenAi(prompt, assetType) {
  if (!env.openaiApiKey) return null;
  const attempts = [
    { model: "gpt-image-1", size: assetType === "logo" ? "1024x1024" : "1536x1024" },
    { model: "dall-e-3", size: assetType === "logo" ? "1024x1024" : "1792x1024", response_format: "b64_json" },
  ];

  for (const body of attempts) {
    try {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.openaiApiKey}`,
        },
        body: JSON.stringify({ ...body, prompt, n: 1 }),
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const b64 = json?.data?.[0]?.b64_json;
      if (b64) return { buffer: Buffer.from(b64, "base64"), ext: "png", provider: `openai:${body.model}` };
      const url = json?.data?.[0]?.url;
      if (url) {
        const imgRes = await fetch(url, { signal: AbortSignal.timeout(20000) });
        if (imgRes.ok) {
          const arr = await imgRes.arrayBuffer();
          return { buffer: Buffer.from(arr), ext: "png", provider: `openai:${body.model}` };
        }
      }
    } catch {
      // Try next model/provider
    }
  }
  return null;
}

async function generateWithGemini(prompt, assetType) {
  if (!env.geminiApiKey) return null;
  const aspectRatio = assetType === "logo" ? "1:1" : "16:9";

  // Try Imagen 3 predict endpoint first
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(env.geminiApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1, aspectRatio },
        }),
        signal: AbortSignal.timeout(45000),
      },
    );
    if (res.ok) {
      const json = await res.json();
      const b64 = json?.predictions?.[0]?.bytesBase64Encoded;
      if (b64) return { buffer: Buffer.from(b64, "base64"), ext: "png", provider: "gemini:imagen-3" };
    }
  } catch {
    // Fall through
  }

  // Try Gemini native image generation
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
        }),
        signal: AbortSignal.timeout(45000),
      },
    );
    if (res.ok) {
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p) => p?.inlineData?.data);
      if (imgPart) {
        const mime = String(imgPart.inlineData.mimeType || "image/png");
        const ext = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : mime.includes("webp") ? "webp" : "png";
        return { buffer: Buffer.from(imgPart.inlineData.data, "base64"), ext, provider: "gemini:flash-image" };
      }
    }
  } catch {
    // Fall through
  }

  return null;
}

export async function generateStoreBrandImage({ store, assetType, style, customPrompt }) {
  if (!env.openaiApiKey && !env.geminiApiKey) {
    throw new AppError("AI image generation is not configured right now. Please upload a photo instead.", 503, "AI_NOT_CONFIGURED");
  }

  const prompt = buildPrompt({ store, assetType, style, customPrompt });
  const generated = (await generateWithOpenAi(prompt, assetType)) || (await generateWithGemini(prompt, assetType));

  if (!generated?.buffer?.length) {
    throw new AppError(
      "Could not generate an image right now. Please try again in a moment or upload a photo directly.",
      502,
      "AI_IMAGE_FAILED",
    );
  }

  await fs.mkdir(STORE_UPLOAD_DIR, { recursive: true });
  const filename = `${store.id}-${assetType}-ai-${crypto.randomBytes(6).toString("hex")}.${generated.ext}`;
  const fullPath = path.join(STORE_UPLOAD_DIR, filename);
  await fs.writeFile(fullPath, generated.buffer);

  return {
    assetUrl: `/uploads/stores/${filename}`,
    provider: generated.provider,
  };
}
