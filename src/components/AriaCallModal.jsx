import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MessageSquare, Mic, MicOff, PhoneOff, Send, Sparkles, Volume2, VolumeX } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, errorMessage } from "@/lib/api";
import { useRegion } from "@/lib/region";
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
  ARIA_VOICE_OPTIONS,
  getSelectedAriaVoice,
  playOpenAiVoice,
  registerSpeechRec,
  setSelectedAriaVoice,
  stopAiVoice,
  subscribeAriaVoice,
  unlockVoiceAudio,
} from "@/lib/voiceCall";

export default function AriaCallModal({ open, onOpenChange }) {
  const { user, role, isAuthed } = useAuth();
  const { location } = useShop();
  const region = useRegion();
  const [phase, setPhase] = useState("connecting"); // connecting | live | ended
  const [seconds, setSeconds] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [callLang, setCallLang] = useState(() => getSavedLanguage(region.lang));
  const [ariaVoice, setAriaVoice] = useState(() => getSelectedAriaVoice());
  const [sessionId, setSessionId] = useState("");
  const [transcript, setTranscript] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const recRef = useRef(null);
  const mountedRef = useRef(true);
  const speakerRef = useRef(true);
  const mutedRef = useRef(false);
  const speakingRef = useRef(false);
  const callLangRef = useRef(callLang);

  useEffect(() => { speakerRef.current = speakerOn; }, [speakerOn]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { speakingRef.current = speaking; }, [speaking]);
  useEffect(() => subscribeLanguage((next) => setCallLang(next)), []);
  useEffect(() => subscribeAriaVoice((next) => setAriaVoice(next)), []);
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

  const formatTimer = (s) => {
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  };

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
      return;
    }

    unlockVoiceAudio();
    setPhase("connecting");
    setSeconds(0);
    setTranscript([]);
    setMuted(false);
    setSpeakerOn(true);

    const firstName = String(user?.full_name || "").trim().split(/\s+/)[0] || "";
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
      setTranscript((prev) => [...prev, { role: "assistant", text: reply }]);
      await speakAria(reply);
    } catch (e) {
      toast.error(errorMessage(e));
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

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) endCall(); else onOpenChange(true); }}>
      <DialogContent className="max-w-sm overflow-hidden border-[#3E352B] bg-gradient-to-b from-[#1C1915] via-[#26201A] to-[#14110E] p-0 text-white shadow-2xl">
        <DialogTitle className="sr-only">Call Aria · BlipOut Care</DialogTitle>
        <DialogDescription className="sr-only">Live voice call with Aria from BlipOut Care</DialogDescription>

        <div className="flex flex-col items-center px-6 pb-6 pt-8 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8CBB8]">
            {phase === "connecting" ? "Calling…" : formatTimer(seconds)}
          </p>

          <div className="relative mt-6 grid h-28 w-28 place-items-center">
            {(speaking || listening || phase === "connecting") && (
              <>
                <span className={`absolute inset-0 animate-ping rounded-full ${listening ? "bg-emerald-400/20" : "bg-[#D8CBB8]/20"}`} />
                <span className={`absolute -inset-3 animate-pulse rounded-full border ${listening ? "border-emerald-400/30" : "border-[#D8CBB8]/25"}`} />
              </>
            )}
            <div className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-[#D8CBB8] to-[#8C6D46] text-[#1C1915] shadow-lg">
              <Sparkles className="h-9 w-9" />
            </div>
          </div>

          <h3 className="mt-5 font-display text-xl font-semibold tracking-tight text-white">Aria</h3>
          <p className="font-mono text-[11px] text-[#D8CBB8]/80">{ARIA_CALL_FORMATTED}</p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
            {SUPPORTED_LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => {
                  stopAiVoice();
                  setSpeaking(false);
                  setSavedLanguage(l.code);
                  setCallLang(l.code);
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${callLang === l.code ? "bg-[#D8CBB8] text-[#1C1915]" : "bg-white/10 text-white/80 hover:bg-white/20"}`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-center">
            <select
              aria-label="Aria voice"
              value={ariaVoice}
              onChange={(e) => {
                const next = setSelectedAriaVoice(e.target.value);
                setAriaVoice(next);
                unlockVoiceAudio();
                const greet = ARIA_GREETINGS[callLang]?.(user?.name?.split(" ")[0] || "") || ARIA_GREETINGS.en("");
                playOpenAiVoice(greet, {
                  lang: callLang,
                  voice: next,
                  onStart: () => setSpeaking(true),
                  onEnd: () => setSpeaking(false),
                });
              }}
              className="h-7 rounded-full border border-white/20 bg-white/10 px-3 text-[11px] font-semibold text-white outline-none backdrop-blur"
            >
              {ARIA_VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id} className="bg-[#1C1915] text-white">
                  Voice: {v.label} · {v.hint}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-1 text-xs text-[#D8CBB8]">
            {phase === "connecting"
              ? "Connecting to BlipOut Care…"
              : busy
                ? "Thinking…"
                : speaking
                  ? "Aria is speaking…"
                  : listening
                    ? "Listening… speak naturally"
                    : muted
                      ? "Mic muted · tap mic to speak"
                      : "Connected · tap mic or type"}
          </p>

          {showCaptions && transcript.length > 0 && (
            <div className="mt-5 max-h-40 w-full space-y-2 overflow-y-auto rounded-2xl border border-white/10 bg-black/25 p-3 text-left">
              {transcript.slice(-4).map((m, i) => (
                <p key={i} dir="auto" className={`text-xs leading-relaxed ${m.role === "assistant" ? "text-[#FAF7F2]" : "text-[#D8CBB8]"}`}>
                  <span className="font-semibold">{m.role === "assistant" ? "Aria: " : "You: "}</span>
                  {m.text}
                </p>
              ))}
            </div>
          )}

          {showCaptions && (
            <form onSubmit={(e) => { e.preventDefault(); sendVoiceTurn(); }} className="mt-3 flex w-full items-center gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Or type a message…"
                className="h-10 flex-1 rounded-full border border-white/15 bg-white/10 px-4 text-xs text-white placeholder:text-white/50 outline-none focus:border-[#D8CBB8]"
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                className="grid h-10 w-10 place-items-center rounded-full bg-[#D8CBB8] text-[#1C1915] disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}

          <div className="mt-6 grid w-full grid-cols-4 gap-3">
            <button
              type="button"
              onClick={toggleMute}
              className={`flex flex-col items-center gap-1.5 rounded-2xl py-2.5 text-[11px] font-medium transition-colors ${muted ? "bg-white text-[#1C1915]" : "bg-white/10 text-white hover:bg-white/15"}`}
            >
              {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              {muted ? "Unmute" : "Mute"}
            </button>
            <button
              type="button"
              onClick={() => { if (speakerOn) stopAiVoice(); setSpeakerOn((s) => !s); }}
              className={`flex flex-col items-center gap-1.5 rounded-2xl py-2.5 text-[11px] font-medium transition-colors ${!speakerOn ? "bg-white text-[#1C1915]" : "bg-white/10 text-white hover:bg-white/15"}`}
            >
              {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
              Speaker
            </button>
            <button
              type="button"
              onClick={() => setShowCaptions((c) => !c)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl py-2.5 text-[11px] font-medium transition-colors ${showCaptions ? "bg-white/20 text-white" : "bg-white/10 text-white/70"}`}
            >
              <MessageSquare className="h-5 w-5" />
              Captions
            </button>
            <button
              type="button"
              onClick={endCall}
              className="flex flex-col items-center gap-1.5 rounded-2xl bg-rose-600 py-2.5 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              <PhoneOff className="h-5 w-5" />
              End
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
