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
    return `Browser could not start the microphone${diag}${raw}. On macOS/Android, check System Settings → Privacy → Microphone, close other apps using the mic, disconnect Bluetooth hands-free if stuck, and refresh — or use Call Listen-Only.`;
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

  // Release AudioContext completely and retry cleanly across relaxed constraints + explicit mic IDs
  if (ringCtx) {
    try { await ringCtx.close(); } catch { /* ignore */ }
    ringCtx = null;
  }
  if (sharedAudio) {
    try { sharedAudio.pause(); sharedAudio.removeAttribute("src"); sharedAudio.load?.(); } catch { /* ignore */ }
  }
  await new Promise((r) => setTimeout(r, 350));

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
    { audio: true },
    { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } },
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

function createToneWavUrl(freqA = 440, freqB = 480, durationSec = 0.45, volume = 0.45) {
  const sampleRate = 16000;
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
    const env = Math.min(1, t / 0.02) * Math.min(1, (durationSec - t) / 0.04);
    const sample = 0.5 * (Math.sin(2 * Math.PI * freqA * t) + Math.sin(2 * Math.PI * freqB * t)) * env * volume;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function ensureAlertAudio() {
  if (typeof URL === "undefined" || !URL.createObjectURL) return;
  if (!ringUrl) ringUrl = createToneWavUrl(440, 554, 0.55, 0.65);
  if (!ringAudio && ringUrl) ringAudio = new Audio(ringUrl);
  if (!beepUrl) beepUrl = createToneWavUrl(784, 1046, 0.28, 0.65);
  if (!beepAudio && beepUrl) beepAudio = new Audio(beepUrl);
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

export function playBeep(freq = 784, durationMs = 220) {
  try {
    ensureAlertAudio();
    if (beepAudio) {
      beepAudio.muted = false;
      beepAudio.currentTime = 0;
      beepAudio.volume = 1;
      beepAudio.play().catch(() => null);
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !activeCallStream) {
      if (!ringCtx) ringCtx = new AudioCtx();
      const fire = () => {
        const now = ringCtx.currentTime;
        const osc = ringCtx.createOscillator();
        const gain = ringCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.35, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
        osc.connect(gain);
        gain.connect(ringCtx.destination);
        osc.start(now);
        osc.stop(now + durationMs / 1000 + 0.02);
      };
      if (ringCtx.state === "suspended") {
        ringCtx.resume().then(fire).catch(() => null);
      } else {
        fire();
      }
    }
    navigator.vibrate?.([150]);
  } catch { /* ignore */ }
}

export function startRingtone() {
  stopRingtone();
  ensureAlertAudio();

  const playPulse = () => {
    try {
      if (ringAudio) {
        ringAudio.currentTime = 0;
        ringAudio.volume = 1;
        ringAudio.play().catch(() => null);
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !activeCallStream) {
        if (!ringCtx) ringCtx = new AudioCtx();
        const fire = () => {
          const now = ringCtx.currentTime;
          [0, 0.38].forEach((offset) => {
            const osc1 = ringCtx.createOscillator();
            const osc2 = ringCtx.createOscillator();
            const gain = ringCtx.createGain();
            osc1.type = "sine";
            osc2.type = "sine";
            osc1.frequency.setValueAtTime(440, now + offset);
            osc2.frequency.setValueAtTime(554, now + offset);
            gain.gain.setValueAtTime(0.001, now + offset);
            gain.gain.exponentialRampToValueAtTime(0.32, now + offset + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.32);
            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ringCtx.destination);
            osc1.start(now + offset);
            osc2.start(now + offset);
            osc1.stop(now + offset + 0.34);
            osc2.stop(now + offset + 0.34);
          });
        };
        if (ringCtx.state === "suspended") {
          ringCtx.resume().then(fire).catch(() => null);
        } else {
          fire();
        }
      }
      navigator.vibrate?.([250, 120, 250]);
    } catch { /* ignore autoplay restrictions */ }
  };

  playPulse();
  ringTimer = setInterval(playPulse, 2200);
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
