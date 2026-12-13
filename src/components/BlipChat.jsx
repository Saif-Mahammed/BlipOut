import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X, Send, RotateCcw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, errorMessage } from "@/lib/api";
import { useRegion } from "@/lib/region";

const SESSION_KEY = "blipout_chat_session";
const HIST_KEY = "blipout_chat_history";
const newSession = () => `chat_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };

const SUGGEST = {
  customer: ["Which street carts are open near me?", "Cancel my last order", "Where's my refund?", "Find fresh curd nearby"],
  store_owner: ["How do I scan a product?", "Why was an order auto-cancelled?", "Post today's specials", "Pause my store for 1 hour"],
};

const Bubble = ({ m }) => (
  <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
    <div className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${m.role === "user" ? "rounded-br-md bg-slate-900 text-white" : m.error ? "rounded-bl-md bg-rose-50 text-rose-700" : "rounded-bl-md border border-slate-200 bg-white text-slate-800"}`}>{m.text}</div>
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
  const end = useRef(null);

  useEffect(() => { localStorage.setItem(SESSION_KEY, session); }, [session]);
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
    setText(""); setMsgs((m) => [...m, { role: "user", text: msg }]); setBusy(true);
    try {
      const d = await api.aiChat({ session_id: session, message: msg, context: { page: pathname, role: role || "guest", lat: location?.lat ?? null, lng: location?.lng ?? null, region: region.lang } });
      if (d?.session_id) setSession(d.session_id);
      setMsgs((m) => [...m, { role: "ai", text: d?.text ?? d?.reply ?? d?.message ?? "I couldn't prepare a reply just now. Please try again.", actions: d?.actions || [] }]);
    } catch (e) { setMsgs((m) => [...m, { role: "ai", error: true, text: errorMessage(e) }]); }
    setBusy(false);
  };
  const reset = () => { setMsgs([]); setSession(newSession()); };
  const last = msgs[msgs.length - 1];
  const chips = !msgs.length ? SUGGEST[role === "store_owner" ? "store_owner" : "customer"] : [];

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button key="fab" data-testid="blipchat-open" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} whileTap={{ scale: 0.92 }}
            onClick={() => setOpen(true)} aria-label="Open Blip AI"
            className={`fixed right-3 z-30 flex h-12 w-12 items-center justify-center gap-2 rounded-full bg-slate-900 text-sm font-semibold text-white shadow-[0_18px_40px_-12px_rgba(15,23,42,.6)] hover:bg-slate-800 sm:h-14 sm:w-auto sm:pl-4 sm:pr-5 lg:right-6 ${["store_owner", "thela_vendor"].includes(role) ? "bottom-20 lg:bottom-6" : count ? "bottom-[9.5rem] lg:bottom-28" : "bottom-[5.25rem] lg:bottom-6"}`}>
            <span className="grid h-8 w-8 place-items-center rounded-full bg-indigo-400 text-slate-900"><Sparkles className="h-4 w-4" /></span><span className="hidden sm:inline">Blip AI</span>
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <>
          <motion.div key="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-[1px]" />
          <motion.div key="panel" data-testid="blipchat-panel" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}
            className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-[#FAF7F2] shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[600px] sm:w-[400px] sm:rounded-3xl">
            <div className="flex items-center gap-3 bg-slate-900 px-4 py-3.5 text-white">
              <span className="relative grid h-10 w-10 place-items-center rounded-full bg-indigo-400 text-slate-900"><Sparkles className="h-5 w-5" /><span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900" /></span>
              <div className="min-w-0 flex-1"><p className="notranslate font-display font-semibold">Blip AI</p><p className="text-xs text-slate-300">Orders, refunds, stores — just ask</p></div>
              <button data-testid="blipchat-reset" onClick={reset} aria-label="New chat" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>
              <button data-testid="blipchat-close" onClick={() => setOpen(false)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <div data-testid="blipchat-messages" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {!msgs.length && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="notranslate text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">{region.greet}!</p>
                  <p className="mt-1 text-sm text-slate-700">I can find what's in stock nearby, cancel orders, check refunds and help sellers manage their shop.{!isAuthed && " Sign in so I can see your orders."}</p>
                </div>
              )}
              {msgs.map((m, i) => <Bubble key={i} m={m} />)}
              {last?.actions?.map((a, i) => a.link && (
                <button key={i} data-testid={`blipchat-action-${i}`} onClick={() => { nav(a.link); setOpen(false); }} className="ml-1 mr-2 inline-flex h-8 items-center rounded-full border border-slate-900 px-3 text-xs font-semibold text-slate-900 hover:bg-slate-900 hover:text-white">{a.label || "Open"}</button>
              ))}
              {busy && <div data-testid="blipchat-typing" className="flex w-16 gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-3">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
              <div ref={end} />
            </div>
            {chips.length > 0 && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2">
                {chips.map((c) => <button key={c} data-testid={`blipchat-suggest-${c.slice(0, 12).replace(/\W+/g, "-").toLowerCase()}`} onClick={() => send(c)} className="h-8 shrink-0 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-slate-900">{c}</button>)}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <input data-testid="blipchat-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Blip AI…" className="h-11 flex-1 rounded-full bg-slate-100 px-4 text-sm text-slate-900 outline-none focus:bg-white focus:ring-1 focus:ring-slate-900" />
              <button data-testid="blipchat-send" type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid h-11 w-11 place-items-center rounded-full bg-slate-900 text-white transition-transform hover:bg-slate-800 active:scale-90 disabled:opacity-40"><Send className="h-4 w-4" /></button>
            </form>
          </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
