const localFrontendOrigin = import.meta.env.DEV ? "http://localhost:5173" : "";
const localApiOrigin = import.meta.env.DEV ? "http://localhost:4000" : "";
const origin =
  typeof window !== "undefined" ? window.location.origin : localFrontendOrigin;
const isLocalDevHost =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

const defaultApiUrl =
  typeof window !== "undefined" &&
  ["blipout.com", "www.blipout.com"].includes(window.location.hostname)
    ? "https://blipout-api.onrender.com"
    : isLocalDevHost
      ? localApiOrigin
      : origin;

const configuredApiUrl = import.meta.env.VITE_API_URL || "";
const isProductionHost =
  typeof window !== "undefined" &&
  ["blipout.com", "www.blipout.com"].includes(window.location.hostname);
const configuredApiIsLocal =
  import.meta.env.DEV &&
  (configuredApiUrl.includes("localhost") || configuredApiUrl.includes("127.0.0.1"));

export const env = {
  appUrl: import.meta.env.VITE_APP_URL || origin,
  apiUrl: isProductionHost && configuredApiIsLocal
    ? "https://blipout-api.onrender.com"
    : configuredApiUrl || defaultApiUrl,
  authProvider: import.meta.env.VITE_AUTH_PROVIDER || "local",
  enableDevAuthBypass: import.meta.env.VITE_ENABLE_DEV_AUTH_BYPASS === "true",
  vapidPublicKey: import.meta.env.VITE_VAPID_PUBLIC_KEY || "",
};
