import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X, Send, RotateCcw, Mic, MicOff, Phone, Volume2, VolumeX } from "lucide-react";
import AriaCallModal from "@/components/AriaCallModal";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, errorMessage } from "@/lib/api";
import { useRegion } from "@/lib/region";
import { playOpenAiVoice, stopAiVoice, unlockVoiceAudio } from "@/lib/voiceCall";

const SESSION_KEY = "blipout_chat_session";
const HIST_KEY = "blipout_chat_history";
const newSession = () => `chat_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };

const CHAT_COPY = {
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
};

const Bubble = ({ m }) => (
  <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
    <div dir="auto" className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${m.role === "user" ? "rounded-br-md bg-slate-900 text-white" : m.error ? "rounded-bl-md bg-rose-50 text-rose-700" : "rounded-bl-md border border-slate-200 bg-white text-slate-800"}`}>{m.text}</div>
  </motion.div>
);

export default function BlipChat() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { role, isAuthed } = useAuth();
  const { location, count } = useShop();
  const region = useRegion();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(() => localStorage.getItem(SESSION_KEY) || newSession());
  const [msgs, setMsgs] = useState(() => read(HIST_KEY, []));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [chatLang, setChatLang] = useState(() => {
    try {
      const saved = localStorage.getItem("blipout_aria_lang");
      if (saved === "en" || saved === "te" || saved === "hi" || saved === "ur") return saved;
    } catch { /* ignore */ }
    return ["te", "hi", "ur"].includes(region.lang) ? region.lang : "en";
  });
  const [callOpen, setCallOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);
  const end = useRef(null);

  useEffect(() => { localStorage.setItem(SESSION_KEY, session); }, [session]);
  useEffect(() => { try { localStorage.setItem("blipout_aria_lang", chatLang); } catch { /* ignore */ } }, [chatLang]);
  useEffect(() => { localStorage.setItem(HIST_KEY, JSON.stringify(msgs.slice(-40))); end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (pathname === "/" || pathname === "/login") return null;

  const send = async (t = text) => {
    const msg = t.trim();
    if (!msg || busy) return;
    if (voiceOn) unlockVoiceAudio();
    setText(""); setMsgs((m) => [...m, { role: "user", text: msg }]); setBusy(true);
    try {
      const d = await api.aiChat({ session_id: session, message: msg, language: chatLang, context: { page: pathname, role: role || "guest", lat: location?.lat ?? null, lng: location?.lng ?? null, region: chatLang } });
      if (d?.session_id) setSession(d.session_id);
      const replyText = d?.text ?? d?.reply ?? d?.message ?? "I couldn't prepare a reply just now. Please try again.";
      setMsgs((m) => [...m, { role: "ai", text: replyText, actions: d?.actions || [] }]);
      if (voiceOn && isAuthed) playOpenAiVoice(replyText, { lang: chatLang });
    } catch (e) { setMsgs((m) => [...m, { role: "ai", error: true, text: errorMessage(e) }]); }
    setBusy(false);
  };
  const toggleMic = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    unlockVoiceAudio();
    const rec = new SpeechRec();
    rec.lang = chatLang === "te" ? "te-IN" : chatLang === "hi" ? "hi-IN" : chatLang === "ur" ? "ur-IN" : "en-IN";
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const said = ev.results?.[0]?.[0]?.transcript || "";
      setListening(false);
      if (said.trim()) send(said.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };
  const reset = () => { stopAiVoice(); setMsgs([]); setSession(newSession()); };
  const last = msgs[msgs.length - 1];
  const copy = CHAT_COPY[chatLang] || CHAT_COPY.en;
  const chips = !msgs.length ? copy.suggest[role === "store_owner" ? "store_owner" : "customer"] : [];

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button type="button" key="fab" data-testid="blipchat-open" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} whileTap={{ scale: 0.92 }}
            onClick={() => setOpen(true)} aria-label="Open Blip AI"
            className={`fixed right-3 z-30 flex h-12 w-12 items-center justify-center gap-2 rounded-full bg-[#1C1915] text-sm font-semibold text-white shadow-[0_18px_40px_-12px_rgba(28,25,21,.55)] ring-1 ring-[#D8CBB8]/30 hover:bg-[#332D26] sm:h-14 sm:w-auto sm:pl-3.5 sm:pr-5 lg:right-6 ${["store_owner", "thela_vendor", "local_mobility_provider"].includes(role) ? "bottom-5 lg:bottom-6" : count ? "bottom-[calc(env(safe-area-inset-bottom)+134px)] lg:bottom-24" : "bottom-[calc(env(safe-area-inset-bottom)+68px)] lg:bottom-6"}`}>
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#F3EEE6] text-[#7C5E3C]"><Sparkles className="h-4 w-4" /></span><span className="hidden sm:inline">Blip AI</span>
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <>
          <motion.div key="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-[1px]" />
          <motion.div key="panel" data-testid="blipchat-panel" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}
            className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-[#FAF7F2] shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[600px] sm:w-[400px] sm:rounded-3xl">
            <div className="flex items-center gap-3 bg-[#1C1915] px-4 py-3.5 text-white">
              <span className="relative grid h-10 w-10 place-items-center rounded-full bg-[#D8CBB8] text-[#1C1915]"><Sparkles className="h-5 w-5" /><span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#1C1915]" /></span>
              <div className="min-w-0 flex-1"><p className="notranslate font-display font-semibold">Aria · Blip AI</p><p className="text-xs text-[#D8CBB8]">{copy.subtitle}</p></div>
              <button type="button" onClick={() => { stopAiVoice(); setOpen(false); setCallOpen(true); }} aria-label="Call Aria" title="Call Aria" className="grid h-10 w-10 place-items-center rounded-full bg-emerald-600 text-white hover:bg-emerald-700"><Phone className="h-4 w-4" /></button>
              <button type="button" onClick={() => { if (voiceOn) stopAiVoice(); else unlockVoiceAudio(); setVoiceOn((v) => !v); }} aria-label="Toggle AI voice" title={voiceOn ? "Voice on" : "Voice muted"} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">{voiceOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
              <button type="button" data-testid="blipchat-reset" onClick={reset} aria-label="New chat" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>
              <button type="button" data-testid="blipchat-close" onClick={() => { stopAiVoice(); setOpen(false); }} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-[#F3EEE6] px-4 py-2">
              {[["en", "English"], ["te", "తెలుగు"], ["hi", "हिंदी"], ["ur", "اردو"]].map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => { stopAiVoice(); setChatLang(code); }}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${chatLang === code ? "bg-[#1C1915] text-white" : "bg-white text-[#6B6156] hover:bg-slate-100"}`}
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto text-[11px] text-[#6B6156]">{copy.locked}</span>
            </div>
            <div data-testid="blipchat-messages" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {!msgs.length && (
                <div className="rounded-2xl border border-[#E5DDD0] bg-white p-4">
                  <p className="notranslate text-xs font-semibold uppercase tracking-[0.18em] text-[#7C5E3C]">{copy.greet}</p>
                  <p className="mt-1 text-sm text-slate-700">{copy.intro}{!isAuthed && copy.signInHint}</p>
                </div>
              )}
              {msgs.map((m, i) => <Bubble key={i} m={m} />)}
              {last?.actions?.map((a, i) => a.link && (
                <button type="button" key={i} data-testid={`blipchat-action-${i}`} onClick={() => { nav(a.link); setOpen(false); }} className="ml-1 mr-2 inline-flex h-10 items-center rounded-full border border-[#1C1915] px-3.5 text-xs font-semibold text-[#1C1915] hover:bg-[#1C1915] hover:text-[#FAF7F2]">{a.label || "Open"}</button>
              ))}
              {busy && <div data-testid="blipchat-typing" className="flex w-16 gap-1 rounded-2xl rounded-bl-md border border-[#E5DDD0] bg-white px-3.5 py-3">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#7C5E3C]" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
              <div ref={end} />
            </div>
            {chips.length > 0 && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2">
                {chips.map((c) => <button type="button" key={c} data-testid={`blipchat-suggest-${c.slice(0, 12).replace(/\W+/g, "-").toLowerCase()}`} onClick={() => send(c)} className="h-10 shrink-0 rounded-full border border-[#E5DDD0] bg-white px-3.5 text-xs font-medium text-[#1C1915] hover:border-[#7C5E3C]">{c}</button>)}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button type="button" onClick={toggleMic} aria-label="Speak to Aria" className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border ${listening ? "border-emerald-600 bg-emerald-50 text-emerald-700" : "border-[#E5DDD0] bg-[#FAF7F2] text-[#1C1915]"}`}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>
              <input dir="auto" data-testid="blipchat-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? copy.listening : copy.placeholder} className="h-11 flex-1 rounded-full bg-slate-100 px-4 text-sm text-slate-900 outline-none focus:bg-white focus:ring-1 focus:ring-slate-900" />
              <button data-testid="blipchat-send" type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid h-11 w-11 place-items-center rounded-full bg-[#1C1915] text-white transition-transform hover:bg-[#332D26] active:scale-90 disabled:opacity-40"><Send className="h-4 w-4" /></button>
            </form>
          </motion.div>
          </>
        )}
      </AnimatePresence>
      <AriaCallModal open={callOpen} onOpenChange={setCallOpen} />
    </>
  );
}
