const origin =
  typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";

export const env = {
  appUrl: import.meta.env.VITE_APP_URL || origin,
  apiUrl:
    import.meta.env.VITE_API_URL ||
    (origin.includes("localhost") ? "http://localhost:4000" : origin),
  kindeDomain: import.meta.env.VITE_KINDE_DOMAIN || "",
  kindeClientId: import.meta.env.VITE_KINDE_CLIENT_ID || "",
  kindeRedirectUri: origin,
  kindeLogoutUri: origin,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || "",
  supabasePublishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "",
};

export function hasRequiredAuthEnv() {
  return Boolean(env.kindeDomain && env.kindeClientId);
}
