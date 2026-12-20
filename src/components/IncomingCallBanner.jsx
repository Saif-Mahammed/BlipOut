import { useEffect, useRef, useState } from "react";
import { PhoneIncoming, PhoneOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { startRingtone, stopRingtone, unlockVoiceAudio } from "@/lib/voiceCall";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";

export default function IncomingCallBanner() {
  const { isAuthed, role } = useAuth();
  const [incoming, setIncoming] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const ringingRef = useRef(false);
  const dismissedIdsRef = useRef(new Set());

  const enabled = isAuthed && role === "customer";

  useEffect(() => {
    if (!enabled) {
      setIncoming(null);
      if (ringingRef.current) {
        ringingRef.current = false;
        stopRingtone();
      }
      return undefined;
    }

    let cancelled = false;
    const poll = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await api.incomingCalls();
        if (cancelled) return;
        const list = Array.isArray(res) ? res : [];
        const next = list.find((c) => c?.offer_id && !dismissedIdsRef.current.has(c.offer_id)) || null;
        setIncoming(next);
      } catch {
        // ignore transient poll failures
      }
    };

    poll();
    const timer = window.setInterval(poll, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled]);

  useEffect(() => {
    if (incoming && !activeCall) {
      ringingRef.current = true;
      startRingtone();
      return () => {
        if (ringingRef.current) {
          ringingRef.current = false;
          stopRingtone();
        }
      };
    }
    if (ringingRef.current) {
      ringingRef.current = false;
      stopRingtone();
    }
    return undefined;
  }, [incoming, activeCall]);

  if (!enabled) return null;

  const decline = async () => {
    if (!incoming) return;
    dismissedIdsRef.current.add(incoming.offer_id);
    const target = incoming;
    setIncoming(null);
    stopRingtone();
    try {
      if (target.kind === "store") {
        await api.sendStoreChatForCustomer(target.peer_id, { messageType: "call_reject", payload: {} });
      } else {
        await api.sendThelaMessageForCustomer(target.peer_id, { messageType: "call_reject", payload: {} });
      }
    } catch { /* ignore */ }
  };

  const answer = () => {
    if (!incoming) return;
    unlockVoiceAudio();
    stopRingtone();
    dismissedIdsRef.current.add(incoming.offer_id);
    setActiveCall(incoming);
    setIncoming(null);
  };

  return (
    <>
      {incoming && !activeCall && (
        <div className="fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-[#1C1915] px-4 py-3 text-white shadow-2xl">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
              <PhoneIncoming className="h-5 w-5 animate-bounce" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{incoming.peer_name}</p>
              <p className="text-xs text-emerald-300">
                Incoming {incoming.kind === "store" ? "store" : "street cart"} call…
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={answer}
              className="rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Answer
            </button>
            <button
              type="button"
              onClick={decline}
              aria-label="Decline call"
              className="grid h-9 w-9 place-items-center rounded-full bg-rose-600 text-white hover:bg-rose-700"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      {activeCall && (
        <ThelaChatCallModal
          open
          kind={activeCall.kind}
          mode="customer"
          peerId={activeCall.peer_id}
          storeId={activeCall.store_id}
          peerName={activeCall.peer_name}
          onClose={() => setActiveCall(null)}
        />
      )}
    </>
  );
}
