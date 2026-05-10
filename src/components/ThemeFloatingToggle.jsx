import { useEffect } from "react";
import { useTheme } from "next-themes";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faDesktop, faMoon, faSun } from "@fortawesome/free-solid-svg-icons";

const THEME_OPTIONS = [
  { value: "system", label: "System", icon: faDesktop },
  { value: "light", label: "Light", icon: faSun },
  { value: "dark", label: "Dark", icon: faMoon },
];

export default function ThemeFloatingToggle() {
  const { resolvedTheme, setTheme, theme } = useTheme();
  const activeTheme = theme || "system";
  const activeOption =
    THEME_OPTIONS.find((option) => option.value === activeTheme) || THEME_OPTIONS[0];

  useEffect(() => {
    if (typeof document === "undefined") return;

    const isDark = resolvedTheme === "dark";
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", isDark ? "#14121b" : "#6c5ce7");
  }, [resolvedTheme]);

  return (
    <div
      className="theme-toggle-shell fixed right-3 top-20 z-[120] inline-flex rounded-full border p-1 shadow-[0_16px_40px_rgba(12,9,24,0.16)] backdrop-blur-xl print:hidden sm:right-5"
      role="radiogroup"
      aria-label={`Theme preference. Current theme is ${activeOption.label}.`}
    >
      {THEME_OPTIONS.map((option) => {
        const selected = activeTheme === option.value;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setTheme(option.value)}
            className="theme-toggle-option inline-flex min-h-9 min-w-9 items-center justify-center gap-2 rounded-full px-2.5 text-xs font-extrabold transition-colors duration-150 sm:min-h-10 sm:min-w-10 sm:px-3"
            title={`Use ${option.label} theme`}
          >
            <FontAwesomeIcon icon={option.icon} className="h-3.5 w-3.5" aria-hidden="true" />
            <span className={selected ? "hidden md:inline" : "sr-only"}>{option.label}</span>
          </button>
        );
      })}
      <span
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
      >
        {activeOption.label} theme selected
      </span>
    </div>
  );
}
