import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff, Phone, PhoneIncoming, PhoneOff, Send, X } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { playBeep, startRingtone, stopRingtone, suspendAudioForMic, unlockVoiceAudio } from "@/lib/voiceCall";

const FALLBACK_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

let cachedIceServers = null;
let cachedIceAt = 0;

async function getIceServers() {
  if (cachedIceServers && Date.now() - cachedIceAt < 30 * 60 * 1000) {
    return cachedIceServers;
  }
  try {
    const res = await api.iceServers();
    const list = Array.isArray(res?.iceServers) && res.iceServers.length ? res.iceServers : null;
    if (list) {
      cachedIceServers = list;
      cachedIceAt = Date.now();
      return list;
    }
  } catch { /* fall back to STUN */ }
  return FALLBACK_ICE_SERVERS;
}

function voiceCallErrorMessage(err) {
  if (err?.response || err?.code === "ERR_NETWORK" || err?.message === "Network Error") {
    return errorMessage(err);
  }
  if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
    return "Microphone permission denied. Allow mic access in your browser or phone settings.";
  }
  if (err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError") {
    return "No microphone found on this device.";
  }
  if (err?.name === "NotReadableError") {
    return "Could not open microphone. Close other BlipOut tabs or check browser mic permission, then retry.";
  }
  return err?.message || "Could not start voice call. Check microphone permission.";
}

export default function ThelaChatCallModal({
  open,
  onClose,
  kind = "thela", // "thela" | "store"
  mode = "customer", // "customer" | "vendor"
  storeId,
  peerId,
  peerName = "Street Cart",
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Voice call state
  const [callState, setCallState] = useState("idle"); // idle | calling | incoming | connecting | connected
  const [muted, setMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [pendingOffer, setPendingOffer] = useState(null);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const handledSignalIdsRef = useRef(new Set());
  const pendingIceRef = useRef([]);
  const callStateRef = useRef(callState);
  callStateRef.current = callState;
  const listEndRef = useRef(null);

  const fetchThread = useCallback(async () => {
    if (!peerId) return [];
    const res = kind === "store"
      ? (mode === "vendor"
        ? await api.getStoreChatForOwner(storeId || peerId, peerId)
        : await api.getStoreChatForCustomer(peerId))
      : (mode === "vendor"
        ? await api.getThelaMessagesForVendor(peerId)
        : await api.getThelaMessagesForCustomer(peerId));
    return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
  }, [kind, mode, peerId, storeId]);

  const sendPayload = useCallback(async (payload) => {
    if (!peerId) return null;
    if (kind === "store") {
      return mode === "vendor"
        ? api.sendStoreChatForOwner(storeId || peerId, peerId, payload)
        : api.sendStoreChatForCustomer(peerId, payload);
    }
    return mode === "vendor"
      ? api.sendThelaMessageForVendor(peerId, payload)
      : api.sendThelaMessageForCustomer(peerId, payload);
  }, [kind, mode, peerId, storeId]);

  const cleanupCall = useCallback(() => {
    stopRingtone();
    pendingIceRef.current = [];
    if (pcRef.current) {
      try { pcRef.current.close(); } catch { /* ignore */ }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setCallState("idle");
    setMuted(false);
    setCallSeconds(0);
    setPendingOffer(null);
  }, []);

  const flushPendingIce = useCallback(async (pc) => {
    if (!pc?.remoteDescription || !pendingIceRef.current.length) return;
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const candidate of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => null);
    }
  }, []);

  const createPeerConnection = useCallback((iceServers = FALLBACK_ICE_SERVERS) => {
    const pc = new RTCPeerConnection({ iceServers });
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendPayload({ messageType: "call_ice", payload: { candidate: event.candidate.toJSON() } }).catch(() => null);
      }
    };
    pc.ontrack = (event) => {
      if (!remoteAudioRef.current) return;
      const stream = event.streams?.[0] || new MediaStream([event.track]);
      remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1;
      remoteAudioRef.current.play?.().catch(() => null);
      setCallState("connected");
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        stopRingtone();
        setCallState("connected");
      } else if (pc.connectionState === "failed") {
        toast.error("Call connection failed. Please try again.");
        cleanupCall();
      } else if (pc.connectionState === "closed") {
        cleanupCall();
      }
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
        stopRingtone();
        setCallState("connected");
      } else if (pc.iceConnectionState === "failed") {
        toast.error("Audio connection lost. Please retry the call.");
        cleanupCall();
      }
    };
    pcRef.current = pc;
    return pc;
  }, [cleanupCall, sendPayload]);

  const acquireMicrophone = useCallback(async () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    await suspendAudioForMic();
    const attempts = [
      { audio: true },
      { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } },
      { audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } },
    ];
    let lastErr = null;
    for (let i = 0; i < attempts.length; i += 1) {
      try {
        return await navigator.mediaDevices.getUserMedia(attempts[i]);
      } catch (err) {
        lastErr = err;
        if (err?.name !== "NotReadableError" && err?.name !== "AbortError") throw err;
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    throw lastErr;
  }, []);

  const startVoiceCall = async () => {
    if (callState !== "idle") return;
    if (!navigator?.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined") {
      toast.error("Voice calling requires HTTPS and a supported browser.");
      return;
    }
    try {
      const [stream, iceServers] = await Promise.all([acquireMicrophone(), getIceServers()]);
      unlockVoiceAudio();
      localStreamRef.current = stream;
      const pc = createPeerConnection(iceServers);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      setCallState("calling");
      await sendPayload({ messageType: "call_offer", payload: { sdp: offer } });
    } catch (err) {
      cleanupCall();
      toast.error(voiceCallErrorMessage(err));
    }
  };

  const acceptIncomingCall = async () => {
    if (!pendingOffer?.sdp) return;
    try {
      const [stream, iceServers] = await Promise.all([acquireMicrophone(), getIceServers()]);
      unlockVoiceAudio();
      localStreamRef.current = stream;
      const pc = createPeerConnection(iceServers);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(pendingOffer.sdp));
      await flushPendingIce(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      stopRingtone();
      setCallState("connecting");
      setPendingOffer(null);
      await sendPayload({ messageType: "call_answer", payload: { sdp: answer } });
    } catch (err) {
      cleanupCall();
      toast.error(voiceCallErrorMessage(err));
    }
  };

  const endVoiceCall = async (reject = false) => {
    await sendPayload({ messageType: reject ? "call_reject" : "call_end", payload: {} }).catch(() => null);
    cleanupCall();
  };

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    setMuted(next);
  };

  useEffect(() => {
    if (callState !== "connected") return undefined;
    const timer = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [callState]);

  useEffect(() => {
    if (callState === "incoming") {
      startRingtone();
      return () => stopRingtone();
    }
    if (callState === "calling") {
      playBeep(440, 220);
      const ringback = window.setInterval(() => playBeep(440, 220), 2600);
      return () => window.clearInterval(ringback);
    }
    stopRingtone();
    return undefined;
  }, [callState]);

  useEffect(() => {
    if (!open || !peerId) {
      cleanupCall();
      handledSignalIdsRef.current.clear();
      return undefined;
    }
    let active = true;
    handledSignalIdsRef.current.clear();
    const myRole = mode === "vendor" ? (kind === "store" ? "store_owner" : "thela_vendor") : "customer";

    const poll = async () => {
      try {
        const list = await fetchThread();
        if (!active) return;
        const textMessages = list.filter((m) => m.message_type === "text");
        setMessages(textMessages);

        // Process recent call signals from peer
        const recentThreshold = Date.now() - 60_000;
        const latestOffer = [...list]
          .reverse()
          .find((m) => m.sender_role !== myRole && m.message_type === "call_offer" && new Date(m.created_at).getTime() >= recentThreshold);
        const latestOfferTime = latestOffer ? new Date(latestOffer.created_at).getTime() : 0;

        for (const msg of list) {
          if (msg.sender_role === myRole) continue;
          if (msg.message_type === "text") continue;
          if (handledSignalIdsRef.current.has(msg.id)) continue;
          handledSignalIdsRef.current.add(msg.id);

          const msgTime = new Date(msg.created_at).getTime();
          if (msgTime < recentThreshold) continue;

          if (msg.message_type === "call_offer" && callStateRef.current === "idle" && msg.payload_json?.sdp) {
            if (!latestOffer || msg.id === latestOffer.id) {
              setPendingOffer(msg.payload_json);
              setCallState("incoming");
            }
          } else if (msg.message_type === "call_answer" && pcRef.current && msg.payload_json?.sdp) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(msg.payload_json.sdp)).catch(() => null);
            await flushPendingIce(pcRef.current);
            setCallState("connecting");
          } else if (msg.message_type === "call_ice" && msg.payload_json?.candidate) {
            if (pcRef.current?.remoteDescription) {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.payload_json.candidate)).catch(() => null);
            } else {
              pendingIceRef.current.push(msg.payload_json.candidate);
            }
          } else if ((msg.message_type === "call_end" || msg.message_type === "call_reject") && msgTime >= latestOfferTime) {
            cleanupCall();
          }
        }
      } catch {
        // ignore transient poll errors
      } finally {
        if (active) setLoading(false);
      }
    };

    poll();
    const interval = window.setInterval(poll, 1500);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [open, peerId, mode, kind, fetchThread, cleanupCall, flushPendingIce]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSendText = async (e) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      const res = await sendPayload({ messageType: "text", messageText: clean });
      const created = res?.id ? res : res?.data;
      if (created?.id) {
        setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      }
      setDraft("");
    } catch (err) {
      toast.error(errorMessage(err) || "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  const myRole = mode === "vendor" ? (kind === "store" ? "store_owner" : "thela_vendor") : "customer";
  const formatTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Chat with ${peerName}`}>
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div className="flex h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#d8c7b8] bg-[#faf7f2] text-[#221814] shadow-2xl sm:h-[600px] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d8c7b8]/70 bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7b6558]">
              {mode === "vendor" ? "Customer Chat & Call" : kind === "store" ? "Direct Store Chat & Call" : "Direct Street Cart Chat"}
            </p>
            <h3 className="truncate text-base font-bold text-[#1c1915]">{peerName}</h3>
          </div>
          <div className="flex items-center gap-2">
            {callState === "idle" ? (
              <button
                type="button"
                onClick={startVoiceCall}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#1c1915] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#332d26]"
                aria-label="Start voice call"
              >
                <Phone className="size-3.5" />
                Voice Call
              </button>
            ) : null}
            <button
              type="button"
              onClick={async () => {
                if (callStateRef.current !== "idle") {
                  await endVoiceCall(callStateRef.current === "incoming");
                }
                onClose();
              }}
              className="grid size-10 place-items-center rounded-full border border-[#d8c7b8] bg-[#faf7f2] text-[#5b4a40] hover:bg-[#f3e7db]"
              aria-label="Close chat"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Active Call Banner */}
        {callState !== "idle" ? (
          <div className="flex items-center justify-between gap-3 border-b border-[#d8c7b8] bg-[#f3e7db] px-5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-full bg-[#1c1915] text-white">
                {callState === "incoming" ? <PhoneIncoming className="size-4 animate-bounce" /> : <Phone className="size-4" />}
              </span>
              <div>
                <p className="text-xs font-bold text-[#1c1915]">
                  {callState === "calling" && `Calling ${peerName}…`}
                  {callState === "incoming" && `Incoming voice call from ${peerName}`}
                  {callState === "connecting" && "Connecting audio…"}
                  {callState === "connected" && `Connected · ${formatTime(callSeconds)}`}
                </p>
                <p className="text-[11px] text-[#5b4a40]">In-app BlipOut voice audio</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {callState === "incoming" ? (
                <>
                  <button
                    type="button"
                    onClick={acceptIncomingCall}
                    className="rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Answer
                  </button>
                  <button
                    type="button"
                    onClick={() => endVoiceCall(true)}
                    className="rounded-full bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Decline
                  </button>
                </>
              ) : (
                <>
                  {callState === "connected" ? (
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="grid size-9 place-items-center rounded-full border border-[#d8c7b8] bg-white text-[#1c1915]"
                      aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                    >
                      {muted ? <MicOff className="size-4 text-red-600" /> : <Mic className="size-4" />}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => endVoiceCall(false)}
                    className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    <PhoneOff className="size-3.5" />
                    End
                  </button>
                </>
              )}
            </div>
          </div>
        ) : null}

        {/* Message List */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[#7b6558]">
              <Loader2 className="mr-2 size-4 animate-spin" /> Loading messages…
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-[#1c1915]">No messages yet</p>
              <p className="mt-1 max-w-xs text-xs text-[#7b6558]">
                Ask about today&apos;s fresh stock, prices, or tap Voice Call above to speak directly.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const mine = msg.sender_role === myRole;
              return (
                <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                      mine
                        ? "rounded-br-sm bg-[#1c1915] text-white"
                        : "rounded-bl-sm border border-[#d8c7b8]/70 bg-white text-[#221814]"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.message_text}</p>
                    <p className={`mt-1 text-[10px] ${mine ? "text-white/70" : "text-[#7b6558]"}`}>
                      {new Date(msg.created_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Input */}
        <form onSubmit={handleSendText} className="flex items-center gap-2 border-t border-[#d8c7b8]/70 bg-white px-4 py-3">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${peerName}…`}
            maxLength={1000}
            className="min-h-11 flex-1 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-sm text-[#1c1915] placeholder:text-[#8a7060] focus:border-[#1c1915] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[#1c1915] text-white transition hover:bg-[#332d26] disabled:opacity-40"
            aria-label="Send message"
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}
