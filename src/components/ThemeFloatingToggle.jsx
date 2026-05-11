import { faCircleHalfStroke, faDesktop, faMoon, faSun } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useTheme } from "next-themes";
import { motion as Motion } from "framer-motion";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { applyBlipOutColors } from "@/lib/colors";

export default function ThemeFloatingToggle() {
  const { theme = "system", resolvedTheme, setTheme } = useTheme();
  const { pathname } = useLocation();
  const isPublicHome = pathname === "/";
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
      className={`theme-floating-toggle fixed z-[120] flex max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-full border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_92%,transparent)] p-1 text-[var(--color-text)] shadow-[0_16px_40px_rgba(24,25,24,0.14)] backdrop-blur-xl ${
        isPublicHome
          ? "bottom-3 left-3 sm:left-auto sm:right-5 sm:top-20 sm:bottom-auto"
          : "right-3 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] sm:right-6 sm:bottom-6"
      }`}
      role="group"
      aria-label={`Theme selector. Current theme is ${theme}; resolved theme is ${resolvedTheme || "system"}.`}
    >
      <FontAwesomeIcon icon={faCircleHalfStroke} className="ml-2 mr-1 hidden text-xs text-[var(--color-muted)] sm:block" />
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
            className={`inline-flex size-10 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
              isActive
                ? "bg-[var(--color-primary)] text-white shadow-sm"
                : "text-[var(--color-muted)] hover:bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] hover:text-[var(--color-text)]"
            }`}
            aria-pressed={isActive}
            title={`Use ${option.label.toLowerCase()} theme`}
          >
            <FontAwesomeIcon icon={option.icon} className="text-[13px]" />
            <span className="sr-only">{option.label}</span>
          </button>
        );
      })}
    </Motion.div>
  );
}
