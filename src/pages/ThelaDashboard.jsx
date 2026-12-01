import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  Clock3,
  Loader2,
  LogOut,
  MapPin,
  RadioTower,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClerk, useUser } from "@/lib/auth-hooks";
import { getThelaStatus, updateThelaBroadcast } from "@/lib/api";
import { ROUTES } from "@/lib/app-config";
import { getFriendlyErrorMessage } from "@/lib/error-utils";

function locationErrorMessage(error) {
  if (error?.code === 1) {
    return "Location access is blocked. Allow location access for blipout.com in your browser or phone settings, then try again.";
  }
  if (error?.code === 2) {
    return "Your device could not find a location. Check that GPS is on and try again.";
  }
  if (error?.code === 3) {
    return "Finding your location took too long. Move to an open area and try again.";
  }
  return getFriendlyErrorMessage(error, "Could not get your current location.");
}

function getCurrentPosition() {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return Promise.reject(new Error("Location sharing requires a secure HTTPS connection."));
  }
  if (!navigator.geolocation) {
    return Promise.reject(new Error("Location sharing is not available in this browser."));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      maximumAge: 5_000,
      timeout: 20_000,
    });
  });
}

function locationLink(point) {
  if (!point) return "";
  return `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`;
}

export default function ThelaDashboard() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [point, setPoint] = useState(null);
  const [error, setError] = useState("");
  const watcherId = useRef(null);
  const heartbeatId = useRef(null);
  const currentPoint = useRef(null);
  const lastSentAt = useRef(0);

  const stopLocationWatch = useCallback(() => {
    if (watcherId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watcherId.current);
      watcherId.current = null;
    }
    if (heartbeatId.current !== null) {
      window.clearInterval(heartbeatId.current);
      heartbeatId.current = null;
    }
  }, []);

  const startLocationWatch = useCallback(() => {
    if (!navigator.geolocation || watcherId.current !== null) return;

    watcherId.current = navigator.geolocation.watchPosition(
      (position) => {
        const nextPoint = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          updatedAt: new Date().toISOString(),
        };
        currentPoint.current = nextPoint;
        setPoint(nextPoint);
        if (Date.now() - lastSentAt.current < 10_000) return;
        lastSentAt.current = Date.now();
        updateThelaBroadcast({ isBroadcasting: true, lat: nextPoint.lat, lng: nextPoint.lng }).catch((requestError) => {
          setError(getFriendlyErrorMessage(requestError, "The location update did not reach BlipOut. Retry to stay visible."));
        });
      },
      (locationError) => setError(locationErrorMessage(locationError)),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );

    heartbeatId.current = window.setInterval(() => {
      const latest = currentPoint.current;
      if (!latest) return;
      lastSentAt.current = Date.now();
      updateThelaBroadcast({ isBroadcasting: true, lat: latest.lat, lng: latest.lng }).catch((requestError) => {
        setError(getFriendlyErrorMessage(requestError, "The location update did not reach BlipOut. Retry to stay visible."));
      });
    }, 60_000);
  }, []);

  useEffect(() => {
    let active = true;
    getThelaStatus()
      .then((response) => {
        if (!active) return;
        const status = response?.data || {};
        const hasPoint = Number.isFinite(status.lat) && Number.isFinite(status.lng);
        const nextPoint = hasPoint
          ? { lat: status.lat, lng: status.lng, updatedAt: status.locationUpdatedAt, accuracy: null }
          : null;
        currentPoint.current = nextPoint;
        setPoint(nextPoint);
        setIsBroadcasting(Boolean(status.isBroadcasting));
        if (status.isBroadcasting) startLocationWatch();
      })
      .catch((requestError) => {
        if (active) setError(getFriendlyErrorMessage(requestError, "Could not load your Thela location status."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      stopLocationWatch();
    };
  }, [startLocationWatch, stopLocationWatch]);

  const handleLocation = async (shouldBroadcast) => {
    setSaving(true);
    setError("");
    try {
      const position = await getCurrentPosition();
      const nextPoint = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
        updatedAt: new Date().toISOString(),
      };
      const response = await updateThelaBroadcast({
        isBroadcasting: shouldBroadcast,
        ...(shouldBroadcast ? { lat: nextPoint.lat, lng: nextPoint.lng } : {}),
      });
      currentPoint.current = nextPoint;
      setPoint(nextPoint);
      setIsBroadcasting(Boolean(response?.data?.isBroadcasting));
      if (response?.data?.isBroadcasting) {
        lastSentAt.current = Date.now();
        startLocationWatch();
      } else {
        stopLocationWatch();
      }
    } catch (requestError) {
      setError(requestError?.code ? locationErrorMessage(requestError) : getFriendlyErrorMessage(requestError, "BlipOut could not save your location."));
    } finally {
      setSaving(false);
    }
  };

  const handleStop = async () => {
    setSaving(true);
    setError("");
    try {
      const response = await updateThelaBroadcast({ isBroadcasting: false });
      setIsBroadcasting(Boolean(response?.data?.isBroadcasting));
      stopLocationWatch();
    } catch (requestError) {
      setError(getFriendlyErrorMessage(requestError, "BlipOut could not stop location sharing. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const displayName = user?.fullName || user?.name || "Thela seller";
  const mapUrl = locationLink(point);
  const updatedTime = point?.updatedAt ? new Date(point.updatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : null;

  return (
    <main className="min-h-screen bg-[#f6f5ff] px-4 pb-10 pt-4 text-[#17152b] sm:px-8 sm:pt-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white px-4 py-3 shadow-[0_2px_8px_rgba(30,22,51,0.06)] sm:px-6">
          <Link to={ROUTES.THELA_HOME} className="flex min-h-11 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]">
            <span className="grid size-10 place-items-center rounded-xl bg-[#4f46e5] text-white">
              <RadioTower size={20} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#6a6680]">BlipOut</span>
              <span className="block text-lg font-bold leading-5 text-[#25204a]">Thela</span>
            </span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="hidden text-sm text-[#464555] sm:inline">{displayName}</span>
            <Button variant="outline" className="min-h-11 rounded-xl border-[#d9d6e9] bg-white px-3 text-[#393552] hover:bg-[#f6f5ff] sm:px-4" onClick={() => signOut()}>
              <LogOut className="mr-2 size-4" aria-hidden="true" /> Sign out
            </Button>
          </div>
        </header>

        <div className="mt-6 grid gap-5 lg:mt-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,0.8fr)] lg:gap-6">
          <section className="overflow-hidden rounded-[1.75rem] bg-white shadow-[0_12px_36px_rgba(34,27,87,0.08)]" aria-labelledby="thela-title">
            <div className="bg-[#33277f] px-5 py-6 text-white sm:px-8 sm:py-8">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/75">Your street cart</p>
              <h1 id="thela-title" className="mt-2 max-w-xl text-3xl font-bold leading-tight sm:text-4xl">Be easy to find.</h1>
              <p className="mt-2 max-w-lg text-sm leading-6 text-white/85 sm:text-base">
                Turn on live location when you are ready to serve nearby customers.
              </p>
            </div>

            <div className="p-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#5b5771]">Live location</p>
                  <h2 className="mt-1 text-xl font-bold text-[#25204a]">
                    {loading ? "Checking your status" : isBroadcasting ? "Your Thela is live" : "Your Thela is paused"}
                  </h2>
                </div>
                <span className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-sm font-bold ${isBroadcasting ? "bg-[#e7f8ef] text-[#176b41]" : "bg-[#f0eef6] text-[#58546d]"}`}>
                  <span className={`size-2 rounded-full ${isBroadcasting ? "bg-[#1b9c5a]" : "bg-[#918da1]"}`} aria-hidden="true" />
                  {loading ? "Checking" : isBroadcasting ? "Live" : "Not sharing"}
                </span>
              </div>

              <div className="mt-5 rounded-2xl bg-[#f7f6fc] p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#4f46e5] shadow-sm">
                    <MapPin size={20} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-[#25204a]">Current position</p>
                    {point ? (
                      <>
                        <p className="mt-1 break-all font-mono text-sm text-[#464555]">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p>
                        <p className="mt-1 text-xs text-[#6a6680]">
                          {updatedTime ? `Updated ${updatedTime}` : "Position saved"}
                          {point.accuracy ? ` · Accuracy about ${Math.round(point.accuracy)} m` : ""}
                        </p>
                        {mapUrl ? (
                          <a className="mt-2 inline-flex min-h-10 items-center gap-1 rounded-lg text-sm font-semibold text-[#4f46e5] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]" href={mapUrl} target="_blank" rel="noreferrer">
                            Open in Maps <ArrowUpRight size={15} aria-hidden="true" />
                          </a>
                        ) : null}
                      </>
                    ) : (
                      <p className="mt-1 text-sm leading-6 text-[#6a6680]">Your location will appear here after your device finds and saves it.</p>
                    )}
                  </div>
                  <Clock3 className="mt-1 size-4 shrink-0 text-[#8a869d]" aria-hidden="true" />
                </div>
              </div>

              {error ? (
                <div className="mt-4 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800" role="alert">
                  <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Location update failed</p>
                    <p>{error}</p>
                  </div>
                </div>
              ) : null}

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {!isBroadcasting ? (
                  <Button className="min-h-12 rounded-xl bg-[#4f46e5] px-5 font-bold text-white hover:bg-[#3f35c3] sm:col-span-2" disabled={loading || saving} onClick={() => handleLocation(true)}>
                    {saving ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : <RadioTower className="mr-2 size-4" aria-hidden="true" />}
                    {saving ? "Finding and saving your location…" : "Go live at my current location"}
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" className="min-h-12 rounded-xl border-[#d9d6e9] bg-white font-semibold text-[#393552] hover:bg-[#f6f5ff]" disabled={saving} onClick={() => handleLocation(true)}>
                      {saving ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="mr-2 size-4" aria-hidden="true" />}
                      {saving ? "Updating location…" : "Update my location"}
                    </Button>
                    <Button className="min-h-12 rounded-xl bg-red-600 font-semibold text-white hover:bg-red-700" disabled={saving} onClick={handleStop}>
                      {saving ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : null}
                      Stop sharing
                    </Button>
                  </>
                )}
              </div>
              <p className="mt-4 text-sm leading-6 text-[#6a6680]">
                Your Thela appears in nearby discovery only while live. Location access is requested when you choose to go live.
              </p>
            </div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-[1.5rem] bg-white p-5 shadow-[0_2px_8px_rgba(30,22,51,0.06)] sm:p-6" aria-labelledby="account-title">
              <span className="grid size-11 place-items-center rounded-xl bg-[#f0eeff] text-[#4f46e5]">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <h2 id="account-title" className="mt-4 text-lg font-bold text-[#25204a]">Thela account</h2>
              <p className="mt-1 text-sm leading-6 text-[#6a6680]">Your Thela login and live-location profile are separate from Store accounts.</p>
              <Link to={ROUTES.DELETE_ACCOUNT} className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-bold text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">
                <Trash2 className="size-4" aria-hidden="true" /> Delete Thela account
              </Link>
              <p className="mt-2 text-xs leading-5 text-[#6a6680]">Deletion immediately removes your Thela from discovery and anonymizes your profile.</p>
            </section>

            <section className="rounded-[1.5rem] bg-[#eceaff] p-5 sm:p-6">
              <p className="text-sm font-bold text-[#33277f]">Location not updating?</p>
              <ol className="mt-3 space-y-2 text-sm leading-6 text-[#45405f]">
                <li>1. Allow location access for BlipOut.</li>
                <li>2. Turn on GPS and keep this screen open.</li>
                <li>3. Tap “Update my location” to retry.</li>
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
