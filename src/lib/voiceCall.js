import { api } from "@/lib/api";

let sharedAudio = null;
let ringTimer = null;
let ringCtx = null;

export function unlockVoiceAudio() {
  if (!sharedAudio) {
    sharedAudio = new Audio();
  }
  sharedAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
  sharedAudio.play().then(() => sharedAudio?.pause()).catch(() => null);
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !ringCtx) ringCtx = new AudioCtx();
    if (ringCtx?.state === "suspended") ringCtx.resume().catch(() => null);
  } catch { /* ignore */ }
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
}

export function startRingtone() {
  stopRingtone();
  const playPulse = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!ringCtx) ringCtx = new AudioCtx();
      if (ringCtx.state === "suspended") ringCtx.resume().catch(() => null);

      const now = ringCtx.currentTime;
      [0, 0.35].forEach((offset) => {
        const osc1 = ringCtx.createOscillator();
        const osc2 = ringCtx.createOscillator();
        const gain = ringCtx.createGain();
        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(440, now + offset);
        osc2.frequency.setValueAtTime(480, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + offset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.28);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ringCtx.destination);
        osc1.start(now + offset);
        osc2.start(now + offset);
        osc1.stop(now + offset + 0.3);
        osc2.stop(now + offset + 0.3);
      });
      navigator.vibrate?.([200, 100, 200]);
    } catch { /* ignore autoplay restrictions */ }
  };

  playPulse();
  ringTimer = setInterval(playPulse, 2400);
}

export async function playOpenAiVoice(text, { onStart, onEnd } = {}) {
  const clean = String(text || "").trim();
  if (!clean) {
    onEnd?.();
    return;
  }
  stopAiVoice();
  onStart?.();
  try {
    const blob = await api.aiTts(clean, "shimmer");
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
      const voices = window.speechSynthesis.getVoices?.() || [];
      const fem = voices.find((v) => /female|samantha|victoria|karen|zira|aria|google.*english/i.test(v.name));
      if (fem) u.voice = fem;
      u.pitch = 1.1;
      u.rate = 1.02;
      u.onend = () => onEnd?.();
      u.onerror = () => onEnd?.();
      window.speechSynthesis.speak(u);
    } else {
      onEnd?.();
    }
  }
}
