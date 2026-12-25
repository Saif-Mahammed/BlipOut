import { API_BASE, loadScript } from "@/lib/api";

export const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
export const MAPS_AUTH_FAILED_EVENT = "blipout:maps-auth-failed";

let mapsPromise;
let runtimeKeyPromise;
let mapsAuthFailed = false;

export const hasMapsAuthFailed = () => mapsAuthFailed;

const markMapsAuthFailed = () => {
  mapsAuthFailed = true;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(MAPS_AUTH_FAILED_EVENT));
  }
};

export const getMapsKey = () => {
  if (mapsAuthFailed) return Promise.resolve("");
  if (MAPS_KEY) return Promise.resolve(MAPS_KEY);
  if (!runtimeKeyPromise) {
    runtimeKeyPromise = fetch(`${API_BASE}/api/v1/public/maps/config`, { credentials: "omit" })
      .then((r) => r.json())
      .then((d) => String(d?.data?.apiKey || "").trim())
      .catch(() => "");
  }
  return runtimeKeyPromise;
};

export const loadMaps = async () => {
  if (mapsAuthFailed) {
    throw new Error("Google Maps unavailable; using interactive street map.");
  }
  const key = await getMapsKey();
  if (!key) throw new Error("Google Maps key missing");
  if (window.google?.maps?.Map) return window.google;
  if (mapsPromise) return mapsPromise;

  mapsPromise = new Promise((resolve, reject) => {
    const previousAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      markMapsAuthFailed();
      try {
        previousAuthFailure?.();
      } finally {
        reject(new Error("Google Maps rejected this key. Switching to street map."));
      }
    };

    loadScript(`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&v=weekly`)
      .then(() => {
        if (mapsAuthFailed) {
          throw new Error("Google Maps authentication failed.");
        }
        if (!window.google?.maps?.Map) {
          throw new Error("Google Maps did not finish loading.");
        }
        resolve(window.google);
      })
      .catch(reject);
  }).catch((error) => {
    mapsPromise = null;
    throw error;
  });

  return mapsPromise;
};

export const staticMap = (lat, lng, { zoom = 15, w = 640, h = 320, key = MAPS_KEY } = {}) =>
  !mapsAuthFailed && key && lat != null && lng != null
    ? `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=${zoom}&size=${w}x${h}&scale=2&markers=color:0x2A2520%7C${lat},${lng}&style=saturation:-100&key=${key}`
    : null;
