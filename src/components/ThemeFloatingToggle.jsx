import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { motion as Motion } from "framer-motion";

export default function ThemeFloatingToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      whileHover={{ y: -2 }}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="fixed bottom-20 right-4 z-[120] flex h-12 w-12 items-center justify-center rounded-full border border-[rgba(23,27,26,0.1)] bg-[rgba(255,252,247,0.92)] text-[#1a201e] shadow-[0_16px_40px_rgba(24,25,24,0.16)] backdrop-blur-xl transition-all duration-300 hover:shadow-[0_18px_42px_rgba(24,25,24,0.2)] dark:border-[rgba(255,255,255,0.12)] dark:bg-[rgba(25,31,30,0.88)] dark:text-[#f6ede3] sm:bottom-6 sm:right-6"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <Motion.div
        key={resolvedTheme}
        initial={{ rotate: -18, opacity: 0.2, scale: 0.8 }}
        animate={{ rotate: 0, opacity: 1, scale: 1 }}
        transition={{ duration: 0.24, ease: "easeOut" }}
      >
        {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </Motion.div>
    </Motion.button>
  );
}
