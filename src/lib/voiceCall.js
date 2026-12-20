import { api } from "@/lib/api";

let sharedAudio = null;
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
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !ringCtx) ringCtx = new AudioCtx();
    if (ringCtx?.state === "suspended") ringCtx.resume().catch(() => null);
  } catch { /* ignore */ }
}

if (typeof window !== "undefined") {
  const unlockOnce = () => unlockVoiceAudio();
  window.addEventListener("pointerdown", unlockOnce, { once: true, passive: true });
  window.addEventListener("keydown", unlockOnce, { once: true, passive: true });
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
    if (AudioCtx) {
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
      if (AudioCtx) {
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
      u.lang = lang === "te" ? "te-IN" : lang === "hi" ? "hi-IN" : lang === "ur" ? "ur-IN" : "en-IN";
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
