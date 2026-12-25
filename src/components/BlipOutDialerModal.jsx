import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Check,
  Clock,
  Copy,
  Delete,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Music2,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Star,
  Store,
  SwitchCamera,
  Video,
  Volume2,
  Wifi,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { openRazorpay } from "@/lib/razorpay";
import { ARIA_CALL_FORMATTED, ARIA_CALL_NUMBER } from "@/lib/languages";
import {
  RINGTONE_OPTIONS,
  acquireCallMedia,
  callErrorMessage,
  clearCustomRingtone,
  getCustomRingtoneName,
  getIceServers,
  getSelectedRingtone,
  playBeep,
  playDtmfTone,
  playRingback,
  previewRingtone,
  releaseCallMedia,
  saveCustomRingtone,
  startRingtone,
  stopRingback,
  stopRingtone,
  unlockVoiceAudio,
} from "@/lib/voiceCall";
import AriaCallModal from "@/components/AriaCallModal";

const FAVS_STORAGE_KEY = "blipout_call_favorites";

function readFavorites() {
  try {
    const raw = localStorage.getItem(FAVS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((f) => /^\d{8}$/.test(String(f?.callNumber || ""))) : [];
  } catch {
    return [];
  }
}

function saveFavorites(list) {
  try {
    localStorage.setItem(FAVS_STORAGE_KEY, JSON.stringify(list));
  } catch { /* ignore */ }
}

const DIAL_KEYS = [
  { digit: "1", letters: "" },
  { digit: "2", letters: "ABC" },
  { digit: "3", letters: "DEF" },
  { digit: "4", letters: "GHI" },
  { digit: "5", letters: "JKL" },
  { digit: "6", letters: "MNO" },
  { digit: "7", letters: "PQRS" },
  { digit: "8", letters: "TUV" },
  { digit: "9", letters: "WXYZ" },
  { digit: "*", letters: "" },
  { digit: "0", letters: "+" },
  { digit: "#", letters: "" },
];

const USER_CALL_REASONS = [
  { code: "order_delivery", label: "Order / Delivery" },
  { code: "family_pickup", label: "Family / Pickup" },
  { code: "group_buy", label: "Group Buy" },
  { code: "neighborhood_help", label: "Neighborhood Help" },
];

function formatNumber(raw) {
  const d = String(raw || "").replace(/\D/g, "").slice(0, 8);
  if (d.length > 4) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return d;
}

function formatTimer(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

export default function BlipOutDialerModal({ open, onClose, initialIncomingCall = null, initialNumber = null, initialStoreId = null, initialStoreName = null }) {
  const [tab, setTab] = useState("dial"); // dial | directory | recent
  const [myNumber, setMyNumber] = useState("");
  const [matrixCode, setMatrixCode] = useState("");
  const [canRotate, setCanRotate] = useState(false);
  const [hideRecent, setHideRecent] = useState(false);
  const [hasCallPass, setHasCallPass] = useState(false);
  const [rotatingNum, setRotatingNum] = useState(false);
  const [buyingPass, setBuyingPass] = useState(false);
  const [history, setHistory] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [dirSearch, setDirSearch] = useState("");
  const [dirFilter, setDirFilter] = useState("all"); // all | store | thela | starred
  const [favorites, setFavorites] = useState(() => readFavorites());
  const [loadingDir, setLoadingDir] = useState(false);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showTones, setShowTones] = useState(false);
  const [ringtoneId, setRingtoneId] = useState(() => getSelectedRingtone());
  const [previewingId, setPreviewingId] = useState(null);
  const [customSongName, setCustomSongName] = useState(() => getCustomRingtoneName());

  const [digits, setDigits] = useState("");
  const [targetStore, setTargetStore] = useState(null); // { id, name }
  const [lookup, setLookup] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [callReasonCode, setCallReasonCode] = useState("");

  // Active call state
  const [callState, setCallState] = useState("idle"); // idle | calling | incoming | connecting | connected
  const [callType, setCallType] = useState("audio"); // audio | video
  const [activeCall, setActiveCall] = useState(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facingMode, setFacingMode] = useState("user");
  const [callSeconds, setCallSeconds] = useState(0);
  const [ariaOpen, setAriaOpen] = useState(false);
  const [micIssue, setMicIssue] = useState(null);
  const [listenOnly, setListenOnly] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [videoFit, setVideoFit] = useState("contain"); // contain | cover (tablet-friendly default)
  const [speakerBoost, setSpeakerBoost] = useState(false);
  const [connQuality, setConnQuality] = useState(null); // { label: "HD"|"Fair"|"Weak", rttMs, tone }
  const [callSummary, setCallSummary] = useState(null); // { name, formatted, callNumber, callType, duration, reason }

  const callSecondsRef = useRef(0);
  callSecondsRef.current = callSeconds;
  const callTypeRef = useRef(callType);
  callTypeRef.current = callType;
  const audioOutputsRef = useRef([]);
  const activeSinkIdxRef = useRef(0);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const localVideoRef = useRef(null);
  const handledSignalIdsRef = useRef(new Set());
  const pendingIceRef = useRef([]);
  const pendingOfferRef = useRef(null);
  const activeCallRef = useRef(null);
  activeCallRef.current = activeCall;
  const myUserIdRef = useRef(null);
  const coordsRef = useRef(null);

  useEffect(() => {
    if (!open || !navigator?.geolocation?.getCurrentPosition) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude)) {
          coordsRef.current = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        }
      },
      () => null,
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 6000 },
    );
  }, [open]);

  const loadInfo = useCallback(async () => {
    setLoadingInfo(true);
    try {
      const info = await api.myCallInfo();
      setMyNumber(info?.formatted || formatNumber(info?.callNumber));
      setMatrixCode(info?.matrixCode || "");
      setCanRotate(Boolean(info?.canRotate));
      setHideRecent(Boolean(info?.hideRecent));
      setHasCallPass(Boolean(info?.hasActiveCallPass));
      if (info?.hideRecent) setTab((t) => (t === "recent" ? "dial" : t));
      setHistory(Array.isArray(info?.history) ? info.history : []);
      const me = await api.session().catch(() => null);
      myUserIdRef.current = me?.profile?.id || me?.id || null;
    } catch { /* ignore */ } finally {
      setLoadingInfo(false);
    }
  }, []);

  const rotateMyNumber = async () => {
    if (!canRotate || rotatingNum) return;
    setRotatingNum(true);
    try {
      const res = await api.rotateCallNumber();
      if (res?.formatted) {
        setMyNumber(res.formatted);
        if (res.matrixCode) setMatrixCode(res.matrixCode);
        toast.success(`New BlipOut number: ${res.formatted} (previous saved safely)`);
      }
    } catch (err) {
      toast.error(callErrorMessage(err));
    } finally {
      setRotatingNum(false);
    }
  };

  const buyCallPass = async () => {
    if (buyingPass) return;
    setBuyingPass(true);
    try {
      const order = await api.createCallPassOrder();
      const payment = await openRazorpay(order, {
        description: "BlipOut 7-Day Call Pass (up to 50 same-role calls/day)",
      });
      await api.verifyCallPass(payment);
      setHasCallPass(true);
      toast.success("₹29 / 7-day Call Pass activated!");
      loadInfo();
      if (digits.replace(/\D/g, "").length === 8) {
        api.lookupCallNumber(digits.replace(/\D/g, "")).then(setLookup).catch(() => null);
      }
    } catch (err) {
      if (err?.message !== "Payment cancelled") toast.error(callErrorMessage(err));
    } finally {
      setBuyingPass(false);
    }
  };

  const loadDirectory = useCallback(async () => {
    setLoadingDir(true);
    try {
      const res = await api.getCallDirectory();
      const rows = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      setDirectory(rows.map((item) => ({
        id: item.id,
        storeId: item.storeId || null,
        name: item.name || (item.isThela ? "Street Cart" : "Store"),
        isThela: Boolean(item.isThela),
        isDelivery: Boolean(item.isDelivery),
        canCall: item.canCall !== false,
        callNumber: item.callNumber || null,
        formatted: item.formatted || null,
        area: item.area || "",
      })));
    } catch { /* ignore */ } finally {
      setLoadingDir(false);
    }
  }, []);

  const cleanupCall = useCallback(() => {
    stopRingtone();
    stopRingback();
    pendingIceRef.current = [];
    pendingOfferRef.current = null;
    handledSignalIdsRef.current.clear();
    if (pcRef.current) {
      try { pcRef.current.close(); } catch { /* ignore */ }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      releaseCallMedia(localStreamRef.current);
      localStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    remoteStreamRef.current = null;
    setCallState("idle");
    setActiveCall(null);
    setMuted(false);
    setCamOff(false);
    setCallSeconds(0);
    setListenOnly(false);
    setMinimized(false);
    setHasRemoteVideo(false);
    setConnQuality(null);
  }, []);

  const finishWithSummary = useCallback((reason = "Call ended") => {
    const c = activeCallRef.current;
    if (c?.peer_call_number) {
      setCallSummary({
        name: c.peer_name || "BlipOut Call",
        formatted: c.peer_formatted || formatNumber(c.peer_call_number),
        callNumber: c.peer_call_number,
        roleLabel: c.peer_role_label || "BlipOut",
        callType: callTypeRef.current,
        duration: callSecondsRef.current,
        reason,
      });
    }
    cleanupCall();
    loadInfo();
  }, [cleanupCall, loadInfo]);

  const toggleFavorite = useCallback((contact) => {
    const num = String(contact?.callNumber || contact?.peer_call_number || "").replace(/\D/g, "");
    if (num.length !== 8) return;
    setFavorites((prev) => {
      const exists = prev.some((f) => f.callNumber === num);
      const next = exists
        ? prev.filter((f) => f.callNumber !== num)
        : [
          {
            callNumber: num,
            formatted: formatNumber(num),
            name: contact.name || contact.peer_name || "BlipOut Contact",
            roleLabel: contact.roleLabel || (contact.isThela ? "Street Cart" : "Store"),
          },
          ...prev,
        ].slice(0, 12);
      saveFavorites(next);
      toast.success(exists ? "Removed from favorites" : "Saved to speed-dial ★");
      return next;
    });
  }, []);

  const isFavorite = useCallback((num) => {
    const clean = String(num || "").replace(/\D/g, "");
    return favorites.some((f) => f.callNumber === clean);
  }, [favorites]);

  const toggleSpeaker = useCallback(async () => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    try {
      if (audioEl.setSinkId && navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === "audiooutput" && d.deviceId);
        audioOutputsRef.current = outputs;
        if (outputs.length > 1) {
          activeSinkIdxRef.current = (activeSinkIdxRef.current + 1) % outputs.length;
          const next = outputs[activeSinkIdxRef.current];
          await audioEl.setSinkId(next.deviceId);
          setSpeakerBoost((v) => !v);
          toast.info(`Audio output: ${next.label || "Switched"}`);
          return;
        }
      }
    } catch { /* fallback below */ }
    setSpeakerBoost((prev) => {
      const next = !prev;
      audioEl.volume = next ? 1 : 0.78;
      toast.info(next ? "Speaker volume boosted" : "Normal call volume");
      return next;
    });
  }, []);

  const flushPendingIce = useCallback(async (pc) => {
    if (!pc?.remoteDescription || !pendingIceRef.current.length) return;
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const candidate of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => null);
    }
  }, []);

  const attachLocalPreview = useCallback((stream) => {
    if (localVideoRef.current && stream) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play?.().catch(() => null);
    }
  }, []);

  const attachRemoteMedia = useCallback(() => {
    const stream = remoteStreamRef.current;
    if (!stream) return;
    if (remoteAudioRef.current) {
      if (remoteAudioRef.current.srcObject !== stream) remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1;
      remoteAudioRef.current.play?.().catch(() => null);
    }
    if (remoteVideoRef.current && stream.getVideoTracks().some((t) => t.readyState === "live")) {
      if (remoteVideoRef.current.srcObject !== stream) remoteVideoRef.current.srcObject = stream;
      remoteVideoRef.current.play?.().catch(() => null);
    }
  }, []);

  const tuneSenderQuality = useCallback((pc) => {
    if (!pc?.getSenders) return;
    pc.getSenders().forEach((sender) => {
      try {
        if (!sender.track || !sender.getParameters || !sender.setParameters) return;
        const params = sender.getParameters() || {};
        if (!params.encodings || !params.encodings.length) params.encodings = [{}];
        if (sender.track.kind === "audio") {
          params.encodings[0].maxBitrate = 32_000;
          params.encodings[0].priority = "high";
          params.encodings[0].networkPriority = "high";
        } else if (sender.track.kind === "video") {
          params.encodings[0].maxBitrate = 500_000;
          params.encodings[0].maxFramerate = 24;
        }
        sender.setParameters(params).catch(() => null);
      } catch { /* ignore unsupported browsers */ }
    });
  }, []);

  const createPeerConnection = useCallback((callId, iceServers) => {
    const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 2 });
    pc.onicecandidate = (event) => {
      if (event.candidate && callId) {
        api.sendCallSignal(callId, { signalType: "ice", payload: { candidate: event.candidate.toJSON() } }).catch(() => null);
      }
    };
    pc.ontrack = (event) => {
      // Combine all incoming audio & video tracks into a single persistent MediaStream
      // so separate Android/tablet audio & video tracks never overwrite each other.
      if (!remoteStreamRef.current) {
        remoteStreamRef.current = new MediaStream();
      }
      const combined = remoteStreamRef.current;
      const incomingTrack = event.track;
      if (incomingTrack) {
        combined.getTracks().forEach((existing) => {
          if (existing.kind === incomingTrack.kind && existing.id !== incomingTrack.id) {
            try { combined.removeTrack(existing); } catch { /* ignore */ }
          }
        });
        if (!combined.getTracks().some((t) => t.id === incomingTrack.id)) {
          combined.addTrack(incomingTrack);
        }
        if (incomingTrack.kind === "video") {
          setHasRemoteVideo(true);
          incomingTrack.onunmute = () => {
            setHasRemoteVideo(true);
            attachRemoteMedia();
          };
          incomingTrack.onended = () => setHasRemoteVideo(false);
        }
      }
      attachRemoteMedia();
      setCallState("connected");
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        stopRingtone();
        stopRingback();
        attachRemoteMedia();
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
        stopRingback();
        attachRemoteMedia();
        setCallState("connected");
      } else if (pc.iceConnectionState === "failed") {
        toast.error("Audio/video connection lost. Please retry.");
        cleanupCall();
      }
    };
    pcRef.current = pc;
    return pc;
  }, [attachRemoteMedia, cleanupCall]);

  const placeCall = async (targetDigits, requestedType = "audio", { allowListenOnly = false, storeId = null } = {}) => {
    const resolvedStoreId = storeId || (!targetDigits && targetStore?.id ? targetStore.id : null);
    const clean = String(targetDigits || digits).replace(/\D/g, "");
    if (!resolvedStoreId && clean.length !== 8) {
      toast.error("Enter an 8-digit BlipOut number.");
      return;
    }
    if (!resolvedStoreId && clean === ARIA_CALL_NUMBER) {
      setAriaOpen(true);
      return;
    }
    if (callState !== "idle") return;

    // Pre-check server-side eligibility BEFORE touching microphone/camera!
    try {
      if (resolvedStoreId) {
        const elig = await api.getStoreCallEligibility(resolvedStoreId);
        if (!elig?.canCall) {
          toast.error(elig?.reason || "Place an order with this store to unlock calling.");
          return;
        }
      } else {
        const elig = await api.lookupCallNumber(clean, coordsRef.current);
        if (elig?.isAria) {
          setAriaOpen(true);
          return;
        }
        if (elig?.canCall === false) {
          toast.error(elig?.reason || "This call is not allowed right now.");
          return;
        }
        if (elig?.requiresReason && !callReasonCode) {
          toast.error("Select a specified reason before calling another customer.");
          return;
        }
      }
    } catch (err) {
      toast.error(callErrorMessage(err));
      return;
    }

    setMicIssue(null);
    setCallSummary(null);
    const wantVideo = !allowListenOnly && !resolvedStoreId && requestedType === "video";
    setCallType(wantVideo ? "video" : "audio");
    setListenOnly(allowListenOnly);
    try {
      let stream = null;
      let videoFallback = false;
      let iceServers;

      if (allowListenOnly) {
        iceServers = await getIceServers();
        unlockVoiceAudio();
      } else {
        const [mediaRes, iceRes] = await Promise.all([
          acquireCallMedia({ video: wantVideo, facingMode }),
          getIceServers(),
        ]);
        stream = mediaRes.stream;
        videoFallback = mediaRes.videoFallback;
        iceServers = iceRes;
        if (videoFallback) {
          setCallType("audio");
          toast.info("Camera unavailable — connecting as voice call.");
        }
        unlockVoiceAudio();
        localStreamRef.current = stream;
        attachLocalPreview(stream);
      }

      const pc = createPeerConnection(null, iceServers);
      const localIceQueue = [];
      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const cJson = event.candidate.toJSON();
        const cid = activeCallRef.current?.id;
        if (cid) {
          api.sendCallSignal(cid, { signalType: "ice", payload: { candidate: cJson } }).catch(() => null);
        } else {
          localIceQueue.push(cJson);
        }
      };

      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        tuneSenderQuality(pc);
      } else {
        pc.addTransceiver("audio", { direction: "recvonly" });
      }
      if (wantVideo && !videoFallback && (!stream || stream.getVideoTracks().length === 0)) {
        pc.addTransceiver("video", { direction: "recvonly" });
      }
      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: wantVideo && !videoFallback });
      await pc.setLocalDescription(offer);

      setCallState("calling");
      const res = await api.dialCall({
        ...(resolvedStoreId ? { storeId: resolvedStoreId } : { toNumber: clean }),
        callType: wantVideo && !videoFallback ? "video" : "audio",
        offer,
        lat: coordsRef.current?.lat,
        lon: coordsRef.current?.lon,
        reasonCode: callReasonCode || undefined,
      });
      if (res?.isAria) {
        cleanupCall();
        setAriaOpen(true);
        return;
      }
      const callObj = res?.call;
      if (!callObj?.id) throw new Error("Could not place call.");
      activeCallRef.current = callObj;
      setActiveCall(callObj);

      for (const cJson of localIceQueue) {
        api.sendCallSignal(callObj.id, { signalType: "ice", payload: { candidate: cJson } }).catch(() => null);
      }
    } catch (err) {
      cleanupCall();
      const msg = callErrorMessage(err);
      if (!allowListenOnly && (err?.name === "NotReadableError" || err?.name === "AbortError")) {
        setMicIssue({ targetDigits: clean, storeId: resolvedStoreId, requestedType, message: msg });
      }
      toast.error(msg);
    }
  };

  const acceptIncoming = useCallback(async (callObj) => {
    if (!callObj?.id) return;
    setMicIssue(null);
    setCallSummary(null);
    const isVideo = callObj.call_type === "video";
    setCallType(isVideo ? "video" : "audio");
    setActiveCall(callObj);
    activeCallRef.current = callObj;
    try {
      const [iceServers, sigRes] = await Promise.all([
        getIceServers(),
        api.getCallSignals(callObj.id),
      ]);
      let stream = null;
      let videoFallback = false;
      try {
        const mediaRes = await acquireCallMedia({ video: isVideo, facingMode });
        stream = mediaRes.stream;
        videoFallback = mediaRes.videoFallback;
        if (videoFallback) {
          setCallType("audio");
          toast.info("Camera unavailable — answering as voice call.");
        }
      } catch (mediaErr) {
        if (mediaErr?.name === "NotReadableError" || mediaErr?.name === "AbortError") {
          setCallType("audio");
          setListenOnly(true);
          toast.warning("Mic unavailable — answered listen-only.");
        } else {
          throw mediaErr;
        }
      }
      unlockVoiceAudio();
      if (stream) {
        localStreamRef.current = stream;
        attachLocalPreview(stream);
      }

      const signals = Array.isArray(sigRes?.signals) ? sigRes.signals : [];
      const offerSig = signals.find((s) => s.signal_type === "offer" && s.payload_json?.sdp);
      if (!offerSig) throw new Error("Call offer expired. Ask the caller to dial again.");

      const pc = createPeerConnection(callObj.id, iceServers);
      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        tuneSenderQuality(pc);
      } else {
        pc.addTransceiver("audio", { direction: "recvonly" });
      }
      if (isVideo && (!stream || stream.getVideoTracks().length === 0)) {
        pc.addTransceiver("video", { direction: "recvonly" });
      }
      await pc.setRemoteDescription(new RTCSessionDescription(offerSig.payload_json.sdp));

      for (const s of signals) {
        handledSignalIdsRef.current.add(s.id);
        if (s.signal_type === "ice" && s.payload_json?.candidate && String(s.sender_user_id) !== String(myUserIdRef.current)) {
          await pc.addIceCandidate(new RTCIceCandidate(s.payload_json.candidate)).catch(() => null);
        }
      }
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      stopRingtone();
      setCallState("connecting");
      await api.sendCallSignal(callObj.id, { signalType: "answer", payload: { sdp: answer } });
    } catch (err) {
      cleanupCall();
      toast.error(callErrorMessage(err));
    }
  }, [attachLocalPreview, cleanupCall, createPeerConnection, facingMode, flushPendingIce, tuneSenderQuality]);

  const endCall = async (reject = false) => {
    const cid = activeCallRef.current?.id;
    if (cid) {
      await api.sendCallSignal(cid, { signalType: reject ? "reject" : "end", payload: {} }).catch(() => null);
    }
    finishWithSummary(reject ? "Call declined" : (callSecondsRef.current > 0 ? "Call ended" : "Cancelled"));
  };

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setMuted(next);
  };

  const toggleCamera = () => {
    const next = !camOff;
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !next; });
    setCamOff(next);
  };

  const flipCamera = async () => {
    const nextMode = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextMode);
    if (!localStreamRef.current || !pcRef.current) return;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextMode }, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return;
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === "video");
      if (sender) await sender.replaceTrack(newTrack);
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current.removeTrack(t);
      });
      localStreamRef.current.addTrack(newTrack);
      attachLocalPreview(localStreamRef.current);
    } catch {
      toast.error("Could not switch camera on this device.");
    }
  };

  // Load BlipOut number & recent history on open
  useEffect(() => {
    if (!open) return;
    loadInfo();
    if (initialStoreId) {
      setTargetStore({ id: initialStoreId, name: initialStoreName || "Store" });
      setDigits("");
      setTab("dial");
      setLookingUp(true);
      setLookupError("");
      api.getStoreCallEligibility(initialStoreId)
        .then((res) => setLookup({
          isAria: false,
          isStoreTarget: true,
          storeId: initialStoreId,
          name: res?.storeName || initialStoreName || "Store",
          role: "store_owner",
          roleLabel: "Verified Store",
          canCall: Boolean(res?.canCall),
          canVideo: false,
          remainingCalls: res?.remainingCalls,
          reason: res?.reason || null,
          callNumber: null,
        }))
        .catch((e) => { setLookup(null); setLookupError(callErrorMessage(e)); })
        .finally(() => setLookingUp(false));
      return;
    }
    setTargetStore(null);
    if (initialNumber) {
      const clean = String(initialNumber).replace(/\D/g, "").slice(0, 8);
      if (clean) {
        setDigits(clean);
        setTab("dial");
      }
    }
  }, [open, initialNumber, initialStoreId, initialStoreName, loadInfo]);

  // Auto-answer when opened from global IncomingCallBanner
  useEffect(() => {
    if (!open || !initialIncomingCall?.id) return;
    if (activeCallRef.current?.id === initialIncomingCall.id) return;
    acceptIncoming(initialIncomingCall);
  }, [open, initialIncomingCall, acceptIncoming]);

  // Live lookup when 8 digits entered
  useEffect(() => {
    if (targetStore) return undefined;
    const clean = digits.replace(/\D/g, "");
    if (clean.length !== 8) {
      setLookup(null);
      setLookupError("");
      return;
    }
    let cancelled = false;
    setLookingUp(true);
    setLookupError("");
    api.lookupCallNumber(clean, coordsRef.current)
      .then((res) => { if (!cancelled) setLookup(res); })
      .catch((e) => { if (!cancelled) { setLookup(null); setLookupError(callErrorMessage(e)); } })
      .finally(() => { if (!cancelled) setLookingUp(false); });
    return () => { cancelled = true; };
  }, [digits, targetStore]);

  // Poll signaling while in an active/calling/connecting call
  useEffect(() => {
    const cid = activeCall?.id;
    if (!cid || !["calling", "connecting", "connected", "incoming"].includes(callState)) return undefined;
    let active = true;
    const poll = async () => {
      try {
        const res = await api.getCallSignals(cid);
        if (!active) return;
        const callRow = res?.call;
        if (callRow && ["ended", "rejected", "missed"].includes(callRow.status)) {
          if (callState === "calling" && callRow.status === "rejected") toast.info("Call declined.");
          finishWithSummary(callRow.status === "rejected" ? "Call declined" : callRow.status === "missed" ? "No answer" : "Call ended");
          return;
        }
        const signals = Array.isArray(res?.signals) ? res.signals : [];
        for (const sig of signals) {
          if (handledSignalIdsRef.current.has(sig.id)) continue;
          if (myUserIdRef.current && String(sig.sender_user_id) === String(myUserIdRef.current)) {
            handledSignalIdsRef.current.add(sig.id);
            continue;
          }
          handledSignalIdsRef.current.add(sig.id);
          if (sig.signal_type === "answer" && pcRef.current && sig.payload_json?.sdp) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(sig.payload_json.sdp)).catch(() => null);
            await flushPendingIce(pcRef.current);
            setCallState("connecting");
          } else if (sig.signal_type === "ice" && sig.payload_json?.candidate) {
            if (pcRef.current?.remoteDescription) {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(sig.payload_json.candidate)).catch(() => null);
            } else {
              pendingIceRef.current.push(sig.payload_json.candidate);
            }
          } else if (sig.signal_type === "end" || sig.signal_type === "reject") {
            finishWithSummary(sig.signal_type === "reject" ? "Call declined" : "Call ended");
            return;
          } else if (sig.signal_type === "offer") {
            pendingOfferRef.current = sig.payload_json;
          }
        }
      } catch { /* ignore transient poll error */ }
    };
    const pollMs = callState === "connected" ? 2500 : 600;
    poll();
    const timer = window.setInterval(poll, pollMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeCall?.id, callState, finishWithSummary, flushPendingIce]);

  // Call duration timer
  useEffect(() => {
    if (callState !== "connected") return undefined;
    const t = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [callState]);

  // Ringback / ringtone
  useEffect(() => {
    if (callState === "incoming") {
      startRingtone();
      return () => stopRingtone();
    }
    if (callState === "calling") {
      playRingback();
      return () => stopRingback();
    }
    stopRingtone();
    stopRingback();
    return undefined;
  }, [callState]);

  // Load directory when opening Directory tab
  useEffect(() => {
    if (!open || tab !== "directory") return;
    loadDirectory();
  }, [open, tab, loadDirectory]);

  // Keyboard dialing when Dialpad is open & idle
  useEffect(() => {
    if (!open || callState !== "idle" || tab !== "dial") return undefined;
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (/^[0-9]$/.test(e.key)) {
        playDtmfTone(e.key);
        setDigits((d) => (d.length < 8 ? d + e.key : d));
      } else if (e.key === "Backspace") {
        setDigits((d) => d.slice(0, -1));
      } else if (e.key === "Enter" && digits.replace(/\D/g, "").length === 8) {
        e.preventDefault();
        placeCall(digits, "audio");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Live connection quality monitor via RTCPeerConnection.getStats()
  useEffect(() => {
    if (callState !== "connected" || !pcRef.current?.getStats) {
      setConnQuality(null);
      return undefined;
    }
    let alive = true;
    const sample = async () => {
      try {
        const stats = await pcRef.current?.getStats();
        if (!alive || !stats) return;
        let rttMs = null;
        stats.forEach((report) => {
          if (report.type === "candidate-pair" && report.state === "succeeded" && report.currentRoundTripTime != null) {
            rttMs = Math.round(report.currentRoundTripTime * 1000);
          }
        });
        if (rttMs == null) return;
        if (rttMs <= 120) setConnQuality({ label: "HD", rttMs, tone: "emerald" });
        else if (rttMs <= 260) setConnQuality({ label: "Good", rttMs, tone: "amber" });
        else setConnQuality({ label: "Weak", rttMs, tone: "rose" });
      } catch { /* ignore */ }
    };
    sample();
    const t = window.setInterval(sample, 2000);
    return () => { alive = false; window.clearInterval(t); };
  }, [callState]);

  // Re-attach local & remote media whenever layout/minimization/video state changes
  useEffect(() => {
    if (localStreamRef.current && (callType === "video" || hasRemoteVideo)) {
      attachLocalPreview(localStreamRef.current);
    }
    attachRemoteMedia();
  }, [callState, callType, hasRemoteVideo, minimized, attachLocalPreview, attachRemoteMedia]);

  const inCall = callState !== "idle";
  const showModal = open && !minimized;
  const showFloatingBar = inCall && minimized;
  if (!showModal && !showFloatingBar && !ariaOpen) return null;

  const copyMyNumber = async () => {
    if (!myNumber) return;
    try {
      await navigator.clipboard.writeText(myNumber);
      setCopied(true);
      toast.success("BlipOut number copied!");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.info(`Your number: ${myNumber}`);
    }
  };

  const shareMyNumber = async () => {
    if (!myNumber) return;
    const text = `Call me on BlipOut! My BlipOut number is ${myNumber}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "My BlipOut Phone Number", text, url: "https://blipout.com" });
        return;
      } catch { /* user cancelled or share unavailable */ }
    }
    await copyMyNumber();
  };

  const missedCount = history.filter((h) => h.direction === "incoming" && (h.status === "missed" || h.status === "rejected")).length;
  const storeDirCount = directory.filter((d) => !d.isThela).length;
  const thelaDirCount = directory.filter((d) => d.isThela).length;
  const starredDirCount = directory.filter((d) => d.callNumber && isFavorite(d.callNumber)).length;
  const filteredDir = directory.filter((item) => {
    if (dirFilter === "store" && item.isThela) return false;
    if (dirFilter === "thela" && !item.isThela) return false;
    if (dirFilter === "starred" && (!item.callNumber || !isFavorite(item.callNumber))) return false;
    const q = dirSearch.trim().toLowerCase();
    if (!q) return true;
    return item.name.toLowerCase().includes(q)
      || item.area.toLowerCase().includes(q)
      || (item.callNumber && item.callNumber.includes(q.replace(/\D/g, "")))
      || (item.formatted && item.formatted.includes(q));
  });

  const handlePasteDigits = (e) => {
    const pasted = (e.clipboardData?.getData("text") || "").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    const trimmed = pasted.length > 8 ? pasted.slice(-8) : pasted;
    setDigits(trimmed);
    playDtmfTone(trimmed.slice(-1));
  };

  return (
    <>
      {/* Persistent hidden remote audio stays mounted even while minimized */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {showFloatingBar && (
        <div
          role="region"
          aria-label="Active call"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+72px)] right-3 z-[75] flex max-w-[calc(100vw-1.5rem)] items-center gap-2.5 rounded-full border border-emerald-400/40 bg-[#22252A]/95 px-3.5 py-2 text-[#F7F8F7] shadow-2xl backdrop-blur lg:bottom-6 lg:right-6"
        >
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex min-w-0 items-center gap-2 text-left"
            aria-label="Expand call"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 animate-pulse" />
            <span className="max-w-32 truncate text-xs font-semibold">{activeCall?.peer_name || "On Call"}</span>
            <span className="font-mono text-[11px] text-emerald-300">
              {callState === "connected" ? formatTimer(callSeconds) : "Calling…"}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleMute}
            disabled={listenOnly}
            aria-label={muted ? "Unmute" : "Mute"}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full disabled:opacity-40 ${listenOnly || muted ? "bg-[#F7F8F7] text-[#22252A]" : "bg-[#F7F8F7]/15 text-[#F7F8F7]"}`}
          >
            {listenOnly || muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Maximize call"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F7F8F7]/15 text-[#F7F8F7] hover:bg-[#F7F8F7]/25"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => endCall(false)}
            aria-label="End call"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-rose-600 text-[#F7F8F7] hover:bg-rose-700"
          >
            <PhoneOff className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="BlipOut Phone Dialer">
          <div className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl ${inCall ? "border-slate-700 bg-gradient-to-b from-slate-900 to-slate-950 text-[#F7F8F7]" : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A]"} ${inCall && (callType === "video" || hasRemoteVideo) ? "max-w-2xl" : "max-w-sm"}`}>
            {/* Header */}
            <div className={`flex items-center justify-between border-b px-5 py-4 ${inCall ? "border-[#F7F8F7]/10" : "blip-hero-glow border-[#CFD6D4]"}`}>
              <div>
                <p className={`text-[11px] font-bold uppercase tracking-[0.18em] ${inCall ? "text-indigo-200" : "text-indigo-600"}`}>BlipOut Phone</p>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className={`font-mono text-sm font-bold ${inCall ? "text-[#F7F8F7]" : "text-[#22252A]"}`}>
                    {loadingInfo && !myNumber ? "Loading…" : (myNumber || "—")}
                  </span>
                  {myNumber && (
                    <>
                      <button type="button" onClick={copyMyNumber} className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold ${inCall ? "bg-[#F7F8F7]/10 text-indigo-100 hover:bg-[#F7F8F7]/20" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:bg-[#E8ECEB]"}`}>
                        {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        {copied ? "Copied" : "Copy"}
                      </button>
                      <button type="button" onClick={shareMyNumber} aria-label="Share number" className={`grid h-6 w-6 place-items-center rounded-lg ${inCall ? "bg-[#F7F8F7]/10 text-indigo-100 hover:bg-[#F7F8F7]/20" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:bg-[#E8ECEB]"}`}>
                        <Share2 className="h-3 w-3" />
                      </button>
                      {canRotate && (
                        <button
                          type="button"
                          onClick={rotateMyNumber}
                          disabled={rotatingNum}
                          title="Rotate to a fresh BlipOut number (old numbers stay archived)"
                          aria-label="Rotate BlipOut number"
                          className={`grid h-6 w-6 place-items-center rounded-lg disabled:opacity-40 ${inCall ? "bg-[#F7F8F7]/10 text-indigo-100 hover:bg-[#F7F8F7]/20" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:bg-[#E8ECEB]"}`}
                        >
                          <RefreshCw className={`h-3 w-3 ${rotatingNum ? "animate-spin" : ""}`} />
                        </button>
                      )}
                    </>
                  )}
                </div>
                {matrixCode && (
                  <p className={`mt-0.5 font-mono text-[10px] ${inCall ? "text-[#F7F8F7]/50" : "text-[#6D7578]"}`}>
                    {canRotate ? `Matrix ${matrixCode}` : `Fixed store number · ${matrixCode}`}
                    {hasCallPass ? " · Pass Active" : ""}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {inCall && (
                  <button
                    type="button"
                    onClick={() => setMinimized(true)}
                    aria-label="Minimize call to keep browsing"
                    title="Minimize & keep talking"
                    className="grid h-9 w-9 place-items-center rounded-xl bg-[#F7F8F7]/10 text-[#F7F8F7] hover:bg-[#F7F8F7]/20"
                  >
                    <Minimize2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { if (showTones) { stopRingtone(); setPreviewingId(null); } setShowTones((v) => !v); }}
                  aria-label="Choose ringtone"
                  title="Ringtone Studio"
                  className={`grid h-9 w-9 place-items-center rounded-xl transition ${showTones ? "bg-indigo-600 text-[#F7F8F7]" : inCall ? "bg-[#F7F8F7]/10 text-[#F7F8F7] hover:bg-[#F7F8F7]/20" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:border-indigo-300 hover:text-indigo-700"}`}
                >
                  <Music2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    stopRingtone();
                    setPreviewingId(null);
                    if (inCall) {
                      setMinimized(true);
                      return;
                    }
                    setMicIssue(null);
                    setShowTones(false);
                    onClose();
                  }}
                  aria-label={inCall ? "Minimize call" : "Close dialer"}
                  className={`grid h-9 w-9 place-items-center rounded-xl ${inCall ? "bg-[#F7F8F7]/10 text-[#F7F8F7] hover:bg-[#F7F8F7]/20" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:bg-[#DDE3E1]"}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {showTones && (
              <div className={`max-h-64 overflow-y-auto border-b px-4 py-3 ${inCall ? "border-[#F7F8F7]/10 bg-black/30 text-[#F7F8F7]" : "border-[#CFD6D4] bg-[#E8ECEB] text-[#22252A]"}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className={`font-display text-xs font-semibold ${inCall ? "text-indigo-200" : "text-[#22252A]"}`}>Ringtone Studio</p>
                  <div className="flex items-center gap-1.5">
                    {previewingId && (
                      <button
                        type="button"
                        onClick={() => { stopRingtone(); setPreviewingId(null); }}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-semibold text-[#F7F8F7] hover:bg-rose-700"
                      >
                        Stop
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { playBeep(); toast.success("Speaker test played!"); }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-semibold ${inCall ? "bg-[#F7F8F7]/10 text-[#F7F8F7] hover:bg-[#F7F8F7]/20" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:bg-[#DDE3E1]"}`}
                    >
                      <Volume2 className="h-3 w-3" /> Test Audio
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RINGTONE_OPTIONS.map((rt) => {
                    const selected = ringtoneId === rt.id;
                    const playing = previewingId === rt.id;
                    return (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() => {
                          if (playing) {
                            stopRingtone();
                            setPreviewingId(null);
                            return;
                          }
                          setRingtoneId(rt.id);
                          setPreviewingId(rt.id);
                          previewRingtone(rt.id);
                          toast.success(`Ringtone: ${rt.label}`);
                        }}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition ${
                          selected
                            ? "border-emerald-600 bg-[#2E7D4F] text-[#F7F8F7]"
                            : inCall
                              ? "border-[#F7F8F7]/10 bg-[#F7F8F7]/10 text-[#F7F8F7]/90 hover:bg-[#F7F8F7]/20"
                              : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] hover:border-indigo-300 hover:bg-indigo-50/40"
                        }`}
                      >
                        <span className="truncate">{rt.label}</span>
                        <span className="ml-1 shrink-0 text-[10px] opacity-80">{playing ? "■" : "▶"}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#CFD6D4]/60 pt-2.5">
                  <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${inCall ? "bg-[#F7F8F7]/10 text-[#F7F8F7] hover:bg-[#F7F8F7]/20" : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"}`}>
                    <Music2 className="h-3.5 w-3.5" />
                    <span>{customSongName ? `Custom: ${customSongName.slice(0, 18)}` : "Upload custom song"}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        try {
                          const savedName = await saveCustomRingtone(file);
                          setCustomSongName(savedName);
                          setRingtoneId("custom");
                          previewRingtone("custom");
                          setPreviewingId("custom");
                          toast.success(`Custom ringtone saved: ${savedName}`);
                        } catch (err) {
                          toast.error(err?.message || "Could not save ringtone.");
                        }
                      }}
                    />
                  </label>
                  {customSongName && (
                    <button
                      type="button"
                      onClick={async () => {
                        stopRingtone();
                        setPreviewingId(null);
                        await clearCustomRingtone();
                        setCustomSongName("");
                        setRingtoneId("velvet_piano");
                        toast.success("Custom ringtone removed");
                      }}
                      className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )}

            {inCall ? (
              <div className="relative flex flex-1 flex-col items-center justify-between p-6">
                {callType === "video" || hasRemoteVideo ? (
                  <div className="relative w-full overflow-hidden rounded-2xl bg-black aspect-[4/3] sm:aspect-video max-h-[60dvh]">
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      className={`h-full w-full ${videoFit === "cover" ? "object-cover" : "object-contain"}`}
                    />
                    {!hasRemoteVideo && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-center">
                        <Loader2 className="h-6 w-6 animate-spin text-[#BCC5C2]" />
                        <p className="mt-2 text-xs text-[#F7F8F7]/80">Waiting for other person&apos;s camera…</p>
                      </div>
                    )}
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`absolute bottom-3 right-3 h-28 w-24 sm:h-32 sm:w-28 rounded-xl border border-[#F7F8F7]/40 bg-[#14110E] object-cover shadow-lg ${facingMode === "user" ? "-scale-x-100" : ""}`}
                    />
                    <div className="absolute left-3 top-3 flex items-center gap-2">
                      <span className="rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-[#F7F8F7] backdrop-blur">
                        {callState === "calling" && "Calling…"}
                        {callState === "connecting" && "Connecting…"}
                        {callState === "connected" && formatTimer(callSeconds)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setVideoFit((f) => (f === "contain" ? "cover" : "contain"))}
                        className="rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold text-[#BCC5C2] backdrop-blur hover:bg-black/80"
                      >
                        {videoFit === "contain" ? "Fill" : "Fit"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="my-8 flex flex-col items-center text-center">
                    <div className="relative grid h-28 w-28 place-items-center">
                      {(callState === "calling" || callState === "connecting") && (
                        <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/25" />
                      )}
                      {callState === "connected" && (
                        <span className="absolute inset-0 rounded-full ring-2 ring-emerald-400/40 animate-pulse" />
                      )}
                      <div className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-[#E6DAC8] to-[#8C6D46] text-[#22252A] shadow-xl">
                        <Phone className="h-9 w-9" />
                      </div>
                    </div>
                    <h3 className="mt-5 text-xl font-bold">{activeCall?.peer_name || "BlipOut Call"}</h3>
                    <p className="mt-1 font-mono text-xs text-[#BCC5C2]">{activeCall?.peer_formatted || formatNumber(digits)}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-300">
                      {callState === "connected" && (
                        <span className="inline-flex h-3 items-end gap-0.5" aria-hidden="true">
                          <span className="h-1.5 w-0.5 animate-pulse rounded-full bg-emerald-400" />
                          <span className="h-3 w-0.5 animate-pulse rounded-full bg-emerald-400 [animation-delay:120ms]" />
                          <span className="h-2 w-0.5 animate-pulse rounded-full bg-emerald-400 [animation-delay:240ms]" />
                        </span>
                      )}
                      {callState === "calling" && "Ringing…"}
                      {callState === "incoming" && "Incoming call…"}
                      {callState === "connecting" && "Connecting audio…"}
                      {callState === "connected" && `Connected · ${formatTimer(callSeconds)}`}
                    </p>
                    {connQuality && (
                      <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        connQuality.tone === "emerald"
                          ? "bg-[#2E7D4F]/20 text-emerald-300"
                          : connQuality.tone === "amber"
                            ? "bg-[#E59500]/20 text-amber-200"
                            : "bg-rose-500/20 text-rose-200"
                      }`}>
                        <Wifi className="h-3 w-3" /> {connQuality.label} · {connQuality.rttMs}ms
                      </span>
                    )}
                    {listenOnly && (
                      <p className="mt-2 rounded-full bg-[#E59500]/20 px-3 py-1 text-[11px] font-semibold text-amber-200">
                        Listen-only (mic unavailable)
                      </p>
                    )}
                    <p className="mt-3 text-[10px] text-[#F7F8F7]/45">
                      Protected by BlipOut · No off-app cash, UPI, or phone sharing
                    </p>
                  </div>
                )}

                <div className="mt-5 flex w-full items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={toggleMute}
                    disabled={listenOnly}
                    aria-label={listenOnly ? "Microphone unavailable" : muted ? "Unmute" : "Mute"}
                    className={`grid h-12 w-12 place-items-center rounded-full disabled:opacity-40 ${listenOnly || muted ? "bg-[#F7F8F7] text-[#22252A]" : "bg-[#F7F8F7]/15 text-[#F7F8F7]"}`}
                  >
                    {listenOnly || muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>
                  <button
                    type="button"
                    onClick={toggleSpeaker}
                    aria-label={speakerBoost ? "Normal audio output" : "Switch speaker output"}
                    title="Speaker / Audio output"
                    className={`grid h-12 w-12 place-items-center rounded-full ${speakerBoost ? "bg-[#BCC5C2] text-[#22252A]" : "bg-[#F7F8F7]/15 text-[#F7F8F7]"}`}
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                  {callType === "video" && (
                    <>
                      <button
                        type="button"
                        onClick={toggleCamera}
                        aria-label={camOff ? "Turn camera on" : "Turn camera off"}
                        className={`grid h-12 w-12 place-items-center rounded-full ${camOff ? "bg-[#F7F8F7] text-[#22252A]" : "bg-[#F7F8F7]/15 text-[#F7F8F7]"}`}
                      >
                        {camOff ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
                      </button>
                      <button
                        type="button"
                        onClick={flipCamera}
                        aria-label="Switch camera"
                        className="grid h-12 w-12 place-items-center rounded-full bg-[#F7F8F7]/15 text-[#F7F8F7]"
                      >
                        <SwitchCamera className="h-5 w-5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => endCall(false)}
                    aria-label="End call"
                    className="grid h-12 w-12 place-items-center rounded-full bg-rose-600 text-[#F7F8F7] hover:bg-rose-700"
                  >
                    <PhoneOff className="h-5 w-5" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Tabs */}
                <div className={`grid border-b border-[#CFD6D4] bg-[#E8ECEB]/70 text-xs font-semibold ${hideRecent ? "grid-cols-2" : "grid-cols-3"}`}>
                  <button
                    type="button"
                    onClick={() => setTab("dial")}
                    className={`py-2.5 transition-colors ${tab === "dial" ? "border-b-2 border-indigo-600 bg-[#F7F8F7] text-indigo-700" : "text-[#6D7578] hover:text-[#22252A]"}`}
                  >
                    Dialpad
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("directory")}
                    className={`flex items-center justify-center gap-1.5 py-2.5 transition-colors ${tab === "directory" ? "border-b-2 border-indigo-600 bg-[#F7F8F7] text-indigo-700" : "text-[#6D7578] hover:text-[#22252A]"}`}
                  >
                    <Store className="h-3.5 w-3.5" /> Directory
                  </button>
                  {!hideRecent && (
                    <button
                      type="button"
                      onClick={() => { setTab("recent"); loadInfo(); }}
                      className={`flex items-center justify-center gap-1.5 py-2.5 transition-colors ${tab === "recent" ? "border-b-2 border-indigo-600 bg-[#F7F8F7] text-indigo-700" : "text-[#6D7578] hover:text-[#22252A]"}`}
                    >
                      <Clock className="h-3.5 w-3.5" /> Recent
                      {missedCount > 0 && (
                        <span className="rounded-md bg-rose-600 px-1.5 py-0 text-[10px] font-bold text-[#F7F8F7]">
                          {missedCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>

                {micIssue && (
                  <div className="mx-3 mt-3 rounded-2xl border border-amber-400/35 bg-[#E59500]/15 p-3 text-xs text-amber-100">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-amber-200">Microphone unavailable</p>
                      <button
                        type="button"
                        onClick={() => setMicIssue(null)}
                        aria-label="Dismiss microphone notice"
                        className="rounded-full p-0.5 text-amber-200/80 hover:bg-[#F7F8F7]/10 hover:text-[#F7F8F7]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 leading-relaxed text-amber-100/90">{micIssue.message}</p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => placeCall(micIssue.targetDigits, micIssue.requestedType, { storeId: micIssue.storeId || null })}
                        className="flex-1 rounded-full bg-[#F7F8F7]/15 px-3 py-1.5 text-[11px] font-semibold text-[#F7F8F7] hover:bg-[#F7F8F7]/25"
                      >
                        Retry Mic
                      </button>
                      <button
                        type="button"
                        onClick={() => placeCall(micIssue.targetDigits, "audio", { allowListenOnly: true, storeId: micIssue.storeId || null })}
                        className="flex-1 rounded-full bg-[#E59500] px-3 py-1.5 text-[11px] font-semibold text-[#22252A] hover:bg-[#E59500]"
                      >
                        Call Listen-Only
                      </button>
                    </div>
                  </div>
                )}

                {callSummary && (
                  <div className="mx-3 mt-3 rounded-2xl border border-[#BCC5C2]/30 bg-[#F7F8F7]/5 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#BCC5C2]">{callSummary.reason}</p>
                        <p className="truncate text-sm font-bold text-[#F7F8F7]">{callSummary.name}</p>
                        <p className="font-mono text-[10px] text-[#F7F8F7]/65">
                          {callSummary.formatted} · {callSummary.callType === "video" ? "Video" : "Voice"}{callSummary.duration > 0 ? ` · ${formatTimer(callSummary.duration)}` : ""}
                        </p>
                      </div>
                      <button type="button" onClick={() => setCallSummary(null)} aria-label="Dismiss call summary" className="rounded-full p-1 text-[#F7F8F7]/60 hover:bg-[#F7F8F7]/10 hover:text-[#F7F8F7]">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const target = callSummary;
                          setCallSummary(null);
                          placeCall(target.callNumber, target.callType);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#2E7D4F] px-3 py-1.5 text-[11px] font-semibold text-[#F7F8F7] hover:bg-emerald-700"
                      >
                        <Phone className="h-3 w-3" /> Call Again
                      </button>
                      {callSummary.callNumber && (
                      <button
                        type="button"
                        onClick={() => toggleFavorite(callSummary)}
                        className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold ${isFavorite(callSummary.callNumber) ? "bg-[#E59500] text-[#22252A]" : "bg-[#F7F8F7]/10 text-[#F7F8F7] hover:bg-[#F7F8F7]/20"}`}
                      >
                        <Star className={`h-3 w-3 ${isFavorite(callSummary.callNumber) ? "fill-current" : ""}`} />
                        {isFavorite(callSummary.callNumber) ? "Saved" : "Star"}
                      </button>
                      )}
                    </div>
                  </div>
                )}

                {tab === "dial" ? (
                  <div className="p-4">
                    {/* Speed-dial Favorites strip */}
                    {favorites.length > 0 && (
                      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
                        {favorites.map((fav) => (
                          <button
                            key={fav.callNumber}
                            type="button"
                            onClick={() => placeCall(fav.callNumber, "audio")}
                            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#F0CE86] bg-[#FDF3DC] px-2.5 py-1.5 text-[11px] font-semibold text-[#573700] hover:bg-[#F9E5B5]"
                          >
                            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                            <span className="max-w-20 truncate">{fav.name}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Quick Aria speed-dial */}
                    <button
                      type="button"
                      onClick={() => { onClose(); setAriaOpen(true); }}
                      className="mb-3 flex w-full items-center justify-between rounded-2xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-left transition hover:bg-indigo-100/70"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-[#F7F8F7] shadow-sm">
                          <Sparkles className="h-4 w-4" />
                        </span>
                        <span>
                          <span className="block font-display text-xs font-semibold text-[#22252A]">Aria · BlipOut AI</span>
                          <span className="block font-mono text-[11px] text-indigo-700">{ARIA_CALL_FORMATTED}</span>
                        </span>
                      </span>
                      <span className="rounded-lg bg-[#2E7D4F] px-3 py-1.5 text-[11px] font-semibold text-[#F7F8F7]">Call</span>
                    </button>

                    {/* Number display (supports paste auto-formatting) */}
                    <div
                      tabIndex={0}
                      onPaste={handlePasteDigits}
                      className="mb-3 flex min-h-14 flex-col items-center justify-center rounded-2xl border border-[#CFD6D4] bg-[#E8ECEB] px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    >
                      <p className="font-mono text-2xl font-bold tracking-wider text-[#22252A]">
                        {targetStore
                          ? <span className="font-display text-lg">{targetStore.name}</span>
                          : digits ? formatNumber(digits) : <span className="font-sans text-sm font-normal text-slate-400">Enter or paste 8-digit number</span>}
                      </p>
                      {lookingUp && <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#6D7578]"><Loader2 className="h-3 w-3 animate-spin" /> Finding user…</p>}
                      {!lookingUp && lookup && (
                        <div className="mt-0.5 flex flex-col items-center gap-1">
                          <div className="flex items-center gap-2">
                            <p className={`text-xs font-semibold ${lookup.canCall === false ? "text-amber-700" : "text-[#2E7D4F]"}`}>
                              {lookup.name} · {lookup.roleLabel}
                              {typeof lookup.remainingCalls === "number" && lookup.canCall !== false ? ` · ${lookup.remainingCalls} left` : ""}
                            </p>
                            {!lookup.isAria && lookup.callNumber && (
                              <button
                                type="button"
                                onClick={() => toggleFavorite(lookup)}
                                aria-label={isFavorite(lookup.callNumber) ? "Remove favorite" : "Save favorite"}
                                className="text-amber-500 hover:text-amber-600"
                              >
                                <Star className={`h-3.5 w-3.5 ${isFavorite(lookup.callNumber) ? "fill-current" : ""}`} />
                              </button>
                            )}
                          </div>
                          {lookup.canCall === false && lookup.reason && (
                            <p className="max-w-xs text-center text-[10px] leading-snug text-[#7A4E00]">{lookup.reason}</p>
                          )}
                          {lookup.requiresReason && lookup.canCall !== false && (
                            <div className="mt-1.5 w-full">
                              <p className="mb-1 text-center text-[10px] font-medium text-[#4E5659]">Pick a reason to unlock call:</p>
                              <div className="flex flex-wrap justify-center gap-1">
                                {USER_CALL_REASONS.map((r) => (
                                  <button
                                    key={r.code}
                                    type="button"
                                    onClick={() => setCallReasonCode(r.code)}
                                    className={`rounded-lg px-2.5 py-1 text-[10px] font-semibold transition ${callReasonCode === r.code ? "bg-[#2E7D4F] text-[#F7F8F7]" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:bg-[#DDE3E1]"}`}
                                  >
                                    {r.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {lookup.requiresPass && (
                            <button
                              type="button"
                              onClick={buyCallPass}
                              disabled={buyingPass}
                              className="mt-0.5 rounded-lg bg-[#E59500] px-3 py-1.5 text-[10px] font-bold text-[#22252A] hover:bg-amber-300 disabled:opacity-50"
                            >
                              {buyingPass ? "Opening Razorpay…" : "Unlock ₹29 / 7-Day Call Pass"}
                            </button>
                          )}
                        </div>
                      )}
                      {!lookingUp && lookupError && (
                        <p className="mt-0.5 text-[11px] text-rose-600">{lookupError}</p>
                      )}
                    </div>

                    {/* Keypad */}
                    <div className="grid grid-cols-3 gap-2.5">
                      {DIAL_KEYS.map(({ digit, letters }) => (
                        <button
                          key={digit}
                          type="button"
                          onClick={() => {
                            if (digit === "*" || digit === "#") return;
                            playDtmfTone(digit);
                            setDigits((d) => (d.length < 8 ? d + digit : d));
                          }}
                          className="flex h-14 flex-col items-center justify-center rounded-2xl border border-[#CFD6D4] bg-[#E8ECEB] text-[#22252A] shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/60 active:scale-95"
                        >
                          <span className="font-display text-xl font-semibold leading-none">{digit}</span>
                          {letters ? (
                            <span className="mt-0.5 text-[9px] font-semibold tracking-[0.18em] text-slate-400">{letters}</span>
                          ) : (
                            <span className="mt-0.5 h-2.5" aria-hidden="true" />
                          )}
                        </button>
                      ))}
                    </div>

                    {/* Actions */}
                    <div className="mt-3 grid grid-cols-3 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => placeCall(digits, "video")}
                        disabled={Boolean(targetStore) || digits.replace(/\D/g, "").length !== 8 || (lookup && !lookup.canVideo)}
                        title={lookup && !lookup.canVideo ? "Video calls are only available with live Street Carts (Thelas) and Delivery Partners" : "Start video call"}
                        className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-xs font-semibold text-[#F7F8F7] shadow-sm transition hover:bg-indigo-700 disabled:opacity-40"
                      >
                        <Video className="h-4 w-4" /> Video
                      </button>
                      <button
                        type="button"
                        onClick={() => placeCall(targetStore ? "" : digits, "audio", { storeId: targetStore?.id || null })}
                        disabled={(!targetStore && digits.replace(/\D/g, "").length !== 8) || (lookup && lookup.canCall === false) || (lookup?.requiresReason && !callReasonCode)}
                        className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#2E7D4F] text-xs font-semibold text-[#F7F8F7] shadow-sm transition hover:bg-emerald-700 disabled:opacity-40"
                      >
                        <Phone className="h-4 w-4" /> Voice
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (targetStore) { setTargetStore(null); setLookup(null); return; }
                          setDigits((d) => d.slice(0, -1));
                        }}
                        aria-label="Backspace"
                        className="flex h-12 items-center justify-center rounded-xl border border-[#CFD6D4] bg-[#DDE3E1] text-[#353B3E] hover:bg-slate-200"
                      >
                        <Delete className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                ) : tab === "directory" ? (
                  <div className="max-h-96 overflow-y-auto p-3.5">
                    <div className="relative mb-2.5">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={dirSearch}
                        onChange={(e) => setDirSearch(e.target.value)}
                        placeholder="Search store, street cart, or number…"
                        className="h-10 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] pl-9 pr-3 text-xs text-[#22252A] placeholder:text-slate-400 focus:border-indigo-400 focus:bg-[#F7F8F7] focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {[
                        { id: "all", label: `All (${directory.length})` },
                        { id: "store", label: `Stores (${storeDirCount})` },
                        { id: "thela", label: `Carts (${thelaDirCount})` },
                        { id: "starred", label: `★ (${starredDirCount})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setDirFilter(f.id)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${dirFilter === f.id ? "bg-[#22252A] text-[#F7F8F7]" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#4E5659] hover:bg-[#E8ECEB]"}`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => { onClose(); setAriaOpen(true); }}
                        className="flex w-full items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-left hover:bg-indigo-100/70"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-600 text-[#F7F8F7]">
                            <Sparkles className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-display text-xs font-semibold text-[#22252A]">Aria · BlipOut AI</p>
                            <p className="font-mono text-[10px] text-indigo-700">{ARIA_CALL_FORMATTED} · 24/7</p>
                          </div>
                        </div>
                        <span className="rounded-lg bg-[#2E7D4F] px-2.5 py-1 text-[10px] font-semibold text-[#F7F8F7]">Call</span>
                      </button>

                      {loadingDir ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#6D7578]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading stores &amp; carts…
                        </div>
                      ) : filteredDir.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[#6D7578]">Place an order with a store to unlock calling it here, or move within 200m of a live street cart.</p>
                      ) : filteredDir.map((item) => (
                        <div key={item.storeId || item.callNumber || item.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/60 px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#22252A]">
                              {item.name}
                              <span className={`ml-1.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase ${item.isThela ? "bg-orange-100 text-orange-800" : item.isDelivery ? "bg-indigo-100 text-indigo-700" : "bg-slate-200 text-[#353B3E]"}`}>
                                {item.isThela ? "Cart" : item.isDelivery ? "Delivery" : "Store"}
                              </span>
                            </p>
                            <p className="truncate font-mono text-[10px] text-[#6D7578]">
                              {item.isThela ? `${item.formatted} · within 200m` : item.isDelivery ? `${item.formatted} · Delivery partner` : "Active order · Verified store"}{item.area ? ` · ${item.area}` : ""}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {item.callNumber && (
                              <button
                                type="button"
                                onClick={() => toggleFavorite(item)}
                                aria-label={isFavorite(item.callNumber) ? `Unstar ${item.name}` : `Star ${item.name}`}
                                className={`grid h-8 w-8 place-items-center rounded-lg ${isFavorite(item.callNumber) ? "bg-[#F9E5B5] text-amber-600" : "bg-[#F7F8F7] text-slate-400 ring-1 ring-slate-200 hover:text-amber-500"}`}
                              >
                                <Star className={`h-3.5 w-3.5 ${isFavorite(item.callNumber) ? "fill-current" : ""}`} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => placeCall(item.isThela || item.isDelivery ? item.callNumber : "", "audio", { storeId: item.isThela || item.isDelivery ? null : (item.storeId || item.id) })}
                              className="grid h-8 w-8 place-items-center rounded-lg bg-[#2E7D4F] text-[#F7F8F7] hover:bg-emerald-700"
                              aria-label={`Voice call ${item.name}`}
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </button>
                            {(item.isThela || item.isDelivery) && (
                              <button type="button" onClick={() => placeCall(item.callNumber, "video")} className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-[#F7F8F7] hover:bg-indigo-700" aria-label={`Video call ${item.name}`}>
                                <Video className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="max-h-96 overflow-y-auto p-3.5">
                    <div className="mb-2 flex justify-end">
                      <button type="button" onClick={loadInfo} className="inline-flex items-center gap-1 rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-2.5 py-1 text-[11px] font-semibold text-[#353B3E] hover:bg-[#E8ECEB]">
                        <RefreshCw className="h-3 w-3" /> Refresh
                      </button>
                    </div>
                    {history.length === 0 ? (
                      <p className="py-10 text-center text-xs text-[#6D7578]">No recent calls yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {history.map((h) => {
                          const Icon = h.status === "missed" || h.status === "rejected"
                            ? PhoneMissed
                            : h.direction === "incoming"
                              ? PhoneIncoming
                              : PhoneOutgoing;
                          return (
                            <div key={h.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/60 px-3 py-2.5">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <Icon className={`h-4 w-4 shrink-0 ${h.status === "missed" || h.status === "rejected" ? "text-rose-600" : "text-[#2E7D4F]"}`} />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[#22252A]">{h.peer_name}</p>
                                  <p className="truncate font-mono text-[10px] text-[#6D7578]">
                                    {h.canCallBack === false
                                      ? `${h.peer_role_label || "Caller"} · Number hidden`
                                      : `${h.peer_formatted || ""} · ${h.call_type === "video" ? "Video" : "Voice"}${h.duration_seconds > 0 ? ` · ${formatTimer(h.duration_seconds)}` : ""}`}
                                  </p>
                                </div>
                              </div>
                              {h.canCallBack !== false && h.peer_call_number && (
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleFavorite({ callNumber: h.peer_call_number, name: h.peer_name, roleLabel: h.peer_role_label || "BlipOut" })}
                                    aria-label={isFavorite(h.peer_call_number) ? `Unstar ${h.peer_name}` : `Star ${h.peer_name}`}
                                    className={`grid h-8 w-8 place-items-center rounded-lg ${isFavorite(h.peer_call_number) ? "bg-[#F9E5B5] text-amber-600" : "bg-[#F7F8F7] text-slate-400 ring-1 ring-slate-200 hover:text-amber-500"}`}
                                  >
                                    <Star className={`h-3.5 w-3.5 ${isFavorite(h.peer_call_number) ? "fill-current" : ""}`} />
                                  </button>
                                  <button type="button" onClick={() => placeCall(h.peer_call_number, "audio")} className="grid h-8 w-8 place-items-center rounded-lg bg-[#2E7D4F] text-[#F7F8F7] hover:bg-emerald-700" aria-label="Voice call back">
                                    <Phone className="h-3.5 w-3.5" />
                                  </button>
                                  <button type="button" onClick={() => placeCall(h.peer_call_number, "video")} className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-[#F7F8F7] hover:bg-indigo-700" aria-label="Video call back">
                                    <Video className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
      <AriaCallModal open={ariaOpen} onOpenChange={setAriaOpen} />
    </>
  );
}
