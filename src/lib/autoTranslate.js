const cache = {}; // { [lang]: { [text]: translation } }
const pending = {}; // { [lang]: Set<string> }
const listeners = new Set();
let flushTimer = null;
let flushing = false;

const PASSTHROUGH = new Set(["en"]);
const FRONTEND_BATCH = 30; // small batches → parallel Gemini calls → fast

function apiBase() {
  return (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) || "";
}

function loadPersisted(lang) {
  if (cache[lang]) return;
  try {
    const raw = localStorage.getItem(`i18n_v1_${lang}`);
    cache[lang] = raw ? JSON.parse(raw) : {};
  } catch {
    cache[lang] = {};
  }
}

function persist(lang) {
  try {
    localStorage.setItem(`i18n_v1_${lang}`, JSON.stringify(cache[lang]));
  } catch { /* storage unavailable */ }
}

function getAuthToken() {
  try {
    return localStorage.getItem("blipout_auth_token") || "";
  } catch {
    return "";
  }
}

async function fetchBatch(texts, lang) {
  const token = getAuthToken();
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const r = await fetch(`${apiBase()}/api/v1/i18n/translate-batch`, {
      method: "POST",
      headers,
      body: JSON.stringify({ texts, lang }),
    });
    if (!r.ok) return;
    const data = await r.json();
    if (data?.success && data.data) {
      Object.assign(cache[lang], data.data);
    }
  } catch { /* fetch/parse error — use cached value */ }
}

async function flush(lang) {
  if (flushing) return;
  if (!pending[lang] || pending[lang].size === 0) return;

  const texts = [...pending[lang]].filter((t) => !cache[lang]?.[t]);
  pending[lang].clear();
  if (texts.length === 0) return;

  flushing = true;
  try {
    // Split into parallel batches of FRONTEND_BATCH for speed
    const batches = [];
    for (let i = 0; i < texts.length; i += FRONTEND_BATCH) {
      batches.push(texts.slice(i, i + FRONTEND_BATCH));
    }
    await Promise.all(batches.map((b) => fetchBatch(b, lang)));
    persist(lang);
    listeners.forEach((fn) => fn());
  } finally {
    flushing = false;
  }
}

function scheduleFlush(lang) {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => flush(lang), 30);
}

export function tx(text, lang) {
  if (!text || typeof text !== "string" || PASSTHROUGH.has(lang)) return text;
  loadPersisted(lang);
  if (cache[lang]?.[text] !== undefined) return cache[lang][text];
  if (!pending[lang]) pending[lang] = new Set();
  pending[lang].add(text);
  scheduleFlush(lang);
  return text;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function clearLangCache(lang) {
  delete cache[lang];
  try { localStorage.removeItem(`i18n_v1_${lang}`); } catch { /* storage unavailable */ }
}
