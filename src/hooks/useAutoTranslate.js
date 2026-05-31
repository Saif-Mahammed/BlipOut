import { useState, useEffect, useCallback } from "react";
import { tx as _tx, subscribe } from "@/lib/autoTranslate";

const LANG_KEY = "blipout_language";

function getStoredLang() {
  try {
    return localStorage.getItem(LANG_KEY) || "en";
  } catch {
    return "en";
  }
}

export function useAutoTranslate() {
  const [lang, setLang] = useState(getStoredLang);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Listen for same-tab changes via custom event
    const onLangChange = (e) => setLang(e.detail || getStoredLang());
    window.addEventListener("blipout:lang", onLangChange);

    // Listen for cross-tab changes via storage event
    const onStorage = (e) => {
      if (e.key === LANG_KEY) setLang(e.newValue || "en");
    };
    window.addEventListener("storage", onStorage);

    // Re-check on focus (in case tab was changed externally)
    const onFocus = () => setLang(getStoredLang());
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("blipout:lang", onLangChange);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    const unsub = subscribe(() => setTick((n) => n + 1));
    return unsub;
  }, []);

  const tx = useCallback((text) => _tx(text, lang), [lang, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  return { tx, lang };
}
