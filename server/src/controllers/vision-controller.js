import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const VISION_MODEL = process.env.OLLAMA_VISION_MODEL || "moondream";

async function ollamaGenerate({ model, prompt, images }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, images, stream: false }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.response?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function geminiAnalyzeImage({ imageBase64, mimeType }) {
  if (!env.geminiApiKey) return null;
  const cleanBase64 = String(imageBase64 || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, "");
  const modelsToTry = [...new Set([env.geminiModel, "gemini-2.5-flash", "gemini-2.0-flash"].filter(Boolean))];
  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${env.geminiApiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{
              parts: [
                {
                  inline_data: { mime_type: mimeType || "image/jpeg", data: cleanBase64 },
                },
                {
                  text: `You are a product catalog assistant for a hyperlocal Indian grocery, street-cart (thela), and retail store.

Analyze this product image and extract the following details. Return ONLY a valid JSON object with these exact fields:
{
  "name": "product name (short, 1-5 words)",
  "price": number (price in INR, estimate if not visible, e.g. 40),
  "description": "one sentence description",
  "category": "one of: Groceries, Vegetables, Fruits, Dairy, Snacks, Beverages, Personal Care, Household, Electronics, Clothing, Other",
  "unit": "one of: piece, kg, g, litre, ml, dozen, pack"
}

If the price is not visible on the product, estimate a reasonable retail price in Indian Rupees.
Return only the JSON object, no other text.`,
                },
              ],
            }],
            generationConfig: { maxOutputTokens: 350, temperature: 0.2 },
          }),
          signal: controller.signal,
        },
      );
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) continue;
      return JSON.parse(match[0]);
    } catch {
      // Try next fallback model
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}

async function groqAnalyzeImage({ imageBase64, mimeType }) {
  if (!env.groqApiKey) return null;
  const cleanBase64 = String(imageBase64 || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, "");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      body: JSON.stringify({
        model: process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
        messages: [{
          role: "user",
          content: [
            {
              type: "text",
              text: "Analyze this retail/grocery/street-cart product image. Return ONLY a JSON object with fields: name, price (number in INR), description (one sentence), category (Groceries, Vegetables, Fruits, Dairy, Snacks, Beverages, Personal Care, Household, Electronics, Clothing, Other), unit (piece, kg, g, litre, ml, dozen, pack).",
            },
            {
              type: "image_url",
              image_url: { url: `data:${mimeType || "image/jpeg"};base64,${cleanBase64}` },
            },
          ],
        }],
        max_tokens: 350,
        temperature: 0.2,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content?.trim() || "";
    const match = text.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function openaiAnalyzeImage({ imageBase64, mimeType }) {
  if (!env.openaiApiKey) return null;
  const cleanBase64 = String(imageBase64 || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, "");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_VISION_MODEL || env.openaiModel || "gpt-4o-mini",
        messages: [{
          role: "user",
          content: [
            {
              type: "text",
              text: `You are a product catalog assistant for a hyperlocal Indian grocery, street-cart (thela), and retail store.

Analyze this product image and extract the following details. Return ONLY a valid JSON object with these exact fields:
{
  "name": "product name (short, 1-5 words)",
  "price": number (price in INR, estimate if not visible, e.g. 40),
  "description": "one sentence description",
  "category": "one of: Groceries, Vegetables, Fruits, Dairy, Snacks, Beverages, Personal Care, Household, Electronics, Clothing, Other",
  "unit": "one of: piece, kg, g, litre, ml, dozen, pack"
}

If the price is not visible on the product, estimate a reasonable retail price in Indian Rupees.
Return only the JSON object, no other text.`,
            },
            {
              type: "image_url",
              image_url: { url: `data:${mimeType || "image/jpeg"};base64,${cleanBase64}` },
            },
          ],
        }],
        max_tokens: 350,
        temperature: 0.2,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content?.trim() || "";
    const match = text.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function analyzeProductImage(req, res) {
  const { imageBase64, mimeType } = req.body;
  if (!imageBase64) throw new AppError("imageBase64 is required", 400);

  // Try OpenAI first, then Gemini, then Groq Vision, then local Ollama/moondream
  let product = await openaiAnalyzeImage({ imageBase64, mimeType });
  if (!product) {
    product = await geminiAnalyzeImage({ imageBase64, mimeType });
  }
  if (!product) {
    product = await groqAnalyzeImage({ imageBase64, mimeType });
  }

  if (!product) {
    // Fallback: use Ollama moondream
    const raw = await ollamaGenerate({
      model: VISION_MODEL,
      prompt: `Describe this product for a store catalog. What is it called, what does it look like, and what category does it belong to? Give a very short answer.`,
      images: [imageBase64],
    });
    if (raw) {
      product = {
        name: raw.split(".")[0].replace(/^(This is |I see )/i, "").trim().slice(0, 60),
        description: raw.slice(0, 200),
        category: "Other",
        price: 0,
        unit: "piece",
      };
    }
  }

  if (!product) throw new AppError("Could not analyze image. Please try again.", 422);

  res.json({ success: true, data: product });
}

export async function transcribeProductVoice(req, res) {
  const { text, language } = req.body;
  if (!text || !text.trim()) throw new AppError("text is required", 400);

  if (!env.openaiApiKey && !env.geminiApiKey) throw new AppError("AI not configured", 503);

  const langHint = language && language !== "en"
    ? `The user spoke in ${language}. The text may be in that language.`
    : "";

  const prompt = `Extract product details from this voice description for an Indian retail store.
${langHint}
Voice input: "${text}"

Return ONLY a valid JSON object:
{
  "name": "product name",
  "price": number (in INR, 0 if not mentioned),
  "description": "short description",
  "category": "one of: Groceries, Vegetables, Fruits, Dairy, Snacks, Beverages, Personal Care, Household, Electronics, Clothing, Other",
  "unit": "one of: piece, kg, g, litre, ml, dozen, pack",
  "quantity": number (stock quantity, default 100 if not mentioned)
}

Return only the JSON, no other text.`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    let rawText = "";
    if (env.openaiApiKey) {
      const openaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: env.openaiModel || "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 300,
          temperature: 0.1,
        }),
        signal: controller.signal,
      });
      if (openaiRes.ok) {
        const json = await openaiRes.json();
        rawText = json?.choices?.[0]?.message?.content?.trim() || "";
      }
    }

    if (!rawText && env.geminiApiKey) {
      const geminiModel = env.geminiModel || "gemini-2.5-flash";
      const res2 = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${env.geminiApiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 300, temperature: 0.1 },
          }),
          signal: controller.signal,
        },
      );
      if (res2.ok) {
        const json = await res2.json();
        rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
      }
    }

    clearTimeout(timeout);
    if (!rawText) throw new AppError("AI service error", 502);
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) throw new AppError("Could not parse product details", 422);
    const product = JSON.parse(match[0]);
    res.json({ success: true, data: product });
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof AppError) throw err;
    throw new AppError("Failed to process voice input", 502);
  }
}
