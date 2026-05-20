import { useState } from "react";
import { Bell, ChevronDown, Globe, UserCircle } from "lucide-react";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { useAppShellHeaderVisibility } from "@/hooks/useAppShellHeaderVisibility";
import { useTranslation } from "react-i18next";

// ─── Language Switcher ─────────────────────────────────────────────────────────
function getStoredUILang() {
  try { return localStorage.getItem("blipout_language") || "en"; } catch { return "en"; }
}

function LanguageSwitcher({ compact = false }) {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  // Read from blipout_language directly so indicator stays correct after page reload
  const [current, setCurrent] = useState(getStoredUILang);

  const options = [
    { code: "en", label: t("english"), native: "English" },
    { code: "te", label: t("telugu"), native: "తెలుగు" },
  ];

  const handleSelect = (code) => {
    if (code === current) { setOpen(false); return; }
    i18n.changeLanguage(code);
    localStorage.setItem("blipout_language", code);
    try {
      const raw = localStorage.getItem("blipout_user_preferences");
      if (raw) {
        const prefs = JSON.parse(raw);
        prefs.languageCode = code;
        localStorage.setItem("blipout_user_preferences", JSON.stringify(prefs));
      }
    } catch (e) { void e; }
    setCurrent(code);
    setOpen(false);
    setSwitching(true);
    // Reload so the page renders fresh with the new language in localStorage cache
    window.setTimeout(() => window.location.reload(), 80);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => !switching && setOpen((v) => !v)}
        disabled={switching}
        className="flex items-center gap-1.5 rounded-full border border-[#131b2e]/10 bg-white px-2.5 py-1.5 text-xs font-bold text-[#464555] transition hover:border-[#4f46e5]/30 hover:text-[#4f46e5] disabled:opacity-60"
        aria-label={t("language")}
      >
        <Globe size={13} className={switching ? "animate-spin" : ""} />
        {compact ? null : <span>{switching ? "…" : current === "te" ? "తె" : "EN"}</span>}
        {!switching && <ChevronDown size={11} className={`transition-transform ${open ? "rotate-180" : ""}`} />}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[120px] overflow-hidden rounded-xl border border-[#131b2e]/8 bg-white py-1 shadow-[0_12px_32px_rgba(30,22,51,0.12)]">
            {options.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleSelect(opt.code)}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold transition hover:bg-[#f8f6f0] ${
                  current === opt.code ? "text-[#4f46e5]" : "text-[#131b2e]"
                }`}
              >
                {opt.native}
                {current === opt.code && <span className="ml-auto text-[10px] font-black text-[#4f46e5]">✓</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export { LanguageSwitcher };

export function AppShellTopBar({ rightContent = null }) {
  const isHeaderVisible = useAppShellHeaderVisibility();
  const { t } = useTranslation();

  return (
    <div
      className={`sticky top-0 z-40 border-b border-[#131b2e]/8 bg-white/95 px-4 py-3 shadow-sm backdrop-blur transition-transform duration-200 sm:hidden ${
        isHeaderVisible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <BlipOutWordmark className="h-9" />
        <div className="flex items-center gap-2">
          {rightContent || (
            <>
              <LanguageSwitcher compact />
              <button
                type="button"
                className="flex size-10 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white text-[#131b2e]"
                aria-label={t("notifications")}
              >
                <Bell size={17} />
              </button>
              <button
                type="button"
                className="flex size-10 items-center justify-center rounded-full bg-[#eeeaff] text-[#4f46e5]"
                aria-label={t("account")}
              >
                <UserCircle size={19} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function MobileBottomNav({ items, activeId, onSelect, label }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={label || t("dashboard")}
      className="safe-area-inset-bottom fixed inset-x-0 bottom-0 z-50 border-t border-[#131b2e]/8 bg-white/96 px-3 pb-2 pt-2 shadow-[0_-16px_40px_rgba(30,22,51,0.10)] backdrop-blur sm:hidden"
    >
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`relative flex min-h-[56px] flex-col items-center justify-center rounded-2xl text-[10px] font-bold transition-colors ${
              activeId === item.id ? "text-[#131b2e]" : "text-[#777587]"
            }`}
            aria-current={activeId === item.id ? "page" : undefined}
          >
            <span className="relative z-10">{item.icon}</span>
            <span className="relative z-10 mt-1">{item.label}</span>
            {activeId === item.id ? (
              <span className="absolute bottom-1 h-1 w-7 rounded-full bg-[#4f46e5]" />
            ) : null}
          </button>
        ))}
      </div>
    </nav>
  );
}
