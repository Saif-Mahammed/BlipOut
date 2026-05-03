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
  PROFILE: { en: "Profile", hi: "प्रोफाइल", ta: "சுயவிவரம்", te: "ప్రొఫైల్" },
  FAVOURITES: { en: "Favourites", hi: "पसंदीदा", ta: "பிடித்தவை", te: "ఇష్టమైనవి" },
  REFRESH: { en: "Refresh", hi: "रीफ्रेश", ta: "புதுப்பிக்க", te: "రిఫ్రెష్" },
  VOICE_SEARCH: { en: "Voice search", hi: "वॉइस खोज", ta: "குரல் தேடல்", te: "వాయిస్ సెర్చ్" },
  LISTENING: { en: "Listening...", hi: "सुन रहे हैं...", ta: "கேட்கிறது...", te: "వింటోంది..." },
  PUSH_UPDATES: { en: "Get live updates on your orders.", hi: "अपने ऑर्डर के लाइव अपडेट पाएं.", ta: "உங்கள் ஆர்டர்களுக்கான நேரடி புதுப்பிப்புகளை பெறுங்கள்.", te: "మీ ఆర్డర్ల లైవ్ అప్డేట్స్ పొందండి." },
  TURN_ON_NOTIFICATIONS: { en: "Turn on notifications", hi: "नोटिफिकेशन चालू करें", ta: "அறிவிப்புகளை இயக்கு", te: "నోటిఫికేషన్లు ఆన్ చేయండి" },
  DISMISS: { en: "Dismiss", hi: "बंद करें", ta: "மூடு", te: "మూసివేయండి" },
  YOUR_CART: { en: "Your Cart", hi: "आपका कार्ट", ta: "உங்கள் கார்ட்", te: "మీ కార్ట్" },
  CART_READY: { en: "{count} {stores} ready for checkout", hi: "{count} {stores} चेकआउट के लिए तैयार", ta: "{count} {stores} செக் அவுட்டுக்கு தயார்", te: "{count} {stores} చెక్అవుట్‌కు సిద్ధం" },
  CART_ADD_PRODUCTS: { en: "Add products to start a wallet order.", hi: "वॉलेट ऑर्डर शुरू करने के लिए उत्पाद जोड़ें.", ta: "வாலெட் ஆர்டர் தொடங்க பொருட்களை சேர்க்கவும்.", te: "వాలెట్ ఆర్డర్ ప్రారంభించడానికి ఉత్పత్తులను జోడించండి." },
  STORE_SINGULAR: { en: "store", hi: "स्टोर", ta: "கடை", te: "దుకాణం" },
  STORE_PLURAL: { en: "stores", hi: "स्टोर", ta: "கடைகள்", te: "దుకాణాలు" },
  ITEM_LABEL: { en: "item", hi: "आइटम", ta: "பொருள்", te: "ఐటెం" },
  ITEMS_LABEL: { en: "Items", hi: "आइटम", ta: "பொருட்கள்", te: "ఐటెంలు" },
  STORES_LABEL: { en: "Stores", hi: "स्टोर", ta: "கடைகள்", te: "దుకాణాలు" },
  SUBTOTAL: { en: "Subtotal", hi: "सबटोटल", ta: "துணை மொத்தம்", te: "ఉపమొత్తం" },
  NEARBY: { en: "Nearby", hi: "पास में", ta: "அருகில்", te: "సమీపంలో" },
  CART_EMPTY_TITLE: { en: "Your cart is empty", hi: "आपका कार्ट खाली है", ta: "உங்கள் கார்ட் காலியாக உள்ளது", te: "మీ కార్ట్ ఖాళీగా ఉంది" },
  CART_EMPTY_BODY: { en: "Add items from one or more nearby stores and we’ll split checkout cleanly by store.", hi: "पास के स्टोर से आइटम जोड़ें, चेकआउट स्टोर के अनुसार अलग होगा.", ta: "அருகிலுள்ள கடைகளில் இருந்து பொருட்களை சேர்க்கவும்; செக் அவுட் கடை வாரியாக பிரியும்.", te: "సమీప దుకాణాల నుండి వస్తువులు జోడించండి; చెక్అవుట్ దుకాణాల వారీగా విడగొడతాం." },
  BROWSE_STORES: { en: "Browse Stores", hi: "स्टोर देखें", ta: "கடைகளை பார்க்க", te: "దుకాణాలు చూడండి" },
  APPLY_COUPON: { en: "Apply coupon code", hi: "कूपन कोड लगाएं", ta: "கூப்பன் குறியீட்டை பயன்படுத்தவும்", te: "కూపన్ కోడ్ వర్తింపజేయండి" },
  APPLY: { en: "Apply", hi: "लगाएं", ta: "பயன்படுத்து", te: "వర్తింపజేయండి" },
  COUPON_DISCOUNT: { en: "Coupon discount", hi: "कूपन छूट", ta: "கூப்பன் தள்ளுபடி", te: "కూపన్ డిస్కౌంట్" },
  PLATFORM_FEE: { en: "Platform convenience fee", hi: "प्लेटफॉर्म सुविधा शुल्क", ta: "தள வசதி கட்டணம்", te: "ప్లాట్‌ఫాం సౌకర్య రుసుము" },
  PAYABLE: { en: "Payable", hi: "देय", ta: "செலுத்த வேண்டியது", te: "చెల్లించవలసింది" },
  LOW_WALLET: { en: "Low wallet balance. Add money before checkout to avoid payment friction.", hi: "वॉलेट बैलेंस कम है. चेकआउट से पहले पैसे जोड़ें.", ta: "வாலெட் இருப்பு குறைவு. செக் அவுட்டுக்கு முன் பணம் சேர்க்கவும்.", te: "వాలెట్ బ్యాలెన్స్ తక్కువ. చెక్అవుట్ ముందు డబ్బు జోడించండి." },
  PAY_WITH_RAZORPAY: { en: "Pay ₹{amount} with Razorpay", hi: "Razorpay से ₹{amount} भुगतान करें", ta: "Razorpay மூலம் ₹{amount} செலுத்தவும்", te: "Razorpayతో ₹{amount} చెల్లించండి" },
  PAY_FROM_WALLET: { en: "Pay from Wallet", hi: "वॉलेट से भुगतान करें", ta: "வாலெட்டில் இருந்து செலுத்தவும்", te: "వాలెట్ నుండి చెల్లించండి" },
  SHORT: { en: "₹{amount} short", hi: "₹{amount} कम", ta: "₹{amount} குறைவு", te: "₹{amount} తక్కువ" },
  CLEAR_CART: { en: "Clear cart", hi: "कार्ट खाली करें", ta: "கார்டை காலி செய்", te: "కార్ట్ క్లియర్ చేయండి" },
  RATE_THIS_ORDER: { en: "Rate this order", hi: "इस ऑर्डर को रेट करें", ta: "இந்த ஆர்டரை மதிப்பிடுங்கள்", te: "ఈ ఆర్డర్‌కు రేటింగ్ ఇవ్వండి" },
  THANK_FEEDBACK: { en: "Thank you for your feedback!", hi: "आपकी प्रतिक्रिया के लिए धन्यवाद!", ta: "உங்கள் கருத்துக்கு நன்றி!", te: "మీ అభిప్రాయానికి ధన్యవాదాలు!" },
  LEAVE_COMMENT: { en: "Leave a comment (optional)", hi: "टिप्पणी लिखें (वैकल्पिक)", ta: "கருத்து இடுங்கள் (விருப்பம்)", te: "కామెంట్ ఇవ్వండి (ఐచ్ఛికం)" },
  ADD_PHOTO: { en: "Add 1 photo (optional, max 2MB)", hi: "1 फोटो जोड़ें (वैकल्पिक, अधिकतम 2MB)", ta: "1 புகைப்படம் சேர்க்கவும் (விருப்பம், அதிகபட்சம் 2MB)", te: "1 ఫోటో జోడించండి (ఐచ్ఛికం, గరిష్ఠం 2MB)" },
  PHOTO_TOO_LARGE: { en: "Review photo must be under 2MB.", hi: "रिव्यू फोटो 2MB से कम होनी चाहिए.", ta: "மதிப்புரை புகைப்படம் 2MB-க்கு குறைவாக இருக்க வேண்டும்.", te: "రివ్యూ ఫోటో 2MB కంటే తక్కువగా ఉండాలి." },
  SUBMIT_FEEDBACK: { en: "Submit feedback", hi: "प्रतिक्रिया भेजें", ta: "கருத்தை சமர்ப்பிக்கவும்", te: "ఫీడ్‌బ్యాక్ పంపండి" },
  FEEDBACK_ERROR: { en: "Could not submit rating. Try again.", hi: "रेटिंग भेजी नहीं जा सकी. फिर कोशिश करें.", ta: "மதிப்பீட்டை அனுப்ப முடியவில்லை. மீண்டும் முயற்சிக்கவும்.", te: "రేటింగ్ పంపలేకపోయాం. మళ్లీ ప్రయత్నించండి." },
  ACTIVE_PROFILE: { en: "Active profile", hi: "सक्रिय प्रोफाइल", ta: "செயலில் உள்ள சுயவிவரம்", te: "సక్రియ ప్రొఫైల్" },
  LOCAL_ACCOUNT: { en: "Local account", hi: "लोकल अकाउंट", ta: "உள்ளூர் கணக்கு", te: "లోకల్ ఖాతా" },
  PROFILE_SUMMARY: { en: "Orders, addresses, and alerts are all kept here so checkout stays quick and local.", hi: "ऑर्डर, पते और अलर्ट यहां रहते हैं ताकि चेकआउट तेज रहे.", ta: "ஆர்டர்கள், முகவரிகள், அறிவிப்புகள் இங்கே இருக்கும்; செக் அவுட் விரைவாக இருக்கும்.", te: "ఆర్డర్లు, చిరునామాలు, అలర్ట్లు ఇక్కడ ఉంటాయి కాబట్టి చెక్అవుట్ వేగంగా ఉంటుంది." },
  SPENT: { en: "Spent", hi: "खर्च", ta: "செலவு", te: "ఖర్చు" },
  STATUS: { en: "Status", hi: "स्थिति", ta: "நிலை", te: "స్థితి" },
  ACCOUNT_INFO: { en: "Account Information", hi: "खाता जानकारी", ta: "கணக்கு தகவல்", te: "ఖాతా సమాచారం" },
  PHONE: { en: "Phone", hi: "फोन", ta: "தொலைபேசி", te: "ఫోన్" },
  JOINED: { en: "Joined", hi: "जुड़े", ta: "சேர்ந்த தேதி", te: "చేరిన తేదీ" },
  TOTAL_ORDERS: { en: "Total orders", hi: "कुल ऑर्डर", ta: "மொத்த ஆர்டர்கள்", te: "మొత్తం ఆర్డర్లు" },
  TOTAL_SPENT: { en: "Total spent", hi: "कुल खर्च", ta: "மொத்த செலவு", te: "మొత్తం ఖర్చు" },
  PREFERRED_STORE: { en: "Preferred store", hi: "पसंदीदा स्टोर", ta: "விருப்பமான கடை", te: "ఇష్టమైన దుకాణం" },
  SAVED_LOCATIONS: { en: "Saved Locations", hi: "सेव किए गए स्थान", ta: "சேமித்த இடங்கள்", te: "సేవ్ చేసిన ప్రదేశాలు" },
  ADD_NEW_LOCATION: { en: "Add New Location", hi: "नया स्थान जोड़ें", ta: "புதிய இடம் சேர்க்க", te: "కొత్త ప్రదేశం జోడించండి" },
  PREFERENCES: { en: "Preferences", hi: "पसंद", ta: "விருப்பங்கள்", te: "ప్రాధాన్యతలు" },
  LANGUAGE: { en: "Language", hi: "भाषा", ta: "மொழி", te: "భాష" },
  ORDER_UPDATES: { en: "Order Updates", hi: "ऑर्डर अपडेट", ta: "ஆர்டர் புதுப்பிப்புகள்", te: "ఆర్డర్ అప్డేట్స్" },
  PROMOTIONS_DEALS: { en: "Promotions & Deals", hi: "प्रमोशन और डील", ta: "சலுகைகள் மற்றும் ஒப்பந்தங்கள்", te: "ప్రొమోషన్లు & డీల్స్" },
  STORE_RECOMMENDATIONS: { en: "Store Recommendations", hi: "स्टोर सुझाव", ta: "கடை பரிந்துரைகள்", te: "దుకాణ సూచనలు" },
  NO_ORDERS_TITLE: { en: "No orders yet", hi: "अभी कोई ऑर्डर नहीं", ta: "இன்னும் ஆர்டர்கள் இல்லை", te: "ఇంకా ఆర్డర్లు లేవు" },
  NO_ORDERS_BODY: { en: "Start shopping and your completed orders will appear here.", hi: "खरीदारी शुरू करें और आपके ऑर्डर यहां दिखेंगे.", ta: "ஷாப்பிங் தொடங்குங்கள்; உங்கள் ஆர்டர்கள் இங்கே தோன்றும்.", te: "షాపింగ్ ప్రారంభించండి; మీ పూర్తి ఆర్డర్లు ఇక్కడ కనిపిస్తాయి." },
  SHOP_NOW: { en: "Shop Now", hi: "अभी खरीदें", ta: "இப்போது வாங்க", te: "ఇప్పుడే షాప్ చేయండి" },
  YOUR_WALLET: { en: "Your Wallet", hi: "आपका वॉलेट", ta: "உங்கள் வாலெட்", te: "మీ వాలెట్" },
  WALLET_BODY: { en: "Manage your BlipOut balance and transactions", hi: "अपना BlipOut बैलेंस और लेनदेन संभालें", ta: "உங்கள் BlipOut இருப்பு மற்றும் பரிவர்த்தனைகளை நிர்வகிக்கவும்", te: "మీ BlipOut బ్యాలెన్స్ మరియు లావాదేవీలను నిర్వహించండి" },
  AVAILABLE_BALANCE: { en: "Available Balance", hi: "उपलब्ध बैलेंस", ta: "கிடைக்கும் இருப்பு", te: "అందుబాటులో ఉన్న బ్యాలెన్స్" },
  BLIPOUT_WALLET: { en: "BlipOut Wallet", hi: "BlipOut वॉलेट", ta: "BlipOut வாலெட்", te: "BlipOut వాలెట్" },
  ADD_CUSTOM_AMOUNT: { en: "Add custom amount", hi: "कस्टम राशि जोड़ें", ta: "தனிப்பயன் தொகை சேர்க்கவும்", te: "కస్టమ్ మొత్తం జోడించండి" },
  ENTER_AMOUNT: { en: "Enter amount (₹)", hi: "राशि दर्ज करें (₹)", ta: "தொகையை உள்ளிடவும் (₹)", te: "మొత్తం నమోదు చేయండి (₹)" },
  ADD: { en: "Add", hi: "जोड़ें", ta: "சேர்", te: "జోడించండి" },
  TRANSACTION_HISTORY: { en: "Transaction History", hi: "लेनदेन इतिहास", ta: "பரிவர்த்தனை வரலாறு", te: "లావాదేవీల చరిత్ర" },
  ALL_ACTIVITY: { en: "All activity", hi: "सभी गतिविधि", ta: "அனைத்து செயல்பாடுகள்", te: "అన్ని కార్యకలాపాలు" },
  TRANSACTIONS: { en: "transactions", hi: "लेनदेन", ta: "பரிவர்த்தனைகள்", te: "లావాదేవీలు" },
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

export function tf(key, replacements = {}, lang = getStoredLanguage()) {
  return Object.entries(replacements).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    t(key, lang)
  );
}

export function getSpeechLanguage(lang = getStoredLanguage()) {
  return LANGUAGE_OPTIONS.find((option) => option.code === lang)?.speech || "en-IN";
}
