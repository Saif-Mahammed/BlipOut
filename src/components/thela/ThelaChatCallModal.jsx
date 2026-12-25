import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Lock, Mic, MicOff, Phone, PhoneIncoming, PhoneOff, Send, X } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import {
  acquireCallMedia,
  callErrorMessage,
  getIceServers,
  openBlipOutDialer,
  playBeep,
  releaseCallMedia,
  startRingtone,
  stopRingtone,
  unlockVoiceAudio,
} from "@/lib/voiceCall";

function voiceCallErrorMessage(err) {
  return callErrorMessage(err);
}

export default function ThelaChatCallModal({
  open,
  onClose,
  kind = "thela", // "thela" | "store"
  mode = "customer", // "customer" | "vendor"
  storeId,
  peerId,
  peerName = "Street Cart",
  callNumber = null,
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lockedReason, setLockedReason] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef(null);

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
      releaseCallMedia(localStreamRef.current);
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

  const createPeerConnection = useCallback((iceServers) => {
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
    const { stream } = await acquireCallMedia({ video: false });
    return stream;
  }, []);

  const startVoiceCall = async () => {
    // Unified calling: route every call through the single BlipOut Phone Dialer
    await endVoiceCall(false);
    onClose?.();
    if (kind === "store") {
      openBlipOutDialer({ storeId: mode === "vendor" ? storeId : peerId, storeName: peerName });
      return;
    }
    openBlipOutDialer({ number: callNumber || undefined });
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
        setLockedReason("");
        const textMessages = list.filter((m) => m.message_type === "text" || m.message_type === "image");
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
      } catch (err) {
        if (!active) return;
        const code = err?.response?.data?.code || err?.code;
        if (err?.response?.status === 403 || code === "STORE_ORDER_REQUIRED") {
          setLockedReason(errorMessage(err) || "Place an order with this store to unlock chat and calling.");
          setMessages([]);
        }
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

  const handlePhotoPick = async (e) => {
    const file = e.target?.files?.[0];
    e.target.value = "";
    if (!file || uploadingPhoto) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await api.uploadChatPhoto(file);
      const imageUrl = uploaded?.url;
      if (!imageUrl) throw new Error("Upload failed.");
      const caption = draft.trim();
      const res = await sendPayload({
        messageType: "image",
        messageText: caption || "",
        payload: { imageUrl },
      });
      const created = res?.id ? res : res?.data;
      if (created?.id) {
        setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      }
      setDraft("");
    } catch (err) {
      toast.error(errorMessage(err) || "Could not send photo.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (!open) return null;

  const myRole = mode === "vendor" ? (kind === "store" ? "store_owner" : "thela_vendor") : "customer";
  const formatTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Chat with ${peerName}`}>
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div className="flex h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#d8c7b8] bg-[#E8ECEB] text-[#221814] shadow-2xl sm:h-[600px] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d8c7b8]/70 bg-[#F7F8F7] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7b6558]">
              {mode === "vendor" ? "Customer Chat" : kind === "store" ? "Direct Store Chat" : "Direct Street Cart Chat"}
            </p>
            <h3 className="truncate text-base font-bold text-[#22252A]">{peerName}</h3>
          </div>
          <div className="flex items-center gap-2">
            {callState === "idle" && !lockedReason && mode !== "vendor" ? (
              <button
                type="button"
                onClick={startVoiceCall}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#22252A] px-3.5 py-2 text-xs font-semibold text-[#F7F8F7] transition hover:bg-[#2E333A]"
                aria-label="Open BlipOut Phone Dialer"
              >
                <Phone className="size-3.5" />
                Dial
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
              className="grid size-10 place-items-center rounded-full border border-[#d8c7b8] bg-[#E8ECEB] text-[#5b4a40] hover:bg-[#f3e7db]"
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
              <span className="grid size-9 place-items-center rounded-full bg-[#22252A] text-[#F7F8F7]">
                {callState === "incoming" ? <PhoneIncoming className="size-4 animate-bounce" /> : <Phone className="size-4" />}
              </span>
              <div>
                <p className="text-xs font-bold text-[#22252A]">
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
                    className="rounded-full bg-[#2E7D4F] px-3.5 py-2 text-xs font-semibold text-[#F7F8F7] hover:bg-emerald-700"
                  >
                    Answer
                  </button>
                  <button
                    type="button"
                    onClick={() => endVoiceCall(true)}
                    className="rounded-full bg-red-600 px-3.5 py-2 text-xs font-semibold text-[#F7F8F7] hover:bg-red-700"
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
                      className="grid size-9 place-items-center rounded-full border border-[#d8c7b8] bg-[#F7F8F7] text-[#22252A]"
                      aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                    >
                      {muted ? <MicOff className="size-4 text-red-600" /> : <Mic className="size-4" />}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => endVoiceCall(false)}
                    className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3.5 py-2 text-xs font-semibold text-[#F7F8F7] hover:bg-red-700"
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
          ) : lockedReason ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <span className="mb-3 grid size-12 place-items-center rounded-full bg-[#f3e7db] text-[#7b6558]">
                <Lock className="size-5" />
              </span>
              <p className="text-sm font-semibold text-[#22252A]">Order required to chat or call</p>
              <p className="mt-1.5 max-w-xs text-xs leading-5 text-[#7b6558]">{lockedReason}</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-[#22252A]">No messages yet</p>
              <p className="mt-1 max-w-xs text-xs text-[#7b6558]">
                Ask about today&apos;s fresh stock, prices, or tap Dial above to call via BlipOut Phone.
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
                        ? "rounded-br-sm bg-[#22252A] text-[#F7F8F7]"
                        : "rounded-bl-sm border border-[#d8c7b8]/70 bg-[#F7F8F7] text-[#221814]"
                    }`}
                  >
                    {msg.message_type === "image" && msg.payload_json?.imageUrl && (
                      <a
                        href={msg.payload_json.imageUrl.startsWith("http") ? msg.payload_json.imageUrl : `${import.meta.env.VITE_API_URL || "https://api.blipout.tech"}${msg.payload_json.imageUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block"
                      >
                        <img
                          src={msg.payload_json.imageUrl.startsWith("http") ? msg.payload_json.imageUrl : `${import.meta.env.VITE_API_URL || "https://api.blipout.tech"}${msg.payload_json.imageUrl}`}
                          alt={msg.message_text || "Shared photo"}
                          className="mb-1.5 max-h-56 w-auto rounded-xl object-cover"
                        />
                      </a>
                    )}
                    {msg.message_text && <p className="whitespace-pre-wrap break-words">{msg.message_text}</p>}
                    <p className={`mt-1 text-[10px] ${mine ? "text-[#F7F8F7]/70" : "text-[#7b6558]"}`}>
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
        {!lockedReason && (
        <form onSubmit={handleSendText} className="flex items-center gap-2 border-t border-[#d8c7b8]/70 bg-[#F7F8F7] px-4 py-3">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoPick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={uploadingPhoto}
            aria-label="Send photo"
            title="Send photo"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-[#d8c7b8] bg-[#E8ECEB] text-[#22252A] hover:bg-[#f3e7db] disabled:opacity-40"
          >
            {uploadingPhoto ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          </button>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${peerName}…`}
            maxLength={1000}
            className="min-h-11 flex-1 rounded-full border border-[#d8c7b8] bg-[#E8ECEB] px-4 text-sm text-[#22252A] placeholder:text-[#8a7060] focus:border-[#22252A] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[#22252A] text-[#F7F8F7] transition hover:bg-[#2E333A] disabled:opacity-40"
            aria-label="Send message"
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </button>
        </form>
        )}
      </div>
    </div>
  );
}
