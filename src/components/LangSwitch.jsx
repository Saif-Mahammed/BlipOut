import { useEffect, useState } from "react";
import { Languages, Sparkles } from "lucide-react";
import { useRegion } from "@/lib/region";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const LANGS = [["en", "English"], ["te", "తెలుగు"], ["hi", "हिन्दी"], ["ta", "தமிழ்"], ["kn", "ಕನ್ನಡ"], ["ml", "മലയാളം"], ["mr", "मराठी"], ["bn", "বাংলা"], ["ur", "اردو"]];
const current = () => (document.cookie.match(/googtrans=\/en\/([\w-]+)/)?.[1]) || "en";

const setLang = (code) => {
  const host = window.location.hostname;
  const v = code === "en" ? "" : `/en/${code}`;
  const exp = code === "en" ? "; expires=Thu, 01 Jan 1970 00:00:00 GMT" : "";
  document.cookie = `googtrans=${v}; path=/${exp}`;
  document.cookie = `googtrans=${v}; path=/; domain=.${host}${exp}`;
  const root = host.split(".").slice(-2).join(".");
  if (root !== host) document.cookie = `googtrans=${v}; path=/; domain=.${root}${exp}`;
  localStorage.setItem("blipout_lang", code);
  window.location.reload();
};

export const useTranslateWidget = () => {
  useEffect(() => {
    const lang = current();
    document.documentElement.lang = lang;
    if (lang === "en" || window.__gtLoaded) return;
    window.__gtLoaded = true;
    window.googleTranslateElementInit = () => new window.google.translate.TranslateElement({ pageLanguage: "en", includedLanguages: LANGS.map((l) => l[0]).join(","), autoDisplay: false }, "gt-el");
    const s = document.createElement("script");
    s.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    s.async = true;
    document.body.appendChild(s);
  }, []);
};

export default function LangSwitch({ dark = false }) {
  const [lang] = useState(current);
  const suggested = useRegion().lang;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-testid="lang-switch" aria-label="Change language"
        className={`notranslate inline-flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors ${dark ? "text-[#F7F8F7] hover:bg-[#F7F8F7]/10" : "text-[#22252A] hover:bg-[#DDE3E1]"}`}>
        <Languages className="h-4 w-4" /><span className="hidden uppercase sm:inline">{lang}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="notranslate w-44 rounded-xl border-[#CFD6D4] bg-[#E8ECEB]">
        {LANGS.map(([c, l]) => (
          <DropdownMenuItem key={c} data-testid={`lang-${c}`} onClick={() => setLang(c)} className={`flex min-h-10 items-center justify-between ${lang === c ? "font-semibold" : ""}`}>{l}{c === suggested && c !== lang && <Sparkles className="h-3.5 w-3.5 text-[#C2620C]" aria-label="Suggested for your area" />}{lang === c && <span className="h-1.5 w-1.5 rounded-full bg-[#22252A]" />}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
