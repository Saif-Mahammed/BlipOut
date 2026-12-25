import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  Send,
  RotateCcw,
  Mic,
  MicOff,
  Phone,
  Volume2,
  VolumeX,
  ShoppingBag,
  Wallet,
  MapPin,
  Search,
  Globe,
  ArrowRight,
  Compass,
  Maximize2,
  Minimize2,
  LifeBuoy,
  Package,
  Store,
  RefreshCw,
} from "lucide-react";
import { triggerAriaGuide } from "@/lib/ariaGuide";
import { AriaCatOrb } from "@/components/AriaGuidePet";
import AriaCallModal from "@/components/AriaCallModal";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, errorMessage } from "@/lib/api";
import { useRegion } from "@/lib/region";
import {
  CHAT_COPY,
  SUPPORTED_LANGUAGES,
  getLangMeta,
  getSavedLanguage,
  setSavedLanguage,
  subscribeLanguage,
} from "@/lib/languages";
import {
  playOpenAiVoice,
  registerSpeechRec,
  stopAiVoice,
  unlockVoiceAudio,
} from "@/lib/voiceCall";

const SESSION_KEY = "blipout_chat_session";
const HIST_KEY = "blipout_chat_history";
const newSession = () => `chat_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };

const Bubble = ({ m, onRetry }) => (
  <motion.div
    initial={{ opacity: 0, y: 5 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.16 }}
    className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
  >
    <div
      dir="auto"
      className={`max-w-[86%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
        m.role === "user"
          ? "rounded-br-md bg-[#22252A] text-[#E8ECEB]"
          : m.error
            ? "rounded-bl-md border border-rose-200 bg-[#F9ECEE] text-[#A63D4A]"
            : "rounded-bl-md border border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] shadow-card"
      }`}
    >
      {m.text}
    </div>
    {m.error && m.retryText && onRetry && (
      <button
        type="button"
        onClick={() => onRetry(m.retryText)}
        className="mt-1.5 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#7A4E00] hover:bg-[#FDF3DC]"
      >
        <RefreshCw className="h-3 w-3" /> Retry message
      </button>
    )}
  </motion.div>
);

export default function BlipChat() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { role, isAuthed } = useAuth();
  const { location, count, setCartOpen, setTopupOpen, setLocationOpen, setSearch } = useShop();
  const region = useRegion();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [session, setSession] = useState(() => localStorage.getItem(SESSION_KEY) || newSession());
  const [msgs, setMsgs] = useState(() => read(HIST_KEY, []));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [chatLang, setChatLang] = useState(() => getSavedLanguage(region.lang));
  const [callOpen, setCallOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);
  const end = useRef(null);

  useEffect(() => { localStorage.setItem(SESSION_KEY, session); }, [session]);
  useEffect(() => subscribeLanguage((next) => setChatLang(next)), []);
  useEffect(() => {
    localStorage.setItem(HIST_KEY, JSON.stringify(msgs.slice(-40)));
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const onOpenAria = () => {
      if (pathname === "/" || pathname === "/login") return;
      setOpen(true);
    };
    window.addEventListener("blipout:open-aria", onOpenAria);
    return () => window.removeEventListener("blipout:open-aria", onOpenAria);
  }, [pathname]);

  const quickActions = useMemo(() => {
    if (role === "store_owner") {
      return [
        { label: "Pending orders", icon: Package, run: () => nav("/store") },
        { label: "Products", icon: ShoppingBag, run: () => nav("/store?tab=catalog") },
        { label: "Store status", icon: Store, run: () => nav("/store?tab=storefront") },
        { label: "Support", icon: LifeBuoy, run: () => nav("/account/support") },
      ];
    }
    if (role === "thela_vendor") {
      return [
        { label: "Pin live map", icon: MapPin, run: () => nav("/thela?tab=map") },
        { label: "Update stock", icon: ShoppingBag, run: () => nav("/thela?tab=stock") },
        { label: "Reservations", icon: Package, run: () => nav("/thela") },
        { label: "Support", icon: LifeBuoy, run: () => nav("/account/support") },
      ];
    }
    if (role === "local_mobility_provider") {
      return [
        { label: "Active route", icon: MapPin, run: () => triggerAriaGuide({ type: "guide", targetId: "delivery-online-btn", route: "/delivery", message: "Tap here to go online or pause shifts." }) },
        { label: "Call desk", icon: Phone, run: () => { setOpen(false); setCallOpen(true); } },
        { label: "Support", icon: LifeBuoy, run: () => nav("/account/support") },
      ];
    }
    return [
      { label: "Set location", icon: MapPin, run: () => { setLocationOpen(true); setOpen(false); } },
      { label: count > 0 ? `Open cart (${count})` : "Open cart", icon: ShoppingBag, run: () => { setCartOpen(true); setOpen(false); } },
      { label: "My orders", icon: Package, run: () => { nav("/orders"); setOpen(false); } },
      { label: "Support", icon: LifeBuoy, run: () => { nav("/account/support"); setOpen(false); } },
    ];
  }, [role, count, nav, setCartOpen, setLocationOpen]);

  if (pathname === "/" || pathname === "/login") return null;

  const runAction = (action) => {
    if (!action) return;
    if (action.type === "guide" && action.targetId) {
      triggerAriaGuide(action);
      return;
    }
    if (action.type === "open_cart") {
      setCartOpen(true);
      setOpen(false);
    } else if (action.type === "open_wallet") {
      setTopupOpen(true);
      setOpen(false);
    } else if (action.type === "open_location") {
      setLocationOpen(true);
      setOpen(false);
    } else if (action.type === "search" && action.query) {
      setSearch(action.query);
      nav("/shop");
      setOpen(false);
    } else if (action.type === "set_language" && action.lang) {
      stopAiVoice();
      setSavedLanguage(action.lang);
      setChatLang(action.lang);
    } else if (action.link) {
      nav(action.link);
      setOpen(false);
    }
  };

  const actionIcon = (action) => {
    if (action?.type === "guide") return <Compass className="h-3.5 w-3.5 shrink-0" />;
    if (action?.type === "open_cart") return <ShoppingBag className="h-3.5 w-3.5 shrink-0" />;
    if (action?.type === "open_wallet") return <Wallet className="h-3.5 w-3.5 shrink-0" />;
    if (action?.type === "open_location") return <MapPin className="h-3.5 w-3.5 shrink-0" />;
    if (action?.type === "search") return <Search className="h-3.5 w-3.5 shrink-0" />;
    if (action?.type === "set_language") return <Globe className="h-3.5 w-3.5 shrink-0" />;
    return <ArrowRight className="h-3.5 w-3.5 shrink-0" />;
  };

  const detectLocalGuide = (msg) => {
    const t = String(msg || "").toLowerCase();
    if (/locat|area|gps|address|pincode|pin code/.test(t)) return { type: "guide", targetId: "location-picker", label: "Show location", route: "/shop", message: "Tap here to set your area with GPS or search." };
    if (/open|store|shop|cart|thela/.test(t) && role === "customer") return { type: "guide", targetId: "store-list", label: "Show shops", route: "/shop", message: "Tap any shop row to open its full store page." };
    if (/map/.test(t) && role === "customer") return { type: "guide", targetId: "open-map-btn", label: "Show map", route: "/shop", message: "Tap here to view nearby shops on the live map." };
    if (/support|help|issue|refund|ticket/.test(t)) return { type: "navigate", label: "Open Support", link: "/account/support" };
    if (/order|track/.test(t) && role === "customer") return { type: "guide", targetId: "orders-tab", label: "Show orders", message: "Tap here to track active orders." };
    if (/product|catalog|stock|add item/.test(t) && role === "store_owner") return { type: "guide", targetId: "store-catalog-tab", label: "Show products", route: "/store?tab=catalog", message: "Tap Products in the navbar to add or edit items." };
    if (/open|close|hide/.test(t) && role === "store_owner") return { type: "guide", targetId: "store-open-switch", label: "Show status", route: "/store?tab=storefront", message: "Use the switches here to open or close your store." };
    if (/pin|map|spot/.test(t) && role === "thela_vendor") return { type: "guide", targetId: "thela-pin-btn", label: "Show Live Map", route: "/thela?tab=map", message: "Tap Live Map to pin your cart location." };
    if (/online|offline|shift/.test(t) && role === "local_mobility_provider") return { type: "guide", targetId: "delivery-online-btn", label: "Show toggle", route: "/delivery", message: "Tap here to go online or pause deliveries." };
    return null;
  };

  const send = async (t = text) => {
    const msg = String(t || "").trim();
    if (!msg || busy) return;
    if (!isAuthed) {
      setText("");
      setMsgs((m) => [
        ...m,
        { role: "user", text: msg },
        {
          role: "ai",
          text: "Please sign in first so I can check live orders, shops, and help you properly.",
          actions: [{ type: "navigate", label: "Sign in", link: `/login?next=${encodeURIComponent(pathname)}` }],
        },
      ]);
      return;
    }
    if (voiceOn) unlockVoiceAudio();
    const localGuide = detectLocalGuide(msg);
    setText("");
    setMsgs((m) => [...m, { role: "user", text: msg }]);
    setBusy(true);
    try {
      const d = await api.aiChat({
        session_id: session,
        message: msg,
        language: chatLang,
        context: { page: pathname, role: role || "guest", lat: location?.lat ?? null, lng: location?.lng ?? null, region: chatLang },
      });
      if (d?.session_id) setSession(d.session_id);
      const replyText = d?.text ?? d?.reply ?? d?.message ?? "I couldn't prepare a reply just now. Please try again.";
      const actions = Array.isArray(d?.actions) ? [...d.actions] : [];
      if (localGuide && !actions.some((a) => a?.label === localGuide.label)) actions.push(localGuide);
      setMsgs((m) => [...m, { role: "ai", text: replyText, actions }]);
      if (voiceOn && isAuthed) playOpenAiVoice(replyText, { lang: chatLang });
    } catch (e) {
      setMsgs((m) => [
        ...m,
        {
          role: "ai",
          error: true,
          retryText: e?.response?.status === 401 ? undefined : msg,
          text: e?.response?.status === 401 ? "Your session expired. Please sign in to continue chatting with Aria." : errorMessage(e),
          actions: e?.response?.status === 401
            ? [{ type: "navigate", label: "Sign in", link: `/login?next=${encodeURIComponent(pathname)}` }]
            : (localGuide ? [localGuide] : []),
        },
      ]);
    } finally {
      setBusy(false);
    }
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
    rec.lang = getLangMeta(chatLang).speechLang;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const said = ev.results?.[0]?.[0]?.transcript || "";
      setListening(false);
      if (said.trim()) send(said.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    registerSpeechRec(rec);
    setListening(true);
    rec.start();
  };

  const reset = () => { stopAiVoice(); setMsgs([]); setSession(newSession()); };
  const last = msgs[msgs.length - 1];
  const copy = CHAT_COPY[chatLang] || CHAT_COPY.en;
  const chips = !msgs.length ? copy.suggest[role === "store_owner" ? "store_owner" : "customer"] : [];
  const fabBottom = ["store_owner", "thela_vendor", "local_mobility_provider"].includes(role)
    ? "bottom-5 lg:bottom-6"
    : count
      ? "bottom-[calc(env(safe-area-inset-bottom)+140px)] lg:bottom-24"
      : "bottom-[calc(env(safe-area-inset-bottom)+74px)] lg:bottom-6";

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            type="button"
            key="fab"
            data-testid="blipchat-open"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setOpen(true)}
            aria-label="Open Aria assistant"
            className={`fixed right-3 z-30 flex items-center gap-2 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] p-1.5 pr-3.5 text-sm font-semibold text-[#22252A] shadow-card-hover transition-colors hover:border-[#E59500]/50 hover:bg-[#FDF3DC] lg:right-6 ${fabBottom}`}
          >
            <AriaCatOrb size={34} />
            <span className="font-display tracking-tight">Aria</span>
            <span className="h-2 w-2 rounded-full bg-[#E59500]" aria-hidden />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            data-testid="blipchat-panel"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`fixed inset-x-0 bottom-0 z-50 flex flex-col overflow-hidden rounded-t-3xl border border-[#CFD6D4] bg-[#E8ECEB] shadow-[0_24px_60px_-16px_rgba(42,37,32,0.22)] sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[392px] sm:rounded-2xl lg:top-[76px] lg:bottom-4 lg:h-auto lg:w-[388px] ${expanded ? "h-[88dvh]" : "h-[64dvh]"}`}
          >
            {/* Header */}
            <div className="flex items-center gap-2.5 border-b border-[#39322C] bg-[#22252A] px-4 py-3 text-[#E8ECEB]">
              <AriaCatOrb size={36} />
              <div className="min-w-0 flex-1">
                <p className="notranslate font-display text-sm font-semibold leading-tight">Aria</p>
                <p className="flex items-center gap-1.5 text-[11px] text-[#BCC5C2]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#76B2A3]" aria-hidden />
                  BlipOut assistant
                </p>
              </div>
              <select
                aria-label="Assistant language"
                value={chatLang}
                onChange={(e) => { stopAiVoice(); setSavedLanguage(e.target.value); setChatLang(e.target.value); }}
                className="h-8 rounded-lg border border-[#F7F8F7]/15 bg-[#F7F8F7]/10 px-2 text-xs font-medium text-[#E8ECEB] outline-none hover:bg-[#F7F8F7]/15"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#22252A] text-[#E8ECEB]">{l.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => { stopAiVoice(); setOpen(false); setCallOpen(true); }}
                aria-label="Call Aria"
                title="Voice call Aria"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#E59500] text-[#22252A] transition hover:bg-[#C98200]"
              >
                <Phone className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label="Resize Aria"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#BCC5C2] hover:bg-[#F7F8F7]/10 lg:hidden"
              >
                {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                data-testid="blipchat-close"
                onClick={() => { stopAiVoice(); setOpen(false); }}
                aria-label="Close Aria"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#BCC5C2] hover:bg-[#F7F8F7]/10 hover:text-[#F7F8F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Subtle toolbar */}
            <div className="flex items-center justify-between gap-2 border-b border-[#CFD6D4] bg-[#F7F8F7] px-3 py-2">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                {quickActions.map((qa) => {
                  const Icon = qa.icon;
                  return (
                    <button
                      key={qa.label}
                      type="button"
                      onClick={qa.run}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] px-2.5 text-xs font-medium text-[#22252A] transition-colors hover:border-[#E59500]/40 hover:bg-[#FDF3DC] hover:text-[#E59500]"
                    >
                      <Icon className="h-3.5 w-3.5 text-[#E59500]" />
                      {qa.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => { if (voiceOn) stopAiVoice(); else unlockVoiceAudio(); setVoiceOn((v) => !v); }}
                  aria-label={voiceOn ? "Mute Aria voice" : "Enable Aria voice"}
                  title={voiceOn ? "Voice replies on" : "Voice replies muted"}
                  className="grid h-8 w-8 place-items-center rounded-lg text-[#4E5659] hover:bg-[#DDE3E1]"
                >
                  {voiceOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  data-testid="blipchat-reset"
                  onClick={reset}
                  aria-label="Start new chat"
                  title="New conversation"
                  className="grid h-8 w-8 place-items-center rounded-lg text-[#4E5659] hover:bg-[#DDE3E1]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Conversation */}
            <div data-testid="blipchat-messages" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {!msgs.length && (
                <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
                  <div className="flex items-center gap-3">
                    <AriaCatOrb size={42} />
                    <div>
                      <p className="font-display text-sm font-semibold text-[#22252A]">{copy.greet}</p>
                      <p className="text-xs text-[#4E5659]">Ask anything or tap a shortcut above</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[#4E5659]">
                    {copy.intro}{!isAuthed && copy.signInHint}
                  </p>
                </div>
              )}
              {msgs.map((m, i) => <Bubble key={i} m={m} onRetry={send} />)}
              {last?.actions?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {last.actions.map((a, i) => (
                    <button
                      type="button"
                      key={i}
                      data-testid={`blipchat-action-${i}`}
                      onClick={() => runAction(a)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F0CE86] bg-[#FDF3DC] px-3 text-xs font-semibold text-[#C98200] transition-colors hover:bg-[#E59500] hover:text-[#22252A]"
                    >
                      {actionIcon(a)}
                      <span>{a.label || "Open"}</span>
                    </button>
                  ))}
                </div>
              )}
              {busy && (
                <div data-testid="blipchat-typing" className="flex w-16 gap-1.5 rounded-2xl rounded-bl-md border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 py-3 shadow-card">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E59500]" style={{ animationDelay: `${i * 120}ms` }} />
                  ))}
                </div>
              )}
              <div ref={end} />
            </div>

            {chips.length > 0 && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2.5">
                {chips.map((c) => (
                  <button
                    type="button"
                    key={c}
                    data-testid={`blipchat-suggest-${c.slice(0, 12).replace(/\W+/g, "-").toLowerCase()}`}
                    onClick={() => send(c)}
                    className="min-h-[38px] shrink-0 rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-xs font-medium text-[#22252A] transition-colors hover:border-[#E59500]/50 hover:bg-[#FDF3DC]"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => { e.preventDefault(); send(); }}
              className="flex items-center gap-2 border-t border-[#CFD6D4] bg-[#F7F8F7] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <button
                type="button"
                onClick={toggleMic}
                aria-label="Speak to Aria"
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border transition-colors ${
                  listening
                    ? "border-[#E59500] bg-[#FDF3DC] text-[#7A4E00]"
                    : "border-[#CFD6D4] bg-[#E8ECEB] text-[#22252A] hover:bg-[#DDE3E1]"
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                dir="auto"
                data-testid="blipchat-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={listening ? copy.listening : copy.placeholder}
                className="h-11 flex-1 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-3.5 text-base text-[#22252A] outline-none placeholder:text-[#4E5659] focus:border-[#E59500] focus:bg-[#F7F8F7] sm:text-sm"
              />
              <button
                data-testid="blipchat-send"
                type="submit"
                disabled={busy || !text.trim()}
                aria-label="Send message"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#E59500] text-[#22252A] transition-colors hover:bg-[#C98200] active:scale-95 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
      <AriaCallModal open={callOpen} onOpenChange={setCallOpen} />
    </>
  );
}
