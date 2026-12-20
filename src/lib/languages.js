export const LANG_STORAGE_KEY = "blipout_aria_lang";
const LANG_EVENT = "blipout:lang-change";

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English", speechLang: "en-IN", rtl: false },
  { code: "te", label: "తెలుగు", speechLang: "te-IN", rtl: false },
  { code: "hi", label: "हिंदी", speechLang: "hi-IN", rtl: false },
  { code: "ur", label: "اردو", speechLang: "ur-IN", rtl: true },
  { code: "kn", label: "ಕನ್ನಡ", speechLang: "kn-IN", rtl: false },
  { code: "ml", label: "മലയാളം", speechLang: "ml-IN", rtl: false },
  { code: "ta", label: "தமிழ்", speechLang: "ta-IN", rtl: false },
];

export const VALID_LANG_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

export function getLangMeta(code) {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
}

export function getSavedLanguage(fallback = "en") {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && VALID_LANG_CODES.includes(saved)) return saved;
  } catch { /* ignore */ }
  return VALID_LANG_CODES.includes(fallback) ? fallback : "en";
}

export function setSavedLanguage(code) {
  const safe = VALID_LANG_CODES.includes(code) ? code : "en";
  try {
    localStorage.setItem(LANG_STORAGE_KEY, safe);
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: safe }));
  } catch { /* ignore */ }
  return safe;
}

export function subscribeLanguage(cb) {
  const onChange = (e) => cb(e?.detail || getSavedLanguage());
  const onStorage = (e) => { if (e.key === LANG_STORAGE_KEY) cb(getSavedLanguage()); };
  window.addEventListener(LANG_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(LANG_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export const ARIA_CALL_NUMBER = "10000000";
export const ARIA_CALL_FORMATTED = "1000-0000";

export const ARIA_GREETINGS = {
  en: (name) => `Hi${name ? ` ${name}` : ""}! I'm Aria from BlipOut. How can I help you today?`,
  te: (name) => `హాయ్${name ? ` ${name}` : ""}! నేను బ్లిప్ అవుట్ నుండి ఆరియాని. మీకు ఎలా సహాయం చేయగలను?`,
  hi: (name) => `नमस्ते${name ? ` ${name}` : ""}! मैं ब्लिप आउट से आर्या हूँ। बताइए, मैं आपकी क्या मदद कर सकती हूँ?`,
  ur: (name) => `السلام علیکم${name ? ` ${name}` : ""}! میں بلِپ آؤٹ سے آریا ہوں۔ بتائیں، میں آپ کی کیا مدد کر سکتی ہوں؟`,
  kn: (name) => `ಹಾಯ್${name ? ` ${name}` : ""}! ನಾನು ಬ್ಲಿಪ್ ಔಟ್‌ನಿಂದ ಆರಿಯಾ. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?`,
  ml: (name) => `ഹായ്${name ? ` ${name}` : ""}! ഞാൻ ബ്ലിപ് ഔട്ടിൽ നിന്നുള്ള ആരിയയാണ്. എനിക്ക് നിങ്ങളെ എങ്ങനെ സഹായിക്കാം?`,
  ta: (name) => `வணக்கம்${name ? ` ${name}` : ""}! நான் ப்ளிப் அவுட்டில் இருந்து ஆரியா. நான் உங்களுக்கு எப்படி உதவ முடியும்?`,
};

export const ARIA_RETRY = {
  en: "I'm here—could you say that one more time?",
  te: "నేను వింటున్నాను — దయచేసి ఇంకోసారి చెప్పగలరా?",
  hi: "मैं सुन रही हूँ — क्या आप एक बार फिर कह सकते हैं?",
  ur: "میں سن رہی ہوں — کیا آپ ایک بار پھر کہہ سکتے ہیں؟",
  kn: "ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ — ದಯವಿಟ್ಟು ಇನ್ನೊಮ್ಮೆ ಹೇಳುತ್ತೀರಾ?",
  ml: "ഞാൻ കേൾക്കുന്നുണ്ട് — ദയവായി ഒരിക്കൽ കൂടി പറയാമോ?",
  ta: "நான் கேட்கிறேன் — தயவுசெய்து மீண்டும் சொல்ல முடியுமா?",
};

export const CHAT_COPY = {
  en: {
    subtitle: "Voice & chat — orders, refunds, stores",
    locked: "Locked until changed",
    greet: "Hi there!",
    intro: "I can find what's in stock nearby, cancel orders, check refunds and help sellers manage their shop.",
    signInHint: " Sign in so I can see your orders.",
    listening: "Listening… speak now",
    placeholder: "Ask or speak to Aria…",
    suggest: {
      customer: ["Which street carts are open near me?", "Cancel my last order", "Where's my refund?", "Find fresh curd nearby"],
      store_owner: ["How do I scan a product?", "Why was an order auto-cancelled?", "Post today's specials", "Pause my store for 1 hour"],
    },
  },
  te: {
    subtitle: "వాయిస్ & చాట్ — ఆర్డర్లు, రీఫండ్‌లు, స్టోర్లు",
    locked: "మార్చే వరకు తెలుగులోనే",
    greet: "హాయ్!",
    intro: "దగ్గరలో ఏమేమి అందుబాటులో ఉన్నాయో, మీ ఆర్డర్ స్టేటస్, రీఫండ్‌లు మరియు స్టోర్ సహాయం కోసం నన్ను అడగండి.",
    signInHint: " మీ ఆర్డర్లు చూడటానికి సైన్ ఇన్ చేయండి.",
    listening: "వింటున్నాను… మాట్లాడండి",
    placeholder: "ఆరియాను తెలుగులో అడగండి లేదా మాట్లాడండి…",
    suggest: {
      customer: ["నా దగ్గర ఏ వీధి బండ్లు తెరిచి ఉన్నాయి?", "నా చివరి ఆర్డర్ స్థితి ఏంటి?", "నా రీఫండ్ ఎక్కడ ఉంది?", "దగ్గరలో తాజా పెరుగు దొరుకుతుందా?"],
      store_owner: ["ప్రొడక్ట్ స్కాన్ చేయడం ఎలా?", "ఆర్డర్ ఎందుకు రద్దయింది?", "ఈరోజు స్పెషల్స్ పెట్టడం ఎలా?", "స్టోర్‌ను 1 గంట ఆపండి"],
    },
  },
  hi: {
    subtitle: "वॉइस और चैट — ऑर्डर, रिफंड, स्टोर",
    locked: "बदलने तक हिंदी में",
    greet: "नमस्ते!",
    intro: "आस-पास कौन से स्टोर खुले हैं, ऑर्डर स्टेटस, रिफंड और दुकान की मदद के लिए मुझसे पूछें।",
    signInHint: " अपने ऑर्डर देखने के लिए साइन इन करें।",
    listening: "सुन रही हूँ… बोलिए",
    placeholder: "आर्या से हिंदी में पूछें या बोलें…",
    suggest: {
      customer: ["मेरे पास कौन से ठेले खुले हैं?", "मेरे पिछले ऑर्डर का स्टेटस क्या है?", "मेरा रिफंड कब मिलेगा?", "पास में ताज़ा दही कहाँ मिलेगा?"],
      store_owner: ["प्रोडक्ट स्कैन कैसे करें?", "ऑर्डर ऑटो-कैंसल क्यों हुआ?", "आज के स्पेशल पोस्ट करें", "स्टोर 1 घंटे के लिए रोकें"],
    },
  },
  ur: {
    subtitle: "وائس اور چیٹ — آرڈرز، ریفنڈ، اسٹورز",
    locked: "تبدیل کرنے تک اردو میں",
    greet: "السلام علیکم!",
    intro: "قریبی کھلے اسٹورز، آرڈر اسٹیٹس، ریفنڈ اور دکان کی مدد کے لیے مجھ سے پوچھیں۔",
    signInHint: " اپنے آرڈرز دیکھنے کے لیے سائن ان کریں۔",
    listening: "سن رہی ہوں… بولیں",
    placeholder: "آریا سے اردو میں پوچھیں یا بولیں…",
    suggest: {
      customer: ["میرے قریب کون سے ٹھیلے کھلے ہیں؟", "میرے آخری آرڈر کا اسٹیٹس کیا ہے؟", "میرا ریفنڈ کب آئے گا؟", "قریب میں تازہ دہی کہاں ملے گا؟"],
      store_owner: ["پروڈکٹ اسکین کیسے کریں؟", "آرڈر خود بخود کیوں منسوخ ہوا؟", "آج کے اسپیشلز پوسٹ کریں", "اسٹور 1 گھنٹے کے لیے بند کریں"],
    },
  },
  kn: {
    subtitle: "ಧ್ವನಿ & ಚಾಟ್ — ಆರ್ಡರ್‌ಗಳು, ರೀಫಂಡ್, ಸ್ಟೋರ್‌ಗಳು",
    locked: "ಬದಲಾಯಿಸುವವರೆಗೆ ಕನ್ನಡದಲ್ಲೇ",
    greet: "ಹಾಯ್!",
    intro: "ಹತ್ತಿರದಲ್ಲಿ ಲಭ್ಯವಿರುವ ಸ್ಟೋರ್‌ಗಳು, ಆರ್ಡರ್ ಸ್ಟೇಟಸ್, ರೀಫಂಡ್ ಮತ್ತು ಶಾಪ್ ಸಹಾಯಕ್ಕಾಗಿ ನನ್ನನ್ನು ಕೇಳಿ.",
    signInHint: " ನಿಮ್ಮ ಆರ್ಡರ್‌ಗಳನ್ನು ನೋಡಲು ಸೈನ್ ಇನ್ ಮಾಡಿ.",
    listening: "ಕೇಳುತ್ತಿದ್ದೇನೆ… ಮಾತನಾಡಿ",
    placeholder: "ಆರಿಯಾ ಅವರನ್ನು ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿ…",
    suggest: {
      customer: ["ನನ್ನ ಹತ್ತಿರ ಯಾವ ಗಾಡಿಗಳು ತೆರೆದಿವೆ?", "ನನ್ನ ಕೊನೆಯ ಆರ್ಡರ್ ಸ್ಥಿತಿ ಏನು?", "ನನ್ನ ರೀಫಂಡ್ ಎಲ್ಲಿದೆ?", "ಹತ್ತಿರದಲ್ಲಿ ತಾಜಾ ಮೊಸರು ಸಿಗುತ್ತದಾ?"],
      store_owner: ["ಪ್ರಾಡಕ್ಟ್ ಸ್ಕ್ಯಾನ್ ಮಾಡುವುದು ಹೇಗೆ?", "ಆರ್ಡರ್ ಏಕೆ ರದ್ದಾಯಿತು?", "ಇಂದಿನ ಸ್ಪೆಷಲ್ಸ್ ಹಾಕಿ", "ಸ್ಟೋರ್ 1 ಗಂಟೆ ನಿಲ್ಲಿಸಿ"],
    },
  },
  ml: {
    subtitle: "വോയ്‌സ് & ചാറ്റ് — ഓർഡറുകൾ, റീഫണ്ട്, സ്റ്റോറുകൾ",
    locked: "മാറ്റുന്നതുവരെ മലയാളത്തിൽ",
    greet: "ഹായ്!",
    intro: "അടുത്തുള്ള സ്റ്റോറുകൾ, ഓർഡർ സ്റ്റാറ്റസ്, റീഫണ്ട്, ഷോപ്പ് സഹായം എന്നിവയ്ക്കായി എന്നോട് ചോദിക്കൂ.",
    signInHint: " നിങ്ങളുടെ ഓർഡറുകൾ കാണാൻ സൈൻ ഇൻ ചെയ്യുക.",
    listening: "കേൾക്കുന്നുണ്ട്… സംസാരിക്കൂ",
    placeholder: "ആരിയയോട് മലയാളത്തിൽ ചോദിക്കൂ…",
    suggest: {
      customer: ["എന്റെ അടുത്ത് ഏതൊക്കെ വണ്ടികൾ തുറന്നിട്ടുണ്ട്?", "എന്റെ അവസാന ഓർഡർ എവിടെയാണ്?", "എന്റെ റീഫണ്ട് എപ്പോഴാണ് വരുക?", "അടുത്ത് പുതിയ തൈര് കിട്ടുമോ?"],
      store_owner: ["പ്രൊഡക്ട് സ്കാൻ ചെയ്യുന്നത് എങ്ങനെ?", "ഓർഡർ എന്തുകൊണ്ട് റദ്ദായി?", "ഇന്നത്തെ സ്പെഷ്യൽ പോസ്റ്റ് ചെയ്യൂ", "സ്റ്റോർ 1 മണിക്കൂർ നിർത്തൂ"],
    },
  },
  ta: {
    subtitle: "குரல் & அரட்டை — ஆர்டர்கள், ரீஃபண்ட், கடைகள்",
    locked: "மாற்றும் வரை தமிழிலேயே",
    greet: "வணக்கம்!",
    intro: "அருகிலுள்ள கடைகள், ஆர்டர் நிலை, ரீஃபண்ட் மற்றும் கடை உதவிக்கு என்னிடம் கேளுங்கள்.",
    signInHint: " உங்கள் ஆர்டர்களைப் பார்க்க உள்நுழையவும்.",
    listening: "கேட்கிறேன்… பேசுங்கள்",
    placeholder: "ஆரியாவிடம் தமிழில் கேளுங்கள்…",
    suggest: {
      customer: ["என் அருகில் எந்த வண்டிகள் திறந்துள்ளன?", "என் கடைசி ஆர்டர் நிலை என்ன?", "என் ரீஃபண்ட் எப்போது வரும்?", "அருகில் புதிய தயிர் கிடைக்குமா?"],
      store_owner: ["பொருளை ஸ்கேன் செய்வது எப்படி?", "ஆர்டர் ஏன் ரத்தானது?", "இன்றைய ஸ்பெஷல்ஸ் போடுங்கள்", "கடையை 1 மணி நேரம் நிறுத்துங்கள்"],
    },
  },
};
