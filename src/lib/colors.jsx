export const BLIPOUT_COLORS = {
  light: {
    colorPrimary: "#6c5ce7",
    colorBg: "#f5f6fa",
    colorSurface: "#ffffff",
    colorText: "#1e1633",
    colorMuted: "#6f7291",
    colorBorder: "rgba(30, 22, 51, 0.08)",
    brandInk: "#1e1633",
    brandPlum: "#2a2147",
    brandViolet: "#6c5ce7",
    brandVioletSoft: "#9b59b6",
    brandSky: "#3498db",
    brandGreen: "#38bdf8",
    brandAmber: "#f39c12",
    brandRed: "#e74c3c",
    brandCream: "#f5f6fa",
    brandFog: "#a0a4b8",
    brandSurface: "rgba(245, 246, 250, 0.92)",
    brandSurfaceStrong: "#ffffff",
    brandCharcoal: "#1e1633",
    brandCharcoalSoft: "#6f7291",
    brandBorder: "rgba(30, 22, 51, 0.12)",
    brandCoral: "#6c5ce7",
    brandCoralSoft: "#9b59b6",
    brandCoralMuted: "rgba(108, 92, 231, 0.12)",
    brandShadow: "0 24px 80px rgba(30, 22, 51, 0.16)",
  },
  dark: {
    colorPrimary: "#6c5ce7",
    colorBg: "#0d0b14",
    colorSurface: "#1e1633",
    colorText: "#f5f6fa",
    colorMuted: "#c7c2e5",
    colorBorder: "rgba(245, 246, 250, 0.14)",
    brandInk: "#f5f6fa",
    brandPlum: "#1e1633",
    brandViolet: "#6c5ce7",
    brandVioletSoft: "#b9adff",
    brandSky: "#8cc8ff",
    brandGreen: "#66e0a3",
    brandAmber: "#facc15",
    brandRed: "#ff8b8b",
    brandCream: "#0d0b14",
    brandFog: "#9d98bd",
    brandSurface: "rgba(30, 22, 51, 0.92)",
    brandSurfaceStrong: "#1e1633",
    brandCharcoal: "#f5f6fa",
    brandCharcoalSoft: "#c7c2e5",
    brandBorder: "rgba(245, 246, 250, 0.14)",
    brandCoral: "#6c5ce7",
    brandCoralSoft: "#b9adff",
    brandCoralMuted: "rgba(108, 92, 231, 0.2)",
    brandShadow: "0 28px 80px rgba(0, 0, 0, 0.42)",
  },
};

const CSS_TOKEN_NAMES = {
  colorPrimary: "--color-primary",
  colorBg: "--color-bg",
  colorSurface: "--color-surface",
  colorText: "--color-text",
  colorMuted: "--color-muted",
  colorBorder: "--color-border",
  brandInk: "--brand-ink",
  brandPlum: "--brand-plum",
  brandViolet: "--brand-violet",
  brandVioletSoft: "--brand-violet-soft",
  brandSky: "--brand-sky",
  brandGreen: "--brand-green",
  brandAmber: "--brand-amber",
  brandRed: "--brand-red",
  brandCream: "--brand-cream",
  brandFog: "--brand-fog",
  brandSurface: "--brand-surface",
  brandSurfaceStrong: "--brand-surface-strong",
  brandCharcoal: "--brand-charcoal",
  brandCharcoalSoft: "--brand-charcoal-soft",
  brandBorder: "--brand-border",
  brandCoral: "--brand-coral",
  brandCoralSoft: "--brand-coral-soft",
  brandCoralMuted: "--brand-coral-muted",
  brandShadow: "--brand-shadow",
};

export function applyBlipOutColors(mode = "system") {
  if (typeof document === "undefined") return;
  const normalizedMode = ["light", "dark", "system"].includes(mode) ? mode : "system";
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
  const htmlIsDark = document.documentElement.classList.contains("dark");
  const isDark =
    normalizedMode === "dark" ||
    (normalizedMode === "system" && (htmlIsDark || prefersDark));
  const palette = isDark ? BLIPOUT_COLORS.dark : BLIPOUT_COLORS.light;

  Object.entries(CSS_TOKEN_NAMES).forEach(([key, cssToken]) => {
    document.documentElement.style.setProperty(cssToken, palette[key]);
  });

  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  document.documentElement.dataset.blipoutPalette = isDark ? "dark" : "light";
}

export function installBlipOutColorSync() {
  if (typeof window === "undefined") return () => {};
  const getSelectedTheme = () => {
    const storedTheme = window.localStorage?.getItem("blipout_theme") || window.localStorage?.getItem("theme");
    return ["light", "dark", "system"].includes(storedTheme) ? storedTheme : "system";
  };
  const apply = () => applyBlipOutColors(getSelectedTheme());
  apply();

  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  media?.addEventListener?.("change", apply);
  const observer = new MutationObserver(apply);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  window.addEventListener("storage", apply);

  return () => {
    media?.removeEventListener?.("change", apply);
    window.removeEventListener("storage", apply);
    observer.disconnect();
  };
}
