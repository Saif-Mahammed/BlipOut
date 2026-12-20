import { api } from "@/lib/api";
import { getLangMeta } from "@/lib/languages";

let sharedAudio = null;
let activeCallStream = null;
let activeSpeechRec = null;
let cachedIceServers = null;
let cachedIceAt = 0;

const OPEN_DIALER_EVENT = "blipout:open-dialer";

export function openBlipOutDialer(opts = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_DIALER_EVENT, { detail: opts }));
}

export function subscribeOpenDialer(cb) {
  if (typeof window === "undefined") return () => {};
  const handler = (e) => cb(e?.detail || {});
  window.addEventListener(OPEN_DIALER_EVENT, handler);
  return () => window.removeEventListener(OPEN_DIALER_EVENT, handler);
}

export function registerSpeechRec(rec) {
  activeSpeechRec = rec;
}

export function stopActiveSpeechRec() {
  if (!activeSpeechRec) return;
  try { activeSpeechRec.abort?.(); } catch { /* ignore */ }
  try { activeSpeechRec.stop?.(); } catch { /* ignore */ }
  activeSpeechRec = null;
}

const FALLBACK_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

export async function getIceServers() {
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

export function releaseCallMedia(stream) {
  const target = stream || activeCallStream;
  if (target) {
    try {
      target.getTracks().forEach((t) => {
        try { t.stop(); } catch { /* ignore */ }
      });
    } catch { /* ignore */ }
  }
  if (!stream || stream === activeCallStream) {
    activeCallStream = null;
  }
}

export function callErrorMessage(err) {
  if (err?.response) {
    return err.response.data?.error?.message || err.response.data?.message || `Call request failed (${err.response.status}).`;
  }
  if (err?.code === "ECONNABORTED") {
    return "Connection timed out. Please check your internet and retry.";
  }
  if (err?.code === "ERR_NETWORK" || err?.message === "Network Error") {
    return "No connection to BlipOut. Check your internet and try again.";
  }
  if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
    return "Microphone or camera permission was denied. Allow access in your browser/phone settings and retry.";
  }
  if (err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError") {
    return "No microphone found on this device.";
  }
  if (err?.name === "NotReadableError" || err?.name === "AbortError") {
    const parts = [];
    if (typeof err.micCount === "number") {
      parts.push(`${err.micCount} mic${err.micCount === 1 ? "" : "s"}${err.micLabel ? `: ${err.micLabel}` : ""}`);
    }
    if (err.micPermission) parts.push(`perm: ${err.micPermission}`);
    const diag = parts.length ? ` [${parts.join(" · ")}]` : "";
    const raw = err.message ? ` (${err.name}: ${err.message})` : ` (${err.name})`;
    const isAndroid = typeof navigator !== "undefined" && /android/i.test(navigator.userAgent || "");
    const hint = isAndroid
      ? "On the Google Play app, install the latest BlipOut app update (adds Android MODIFY_AUDIO_SETTINGS for calls) or open blipout.com in Chrome. You can also check Android App Info → Permissions → Microphone."
      : "On macOS/Android, check System Settings → Privacy → Microphone, close other apps using the mic, disconnect Bluetooth hands-free if stuck, and refresh.";
    return `Browser could not start the microphone${diag}${raw}. ${hint} Or tap Call Listen-Only.`;
  }
  return err?.message || "Could not start call. Please try again.";
}

export async function acquireCallMedia({ video = false, facingMode = "user" } = {}) {
  if (!navigator?.mediaDevices?.getUserMedia) {
    throw new Error("Calling requires HTTPS and a supported browser.");
  }
  // Stop any competing SpeechRecognition / prior stream / ringtone synchronously BEFORE awaiting
  stopActiveSpeechRec();
  releaseCallMedia();
  stopAiVoice();
  stopRingtone();
  if (beepAudio) {
    try { beepAudio.pause(); beepAudio.currentTime = 0; } catch { /* ignore */ }
  }

  // First attempt: call getUserMedia immediately inside user gesture (critical for iOS/Android Chrome!)
  if (!video) {
    try {
      const immediate = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeCallStream = immediate;
      return { stream: immediate, videoFallback: false };
    } catch (firstErr) {
      if (firstErr?.name === "NotAllowedError" || firstErr?.name === "PermissionDeniedError") throw firstErr;
      if (firstErr?.name !== "NotReadableError" && firstErr?.name !== "AbortError" && firstErr?.name !== "OverconstrainedError") throw firstErr;
    }
  } else {
    try {
      const immediate = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      activeCallStream = immediate;
      return { stream: immediate, videoFallback: false };
    } catch (firstErr) {
      if (firstErr?.name === "NotAllowedError" || firstErr?.name === "PermissionDeniedError") throw firstErr;
    }
  }

  // Release AudioContext and active HTMLAudio elements completely so Android releases audio focus
  if (ringCtx) {
    try { await ringCtx.close(); } catch { /* ignore */ }
    ringCtx = null;
  }
  [sharedAudio, ringAudio, beepAudio].forEach((el) => {
    if (!el) return;
    try {
      el.pause();
      el.removeAttribute("src");
      el.load?.();
    } catch { /* ignore */ }
  });
  await new Promise((r) => setTimeout(r, 400));

  const tryConstraints = async (constraintsList) => {
    let lastErr = null;
    for (let i = 0; i < constraintsList.length; i += 1) {
      try {
        const s = await navigator.mediaDevices.getUserMedia(constraintsList[i]);
        activeCallStream = s;
        return s;
      } catch (err) {
        lastErr = err;
        if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") throw err;
        await new Promise((r) => setTimeout(r, 350));
      }
    }
    throw lastErr;
  };

  const audioCandidates = [
    { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } },
    { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } },
    { audio: { sampleRate: 16000, channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } },
    { audio: true },
    { audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } },
  ];
  let micCount = 0;
  let micLabel = "";
  let micPermission = "";
  try {
    if (navigator.permissions?.query) {
      const p = await navigator.permissions.query({ name: "microphone" });
      micPermission = p?.state || "";
    }
  } catch { /* ignore */ }
  try {
    if (navigator.mediaDevices.enumerateDevices) {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === "audioinput");
      micCount = mics.length;
      const labeled = mics.find((d) => d.label && d.label.trim());
      micLabel = labeled ? labeled.label.trim() : "";
      mics
        .filter((d) => d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications")
        .slice(0, 4)
        .forEach((mic) => audioCandidates.push({ audio: { deviceId: { exact: mic.deviceId } } }));
    }
  } catch { /* ignore */ }

  const attachDiag = (e) => {
    if (e && typeof e === "object") {
      e.micCount = micCount;
      if (micLabel) e.micLabel = micLabel;
      if (micPermission) e.micPermission = micPermission;
    }
    return e;
  };

  if (video) {
    try {
      const stream = await tryConstraints([
        { audio: true, video: true },
      ]);
      return { stream, videoFallback: false };
    } catch (err) {
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") throw attachDiag(err);
      try {
        const stream = await tryConstraints(audioCandidates);
        return { stream, videoFallback: true };
      } catch (audioErr) {
        throw attachDiag(audioErr);
      }
    }
  }

  try {
    const stream = await tryConstraints(audioCandidates);
    return { stream, videoFallback: false };
  } catch (err) {
    throw attachDiag(err);
  }
}
let ringAudio = null;
let ringUrl = null;
let beepAudio = null;
let beepUrl = null;
let ringTimer = null;
let ringCtx = null;

function createMelodyWavUrl(notes, durationSec = 1.6, volume = 0.52) {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let sum = 0;
    for (let n = 0; n < notes.length; n += 1) {
      const note = notes[n];
      const dt = t - note.start;
      if (dt < 0 || dt > note.len) continue;
      // Soft marimba / warm bell envelope (quick warm attack, smooth exponential decay)
      const attack = Math.min(1, dt / 0.012);
      const decay = Math.exp(-dt * (note.decay || 4.8));
      const tailFade = Math.min(1, (note.len - dt) / 0.04);
      const env = attack * decay * tailFade;
      const fundamental = Math.sin(2 * Math.PI * note.freq * dt);
      const shimmer = 0.22 * Math.sin(2 * Math.PI * note.freq * 2 * dt) * Math.exp(-dt * 8.5);
      const warmth = 0.08 * Math.sin(2 * Math.PI * note.freq * 3 * dt) * Math.exp(-dt * 12);
      sum += (fundamental + shimmer + warmth) * env * (note.gain || 1);
    }
    const sample = Math.tanh(sum * volume * 1.1);
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function ensureAlertAudio() {
  if (typeof URL === "undefined" || !URL.createObjectURL) return;
  if (!ringUrl) {
    // Warm modern BlipOut marimba ringtone (Fmaj9 airy chime)
    ringUrl = createMelodyWavUrl([
      { freq: 523.25, start: 0.00, len: 0.72, decay: 4.0, gain: 0.85 }, // C5
      { freq: 659.25, start: 0.13, len: 0.72, decay: 4.0, gain: 0.85 }, // E5
      { freq: 783.99, start: 0.26, len: 0.82, decay: 3.6, gain: 0.90 }, // G5
      { freq: 987.77, start: 0.39, len: 0.95, decay: 3.2, gain: 0.82 }, // B5
      { freq: 783.99, start: 0.78, len: 0.70, decay: 4.2, gain: 0.65 }, // G5 echo
      { freq: 1046.50, start: 0.91, len: 0.88, decay: 3.4, gain: 0.78 }, // C6 resolve
    ], 1.85, 0.56);
  }
  if (!ringAudio && ringUrl) ringAudio = new Audio(ringUrl);
  if (ringAudio && !ringAudio.getAttribute("src") && ringUrl) ringAudio.src = ringUrl;

  if (!beepUrl) {
    // Soft two-note notification chime (G5 -> C6)
    beepUrl = createMelodyWavUrl([
      { freq: 783.99, start: 0.00, len: 0.30, decay: 7.5, gain: 0.80 }, // G5
      { freq: 1046.50, start: 0.10, len: 0.42, decay: 5.5, gain: 0.88 }, // C6
    ], 0.55, 0.48);
  }
  if (!beepAudio && beepUrl) beepAudio = new Audio(beepUrl);
  if (beepAudio && !beepAudio.getAttribute("src") && beepUrl) beepAudio.src = beepUrl;
}

function primeAudioEl(el) {
  if (!el) return;
  try {
    el.muted = true;
    el.play().then(() => {
      el.pause();
      el.currentTime = 0;
      el.muted = false;
    }).catch(() => { el.muted = false; });
  } catch { /* ignore */ }
}

export function unlockVoiceAudio() {
  if (!sharedAudio) {
    sharedAudio = new Audio();
  }
  sharedAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
  sharedAudio.play().then(() => sharedAudio?.pause()).catch(() => null);
  ensureAlertAudio();
  primeAudioEl(beepAudio);
  primeAudioEl(ringAudio);
}

export function stopAiVoice() {
  if (sharedAudio) {
    sharedAudio.pause();
  }
  window.speechSynthesis?.cancel();
}

export function stopRingtone() {
  if (ringTimer) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
  if (ringAudio) {
    try {
      ringAudio.pause();
      ringAudio.currentTime = 0;
    } catch { /* ignore */ }
  }
}

export async function suspendAudioForMic() {
  stopAiVoice();
  stopRingtone();
  if (beepAudio) {
    try { beepAudio.pause(); } catch { /* ignore */ }
  }
  if (ringCtx && ringCtx.state === "running") {
    try { await ringCtx.suspend(); } catch { /* ignore */ }
  }
}

export function playBeep() {
  try {
    ensureAlertAudio();
    if (beepAudio) {
      beepAudio.muted = false;
      beepAudio.currentTime = 0;
      beepAudio.volume = 0.9;
      beepAudio.play().catch(() => null);
    }
    navigator.vibrate?.([120]);
  } catch { /* ignore */ }
}

export function startRingtone() {
  stopRingtone();
  ensureAlertAudio();

  const playPulse = () => {
    try {
      if (ringAudio) {
        ringAudio.muted = false;
        ringAudio.currentTime = 0;
        ringAudio.volume = 0.95;
        ringAudio.play().catch(() => null);
      }
      navigator.vibrate?.([220, 120, 220]);
    } catch { /* ignore autoplay restrictions */ }
  };

  playPulse();
  ringTimer = setInterval(playPulse, 2600);
}

export async function playOpenAiVoice(text, { lang = "en", onStart, onEnd } = {}) {
  const clean = String(text || "").trim();
  if (!clean) {
    onEnd?.();
    return;
  }
  stopAiVoice();
  onStart?.();
  try {
    const blob = await api.aiTts(clean, "coral", lang);
    const url = URL.createObjectURL(blob);
    const audio = sharedAudio || new Audio();
    sharedAudio = audio;
    audio.src = url;
    audio.onended = () => {
      URL.revokeObjectURL(url);
      onEnd?.();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      onEnd?.();
    };
    await audio.play();
  } catch {
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = getLangMeta(lang).speechLang;
      const voices = window.speechSynthesis.getVoices?.() || [];
      const langPrefix = u.lang.slice(0, 2);
      const fem = voices.find((v) => v.lang?.toLowerCase().startsWith(langPrefix) && /female|samantha|victoria|karen|zira|aria|google/i.test(v.name))
        || voices.find((v) => v.lang?.toLowerCase().startsWith(langPrefix))
        || voices.find((v) => /female|samantha|victoria|karen|zira|aria|google.*english/i.test(v.name));
      if (fem) u.voice = fem;
      u.pitch = 1.05;
      u.rate = 0.98;
      u.onend = () => onEnd?.();
      u.onerror = () => onEnd?.();
      window.speechSynthesis.speak(u);
    } else {
      onEnd?.();
    }
  }
}
