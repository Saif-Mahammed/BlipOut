import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { LocateFixed, MapPin } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { directionsUrl } from "@/components/Cards";
import { when } from "@/components/Dash";

export default function ThelaPin({ store = {}, onPinned }) {
  const [busy, setBusy] = useState(false);
  const [broadcasting, setBroadcasting] = useState(Boolean(store.isBroadcasting));
  const [lastLocationAt, setLastLocationAt] = useState(store.locationUpdatedAt || null);
  const [position, setPosition] = useState(store.lat != null && store.lng != null ? { lat: Number(store.lat), lng: Number(store.lng) } : null);
  const [error, setError] = useState("");
  const watchId = useRef(null);
  const heartbeatId = useRef(null);
  const lastSentAt = useRef(0);
  const sending = useRef(false);
  const latestCoords = useRef(null);
  const onPinnedRef = useRef(onPinned);
  onPinnedRef.current = onPinned;
  const sendLocation = useCallback(async (coords) => {
    if (sending.current) return;
    sending.current = true;
    const lat = coords.latitude;
    const lng = coords.longitude;
    lastSentAt.current = Date.now();
    setError("");
    try {
      const status = await api.updateThelaBroadcast({ isBroadcasting: true, lat, lng });
      const at = status.locationUpdatedAt || new Date().toISOString();
      latestCoords.current = { latitude: lat, longitude: lng };
      setPosition({ lat, lng });
      setLastLocationAt(at);
      setBroadcasting(Boolean(status.isBroadcasting));
      onPinnedRef.current?.(lat, lng, at);
    } catch (requestError) {
      setError(errorMessage(requestError));
      throw requestError;
    } finally {
      sending.current = false;
    }
  }, []);

  const stopTracking = useCallback(() => {
    if (watchId.current != null) navigator.geolocation?.clearWatch(watchId.current);
    if (heartbeatId.current != null) window.clearInterval(heartbeatId.current);
    watchId.current = null;
    heartbeatId.current = null;
  }, []);

  const startTracking = useCallback(() => {
    if (!navigator.geolocation || watchId.current != null) return;
    watchId.current = navigator.geolocation.watchPosition(({ coords }) => {
      latestCoords.current = { latitude: coords.latitude, longitude: coords.longitude };
      if (Date.now() - lastSentAt.current < 10000) return;
      sendLocation(coords).catch(() => {});
    }, (locationError) => {
      const message = locationError.code === 1
        ? "Location permission is blocked. Allow it in your browser or phone settings."
        : locationError.code === 3
          ? "GPS is taking too long. Move to an open area and retry."
          : "GPS could not find your location. Check that location services are on.";
      setError(message);
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    heartbeatId.current = window.setInterval(() => {
      if (latestCoords.current && Date.now() - lastSentAt.current >= 10000) {
        sendLocation(latestCoords.current).catch(() => {});
      }
    }, 60000);
  }, [sendLocation]);

  useEffect(() => {
    let active = true;
    api.thelaStatus().then((status) => {
      if (!active) return;
      setBroadcasting(Boolean(status.isBroadcasting));
      setLastLocationAt(status.locationUpdatedAt || null);
      if (status.lat != null && status.lng != null) {
        const coords = { latitude: Number(status.lat), longitude: Number(status.lng) };
        latestCoords.current = coords;
        setPosition({ lat: coords.latitude, lng: coords.longitude });
        onPinnedRef.current?.(coords.latitude, coords.longitude, status.locationUpdatedAt);
      }
      if (status.isBroadcasting && navigator.geolocation) {
        lastSentAt.current = Date.now();
        startTracking();
      }
    }).catch((error) => setError(errorMessage(error)));
    return () => {
      active = false;
      stopTracking();
    };
  }, [startTracking, stopTracking]);

  const start = () => {
    setError("");
    if (typeof window !== "undefined" && !window.isSecureContext) return setError("Live location requires a secure HTTPS connection.");
    if (!navigator.geolocation) return setError("Location is not available in this browser or app.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          await sendLocation(coords);
          if (latestCoords.current) startTracking();
          toast.success("Live location is on");
        } catch (requestError) { toast.error(errorMessage(requestError)); }
        setBusy(false);
      },
      (locationError) => {
        setBusy(false);
        setError(locationError.code === 1
          ? "Location permission is blocked. Allow it in your browser or phone settings, then retry."
          : locationError.code === 3
            ? "GPS is taking too long. Move to an open area and retry."
            : "GPS could not find your location. Check that location services are on.");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  };

  const stop = async () => {
    setBusy(true);
    try {
      await api.updateThelaBroadcast({ isBroadcasting: false });
      stopTracking();
      setBroadcasting(false);
      setError("");
      toast.success("Live location is off");
    } catch (requestError) { setError(errorMessage(requestError)); toast.error(errorMessage(requestError)); }
    finally { setBusy(false); }
  };

  const has = position != null;
  const lastSeen = lastLocationAt ? when(lastLocationAt) : null;
  return (
    <div data-testid="thela-pin-card" className="mt-6 rounded-2xl border border-violet-100 bg-violet-50/70 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-violet-800"><span className={`h-2 w-2 rounded-full ${broadcasting ? "bg-emerald-500" : "bg-slate-400"}`} />{broadcasting ? "Live location on" : "Live location off"}</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm leading-6 text-slate-700">
            <MapPin className="h-4 w-4 shrink-0 text-violet-700" aria-hidden="true" />
            {has ? <>{position.lat.toFixed(5)}, {position.lng.toFixed(5)}{lastSeen ? ` · updated ${lastSeen}` : ""} · <a href={directionsUrl(position.lat, position.lng)} target="_blank" rel="noreferrer" className="font-semibold text-violet-800 underline underline-offset-2 hover:text-violet-950">Open map</a></> : "No location saved yet. Start sharing to appear nearby."}
          </p>
        </div>
        <button data-testid="thela-pin-btn" onClick={broadcasting ? stop : start} disabled={busy}
          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 sm:w-auto ${broadcasting ? "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50" : "bg-violet-700 text-white hover:bg-violet-800"}`}>
          <LocateFixed className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />{busy ? "Finding and saving…" : broadcasting ? "Stop sharing" : "Go live at my location"}
        </button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm leading-6 text-rose-800">{error}</p>}
      <p className="mt-3 text-xs leading-5 text-slate-600">Location is sent securely to BlipOut and refreshed while this page is open. You can stop sharing at any time.</p>
    </div>
  );
}
