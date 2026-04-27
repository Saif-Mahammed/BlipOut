const origin =
  typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";

export const env = {
  appUrl: import.meta.env.VITE_APP_URL || origin,
  apiUrl:
    import.meta.env.VITE_API_URL ||
    (origin.includes("localhost") ? "http://localhost:4000" : origin),
  authProvider: import.meta.env.VITE_AUTH_PROVIDER || "local",
  vapidPublicKey: import.meta.env.VITE_VAPID_PUBLIC_KEY || "",
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || "",
  supabasePublishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "",
};
