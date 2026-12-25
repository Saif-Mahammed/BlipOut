import { useEffect, useRef, useState } from "react";
import { BellOff, Minimize2, Phone, PhoneIncoming, PhoneOff, Video } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { openBlipOutDialer, startRingtone, stopRingtone, unlockVoiceAudio } from "@/lib/voiceCall";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";

function initialsOf(name) {
  const parts = String(name || "B").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "B";
}

export default function IncomingCallBanner() {
  const { isAuthed, role } = useAuth();
  const [incomingDirect, setIncomingDirect] = useState(null);
  const [incomingLegacy, setIncomingLegacy] = useState(null);
  const [activeLegacy, setActiveLegacy] = useState(null);
  const [silenced, setSilenced] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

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

  const activeIncoming = !activeLegacy ? (incomingDirect || incomingLegacy) : null;

  useEffect(() => {
    if (activeIncoming) {
      if (!silenced) {
        ringingRef.current = true;
        startRingtone();
      } else {
        ringingRef.current = false;
        stopRingtone();
      }
      return () => {
        if (ringingRef.current) {
          ringingRef.current = false;
          stopRingtone();
        }
      };
    }
    setSilenced(false);
    setCollapsed(false);
    if (ringingRef.current) {
      ringingRef.current = false;
      stopRingtone();
    }
    return undefined;
  }, [activeIncoming, silenced]);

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
      const target = incomingDirect;
      setIncomingDirect(null);
      openBlipOutDialer({ incomingCall: target });
    } else if (incomingLegacy) {
      dismissedIdsRef.current.add(`l:${incomingLegacy.offer_id}`);
      setActiveLegacy(incomingLegacy);
      setIncomingLegacy(null);
    }
  };

  return (
    <>
      {activeIncoming && collapsed && (
        <div className="fixed inset-x-3 top-3 z-[80] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-[#22252A] px-4 py-3 text-[#F7F8F7] shadow-2xl">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="flex min-w-0 items-center gap-3 text-left"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#2E7D4F] text-[#F7F8F7]">
              {isDirect && incomingDirect?.call_type === "video" ? <Video className="h-5 w-5 animate-bounce" /> : <PhoneIncoming className="h-5 w-5 animate-bounce" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{activeIncoming.peer_name}</p>
              <p className="text-xs text-emerald-300">
                {isDirect
                  ? `Incoming ${incomingDirect?.call_type === "video" ? "video" : "voice"} · ${incomingDirect?.peer_formatted || ""}`
                  : `Incoming ${incomingLegacy?.kind === "store" ? "store" : "street cart"} call…`}
              </p>
            </div>
          </button>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={answer}
              className="inline-flex items-center gap-1 rounded-full bg-[#2E7D4F] px-3.5 py-2 text-xs font-semibold text-[#F7F8F7] hover:bg-emerald-700"
            >
              <Phone className="h-3.5 w-3.5" /> Answer
            </button>
            <button
              type="button"
              onClick={decline}
              aria-label="Decline call"
              className="grid h-9 w-9 place-items-center rounded-full bg-rose-600 text-[#F7F8F7] hover:bg-rose-700"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {activeIncoming && !collapsed && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={`Incoming call from ${activeIncoming.peer_name}`}
          className="fixed inset-0 z-[80] flex flex-col items-center justify-between bg-gradient-to-b from-[#2A221A] via-[#22252A] to-[#0F0D0B] px-6 py-12 text-[#F7F8F7]"
        >
          <div className="flex w-full max-w-sm items-center justify-between">
            <span className="rounded-full border border-emerald-400/35 bg-[#2E7D4F]/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
              {isDirect
                ? `Incoming ${incomingDirect?.call_type === "video" ? "Video" : "Voice"} Call`
                : `Incoming ${incomingLegacy?.kind === "store" ? "Store" : "Street Cart"} Call`}
            </span>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse incoming call"
              className="grid h-9 w-9 place-items-center rounded-full bg-[#F7F8F7]/10 text-[#F7F8F7]/80 hover:bg-[#F7F8F7]/20"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col items-center text-center">
            <div className="relative grid h-36 w-36 place-items-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/20" />
              <span className="absolute inset-3 animate-pulse rounded-full border border-[#BCC5C2]/30 bg-[#F7F8F7]/5" />
              <div className="relative grid h-28 w-28 place-items-center rounded-full bg-gradient-to-br from-[#E6DAC8] to-[#8C6D46] text-3xl font-bold text-[#22252A] shadow-2xl">
                {initialsOf(activeIncoming.peer_name)}
              </div>
            </div>
            <h2 className="mt-7 text-2xl font-bold tracking-tight">{activeIncoming.peer_name}</h2>
            {isDirect && incomingDirect?.peer_formatted && (
              <p className="mt-1.5 font-mono text-sm tracking-wider text-[#BCC5C2]">{incomingDirect.peer_formatted}</p>
            )}
            {isDirect && incomingDirect?.peer_role_label && (
              <span className="mt-2 rounded-full bg-[#F7F8F7]/10 px-3 py-0.5 text-xs font-medium text-[#F7F8F7]/85">
                {incomingDirect.peer_role_label}
              </span>
            )}
          </div>

          <div className="flex w-full max-w-xs items-center justify-around">
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={decline}
                aria-label="Decline call"
                className="grid h-16 w-16 place-items-center rounded-full bg-rose-600 text-[#F7F8F7] shadow-xl transition hover:bg-rose-700 active:scale-95"
              >
                <PhoneOff className="h-7 w-7" />
              </button>
              <span className="text-xs font-medium text-[#F7F8F7]/75">Decline</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setSilenced((v) => !v)}
                aria-label={silenced ? "Unmute ringtone" : "Silence ringtone"}
                className={`grid h-12 w-12 place-items-center rounded-full transition active:scale-95 ${silenced ? "bg-[#E59500] text-[#22252A]" : "bg-[#F7F8F7]/15 text-[#F7F8F7] hover:bg-[#F7F8F7]/25"}`}
              >
                <BellOff className="h-5 w-5" />
              </button>
              <span className="text-[11px] font-medium text-[#F7F8F7]/70">{silenced ? "Silenced" : "Silence"}</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={answer}
                aria-label="Answer call"
                className="grid h-16 w-16 place-items-center rounded-full bg-[#2E7D4F] text-[#F7F8F7] shadow-xl transition hover:bg-[#2E7D4F] active:scale-95"
              >
                {isDirect && incomingDirect?.call_type === "video" ? <Video className="h-7 w-7" /> : <Phone className="h-7 w-7" />}
              </button>
              <span className="text-xs font-medium text-emerald-300">Answer</span>
            </div>
          </div>
        </div>
      )}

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
