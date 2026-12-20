import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, CheckCircle2, Film, Mic, MicOff, Phone, PhoneCall, PhoneOff, Send, Sparkles, Volume2, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api, errorMessage } from "@/lib/api";
import { Btn } from "@/components/Primitives";
import { playOpenAiVoice, registerSpeechRec, startRingtone, stopAiVoice, stopRingtone, unlockVoiceAudio } from "@/lib/voiceCall";

const QUICK_TOPICS = ["Missing item", "Wrong item", "Damaged / spoiled", "Late delivery", "Quality issue"];

export default function DisputeAiModal({ order, open, onOpenChange, onDone }) {
  const [step, setStep] = useState("what"); // what -> questions -> ringing -> call
  const [topic, setTopic] = useState(QUICK_TOPICS[0]);
  const [whatHappened, setWhatHappened] = useState("");
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [extraNote, setExtraNote] = useState("");
  const [selectedItems, setSelectedItems] = useState([]);
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);

  const [disputeId, setDisputeId] = useState(null);
  const [callTranscript, setCallTranscript] = useState([]);
  const [callInput, setCallInput] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const recRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopRingtone();
      stopAiVoice();
      try { recRef.current?.stop(); } catch { /* ignore */ }
    };
  }, []);

  const resetAll = () => {
    stopRingtone();
    stopAiVoice();
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setStep("what");
    setWhatHappened("");
    setQuestions([]);
    setAnswers({});
    setExtraNote("");
    setSelectedItems([]);
    evidenceFiles.forEach((f) => { if (f.previewUrl) URL.revokeObjectURL(f.previewUrl); });
    setEvidenceFiles([]);
    setDisputeId(null);
    setCallTranscript([]);
    setCallInput("");
    setCallEnded(false);
    setSpeaking(false);
    setListening(false);
  };

  const startListening = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || !mountedRef.current) return;
    try { recRef.current?.stop(); } catch { /* ignore */ }
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const said = event.results?.[0]?.[0]?.transcript || "";
      setListening(false);
      if (said.trim()) sendCallReply(said.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      setListening(true);
      registerSpeechRec(rec);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const toggleMic = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error("Voice mic is not supported in this browser—type your reply below.");
      return;
    }
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    startListening();
  };

  const speakTurn = async (text, shouldListenAfter = false) => {
    let savedLang = "en";
    try {
      const s = localStorage.getItem("blipout_aria_lang");
      if (["en", "te", "hi", "ur", "kn", "ml", "ta"].includes(s)) savedLang = s;
    } catch { /* ignore */ }
    await playOpenAiVoice(text, {
      lang: savedLang,
      onStart: () => { if (mountedRef.current) setSpeaking(true); },
      onEnd: () => {
        if (!mountedRef.current) return;
        setSpeaking(false);
        if (shouldListenAfter) startListening();
      },
    });
  };

  const loadQuestions = async () => {
    const prompt = whatHappened.trim() || topic;
    setBusy(true);
    try {
      const res = await api.disputeAiQuestions({ orderId: order.id, whatHappened: prompt });
      setQuestions(res?.questions || []);
      setStep("questions");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleItem = (label) => {
    setSelectedItems((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  };

  const handleFilesSelected = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    if (!picked.length) return;
    const remaining = Math.max(0, 4 - evidenceFiles.length);
    const next = picked.slice(0, remaining).map((file) => ({
      file,
      kind: file.type.startsWith("video/") ? "video" : "image",
      previewUrl: URL.createObjectURL(file),
    }));
    setEvidenceFiles((prev) => [...prev, ...next]);
  };

  const removeEvidence = (idx) => {
    setEvidenceFiles((prev) => {
      const target = prev[idx];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const submitDisputeAndRing = async () => {
    const unanswered = questions.some((q) => !answers[q.id]);
    if (unanswered) {
      toast.error("Please choose an answer for each question.");
      return;
    }
    unlockVoiceAudio();
    setBusy(true);
    try {
      let uploadedEvidence = [];
      if (evidenceFiles.length > 0) {
        const uploadRes = await api.uploadDisputeEvidence(evidenceFiles.map((x) => x.file));
        uploadedEvidence = uploadRes?.files || [];
      }

      const qaList = questions.map((q) => ({ question: q.question, answer: answers[q.id] }));
      const summaryDesc = [
        whatHappened.trim() || topic,
        selectedItems.length ? `Affected items: ${selectedItems.join(", ")}` : "",
        extraNote.trim() ? `Additional details: ${extraNote.trim()}` : "",
      ].filter(Boolean).join("\n");

      const created = await api.createDispute({
        orderId: order.id,
        disputeType: topic,
        description: summaryDesc,
        aiQuestions: qaList,
        affectedItems: selectedItems,
        evidence: uploadedEvidence,
      });
      setDisputeId(created.id);
      setStep("ringing");
      startRingtone();
      toast("Incoming call from Aria · BlipOut Care");
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        new Notification("Incoming Call · Aria (BlipOut Care)", {
          body: `Tap to answer regarding Order #${order.code}`,
          icon: "/blipout-logo.png",
          tag: `call-${created.id}`,
          requireInteraction: true,
        });
      }
      onDone?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const answerCall = async () => {
    unlockVoiceAudio();
    stopRingtone();
    setStep("call");
    setBusy(true);
    try {
      const firstTurn = await api.disputeAiCallTurn(disputeId, "");
      setCallTranscript(firstTurn.transcript || [{ role: "assistant", text: firstTurn.assistantText }]);
      await speakTurn(firstTurn.assistantText, !firstTurn.done);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const declineCall = () => {
    stopRingtone();
    stopAiVoice();
    toast.success("Your dispute has been sent to the store (15m to resolve).");
    resetAll();
    onOpenChange(false);
  };

  const sendCallReply = async (replyText = callInput) => {
    const clean = String(replyText || "").trim();
    if (!clean || !disputeId || busy) return;
    setCallInput("");
    setBusy(true);
    try {
      const turn = await api.disputeAiCallTurn(disputeId, clean);
      setCallTranscript(turn.transcript || []);
      if (turn.done) {
        setCallEnded(true);
        await speakTurn(turn.assistantText, false);
      } else {
        await speakTurn(turn.assistantText, true);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) { stopRingtone(); stopAiVoice(); } onOpenChange(v); }}>
      <SheetContent data-testid="issue-drawer" side="bottom" className="mx-auto max-h-[90vh] max-w-lg overflow-y-auto rounded-t-2xl border-[#E5DDD0] bg-white">
        <SheetHeader className="text-left">
          <SheetTitle className="flex items-center gap-2 text-lg font-semibold text-[#1C1915]">
            <Sparkles className="h-4 w-4 text-[#7C5E3C]" />
            {step === "ringing" ? "Incoming BlipOut Care Call" : step === "call" ? "Aria · BlipOut Care" : "Report an Order Issue"}
          </SheetTitle>
          <SheetDescription className="text-[#5C544B]">Order #{order.code}</SheetDescription>
        </SheetHeader>

        {step === "what" && (
          <div className="mt-4 space-y-4">
            <div>
              <p className="mb-2 text-sm font-semibold text-[#1C1915]">First, what happened?</p>
              <div className="flex flex-wrap gap-2">
                {QUICK_TOPICS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopic(t)}
                    className={`h-8 rounded-full px-3 text-xs font-medium transition-colors ${topic === t ? "bg-[#1C1915] text-white" : "border border-[#E5DDD0] bg-[#FAF7F2] text-[#5C544B]"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            {Array.isArray(order.items) && order.items.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-[#1C1915]">Select affected items (optional)</p>
                <div className="flex flex-wrap gap-1.5">
                  {order.items.map((item, idx) => {
                    const label = `${item.qty || 1}× ${item.name}`;
                    const picked = selectedItems.includes(label);
                    return (
                      <button
                        key={`${label}-${idx}`}
                        type="button"
                        onClick={() => toggleItem(label)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${picked ? "bg-[#7C5E3C] text-white" : "border border-[#E5DDD0] bg-white text-[#5C544B]"}`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <textarea
              data-testid="issue-description"
              value={whatHappened}
              onChange={(e) => setWhatHappened(e.target.value)}
              rows={3}
              placeholder="Briefly tell us what happened (e.g., 2 items were missing from my bag)…"
              className="w-full rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-3 text-sm text-[#1C1915] outline-none focus:border-[#7C5E3C] focus:bg-white"
            />
            <Btn disabled={busy} onClick={loadQuestions} className="h-11 w-full bg-[#1C1915] text-white hover:bg-[#332D26]">
              {busy ? "Preparing AI questions…" : "Continue"}
            </Btn>
          </div>
        )}

        {step === "questions" && (
          <div className="mt-4 space-y-4">
            {questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-3.5">
                <p className="text-xs font-semibold text-[#1C1915]">{idx + 1}. {q.question}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {q.options.map((opt) => {
                    const selected = answers[q.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${selected ? "bg-[#1C1915] text-white" : "border border-[#E5DDD0] bg-white text-[#5C544B] hover:border-[#7C5E3C]"}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#1C1915]">Any other details? (Optional)</label>
              <textarea
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                rows={2}
                placeholder="Type any extra issue or note for the store & support…"
                className="w-full rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-3 text-sm text-[#1C1915] outline-none focus:border-[#7C5E3C] focus:bg-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1C1915]">Photos or Videos (up to 4)</label>
                <button
                  type="button"
                  disabled={evidenceFiles.length >= 4}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#D8CBB8] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#1C1915] disabled:opacity-40"
                >
                  <Camera className="h-3.5 w-3.5 text-[#7C5E3C]" />Add Photo / Video
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              {evidenceFiles.length > 0 && (
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {evidenceFiles.map((ev, idx) => (
                    <div key={idx} className="relative h-16 overflow-hidden rounded-xl border border-[#E5DDD0] bg-[#FAF7F2]">
                      {ev.kind === "video" ? (
                        <div className="flex h-full w-full flex-col items-center justify-center text-[10px] font-medium text-[#5C544B]">
                          <Film className="h-4 w-4 text-[#7C5E3C]" />Video
                        </div>
                      ) : (
                        <img src={ev.previewUrl} alt="" className="h-full w-full object-cover" />
                      )}
                      <button
                        type="button"
                        onClick={() => removeEvidence(idx)}
                        className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setStep("what")} className="h-11 rounded-xl border border-[#E5DDD0] px-4 text-sm font-medium text-[#5C544B]">Back</button>
              <Btn disabled={busy} onClick={submitDisputeAndRing} className="h-11 flex-1 bg-[#1C1915] text-white hover:bg-[#332D26]">
                {busy ? "Submitting…" : "Submit & Connect Call"}
              </Btn>
            </div>
          </div>
        )}

        {step === "ringing" && (
          <div className="mt-6 flex flex-col items-center space-y-5 py-4 text-center">
            <div className="relative grid h-20 w-20 place-items-center rounded-full bg-[#FAF7F2] ring-4 ring-[#7C5E3C]/25">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#7C5E3C]/20" />
              <PhoneCall className="h-8 w-8 text-[#7C5E3C]" />
            </div>
            <div>
              <p className="text-base font-semibold text-[#1C1915]">Aria · BlipOut Care</p>
              <p className="mt-1 text-xs text-[#5C544B]">Incoming voice call about Order #{order.code}…</p>
            </div>
            <div className="flex w-full gap-3 pt-2">
              <button
                type="button"
                onClick={declineCall}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-rose-600 text-sm font-semibold text-white hover:bg-rose-700"
              >
                <PhoneOff className="h-4 w-4" />Decline
              </button>
              <button
                type="button"
                onClick={answerCall}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                <Phone className="h-4 w-4" />Answer Call
              </button>
            </div>
          </div>
        )}

        {step === "call" && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-[#D8CBB8] bg-[#FAF7F2] p-4">
              <div className="flex items-center gap-3">
                <span className={`grid h-11 w-11 place-items-center rounded-full ${speaking ? "animate-pulse bg-[#7C5E3C] text-white" : listening ? "animate-pulse bg-emerald-600 text-white" : "bg-[#1C1915] text-white"}`}>
                  {speaking ? <Volume2 className="h-5 w-5" /> : listening ? <Mic className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#1C1915]">
                    {callEnded ? "Call Completed" : speaking ? "Aria is speaking…" : listening ? "Listening to you… speak now" : "Connected · Aria"}
                  </p>
                  <p className="text-xs text-[#5C544B]">Store has 15 mins to resolve before Telegram escalation</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {callTranscript.some((m) => m.role === "assistant") && (
                  <button
                    type="button"
                    onClick={() => {
                      const lastAi = [...callTranscript].reverse().find((m) => m.role === "assistant");
                      if (lastAi?.text) speakTurn(lastAi.text, false);
                    }}
                    title="Replay Aria's voice"
                    className="grid h-10 w-10 place-items-center rounded-full border border-[#E5DDD0] bg-white text-[#1C1915]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                )}
                {!callEnded && (
                  <button
                    type="button"
                    onClick={() => { stopAiVoice(); try { recRef.current?.stop(); } catch { /* ignore */ } setCallEnded(true); }}
                    aria-label="End call"
                    className="grid h-10 w-10 place-items-center rounded-full bg-rose-600 text-white"
                  >
                    <PhoneOff className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-[#EDE6DA] bg-white p-3">
              {callTranscript.map((m, i) => (
                <div key={i} className={`rounded-xl px-3 py-2 text-xs ${m.role === "assistant" ? "bg-[#FAF7F2] text-[#1C1915]" : "ml-6 bg-[#1C1915] text-white"}`}>
                  <span className="font-semibold">{m.role === "assistant" ? "Aria: " : "You: "}</span>
                  {m.text}
                </div>
              ))}
            </div>

            {!callEnded ? (
              <form onSubmit={(e) => { e.preventDefault(); sendCallReply(); }} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${listening ? "border-emerald-600 bg-emerald-50 text-emerald-700" : "border-[#E5DDD0] bg-[#FAF7F2] text-[#1C1915]"}`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  value={callInput}
                  onChange={(e) => setCallInput(e.target.value)}
                  placeholder={listening ? "Listening… or type here" : "Tap mic to speak or type…"}
                  className="h-11 flex-1 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 text-sm text-[#1C1915] outline-none focus:border-[#7C5E3C] focus:bg-white"
                />
                <Btn type="submit" disabled={busy || !callInput.trim()} className="h-11 bg-[#1C1915] px-4 text-white">
                  <Send className="h-4 w-4" />
                </Btn>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Sent to the store. They have 15 minutes to resolve it, or BlipOut support takes over via Telegram.
                </div>
                <Btn onClick={() => { resetAll(); onOpenChange(false); }} className="h-11 w-full bg-[#1C1915] text-white">Done</Btn>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
