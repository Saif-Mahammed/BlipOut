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

export async function generateDisputeCallTurn({ whatHappened, answers, history = [], userReply = "", orderNumber, userName = "", language = "en" }) {
  const firstName = String(userName || "").trim().split(/\s+/)[0] || "";
  const turnCount = history.filter((m) => m.role === "user").length;
  const lang = ["en", "te", "hi", "ur", "kn", "ml", "ta"].includes(String(language || "").toLowerCase().slice(0, 2))
    ? String(language).toLowerCase().slice(0, 2)
    : "en";
  const langMap = {
    en: "Indian English",
    te: "Telugu (తెలుగు) using Telugu script",
    hi: "Hindi (हिंदी) using Devanagari script",
    ur: "Urdu (اردو) using Urdu script",
    kn: "Kannada (ಕನ್ನಡ) using Kannada script",
    ml: "Malayalam (മലയാളം) using Malayalam script",
    ta: "Tamil (தமிழ்) using Tamil script",
  };
  const langInstruction = `CRITICAL LANGUAGE LOCK: Reply STRICTLY in natural, warm, polite everyday ${langMap[lang]} ONLY. Write brand names and names naturally in that script so speech pronunciation is crisp and native. Do NOT switch languages until the user switches the language selector.`;

  const systemPrompt = [
    "You are Aria from BlipOut Care on a quick voice call.",
    langInstruction,
    firstName ? `Address the user as ${firstName} when natural.` : "",
    "Be warm, polite, and concise (1-2 short sentences). Do not be overly dramatic or overly apologetic.",
    "Ask 1 quick clarifying question if needed, or if turnCount >= 2, wrap up and say the store has 15 minutes to resolve before BlipOut steps in.",
    'Return ONLY JSON: {"assistantText":"...","done":false|true,"summary":"short 1-sentence case summary when done, or empty string"}.',
  ].filter(Boolean).join(" ");

  const contextMsg = [
    `Order: ${orderNumber || "N/A"}`,
    `Issue: ${whatHappened}`,
    `Answers: ${JSON.stringify(answers || [])}`,
    `Turn: ${turnCount}`,
    `History: ${JSON.stringify(history.slice(-4))}`,
    userReply ? `User said: "${userReply}"` : `Greet ${firstName || "them"} briefly as Aria from BlipOut and ask 1 short follow-up question.`,
  ].join("\n");

  try {
    const parsed = await callOpenAiJson({ systemPrompt, userPrompt: contextMsg, maxTokens: 180 });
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
    const greetings = {
      te: `హాయ్${firstName ? ` ${firstName}` : ""}, నేను బ్లిప్ అవుట్ నుండి ఆరియాని. మీ ఆర్డర్ ${orderNumber || ""} రిపోర్ట్ అందింది. స్టోర్‌కు చెప్పడానికి ఇంకేమైనా ఉందా?`,
      hi: `नमस्ते${firstName ? ` ${firstName}` : ""}, मैं ब्लिप आउट से आर्या हूँ। आपके ऑर्डर ${orderNumber || ""} की रिपोर्ट मिल गई है। क्या आप स्टोर के लिए कुछ और बताना चाहते हैं?`,
      ur: `السلام علیکم${firstName ? ` ${firstName}` : ""}، میں بلِپ آؤٹ سے آریا ہوں۔ آپ کے آرڈر ${orderNumber || ""} کی رپورٹ مل گئی ہے۔ کیا آپ اسٹور کو کچھ اور بتانا چاہیں گے؟`,
      kn: `ಹಾಯ್${firstName ? ` ${firstName}` : ""}, ನಾನು ಬ್ಲಿಪ್ ಔಟ್‌ನಿಂದ ಆರಿಯಾ. ನಿಮ್ಮ ಆರ್ಡರ್ ${orderNumber || ""} ವರದಿ ಸಿಕ್ಕಿದೆ. ಸ್ಟೋರ್‌ಗೆ ಇನ್ನೇನಾದರೂ ಹೇಳಬೇಕಾ?`,
      ml: `ഹായ്${firstName ? ` ${firstName}` : ""}, ഞാൻ ബ്ലിപ് ഔട്ടിൽ നിന്നുള്ള ആരിയയാണ്. നിങ്ങളുടെ ഓർഡർ ${orderNumber || ""} റിപ്പോർട്ട് കിട്ടി. സ്റ്റോറിനോട് വേറെന്തെങ്കിലും പറയാനുണ്ടോ?`,
      ta: `வணக்கம்${firstName ? ` ${firstName}` : ""}, நான் ப்ளிப் அவுட்டில் இருந்து ஆரியா. உங்கள் ஆர்டர் ${orderNumber || ""} புகார் கிடைத்தது. கடைக்கு வேறு ஏதாவது சொல்ல வேண்டுமா?`,
      en: `Hi${firstName ? ` ${firstName}` : ""}, this is Aria from BlipOut. I got your report for order ${orderNumber || ""}. Anything else you'd like to add for the store?`,
    };
    return {
      assistantText: greetings[lang] || greetings.en,
      done: false,
      summary: "",
    };
  }
  const wrapUps = {
    te: `సరే${firstName ? ` ${firstName}` : ""}, మీ వివరాలు స్టోర్‌కు పంపాను. వాళ్ళకి 15 నిమిషాల టైం ఉంటుంది, లేకపోతే మా టీమ్ చూసుకుంటుంది.`,
    hi: `ठीक है${firstName ? ` ${firstName}` : ""}, मैंने यह जानकारी स्टोर को भेज दी है। उनके पास 15 मिनट का समय है, नहीं तो हमारी टीम इसे संभालेगी।`,
    ur: `ٹھیک ہے${firstName ? ` ${firstName}` : ""}، میں نے آپ کی بات اسٹور کو بھیج دی ہے۔ ان کے پاس 15 منٹ ہیں، ورنہ ہماری ٹیم اسے دیکھ لے گی۔`,
    kn: `ಸರಿ${firstName ? ` ${firstName}` : ""}, ನಿಮ್ಮ ವಿವರಗಳನ್ನು ಸ್ಟೋರ್‌ಗೆ ಕಳುಹಿಸಿದ್ದೇನೆ. ಅವರಿಗೆ 15 ನಿಮಿಷ ಸಮಯ ಇದೆ, ಇಲ್ಲದಿದ್ದರೆ ನಮ್ಮ ಟೀಮ್ ನೋಡಿಕೊಳ್ಳುತ್ತದೆ.`,
    ml: `ശരി${firstName ? ` ${firstName}` : ""}, നിങ്ങളുടെ വിവരങ്ങൾ സ്റ്റോറിന് അയച്ചു. അവർക്ക് 15 മിനിറ്റ് സമയമുണ്ട്, അല്ലെങ്കിൽ ഞങ്ങളുടെ ടീം ഇത് പരിഹരിക്കും.`,
    ta: `சரி${firstName ? ` ${firstName}` : ""}, உங்கள் தகவலை கடைக்கு அனுப்பிவிட்டேன். அவர்களுக்கு 15 நிமிடம் நேரம் உள்ளது, இல்லையென்றால் எங்கள் குழு கவனித்துக்கொள்ளும்.`,
    en: `Got it${firstName ? `, ${firstName}` : ""}. I've sent this to the store—they have 15 minutes to resolve it, otherwise our team will handle it.`,
  };
  return {
    assistantText: wrapUps[lang] || wrapUps.en,
    done: true,
    summary: `${whatHappened}. Follow-up: ${userReply}`.slice(0, 400),
  };
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const PHONETIC_LEXICON = {
  te: {
    currency: " రూపాయలు",
    BlipOut: "బ్లిప్ అవుట్",
    Aria: "ఆరియా",
    Razorpay: "రేజర్ పే",
    WhatsApp: "వాట్సాప్",
    OTP: "ఓటీపీ",
    UPI: "యూపీఐ",
    GST: "జీఎస్టీ",
    Thela: "బండి",
  },
  hi: {
    currency: " रुपये",
    BlipOut: "ब्लिप आउट",
    Aria: "आर्या",
    Razorpay: "रेज़रपे",
    WhatsApp: "व्हाट्सऐप",
    OTP: "ओटीपी",
    UPI: "यूपीआई",
    GST: "जीएसटी",
    Thela: "ठेला",
  },
  ur: {
    currency: " روپے",
    BlipOut: "بلِپ آؤٹ",
    Aria: "آریا",
    Razorpay: "ریزر پے",
    WhatsApp: "واٹس ایپ",
    OTP: "او ٹی پی",
    UPI: "یو پی آئی",
    GST: "جی ایس ٹی",
    Thela: "ٹھیلا",
  },
  kn: {
    currency: " ರೂಪಾಯಿಗಳು",
    BlipOut: "ಬ್ಲಿಪ್ ಔಟ್",
    Aria: "ಆರಿಯಾ",
    Razorpay: "ರೇಜರ್ ಪೇ",
    WhatsApp: "ವಾಟ್ಸಾಪ್",
    OTP: "ಓಟಿಪಿ",
    UPI: "ಯುಪಿಐ",
    GST: "ಜಿಎಸ್ಟಿ",
    Thela: "ಗಾಡಿ",
  },
  ml: {
    currency: " രൂപ",
    BlipOut: "ബ്ലിപ് ഔട്ട്",
    Aria: "ആരിയ",
    Razorpay: "റേസർ പേ",
    WhatsApp: "വാട്സാപ്പ്",
    OTP: "ഒടിപി",
    UPI: "യുപിഐ",
    GST: "ജിഎസ്ടി",
    Thela: "വണ്ടി",
  },
  ta: {
    currency: " ரூபாய்",
    BlipOut: "ப்ளிப் அவுட்",
    Aria: "ஆரியா",
    Razorpay: "ரேசர்பே",
    WhatsApp: "வாட்ஸ்அப்",
    OTP: "ஓடிபி",
    UPI: "யூபிஐ",
    GST: "ஜிஎஸ்டி",
    Thela: "வண்டி",
  },
  en: {
    currency: " rupees",
    BlipOut: "Blip Out",
  },
};

function detectSpeechLang(text, lang = "") {
  const s = String(text || "");
  if (/[\u0C00-\u0C7F]/.test(s) || lang === "te") return "te";
  if (/[\u0600-\u06FF]/.test(s) || lang === "ur") return "ur";
  if (/[\u0C80-\u0CFF]/.test(s) || lang === "kn") return "kn";
  if (/[\u0D00-\u0D7F]/.test(s) || lang === "ml") return "ml";
  if (/[\u0B80-\u0BFF]/.test(s) || lang === "ta") return "ta";
  if (/[\u0900-\u097F]/.test(s) || lang === "hi") return "hi";
  return "en";
}

function formatTextForIndianSpeech(text, lang = "") {
  const detected = detectSpeechLang(text, lang);
  const lex = PHONETIC_LEXICON[detected] || PHONETIC_LEXICON.en;
  let out = String(text || "")
    .replace(/₹\s*(\d[\d,]*(\.\d+)?)/g, `$1${lex.currency}`)
    .replace(/\bRs\.?\s*(\d[\d,]*(\.\d+)?)/gi, `$1${lex.currency}`)
    .replace(/[*_`#]/g, "");

  for (const [term, phonetic] of Object.entries(lex)) {
    if (term === "currency") continue;
    out = out.replace(new RegExp(`\\b${term}\\b`, "gi"), phonetic);
  }

  return out.replace(/\s+/g, " ").trim().slice(0, 900);
}

function pickNeuralVoice(text, lang = "") {
  const detected = detectSpeechLang(text, lang);
  if (detected === "te") return "te-IN-ShrutiNeural";
  if (detected === "ur") return "ur-IN-GulNeural";
  if (detected === "hi") return "hi-IN-SwaraNeural";
  if (detected === "ta") return "ta-IN-PallaviNeural";
  if (detected === "kn") return "kn-IN-SapnaNeural";
  if (detected === "ml") return "ml-IN-SobhanaNeural";
  return "en-IN-NeerjaExpressiveNeural";
}

const TTS_CACHE = new Map();
const TTS_CACHE_MAX = 80;
const TTS_CACHE_TTL_MS = 60 * 60 * 1000;
const VOICE_PROSODY = { rate: "+6%", pitch: "+4%" };

// All young female ElevenLabs voices (premade work immediately on free tier; library voices upgrade seamlessly with automatic native Neural fallback)
const ELEVENLABS_VOICES = {
  jessica: { id: "cgSgspJ2msm6clMCkdW9", library: false, neuralFallback: null },
  sarah: { id: "EXAVITQu4vr4xnSDxMaL", library: false, neuralFallback: null },
  laura: { id: "FGY2WhTYpPnrIDTdsKH5", library: false, neuralFallback: null },
  chandana: { id: "fFhJf7dVF3he9U6MLiGZ", library: true, neuralFallback: "te-IN-ShrutiNeural" },
  navya: { id: "p8g4KotoBhWkR93YRGb4", library: true, neuralFallback: "te-IN-ShrutiNeural" },
  meher: { id: "D9tvdzFwiYo44t3iJBEe", library: true, neuralFallback: "hi-IN-SwaraNeural" },
  shivani: { id: "u85ZUJcrmMUUrog2JcvZ", library: true, neuralFallback: "hi-IN-SwaraNeural" },
  maya: { id: "qdIY0qopatSZG5w9Uv0M", library: true, neuralFallback: "en-IN-NeerjaExpressiveNeural" },
  vidya: { id: "4By1WaCUGUql1U5YQfrG", library: true, neuralFallback: "en-IN-NeerjaExpressiveNeural" },
  thendral: { id: "ZlBDYHEGOiRFvRY6BAQW", library: true, neuralFallback: "ta-IN-PallaviNeural" },
  nila: { id: "GP07Alo8m1gL0xTZ6r1u", library: true, neuralFallback: "ta-IN-PallaviNeural" },
  mahnoor: { id: "vS4crih74vZSDabYRsKh", library: true, neuralFallback: "ur-IN-GulNeural" },
};
const OPENAI_VOICES = new Set(["alloy", "ash", "ballad", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer", "verse"]);

// Separate cooldowns so a free-tier library voice error never disables premade Jessica/Sarah/Laura
let elevenLabsCooldownUntil = 0;
let elevenLabsLibraryBlockedUntil = 0;

function pickElevenLabsModel(detectedLang) {
  if (env.elevenlabsModelId) return env.elevenlabsModelId;
  return detectedLang === "en" ? "eleven_flash_v2_5" : "eleven_multilingual_v2";
}

function resolveElevenLabsVoice() {
  const configured = String(env.elevenlabsVoiceId || "").trim();
  // Default to Laura (premade, youthful, warm female voice) across all languages unless explicitly overridden
  const id = (configured && configured !== "cgSgspJ2msm6clMCkdW9") ? configured : ELEVENLABS_VOICES.laura.id;
  return { key: "laura", id, library: false, neuralFallback: null };
}

async function synthesizeElevenLabsSpeech(cleanText, detectedLang, requestedVoice = "") {
  if (!env.elevenlabsApiKey || Date.now() < elevenLabsCooldownUntil) {
    return null;
  }
  const chosen = resolveElevenLabsVoice(requestedVoice);
  if (chosen.library && Date.now() < elevenLabsLibraryBlockedUntil) {
    return null;
  }
  const voiceId = chosen.id;
  const modelId = pickElevenLabsModel(detectedLang);
  const cacheKey = `el|${voiceId}|${modelId}|${cleanText}`;
  const cached = getCachedTts(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": env.elevenlabsApiKey,
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: modelId,
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.78,
          style: 0.25,
          use_speaker_boost: true,
        },
      }),
      signal: AbortSignal.timeout(9000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const isLibraryGate = chosen.library && (res.status === 402 || /paid_plan_required|library voices/i.test(errText));
      const isQuota = res.status === 401 || /quota_exceeded/i.test(errText) || (res.status === 402 && !isLibraryGate);
      const isRate = res.status === 429;
      if (isLibraryGate) {
        elevenLabsLibraryBlockedUntil = Date.now() + 6 * 60 * 60 * 1000;
        console.warn("[tts:elevenlabs-library-cooldown-6h]", chosen.key);
      } else if (isQuota) {
        elevenLabsCooldownUntil = Date.now() + 60 * 60 * 1000;
        console.warn("[tts:elevenlabs-cooldown-60m]", res.status, errText.slice(0, 140));
      } else if (isRate) {
        elevenLabsCooldownUntil = Date.now() + 15 * 60 * 1000;
        console.warn("[tts:elevenlabs-cooldown-15m]", res.status, errText.slice(0, 140));
      } else {
        elevenLabsCooldownUntil = Date.now() + 2 * 60 * 1000;
        console.warn("[tts:elevenlabs-fallback]", res.status, errText.slice(0, 140));
      }
      return null;
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (!buffer.length) return null;
    setCachedTts(cacheKey, buffer);
    return buffer;
  } catch (err) {
    elevenLabsCooldownUntil = Date.now() + 2 * 60 * 1000;
    console.warn("[tts:elevenlabs-error]", err?.message || err);
    return null;
  }
}

function getCachedTts(key) {
  const entry = TTS_CACHE.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > TTS_CACHE_TTL_MS) {
    TTS_CACHE.delete(key);
    return null;
  }
  TTS_CACHE.delete(key);
  TTS_CACHE.set(key, entry);
  return entry.buffer;
}

function setCachedTts(key, buffer) {
  if (!buffer?.length || buffer.length > 512 * 1024) return;
  if (TTS_CACHE.size >= TTS_CACHE_MAX) {
    const oldest = TTS_CACHE.keys().next().value;
    if (oldest) TTS_CACHE.delete(oldest);
  }
  TTS_CACHE.set(key, { buffer, at: Date.now() });
}

async function synthesizeEdgeNeuralSpeech(cleanText, neuralVoice) {
  const cacheKey = `${neuralVoice}|${VOICE_PROSODY.rate}|${VOICE_PROSODY.pitch}|${cleanText}`;
  const cached = getCachedTts(cacheKey);
  if (cached) return cached;

  const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
  const tts = new MsEdgeTTS();
  let timer;
  try {
    await tts.setMetadata(neuralVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapeXml(cleanText), VOICE_PROSODY);
    const chunks = [];
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Neural TTS timeout")), 10000);
    });
    const collect = (async () => {
      for await (const chunk of audioStream) {
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    })();
    const buffer = await Promise.race([collect, timeout]);
    if (!buffer.length) throw new Error("Empty neural TTS audio");
    setCachedTts(cacheKey, buffer);
    return buffer;
  } finally {
    clearTimeout(timer);
    try { tts.close?.(); } catch { /* ignore */ }
  }
}

export async function synthesizeOpenAiSpeech({ text, voice = "coral", lang = "" }) {
  const normalizedLang = String(lang || "").trim().toLowerCase().slice(0, 2);
  const cleanText = formatTextForIndianSpeech(text, normalizedLang);
  if (!cleanText) {
    throw new AppError("Text is required for speech.", 400, "VALIDATION_ERROR");
  }

  const detectedLang = detectSpeechLang(cleanText, normalizedLang);

  // 1. Try ElevenLabs first (single youthful female voice across all languages)
  const elevenAudio = await synthesizeElevenLabsSpeech(cleanText, detectedLang, voice);
  if (elevenAudio?.length) {
    return elevenAudio;
  }

  // 2. If ElevenLabs is out of tokens / unavailable, fall back to OpenAI (ChatGPT) TTS first
  if (env.openaiApiKey) {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.openaiApiKey}`,
    };
    const safeOpenAiVoice = OPENAI_VOICES.has(String(voice || "").toLowerCase())
      ? (String(voice).toLowerCase() === "nova" ? "coral" : String(voice).toLowerCase())
      : "coral";
    try {
      let res = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: "gpt-4o-mini-tts",
          voice: safeOpenAiVoice,
          input: cleanText,
          instructions: "Speak warmly, naturally, and conversationally like a kind, youthful human Indian assistant.",
          response_format: "mp3",
          speed: 1.0,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        res = await fetch("https://api.openai.com/v1/audio/speech", {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: "tts-1",
            voice: safeOpenAiVoice,
            input: cleanText,
            response_format: "mp3",
            speed: 1.02,
          }),
          signal: AbortSignal.timeout(15000),
        });
      }

      if (res.ok) {
        const arrayBuffer = await res.arrayBuffer();
        if (arrayBuffer.byteLength) {
          return Buffer.from(arrayBuffer);
        }
      } else {
        const errText = await res.text().catch(() => "");
        console.warn("[tts:openai-fallback]", res.status, errText.slice(0, 120));
      }
    } catch (err) {
      console.warn("[tts:openai-error]", err?.message || err);
    }
  }

  // 3. Final safety-net fallback to Edge Neural TTS
  const primaryVoice = pickNeuralVoice(cleanText, normalizedLang);
  try {
    return await synthesizeEdgeNeuralSpeech(cleanText, primaryVoice);
  } catch (err) {
    if (primaryVoice === "en-IN-NeerjaExpressiveNeural") {
      try {
        return await synthesizeEdgeNeuralSpeech(cleanText, "en-IN-NeerjaNeural");
      } catch { /* fall through */ }
    }
    console.warn("[tts:neural-fallback]", primaryVoice, err?.message || err);
  }

  throw new AppError("Voice synthesis is temporarily unavailable.", 503, "TTS_UNAVAILABLE");
}
