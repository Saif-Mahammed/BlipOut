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
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: { facingMode: { ideal: facingMode }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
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
  [sharedAudio, ringAudio, beepAudio, ringbackAudio].forEach((el) => {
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
const RINGTONE_STORAGE_KEY = "blipout_ringtone";

export const RINGTONE_OPTIONS = [
  { id: "velvet_piano", label: "Velvet Piano" },
  { id: "acoustic_love", label: "Acoustic Love" },
  { id: "midnight_blue", label: "Midnight Blue" },
  { id: "lofi_dream", label: "Lo-Fi Dream" },
  { id: "golden_hour", label: "Golden Hour" },
  { id: "sunrise_chime", label: "Sunrise Chime" },
  { id: "music_box", label: "Music Box" },
  { id: "ocean_harp", label: "Ocean Harp" },
  { id: "retro_ring", label: "Classic Desk Bell" },
  { id: "urban_pulse", label: "City Beat" },
  { id: "flute_morning", label: "Soft Flute" },
  { id: "marimba", label: "Warm Marimba" },
  { id: "chime", label: "Crystal Chime" },
  { id: "classic", label: "Soft Classic" },
  { id: "breeze", label: "Evening Breeze" },
];

const CUSTOM_RINGTONE_NAME_KEY = "blipout_custom_ringtone_name";
const CUSTOM_RINGTONE_DB = "blipout_ringtone_db";
const CUSTOM_RINGTONE_STORE = "files";
let customRingtoneUrl = null;

function openRingtoneDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("IndexedDB unavailable")); return; }
    const req = indexedDB.open(CUSTOM_RINGTONE_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(CUSTOM_RINGTONE_STORE)) {
        req.result.createObjectStore(CUSTOM_RINGTONE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function getCustomRingtoneName() {
  try { return localStorage.getItem(CUSTOM_RINGTONE_NAME_KEY) || ""; } catch { return ""; }
}

export async function loadCustomRingtoneUrl() {
  if (customRingtoneUrl) return customRingtoneUrl;
  try {
    const db = await openRingtoneDb();
    const blob = await new Promise((resolve, reject) => {
      const tx = db.transaction(CUSTOM_RINGTONE_STORE, "readonly");
      const req = tx.objectStore(CUSTOM_RINGTONE_STORE).get("ringtone");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (blob instanceof Blob) {
      customRingtoneUrl = URL.createObjectURL(blob);
      return customRingtoneUrl;
    }
  } catch { /* ignore */ }
  return null;
}

export async function saveCustomRingtone(file) {
  if (!file || !(file instanceof Blob)) throw new Error("Choose an audio file.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Song file must be under 10 MB.");
  const db = await openRingtoneDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_RINGTONE_STORE, "readwrite");
    const req = tx.objectStore(CUSTOM_RINGTONE_STORE).put(file, "ringtone");
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  if (customRingtoneUrl) { try { URL.revokeObjectURL(customRingtoneUrl); } catch { /* ignore */ } }
  customRingtoneUrl = URL.createObjectURL(file);
  const name = String(file.name || "Custom Song").slice(0, 48);
  try {
    localStorage.setItem(CUSTOM_RINGTONE_NAME_KEY, name);
    localStorage.setItem(RINGTONE_STORAGE_KEY, "custom");
  } catch { /* ignore */ }
  if (ringAudio) ringAudio.src = customRingtoneUrl;
  return name;
}

export async function clearCustomRingtone() {
  try {
    const db = await openRingtoneDb();
    await new Promise((resolve) => {
      const tx = db.transaction(CUSTOM_RINGTONE_STORE, "readwrite");
      tx.objectStore(CUSTOM_RINGTONE_STORE).delete("ringtone");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { /* ignore */ }
  if (customRingtoneUrl) { try { URL.revokeObjectURL(customRingtoneUrl); } catch { /* ignore */ } }
  customRingtoneUrl = null;
  try {
    localStorage.removeItem(CUSTOM_RINGTONE_NAME_KEY);
    if (localStorage.getItem(RINGTONE_STORAGE_KEY) === "custom") {
      localStorage.setItem(RINGTONE_STORAGE_KEY, "midnight_blue");
    }
  } catch { /* ignore */ }
}

const RINGTONE_NOTES = {
  velvet_piano: {
    duration: 9.2, volume: 0.36, intervalMs: 9600,
    notes: [
      {freq:261.63,start:0,len:2.4,gain:0.28,decay:1.5},{freq:329.63,start:0.08,len:2.2,gain:0.24,decay:1.7},
      {freq:392,start:0.18,len:2.1,gain:0.30,decay:1.8},{freq:523.25,start:0.5,len:1.7,gain:0.58,decay:1.6},
      {freq:493.88,start:1.15,len:1.6,gain:0.48,decay:1.8},{freq:440,start:1.8,len:1.5,gain:0.50,decay:1.6},
      {freq:220,start:2.4,len:2.6,gain:0.30,decay:1.4},{freq:329.63,start:2.5,len:2.1,gain:0.24,decay:1.6},
      {freq:523.25,start:2.8,len:1.8,gain:0.53,decay:1.5},{freq:659.25,start:3.45,len:1.5,gain:0.45,decay:1.8},
      {freq:587.33,start:4.1,len:1.6,gain:0.48,decay:1.6},{freq:174.61,start:4.7,len:2.5,gain:0.3,decay:1.4},
      {freq:261.63,start:4.8,len:2.3,gain:0.23,decay:1.6},{freq:440,start:5.1,len:1.8,gain:0.50,decay:1.5},
      {freq:392,start:5.8,len:1.6,gain:0.48,decay:1.7},{freq:196,start:6.6,len:2.4,gain:0.27,decay:1.5},
      {freq:293.66,start:6.7,len:2.1,gain:0.23,decay:1.7},{freq:493.88,start:7,len:1.8,gain:0.44,decay:1.5},
      {freq:523.25,start:7.7,len:1.4,gain:0.40,decay:1.8},
    ],
  },
  acoustic_love: {
    duration: 8.8, volume: 0.36, intervalMs: 9200,
    notes: [
      {freq:196,start:0,len:2.2,gain:0.35,decay:2.1},{freq:293.66,start:0.12,len:2,gain:0.3,decay:2.3},
      {freq:392,start:0.3,len:1.8,gain:0.50,decay:2},{freq:493.88,start:0.9,len:1.6,gain:0.42,decay:2.2},
      {freq:440,start:1.5,len:1.6,gain:0.45,decay:2},{freq:164.81,start:2.1,len:2.2,gain:0.32,decay:2.1},
      {freq:246.94,start:2.24,len:2,gain:0.25,decay:2.2},{freq:329.63,start:2.45,len:1.8,gain:0.48,decay:2},
      {freq:392,start:3.05,len:1.7,gain:0.44,decay:2.1},{freq:493.88,start:3.65,len:1.6,gain:0.40,decay:2.2},
      {freq:174.61,start:4.25,len:2.2,gain:0.3,decay:2.1},{freq:261.63,start:4.4,len:2,gain:0.25,decay:2.3},
      {freq:440,start:4.65,len:1.8,gain:0.46,decay:2},{freq:392,start:5.25,len:1.6,gain:0.42,decay:2.1},
      {freq:293.66,start:5.85,len:1.6,gain:0.40,decay:2.2},{freq:196,start:6.45,len:2.2,gain:0.3,decay:2.1},
      {freq:293.66,start:6.6,len:2,gain:0.25,decay:2.2},{freq:392,start:6.9,len:1.8,gain:0.46,decay:2},
    ],
  },
  midnight_blue: {
    duration: 3.4,
    volume: 0.62,
    intervalMs: 3600,
    notes: [
      // Dreamy slow electric-piano progression (original melody inspired by chill indie-pop vibes)
      { freq: 329.63, start: 0.00, len: 1.45, decay: 1.8, gain: 0.62 }, // E4
      { freq: 493.88, start: 0.08, len: 1.40, decay: 1.9, gain: 0.52 }, // B4
      { freq: 659.25, start: 0.22, len: 1.25, decay: 2.0, gain: 0.78 }, // E5
      { freq: 739.99, start: 0.46, len: 1.15, decay: 2.1, gain: 0.80 }, // F#5
      { freq: 830.61, start: 0.70, len: 1.35, decay: 1.9, gain: 0.86 }, // G#5
      { freq: 739.99, start: 1.05, len: 1.05, decay: 2.2, gain: 0.72 }, // F#5
      { freq: 277.18, start: 1.45, len: 1.65, decay: 1.6, gain: 0.58 }, // C#4
      { freq: 415.30, start: 1.54, len: 1.55, decay: 1.7, gain: 0.50 }, // G#4
      { freq: 659.25, start: 1.66, len: 1.35, decay: 1.9, gain: 0.82 }, // E5
      { freq: 587.33, start: 2.02, len: 1.10, decay: 2.1, gain: 0.70 }, // D5
      { freq: 493.88, start: 2.34, len: 1.05, decay: 2.3, gain: 0.76 }, // B4
      { freq: 659.25, start: 2.68, len: 0.72, decay: 2.6, gain: 0.68 }, // E5 resolve
    ],
  },
  lofi_dream: {
    duration: 3.1,
    volume: 0.60,
    intervalMs: 3400,
    notes: [
      { freq: 261.63, start: 0.00, len: 1.40, decay: 1.9, gain: 0.58 }, // C4
      { freq: 392.00, start: 0.06, len: 1.35, decay: 2.0, gain: 0.52 }, // G4
      { freq: 493.88, start: 0.14, len: 1.30, decay: 2.0, gain: 0.55 }, // B4
      { freq: 659.25, start: 0.34, len: 1.15, decay: 2.2, gain: 0.78 }, // E5
      { freq: 587.33, start: 0.72, len: 0.95, decay: 2.3, gain: 0.74 }, // D5
      { freq: 493.88, start: 1.08, len: 0.95, decay: 2.4, gain: 0.70 }, // B4
      { freq: 220.00, start: 1.45, len: 1.55, decay: 1.8, gain: 0.58 }, // A3
      { freq: 329.63, start: 1.52, len: 1.45, decay: 1.9, gain: 0.52 }, // E4
      { freq: 440.00, start: 1.66, len: 1.35, decay: 2.0, gain: 0.72 }, // A4
      { freq: 523.25, start: 1.96, len: 1.10, decay: 2.2, gain: 0.80 }, // C5
      { freq: 493.88, start: 2.34, len: 0.76, decay: 2.5, gain: 0.68 }, // B4
    ],
  },
  golden_hour: {
    duration: 2.9,
    volume: 0.62,
    intervalMs: 3200,
    notes: [
      { freq: 349.23, start: 0.00, len: 1.10, decay: 2.3, gain: 0.58 }, // F4
      { freq: 523.25, start: 0.14, len: 1.00, decay: 2.4, gain: 0.76 }, // C5
      { freq: 659.25, start: 0.28, len: 0.95, decay: 2.5, gain: 0.82 }, // E5
      { freq: 783.99, start: 0.44, len: 1.05, decay: 2.4, gain: 0.86 }, // G5
      { freq: 659.25, start: 0.80, len: 0.85, decay: 2.6, gain: 0.72 }, // E5
      { freq: 880.00, start: 1.06, len: 1.05, decay: 2.2, gain: 0.88 }, // A5
      { freq: 783.99, start: 1.46, len: 0.95, decay: 2.4, gain: 0.78 }, // G5
      { freq: 659.25, start: 1.78, len: 0.90, decay: 2.6, gain: 0.72 }, // E5
      { freq: 523.25, start: 2.08, len: 0.82, decay: 2.8, gain: 0.68 }, // C5
    ],
  },
  marimba: {
    duration: 2.35,
    volume: 0.58,
    intervalMs: 2800,
    notes: [
      { freq: 523.25, start: 0.00, len: 0.90, decay: 3.4, gain: 0.85 }, // C5
      { freq: 659.25, start: 0.14, len: 0.90, decay: 3.4, gain: 0.86 }, // E5
      { freq: 783.99, start: 0.28, len: 1.00, decay: 3.1, gain: 0.92 }, // G5
      { freq: 987.77, start: 0.42, len: 1.10, decay: 2.8, gain: 0.86 }, // B5
      { freq: 1046.50, start: 0.56, len: 1.15, decay: 2.6, gain: 0.80 }, // C6
      { freq: 783.99, start: 0.96, len: 0.85, decay: 3.8, gain: 0.58 }, // G5 echo
      { freq: 987.77, start: 1.10, len: 0.90, decay: 3.4, gain: 0.62 }, // B5 echo
      { freq: 1046.50, start: 1.24, len: 1.05, decay: 2.9, gain: 0.72 }, // C6 resolve
    ],
  },
  chime: {
    duration: 2.3,
    volume: 0.54,
    intervalMs: 2900,
    notes: [
      { freq: 1046.50, start: 0.00, len: 0.95, decay: 3.0, gain: 0.84 },
      { freq: 1318.51, start: 0.12, len: 0.95, decay: 2.9, gain: 0.68 },
      { freq: 783.99, start: 0.28, len: 0.90, decay: 3.3, gain: 0.78 },
      { freq: 880.00, start: 0.46, len: 0.95, decay: 3.1, gain: 0.86 },
      { freq: 1174.66, start: 0.66, len: 1.20, decay: 2.6, gain: 0.88 },
      { freq: 1046.50, start: 1.12, len: 1.10, decay: 2.8, gain: 0.76 },
    ],
  },
  classic: {
    duration: 2.1,
    volume: 0.48,
    intervalMs: 2900,
    notes: [
      { freq: 440.00, start: 0.00, len: 0.42, decay: 1.6, gain: 0.74 },
      { freq: 554.37, start: 0.00, len: 0.42, decay: 1.6, gain: 0.58 },
      { freq: 659.25, start: 0.00, len: 0.42, decay: 2.2, gain: 0.36 },
      { freq: 440.00, start: 0.52, len: 0.46, decay: 1.5, gain: 0.76 },
      { freq: 554.37, start: 0.52, len: 0.46, decay: 1.5, gain: 0.60 },
      { freq: 659.25, start: 0.52, len: 0.46, decay: 2.2, gain: 0.38 },
      { freq: 880.00, start: 1.08, len: 0.85, decay: 3.0, gain: 0.42 },
    ],
  },
  breeze: {
    duration: 2.4,
    volume: 0.56,
    intervalMs: 3000,
    notes: [
      { freq: 392.00, start: 0.00, len: 1.05, decay: 3.0, gain: 0.82 },
      { freq: 493.88, start: 0.18, len: 1.05, decay: 3.0, gain: 0.84 },
      { freq: 587.33, start: 0.36, len: 1.08, decay: 2.9, gain: 0.88 },
      { freq: 783.99, start: 0.54, len: 1.25, decay: 2.6, gain: 0.90 },
      { freq: 659.25, start: 0.96, len: 1.05, decay: 3.0, gain: 0.72 },
      { freq: 587.33, start: 1.22, len: 1.00, decay: 3.2, gain: 0.68 },
      { freq: 783.99, start: 1.48, len: 0.88, decay: 3.4, gain: 0.58 },
    ],
  },
  sunrise_chime: {
    duration: 3.0,
    volume: 0.48,
    intervalMs: 3600,
    notes: [
      { freq: 523.25, start: 0.00, len: 1.2, decay: 2.6, gain: 0.78 },
      { freq: 659.25, start: 0.16, len: 1.2, decay: 2.6, gain: 0.72 },
      { freq: 783.99, start: 0.32, len: 1.2, decay: 2.5, gain: 0.75 },
      { freq: 987.77, start: 0.48, len: 1.35, decay: 2.4, gain: 0.82 },
      { freq: 1046.50, start: 0.84, len: 1.4, decay: 2.2, gain: 0.86 },
      { freq: 987.77, start: 1.28, len: 1.0, decay: 2.8, gain: 0.65 },
      { freq: 783.99, start: 1.62, len: 1.1, decay: 2.6, gain: 0.70 },
    ],
  },
  music_box: {
    duration: 3.2,
    volume: 0.44,
    intervalMs: 3800,
    notes: [
      { freq: 1046.50, start: 0.00, len: 0.75, decay: 3.6, gain: 0.78 },
      { freq: 1174.66, start: 0.22, len: 0.75, decay: 3.6, gain: 0.70 },
      { freq: 1318.51, start: 0.44, len: 0.85, decay: 3.4, gain: 0.82 },
      { freq: 1567.98, start: 0.70, len: 1.05, decay: 3.0, gain: 0.80 },
      { freq: 1318.51, start: 1.12, len: 0.80, decay: 3.4, gain: 0.72 },
      { freq: 1174.66, start: 1.42, len: 0.85, decay: 3.2, gain: 0.68 },
      { freq: 1046.50, start: 1.76, len: 1.20, decay: 2.8, gain: 0.76 },
    ],
  },
  ocean_harp: {
    duration: 3.8,
    volume: 0.46,
    intervalMs: 4300,
    notes: [
      { freq: 261.63, start: 0.00, len: 1.8, decay: 2.2, gain: 0.56 },
      { freq: 329.63, start: 0.18, len: 1.7, decay: 2.3, gain: 0.58 },
      { freq: 392.00, start: 0.36, len: 1.6, decay: 2.4, gain: 0.64 },
      { freq: 523.25, start: 0.54, len: 1.7, decay: 2.2, gain: 0.72 },
      { freq: 659.25, start: 0.74, len: 1.6, decay: 2.3, gain: 0.74 },
      { freq: 587.33, start: 1.35, len: 1.5, decay: 2.5, gain: 0.66 },
      { freq: 493.88, start: 1.82, len: 1.4, decay: 2.5, gain: 0.62 },
      { freq: 392.00, start: 2.30, len: 1.4, decay: 2.4, gain: 0.60 },
    ],
  },
  retro_ring: {
    duration: 2.2,
    volume: 0.50,
    intervalMs: 3200,
    notes: [
      { freq: 440, start: 0.00, len: 0.08, decay: 1.4, gain: 0.85 },
      { freq: 480, start: 0.00, len: 0.08, decay: 1.4, gain: 0.75 },
      { freq: 440, start: 0.12, len: 0.08, decay: 1.4, gain: 0.85 },
      { freq: 480, start: 0.12, len: 0.08, decay: 1.4, gain: 0.75 },
      { freq: 440, start: 0.24, len: 0.08, decay: 1.4, gain: 0.85 },
      { freq: 480, start: 0.24, len: 0.08, decay: 1.4, gain: 0.75 },
      { freq: 440, start: 0.36, len: 0.08, decay: 1.4, gain: 0.85 },
      { freq: 480, start: 0.36, len: 0.08, decay: 1.4, gain: 0.75 },
      { freq: 440, start: 0.90, len: 0.08, decay: 1.4, gain: 0.85 },
      { freq: 480, start: 0.90, len: 0.08, decay: 1.4, gain: 0.75 },
      { freq: 440, start: 1.02, len: 0.08, decay: 1.4, gain: 0.85 },
      { freq: 480, start: 1.02, len: 0.08, decay: 1.4, gain: 0.75 },
      { freq: 440, start: 1.14, len: 0.08, decay: 1.4, gain: 0.85 },
      { freq: 480, start: 1.14, len: 0.08, decay: 1.4, gain: 0.75 },
    ],
  },
  urban_pulse: {
    duration: 2.6,
    volume: 0.50,
    intervalMs: 3000,
    notes: [
      { freq: 392.00, start: 0.00, len: 0.28, decay: 4.5, gain: 0.86 },
      { freq: 523.25, start: 0.18, len: 0.28, decay: 4.5, gain: 0.80 },
      { freq: 659.25, start: 0.36, len: 0.36, decay: 4.0, gain: 0.88 },
      { freq: 783.99, start: 0.60, len: 0.44, decay: 3.6, gain: 0.90 },
      { freq: 659.25, start: 1.00, len: 0.28, decay: 4.2, gain: 0.76 },
      { freq: 783.99, start: 1.22, len: 0.36, decay: 4.0, gain: 0.84 },
      { freq: 1046.50, start: 1.48, len: 0.72, decay: 3.2, gain: 0.86 },
    ],
  },
  flute_morning: {
    duration: 3.4,
    volume: 0.45,
    intervalMs: 4000,
    notes: [
      { freq: 587.33, start: 0.00, len: 0.85, decay: 2.1, gain: 0.78 },
      { freq: 659.25, start: 0.45, len: 0.70, decay: 2.2, gain: 0.76 },
      { freq: 783.99, start: 0.88, len: 1.05, decay: 2.0, gain: 0.84 },
      { freq: 659.25, start: 1.50, len: 0.65, decay: 2.3, gain: 0.72 },
      { freq: 587.33, start: 1.92, len: 0.75, decay: 2.2, gain: 0.70 },
      { freq: 493.88, start: 2.40, len: 0.90, decay: 2.2, gain: 0.74 },
    ],
  },
};

export function getSelectedRingtone() {
  try {
    const saved = localStorage.getItem(RINGTONE_STORAGE_KEY);
    if (saved === "custom" && getCustomRingtoneName()) return "custom";
    if (saved && RINGTONE_NOTES[saved]) return saved;
  } catch { /* ignore */ }
  return "midnight_blue";
}

export function setSelectedRingtone(id) {
  const safe = id === "custom" ? "custom" : (RINGTONE_NOTES[id] ? id : "midnight_blue");
  try { localStorage.setItem(RINGTONE_STORAGE_KEY, safe); } catch { /* ignore */ }
  if (safe === "custom" && customRingtoneUrl) {
    ringUrl = customRingtoneUrl;
    if (ringAudio) ringAudio.src = customRingtoneUrl;
  } else if (ringUrl && ringUrlMap[safe] !== ringUrl) {
    ringUrl = ringUrlMap[safe] || null;
    if (ringAudio && ringUrl) {
      ringAudio.src = ringUrl;
    }
  }
  return safe;
}

const ringUrlMap = {};
let ringAudio = null;
let ringUrl = null;
let beepAudio = null;
let beepUrl = null;
let ringbackAudio = null;
let ringbackUrl = null;
let ringTimer = null;
let ringbackTimer = null;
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
      // Rich 4-voice acoustic chime with warm fifth/octave shimmer and soft echo tap
      const attack = Math.min(1, dt / 0.010);
      const decay = Math.exp(-dt * (note.decay || 4.2));
      const tailFade = Math.min(1, (note.len - dt) / 0.06);
      const env = attack * decay * tailFade;
      const fundamental = Math.sin(2 * Math.PI * note.freq * dt);
      const octave = 0.28 * Math.sin(2 * Math.PI * note.freq * 2 * dt) * Math.exp(-dt * 6.5);
      const warmth = 0.12 * Math.sin(2 * Math.PI * note.freq * 3 * dt) * Math.exp(-dt * 10.5);
      const air = 0.06 * Math.sin(2 * Math.PI * note.freq * 1.5 * dt) * Math.exp(-dt * 9.0);
      let voice = (fundamental + octave + warmth + air) * env * (note.gain || 1);
      // Soft early-reflection room echo (+115ms)
      const ed = dt - 0.115;
      if (ed > 0) {
        const eEnv = Math.min(1, ed / 0.015) * Math.exp(-ed * ((note.decay || 4.2) + 1.2));
        voice += 0.18 * Math.sin(2 * Math.PI * note.freq * ed) * eEnv * (note.gain || 1);
      }
      sum += voice;
    }
    const sample = Math.tanh(sum * volume * 1.05);
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function getRingtoneUrl(id) {
  const safe = RINGTONE_NOTES[id] ? id : "marimba";
  if (!ringUrlMap[safe]) {
    const preset = RINGTONE_NOTES[safe];
    ringUrlMap[safe] = createMelodyWavUrl(preset.notes, preset.duration, preset.volume);
  }
  return ringUrlMap[safe];
}

function createSoftRingbackUrl() {
  const sampleRate = 22050;
  const durationSec = 0.95;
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
    const env = Math.min(1, t / 0.05) * Math.min(1, (durationSec - t) / 0.1);
    const tone = 0.72 * Math.sin(2 * Math.PI * 425 * t) + 0.28 * Math.sin(2 * Math.PI * 400 * t);
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, tone * env * 0.22)) * 32767, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function ensureAlertAudio() {
  if (typeof URL === "undefined" || !URL.createObjectURL) return;
  const chosenId = getSelectedRingtone();
  ringUrl = chosenId === "custom" && customRingtoneUrl ? customRingtoneUrl : getRingtoneUrl(chosenId === "custom" ? "midnight_blue" : chosenId);
  if (chosenId === "custom" && !customRingtoneUrl) {
    void loadCustomRingtoneUrl().then((u) => {
      if (u && getSelectedRingtone() === "custom" && ringAudio) ringAudio.src = u;
    });
  }
  if (!ringAudio && ringUrl) ringAudio = new Audio(ringUrl);
  if (ringAudio && ringUrl && ringAudio.getAttribute("src") !== ringUrl) ringAudio.src = ringUrl;

  if (!beepUrl) {
    // Soft two-note notification chime (G5 -> C6)
    beepUrl = createMelodyWavUrl([
      { freq: 783.99, start: 0.00, len: 0.30, decay: 7.5, gain: 0.80 }, // G5
      { freq: 1046.50, start: 0.10, len: 0.42, decay: 5.5, gain: 0.88 }, // C6
    ], 0.55, 0.48);
  }
  if (!beepAudio && beepUrl) beepAudio = new Audio(beepUrl);
  if (beepAudio && !beepAudio.getAttribute("src") && beepUrl) beepAudio.src = beepUrl;

  if (!ringbackUrl) ringbackUrl = createSoftRingbackUrl();
  if (!ringbackAudio && ringbackUrl) ringbackAudio = new Audio(ringbackUrl);
  if (ringbackAudio && !ringbackAudio.getAttribute("src") && ringbackUrl) ringbackAudio.src = ringbackUrl;
}

export function previewRingtone(id) {
  try {
    const safe = setSelectedRingtone(id);
    ensureAlertAudio();
    if (safe === "custom") {
      void loadCustomRingtoneUrl().then((u) => {
        if (!u || !ringAudio) return;
        ringAudio.pause();
        ringAudio.src = u;
        ringAudio.muted = false;
        ringAudio.currentTime = 0;
        ringAudio.volume = 0.92;
        ringAudio.play().catch(() => null);
      });
      return;
    }
    if (ringAudio) {
      ringAudio.loop = false;
      ringAudio.pause();
      ringAudio.src = getRingtoneUrl(safe);
      ringAudio.muted = false;
      ringAudio.currentTime = 0;
      ringAudio.volume = 0.9;
      ringAudio.play().catch(() => null);
    }
  } catch { /* ignore */ }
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
  primeAudioEl(ringbackAudio);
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

const DTMF_FREQS = {
  1: [697, 1209],
  2: [697, 1336],
  3: [697, 1477],
  4: [770, 1209],
  5: [770, 1336],
  6: [770, 1477],
  7: [852, 1209],
  8: [852, 1336],
  9: [852, 1477],
  0: [941, 1336],
};
const dtmfUrlCache = {};
let dtmfAudio = null;

function createDtmfUrl(digit) {
  const pair = DTMF_FREQS[digit];
  if (!pair || typeof URL === "undefined" || !URL.createObjectURL) return null;
  if (dtmfUrlCache[digit]) return dtmfUrlCache[digit];
  const sampleRate = 16000;
  const durationSec = 0.085;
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
    const env = Math.min(1, t / 0.008) * Math.min(1, (durationSec - t) / 0.015);
    const s = 0.5 * (Math.sin(2 * Math.PI * pair[0] * t) + Math.sin(2 * Math.PI * pair[1] * t)) * env * 0.22;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
  }
  const url = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
  dtmfUrlCache[digit] = url;
  return url;
}

export function playDtmfTone(digit) {
  try {
    const url = createDtmfUrl(String(digit));
    if (!url) return;
    if (!dtmfAudio) dtmfAudio = new Audio();
    dtmfAudio.pause();
    dtmfAudio.src = url;
    dtmfAudio.currentTime = 0;
    dtmfAudio.volume = 0.65;
    dtmfAudio.play().catch(() => null);
  } catch { /* ignore */ }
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

export function stopRingback() {
  if (ringbackTimer) {
    clearInterval(ringbackTimer);
    ringbackTimer = null;
  }
  if (ringbackAudio) {
    try {
      ringbackAudio.pause();
      ringbackAudio.currentTime = 0;
    } catch { /* ignore */ }
  }
}

export function playRingback() {
  stopRingback();
  ensureAlertAudio();
  const pulse = () => {
    try {
      if (ringbackAudio) {
        ringbackAudio.muted = false;
        ringbackAudio.currentTime = 0;
        ringbackAudio.volume = 0.85;
        ringbackAudio.play().catch(() => null);
      }
    } catch { /* ignore */ }
  };
  pulse();
  ringbackTimer = setInterval(pulse, 3000);
}

export function startRingtone({ force = false } = {}) {
  // Idempotent: avoid double-starting/stuttering if already ringing
  if (ringTimer && !force) return;
  stopRingtone();
  stopRingback();
  ensureAlertAudio();
  const isCustom = getSelectedRingtone() === "custom";
  const preset = RINGTONE_NOTES[getSelectedRingtone()] || RINGTONE_NOTES.midnight_blue;
  if (isCustom) {
    ringTimer = setInterval(() => {
      try { navigator.vibrate?.([300, 150, 300]); } catch { /* ignore */ }
    }, 3000);
    void loadCustomRingtoneUrl().then((u) => {
      if (u && ringAudio && ringTimer) {
        ringAudio.src = u;
        ringAudio.loop = true;
        ringAudio.muted = false;
        ringAudio.volume = 0.95;
        ringAudio.play().catch(() => null);
      }
    });
    return;
  }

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
  ringTimer = setInterval(playPulse, preset.intervalMs);
}

export const ARIA_VOICE_OPTIONS = [
  { id: "laura", label: "Aria", hint: "Youthful · Warm" },
];

const DEFAULT_ARIA_VOICE = "laura";
const ARIA_VOICE_KEY = "blipout_aria_voice";
const ARIA_VOICE_EVENT = "blipout:voice-change";

export function getSelectedAriaVoice() {
  return DEFAULT_ARIA_VOICE;
}

export function setSelectedAriaVoice() {
  try {
    localStorage.setItem(ARIA_VOICE_KEY, DEFAULT_ARIA_VOICE);
    window.dispatchEvent(new CustomEvent(ARIA_VOICE_EVENT, { detail: DEFAULT_ARIA_VOICE }));
  } catch { /* ignore */ }
  return DEFAULT_ARIA_VOICE;
}

export function subscribeAriaVoice(cb) {
  if (typeof window === "undefined") return () => {};
  const onEvt = (e) => cb(e?.detail || getSelectedAriaVoice());
  const onStorage = (e) => { if (e.key === ARIA_VOICE_KEY) cb(getSelectedAriaVoice()); };
  window.addEventListener(ARIA_VOICE_EVENT, onEvt);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ARIA_VOICE_EVENT, onEvt);
    window.removeEventListener("storage", onStorage);
  };
}

export async function playOpenAiVoice(text, { lang = "en", voice = null, onStart, onEnd } = {}) {
  const clean = String(text || "").trim();
  if (!clean) {
    onEnd?.();
    return;
  }
  stopAiVoice();
  onStart?.();
  const chosenVoice = voice || getSelectedAriaVoice();
  try {
    const blob = await api.aiTts(clean, chosenVoice, lang);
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
