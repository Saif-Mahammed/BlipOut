import { faCircleHalfStroke, faDesktop, faMoon, faSun } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useTheme } from "next-themes";
import { motion as Motion } from "framer-motion";
import { useEffect } from "react";
import { applyBlipOutColors } from "@/lib/colors";

export default function ThemeFloatingToggle() {
  const { theme = "system", resolvedTheme, setTheme } = useTheme();
  const options = [
    { id: "system", label: "System", icon: faDesktop },
    { id: "light", label: "Light", icon: faSun },
    { id: "dark", label: "Dark", icon: faMoon },
  ];

  useEffect(() => {
    applyBlipOutColors(theme);
  }, [theme, resolvedTheme]);

  return (
    <Motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="theme-floating-toggle fixed bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] right-3 z-[120] flex max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-full border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_92%,transparent)] p-1 text-[var(--color-text)] shadow-[0_16px_40px_rgba(24,25,24,0.14)] backdrop-blur-xl sm:bottom-6 sm:right-6"
      role="group"
      aria-label={`Theme selector. Current theme is ${theme}; resolved theme is ${resolvedTheme || "system"}.`}
    >
      <FontAwesomeIcon icon={faCircleHalfStroke} className="ml-2 mr-1 text-xs text-[var(--color-muted)]" />
      {options.map((option) => {
        const isActive = theme === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              applyBlipOutColors(option.id);
              setTheme(option.id);
            }}
            className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors ${
              isActive
                ? "bg-[var(--color-primary)] text-white shadow-sm"
                : "text-[var(--color-muted)] hover:bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] hover:text-[var(--color-text)]"
            }`}
            aria-pressed={isActive}
            title={`Use ${option.label.toLowerCase()} theme`}
          >
            <FontAwesomeIcon icon={option.icon} className="text-[13px]" />
            <span className="hidden sm:inline">{option.label}</span>
          </button>
        );
      })}
    </Motion.div>
  );
}
