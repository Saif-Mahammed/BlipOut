import { STORAGE_KEYS } from "@/lib/app-config";

export const LANGUAGE_OPTIONS = [
  { code: "en", label: "English", speech: "en-IN" },
  { code: "hi", label: "हिन्दी", speech: "hi-IN" },
  { code: "ta", label: "தமிழ்", speech: "ta-IN" },
  { code: "te", label: "తెలుగు", speech: "te-IN" },
  { code: "mr", label: "मराठी", speech: "mr-IN" },
  { code: "bn", label: "বাংলা", speech: "bn-IN" },
  { code: "gu", label: "ગુજરાતી", speech: "gu-IN" },
  { code: "kn", label: "ಕನ್ನಡ", speech: "kn-IN" },
  { code: "ml", label: "മലയാളം", speech: "ml-IN" },
  { code: "pa", label: "ਪੰਜਾਬੀ", speech: "pa-IN" },
];

export const STRINGS = {
  SEARCH_PLACEHOLDER: {
    en: "Search products, stores, and local favourites...",
    hi: "उत्पाद, स्टोर और पसंदीदा खोजें...",
    ta: "பொருட்கள், கடைகள், பிடித்தவற்றை தேடுங்கள்...",
    te: "ఉత్పత్తులు, దుకాణాలు, ఇష్టమైనవి వెతకండి...",
  },
  ADD_TO_CART: { en: "Add to Cart", hi: "कार्ट में जोड़ें", ta: "கார்டில் சேர்க்க", te: "కార్ట్‌లో జోడించండి" },
  SHOP: { en: "Shop", hi: "खरीदें", ta: "கடை", te: "షాప్" },
  ORDERS: { en: "My Orders", hi: "मेरे ऑर्डर", ta: "என் ஆர்டர்கள்", te: "నా ఆర్డర్లు" },
  WALLET: { en: "Wallet", hi: "वॉलेट", ta: "வாலெட்", te: "వాలెట్" },
  ACCOUNT: { en: "Account", hi: "खाता", ta: "கணக்கு", te: "ఖాతా" },
};

export function getStoredLanguage() {
  if (typeof window === "undefined") return "en";
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER_PREFERENCES);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed.languageCode || localStorage.getItem("blipout_language") || "en";
  } catch {
    return localStorage.getItem("blipout_language") || "en";
  }
}

export function t(key, lang = getStoredLanguage()) {
  const value = STRINGS[key];
  return value?.[lang] || value?.en || key;
}

export function getSpeechLanguage(lang = getStoredLanguage()) {
  return LANGUAGE_OPTIONS.find((option) => option.code === lang)?.speech || "en-IN";
}
