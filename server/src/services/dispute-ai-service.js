import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

const FALLBACK_QUESTIONS = [
  {
    id: "issue_category",
    question: "Which best describes the main issue?",
    options: ["Missing item(s)", "Wrong item delivered", "Damaged / spoiled item", "Quality or quantity mismatch", "Late or not delivered"],
  },
  {
    id: "affected_scope",
    question: "How much of the order was affected?",
    options: ["One item", "Multiple items", "Entire order"],
  },
  {
    id: "packaging_state",
    question: "How was the packaging when you received it?",
    options: ["Intact & sealed", "Opened / tampered", "Leaking or crushed", "Never received"],
  },
  {
    id: "preferred_resolution",
    question: "What resolution would you prefer?",
    options: ["Full refund to wallet/source", "Partial refund for affected items", "Immediate replacement from store", "Store callback first"],
  },
];

async function callOpenAiJson({ systemPrompt, userPrompt, maxTokens = 700 }) {
  if (!env.openaiApiKey) return null;
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: env.openaiModel || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: maxTokens,
      temperature: 0.4,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) return null;
  return JSON.parse(content);
}

export async function generateDisputeQuestions({ whatHappened, orderNumber, itemsSummary }) {
  const cleanWhat = String(whatHappened || "").trim();
  if (cleanWhat.length < 3) {
    throw new AppError("Please briefly tell us what happened first.", 400, "WHAT_HAPPENED_REQUIRED");
  }

  const systemPrompt = [
    "You are BlipOut's AI dispute intake specialist.",
    "Given what the customer said happened and their order context, generate between 3 and 7 short, clear multiple-choice questions to gather exact facts for the seller and support team.",
    'Return ONLY JSON in this exact format: {"questions":[{"id":"q1","question":"...","options":["opt1","opt2","opt3"]}]}.',
    "Each question must have 3 to 5 concise tap-friendly options. Always include a question about preferred resolution.",
  ].join(" ");

  const userPrompt = `What happened: "${cleanWhat}"\nOrder: ${orderNumber || "N/A"}\nItems: ${itemsSummary || "N/A"}`;

  try {
    const parsed = await callOpenAiJson({ systemPrompt, userPrompt, maxTokens: 800 });
    const list = Array.isArray(parsed?.questions) ? parsed.questions : [];
    const valid = list
      .filter((q) => q?.question && Array.isArray(q.options) && q.options.length >= 2)
      .slice(0, 7)
      .map((q, idx) => ({
        id: String(q.id || `q_${idx + 1}`),
        question: String(q.question).trim(),
        options: q.options.slice(0, 5).map((o) => String(o).trim()).filter(Boolean),
      }));
    if (valid.length >= 3) {
      return { questions: valid, provider: "openai" };
    }
  } catch (err) {
    console.warn("[dispute-ai:questions-fallback]", err?.message || err);
  }

  return { questions: FALLBACK_QUESTIONS, provider: "fallback" };
}

export async function generateDisputeCallTurn({ whatHappened, answers, history = [], userReply = "", orderNumber, userName = "" }) {
  const firstName = String(userName || "").trim().split(/\s+/)[0] || "";
  const turnCount = history.filter((m) => m.role === "user").length;
  const systemPrompt = [
    "You are Aria, a warm, young, empathetic customer care specialist at BlipOut Care speaking on a live voice call.",
    firstName ? `Address the customer warmly by their first name (${firstName}) when natural.` : "",
    "Sound genuinely caring, gentle, and human—keep replies concise (1-3 natural spoken sentences) with no markdown or bullet points.",
    "You already know what they reported and their multiple-choice answers. Ask 1 caring clarifying question if needed, or if you have enough details (or turnCount >= 2), reassure them warmly and let them know the store has 15 minutes to resolve it before BlipOut steps in.",
    'Return ONLY JSON: {"assistantText":"...","done":false|true,"summary":"short 1-2 sentence case summary for seller & Telegram when done, or empty string"}.',
  ].filter(Boolean).join(" ");

  const contextMsg = [
    `Order: ${orderNumber || "N/A"}`,
    `Initial report ("What happened?"): ${whatHappened}`,
    `MCQ answers: ${JSON.stringify(answers || [])}`,
    `Turn count: ${turnCount}`,
    `Conversation so far: ${JSON.stringify(history)}`,
    userReply ? `Customer just said: "${userReply}"` : `Start the call by greeting ${firstName || "them"} warmly as Aria from BlipOut Care, acknowledging their issue with empathy, and asking 1 helpful follow-up question.`,
  ].join("\n");

  try {
    const parsed = await callOpenAiJson({ systemPrompt, userPrompt: contextMsg, maxTokens: 350 });
    if (parsed?.assistantText) {
      return {
        assistantText: String(parsed.assistantText).trim(),
        done: Boolean(parsed.done) || turnCount >= 3,
        summary: String(parsed.summary || "").trim(),
      };
    }
  } catch (err) {
    console.warn("[dispute-ai:call-fallback]", err?.message || err);
  }

  if (!userReply) {
    return {
      assistantText: `Hi${firstName ? ` ${firstName}` : ""}, I'm Aria from BlipOut Care. I'm really sorry about the trouble with order ${orderNumber || ""}. Could you tell me in your own words what went wrong so I can get this sorted for you right away?`,
      done: false,
      summary: "",
    };
  }
  return {
    assistantText: `Thank you so much${firstName ? `, ${firstName}` : ""}. I've noted everything down and sent it straight to the store—they have 15 minutes to make this right, and if they don't, our team will step in immediately for you.`,
    done: true,
    summary: `${whatHappened}. Customer follow-up: ${userReply}`.slice(0, 400),
  };
}

function formatTextForIndianSpeech(text) {
  return String(text || "")
    .replace(/₹\s*(\d[\d,]*(\.\d+)?)/g, "$1 rupees")
    .replace(/\bRs\.?\s*(\d[\d,]*(\.\d+)?)/gi, "$1 rupees")
    .replace(/[*_`#]/g, "")
    .trim()
    .slice(0, 1200);
}

export async function synthesizeOpenAiSpeech({ text, voice = "shimmer" }) {
  if (!env.openaiApiKey) {
    throw new AppError("OpenAI voice is not configured.", 503, "OPENAI_NOT_CONFIGURED");
  }
  const cleanText = formatTextForIndianSpeech(text);
  if (!cleanText) {
    throw new AppError("Text is required for speech.", 400, "VALIDATION_ERROR");
  }

  const instructions = [
    "Speak in a warm, young, lovely, empathetic Indian-English feminine voice.",
    "Pronounce Indian names (like Ayesha, Saif, Priya, Rahul, Kirana, Thela) and Indian English words naturally and clearly.",
    "Sound caring, calm, and conversational like a helpful human friend on a phone call.",
  ].join(" ");

  let res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice,
      input: cleanText,
      instructions,
      response_format: "mp3",
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: "tts-1",
        voice,
        input: cleanText,
        response_format: "mp3",
        speed: 1.0,
      }),
      signal: AbortSignal.timeout(20000),
    });
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new AppError(`OpenAI TTS failed (${res.status}): ${errText.slice(0, 120)}`, 502, "OPENAI_TTS_FAILED");
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
