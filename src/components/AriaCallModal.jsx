import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { motion } from "framer-motion";
import {
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, errorMessage } from "@/lib/api";
import { useRegion } from "@/lib/region";
import { triggerAriaGuide } from "@/lib/ariaGuide";
import { AriaStarMark } from "@/components/AriaGuidePet";
import {
  ARIA_CALL_FORMATTED,
  ARIA_GREETINGS,
  ARIA_RETRY,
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

const VoiceBars = ({ active, tone = "clay" }) => {
  const barColor = tone === "sage" ? "bg-[#E59500]" : "bg-[#E59500]";
  return (
    <div className="flex h-6 items-center justify-center gap-1" aria-hidden="true">
      {[0.45, 0.9, 0.65, 1, 0.55].map((h, i) => (
        <motion.span
          key={i}
          className={`w-1 rounded-full ${active ? barColor : "bg-[#BCC5C2]"}`}
          animate={active ? { height: [6, Math.round(h * 22), 6] } : { height: 6 }}
          transition={
            active
              ? { duration: 0.72, repeat: Infinity, delay: i * 0.09, ease: "easeInOut" }
              : { duration: 0.2 }
          }
        />
      ))}
    </div>
  );
};

export default function AriaCallModal({ open, onOpenChange }) {
  const nav = useNavigate();
  const { user, role, isAuthed } = useAuth();
  const { location, setCartOpen, setTopupOpen, setLocationOpen, setSearch } = useShop();
  const region = useRegion();
  const [phase, setPhase] = useState("connecting");
  const [seconds, setSeconds] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [callLang, setCallLang] = useState(() => getSavedLanguage(region.lang));
  const [sessionId, setSessionId] = useState("");
  const [transcript, setTranscript] = useState([]);
  const [callActions, setCallActions] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [callError, setCallError] = useState("");
  const [lastFailedText, setLastFailedText] = useState("");

  const recRef = useRef(null);
  const mountedRef = useRef(true);
  const speakerRef = useRef(true);
  const mutedRef = useRef(false);
  const speakingRef = useRef(false);
  const callLangRef = useRef(callLang);
  const captionEndRef = useRef(null);

  useEffect(() => { speakerRef.current = speakerOn; }, [speakerOn]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { speakingRef.current = speaking; }, [speaking]);
  useEffect(() => { captionEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [transcript]);
  useEffect(() => subscribeLanguage((next) => setCallLang(next)), []);
  useEffect(() => {
    callLangRef.current = callLang;
    if (open && phase === "live" && !mutedRef.current && !speakingRef.current) {
      startMic(callLang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callLang]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAiVoice();
      try { recRef.current?.stop(); } catch { /* ignore */ }
    };
  }, []);

  useEffect(() => {
    if (phase !== "live") return undefined;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const formatTimer = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const startMic = (langOverride) => {
    if (mutedRef.current || !mountedRef.current) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    try { recRef.current?.stop(); } catch { /* ignore */ }
    const activeLang = langOverride || callLangRef.current;
    const rec = new SpeechRec();
    rec.lang = getLangMeta(activeLang).speechLang;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const said = ev.results?.[0]?.[0]?.transcript || "";
      setListening(false);
      if (said.trim()) sendVoiceTurn(said.trim());
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev?.error === "no-speech" && mountedRef.current && !mutedRef.current && !speakingRef.current) {
        window.setTimeout(() => startMic(), 300);
      }
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    registerSpeechRec(rec);
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const speakAria = async (text) => {
    if (!speakerRef.current) {
      startMic();
      return;
    }
    await playOpenAiVoice(text, {
      lang: callLangRef.current,
      onStart: () => { if (mountedRef.current) setSpeaking(true); },
      onEnd: () => {
        if (!mountedRef.current) return;
        setSpeaking(false);
        startMic();
      },
    });
  };

  useEffect(() => {
    if (!open) {
      stopAiVoice();
      try { recRef.current?.stop(); } catch { /* ignore */ }
      return;
    }
    if (!isAuthed) {
      toast.error("Please sign in first to call Aria.");
      onOpenChange(false);
      nav("/login?next=" + encodeURIComponent(window.location.pathname));
      return;
    }

    unlockVoiceAudio();
    setPhase("connecting");
    setSeconds(0);
    setTranscript([]);
    setCallActions([]);
    setCallError("");
    setLastFailedText("");
    setMuted(false);
    setSpeakerOn(true);

    const firstName = String(user?.full_name || user?.name || "").trim().split(/\s+/)[0] || "";
    const greeting = (ARIA_GREETINGS[callLang] || ARIA_GREETINGS.en)(firstName);

    setPhase("live");
    setTranscript([{ role: "assistant", text: greeting }]);
    speakAria(greeting);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const sendVoiceTurn = async (text = draft) => {
    const clean = String(text || "").trim();
    if (!clean || busy) return;
    setDraft("");
    setCallError("");
    setLastFailedText("");
    setTranscript((prev) => [...prev, { role: "user", text: clean }]);
    setBusy(true);
    try {
      const res = await api.aiChat({
        session_id: sessionId || undefined,
        message: clean,
        language: callLang,
        context: {
          page: window.location.pathname,
          role: role || "customer",
          lat: location?.lat ?? null,
          lng: location?.lng ?? null,
          region: callLang,
        },
      });
      if (res?.session_id) setSessionId(res.session_id);
      const reply = res?.text || res?.reply || ARIA_RETRY[callLangRef.current] || ARIA_RETRY.en;
      setCallActions(Array.isArray(res?.actions) ? res.actions : []);
      setTranscript((prev) => [...prev, { role: "assistant", text: reply }]);
      await speakAria(reply);
    } catch (e) {
      const msg = errorMessage(e);
      setCallError(msg);
      setLastFailedText(clean);
    } finally {
      setBusy(false);
    }
  };

  const endCall = () => {
    stopAiVoice();
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setListening(false);
    setSpeaking(false);
    setPhase("ended");
    onOpenChange(false);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (next) {
      try { recRef.current?.stop(); } catch { /* ignore */ }
      setListening(false);
    } else {
      startMic();
    }
  };

  const runCallAction = (action) => {
    if (!action) return;
    if (action.type === "guide" && action.targetId) {
      endCall();
      triggerAriaGuide(action);
    } else if (action.type === "open_cart") {
      endCall();
      setCartOpen(true);
    } else if (action.type === "open_wallet") {
      endCall();
      setTopupOpen(true);
    } else if (action.type === "open_location") {
      endCall();
      setLocationOpen(true);
    } else if (action.type === "search" && action.query) {
      setSearch(action.query);
      endCall();
      nav("/shop");
    } else if (action.type === "set_language" && action.lang) {
      stopAiVoice();
      setSavedLanguage(action.lang);
      setCallLang(action.lang);
    } else if (action.link) {
      endCall();
      nav(action.link);
    }
  };

  const statusText = phase === "connecting"
    ? "Connecting to Aria…"
    : busy
      ? "Thinking…"
      : speaking
        ? "Aria is speaking"
        : listening
          ? "Listening… speak naturally"
          : muted
            ? "Mic muted"
            : "Connected";

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) endCall(); else onOpenChange(true); }}>
      <DialogContent className="max-w-sm overflow-hidden rounded-3xl border border-[#CFD6D4] bg-[#E8ECEB] p-0 text-[#22252A] shadow-2xl">
        <DialogTitle className="sr-only">Call Aria · BlipOut Assistant</DialogTitle>
        <DialogDescription className="sr-only">Live voice conversation with Aria on BlipOut</DialogDescription>

        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-[#CFD6D4] bg-[#F7F8F7] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#E59500]" aria-hidden />
            <span className="text-xs font-semibold tabular-nums text-[#4E5659]">
              {phase === "connecting" ? "Calling…" : formatTimer(seconds)}
            </span>
          </div>
          <select
            aria-label="Call language"
            value={callLang}
            onChange={(e) => {
              stopAiVoice();
              setSpeaking(false);
              setSavedLanguage(e.target.value);
              setCallLang(e.target.value);
            }}
            className="h-8 rounded-lg border border-[#CFD6D4] bg-[#E8ECEB] px-2.5 text-xs font-medium text-[#22252A] outline-none focus:border-[#E59500]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </div>

        {/* Main call stage */}
        <div className="flex flex-col items-center px-5 pb-5 pt-6 text-center">
          <div className="relative flex h-24 w-24 items-center justify-center">
            {(speaking || listening) && (
              <span
                className={`absolute inset-0 animate-ping rounded-3xl ${
                  listening ? "bg-[#E59500]/15" : "bg-[#E59500]/15"
                }`}
              />
            )}
            <AriaStarMark size={72} className="rounded-3xl shadow-card-hover" />
          </div>

          <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-[#22252A]">Aria</h3>
          <p className="font-mono text-[11px] text-[#4E5659]">{ARIA_CALL_FORMATTED}</p>

          <div className="mt-3 flex flex-col items-center gap-1">
            <VoiceBars active={speaking || listening || busy} tone={listening ? "sage" : "clay"} />
            <p className="text-xs font-medium text-[#4E5659]">{statusText}</p>
          </div>

          {callError && (
            <div role="alert" className="mt-3 flex w-full items-center justify-between gap-2 rounded-xl border border-rose-200 bg-[#F9ECEE] px-3 py-2 text-left text-xs text-[#A63D4A]">
              <span className="min-w-0 flex-1">{callError}</span>
              {lastFailedText && (
                <button
                  type="button"
                  onClick={() => sendVoiceTurn(lastFailedText)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F7F8F7] px-2.5 py-1 text-[11px] font-semibold text-[#E59500]"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              )}
            </div>
          )}

          {showCaptions && transcript.length > 0 && (
            <div className="mt-4 max-h-40 w-full space-y-2 overflow-y-auto rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-3 text-left shadow-card">
              {transcript.slice(-6).map((m, i) => (
                <p
                  key={i}
                  dir="auto"
                  className={`text-xs leading-relaxed ${
                    m.role === "assistant" ? "text-[#22252A]" : "text-[#4E5659]"
                  }`}
                >
                  <span className={`font-semibold ${m.role === "assistant" ? "text-[#E59500]" : "text-[#E59500]"}`}>
                    {m.role === "assistant" ? "Aria: " : "You: "}
                  </span>
                  {m.text}
                </p>
              ))}
              <div ref={captionEndRef} />
            </div>
          )}

          {callActions.length > 0 && (
            <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-1.5">
              {callActions.map((a, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => runCallAction(a)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F0CE86] bg-[#FDF3DC] px-3 text-xs font-semibold text-[#C98200] hover:bg-[#E59500] hover:text-[#22252A]"
                >
                  <span>{a.label || "Open"}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}

          {showCaptions && (
            <form onSubmit={(e) => { e.preventDefault(); sendVoiceTurn(); }} className="mt-3 flex w-full items-center gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type instead of speaking…"
                className="h-11 flex-1 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-base text-[#22252A] outline-none placeholder:text-[#4E5659] focus:border-[#E59500] sm:text-sm"
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                aria-label="Send message"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#E59500] text-[#22252A] hover:bg-[#C98200] disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* Call controls */}
          <div className="mt-5 grid w-full grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={toggleMute}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border text-[11px] font-semibold transition-colors ${
                muted
                  ? "border-[#22252A] bg-[#22252A] text-[#E8ECEB]"
                  : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] hover:bg-[#DDE3E1]"
              }`}
            >
              {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {muted ? "Unmute" : "Mute"}
            </button>
            <button
              type="button"
              onClick={() => { if (speakerOn) stopAiVoice(); setSpeakerOn((s) => !s); }}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border text-[11px] font-semibold transition-colors ${
                !speakerOn
                  ? "border-[#22252A] bg-[#22252A] text-[#E8ECEB]"
                  : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] hover:bg-[#DDE3E1]"
              }`}
            >
              {speakerOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              Speaker
            </button>
            <button
              type="button"
              onClick={() => setShowCaptions((c) => !c)}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border text-[11px] font-semibold transition-colors ${
                showCaptions
                  ? "border-[#F0CE86] bg-[#FDF3DC] text-[#C98200]"
                  : "border-[#CFD6D4] bg-[#F7F8F7] text-[#4E5659] hover:bg-[#DDE3E1]"
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              Text
            </button>
            <button
              type="button"
              onClick={endCall}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-[#A63D4A] text-[11px] font-semibold text-[#F7F8F7] hover:bg-[#8E323E]"
            >
              <PhoneOff className="h-4 w-4" />
              End
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
