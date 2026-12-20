import { useEffect, useRef, useState } from "react";
import { Phone, PhoneIncoming, PhoneOff, Video } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { openBlipOutDialer, startRingtone, stopRingtone, unlockVoiceAudio } from "@/lib/voiceCall";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";
import BlipOutDialerModal from "@/components/BlipOutDialerModal";

export default function IncomingCallBanner() {
  const { isAuthed, role } = useAuth();
  const [incomingDirect, setIncomingDirect] = useState(null);
  const [activeDirect, setActiveDirect] = useState(null);
  const [incomingLegacy, setIncomingLegacy] = useState(null);
  const [activeLegacy, setActiveLegacy] = useState(null);
  const [dialerOpen, setDialerOpen] = useState(false);

  const ringingRef = useRef(false);
  const dismissedIdsRef = useRef(new Set());

  useEffect(() => {
    if (!isAuthed) {
      setIncomingDirect(null);
      setIncomingLegacy(null);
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
        const directRes = await api.incomingDirectCalls();
        if (!cancelled) {
          const directList = Array.isArray(directRes) ? directRes : [];
          const nextDirect = directList.find((c) => c?.id && !dismissedIdsRef.current.has(`d:${c.id}`)) || null;
          setIncomingDirect(nextDirect);
        }
      } catch { /* ignore */ }

      if (role === "customer") {
        try {
          const legacyRes = await api.incomingCalls();
          if (!cancelled) {
            const legacyList = Array.isArray(legacyRes) ? legacyRes : [];
            const nextLegacy = legacyList.find((c) => c?.offer_id && !dismissedIdsRef.current.has(`l:${c.offer_id}`)) || null;
            setIncomingLegacy(nextLegacy);
          }
        } catch { /* ignore */ }
      }
    };

    poll();
    const timer = window.setInterval(poll, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isAuthed, role]);

  useEffect(() => {
    if (!isAuthed || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("openDialer") === "1") {
      openBlipOutDialer();
      params.delete("openDialer");
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash}`);
    }
  }, [isAuthed]);

  const activeIncoming = (!activeDirect && !activeLegacy) ? (incomingDirect || incomingLegacy) : null;

  useEffect(() => {
    if (activeIncoming) {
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
  }, [activeIncoming]);

  if (!isAuthed) return null;

  const isDirect = Boolean(incomingDirect);

  const decline = async () => {
    stopRingtone();
    if (isDirect && incomingDirect) {
      const target = incomingDirect;
      dismissedIdsRef.current.add(`d:${target.id}`);
      setIncomingDirect(null);
      await api.sendCallSignal(target.id, { signalType: "reject", payload: {} }).catch(() => null);
    } else if (incomingLegacy) {
      const target = incomingLegacy;
      dismissedIdsRef.current.add(`l:${target.offer_id}`);
      setIncomingLegacy(null);
      try {
        if (target.kind === "store") {
          await api.sendStoreChatForCustomer(target.peer_id, { messageType: "call_reject", payload: {} });
        } else {
          await api.sendThelaMessageForCustomer(target.peer_id, { messageType: "call_reject", payload: {} });
        }
      } catch { /* ignore */ }
    }
  };

  const answer = () => {
    unlockVoiceAudio();
    stopRingtone();
    if (isDirect && incomingDirect) {
      dismissedIdsRef.current.add(`d:${incomingDirect.id}`);
      setActiveDirect(incomingDirect);
      setIncomingDirect(null);
      setDialerOpen(true);
    } else if (incomingLegacy) {
      dismissedIdsRef.current.add(`l:${incomingLegacy.offer_id}`);
      setActiveLegacy(incomingLegacy);
      setIncomingLegacy(null);
    }
  };

  return (
    <>
      {activeIncoming && (
        <div className="fixed inset-x-3 top-3 z-[80] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-[#1C1915] px-4 py-3 text-white shadow-2xl">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
              {isDirect && incomingDirect?.call_type === "video" ? <Video className="h-5 w-5 animate-bounce" /> : <PhoneIncoming className="h-5 w-5 animate-bounce" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{activeIncoming.peer_name}</p>
              <p className="text-xs text-emerald-300">
                {isDirect
                  ? `Incoming ${incomingDirect?.call_type === "video" ? "video" : "voice"} call · ${incomingDirect?.peer_formatted || ""}`
                  : `Incoming ${incomingLegacy?.kind === "store" ? "store" : "street cart"} call…`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={answer}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Phone className="h-3.5 w-3.5" /> Answer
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

      <BlipOutDialerModal
        open={dialerOpen}
        initialIncomingCall={activeDirect}
        onClose={() => { setDialerOpen(false); setActiveDirect(null); }}
      />

      {activeLegacy && (
        <ThelaChatCallModal
          open
          kind={activeLegacy.kind}
          mode="customer"
          peerId={activeLegacy.peer_id}
          storeId={activeLegacy.store_id}
          peerName={activeLegacy.peer_name}
          onClose={() => setActiveLegacy(null)}
        />
      )}
    </>
  );
}
