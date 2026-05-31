import { useCallback, useEffect, useMemo, useState } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { Compass, LocateFixed, MapPin, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import NotInArea from "@/components/NotInArea";
import { useToast } from "@/components/toast-context";
import { getPublicStores, searchGeocoding } from "@/lib/api";
import { ROUTES, STORAGE_KEYS } from "@/lib/app-config";

function StorePreviewCard({ store }) {
  return (
    <div className="rounded-[26px] border border-[#4f46e5]/10 bg-white p-4 shadow-[0_12px_30px_rgba(30,22,51,0.06)]">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
        Nearby store
      </p>
      <h3 className="mt-2 text-lg font-semibold text-[#131b2e]">
        {store.business_name || store.name}
      </h3>
      <p className="mt-2 text-sm text-[#464555]">
        {store.description || "Fresh local inventory, available for fast nearby delivery."}
      </p>
    </div>
  );
}

export default function CustomerOnboarding() {
  const { tx } = useAutoTranslate();

  const navigate = useNavigate();
  const { showToast } = useToast();
  const [step, setStep] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [geoResults, setGeoResults] = useState([]);
  const [location, setLocation] = useState(null);
  const [stores, setStores] = useState([]);
  const [loadingStores, setLoadingStores] = useState(false);
  const [gpsStatus, setGpsStatus] = useState("idle");
  const [showManualSearch, setShowManualSearch] = useState(true);

  const previewStores = useMemo(() => stores.slice(0, 4), [stores]);

  useEffect(() => {
    if (step !== 2 || !location) {
      return;
    }

    let ignore = false;

    const loadStores = async () => {
      try {
        setLoadingStores(true);
        const response = await getPublicStores({
          lat: location.lat,
          lon: location.lon,
          radius: 5,
        });
        if (!ignore) {
          setStores(Array.isArray(response?.data) ? response.data : response?.data?.data || []);
        }
      } catch (error) {
        if (!ignore) {
          showToast({
            message: error.message || "Could not load nearby stores right now.",
            type: "error",
          });
        }
      } finally {
        if (!ignore) {
          setLoadingStores(false);
        }
      }
    };

    loadStores();

    return () => {
      ignore = true;
    };
  }, [location, showToast, step]);

  useEffect(() => {
    if (step !== 1 || searchTerm.trim().length < 3) {
      setGeoResults([]);
      return;
    }

    const timeoutId = window.setTimeout(async () => {
      try {
        setSearching(true);
        const response = await searchGeocoding(searchTerm.trim(), 5);
        setGeoResults(response?.data || []);
      } catch (error) {
        showToast({
          message: error.message || "Could not search that location right now.",
          type: "error",
        });
      } finally {
        setSearching(false);
      }
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm, showToast, step]);

  const moveToStores = useCallback((nextLocation) => {
    setLocation(nextLocation);
    localStorage.setItem(STORAGE_KEYS.USER_LOCATION, JSON.stringify(nextLocation));
    setStep(2);
  }, []);

  const requestLocation = useCallback(({ quiet = false } = {}) => {
    if (!navigator.geolocation) {
      setGpsStatus("unavailable");
      localStorage.setItem("blipout_location_permission", "unavailable");
      if (!quiet) {
        showToast({
          message: "Location services are not available on this device.",
          type: "error",
        });
      }
      return;
    }

    setGpsStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        localStorage.setItem("blipout_location_permission", "granted");
        setGpsStatus("granted");
        moveToStores({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          display_name: "Current location",
        });
      },
      () => {
        localStorage.setItem("blipout_location_permission", "denied");
        setGpsStatus("denied");
        setShowManualSearch(true);
        if (!quiet) {
          showToast({
            message: "Location access was denied. You can search your area manually instead.",
            type: "info",
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 3000,
        maximumAge: 300000,
      }
    );
  }, [moveToStores, showToast]);

  useEffect(() => {
    if (step !== 1) {
      return undefined;
    }

    const permission = localStorage.getItem("blipout_location_permission");
    if (permission === "denied" || permission === "unavailable") {
      setGpsStatus(permission);
      setShowManualSearch(true);
      return undefined;
    }

    setShowManualSearch(false);
    requestLocation({ quiet: true });

    const manualFallbackTimer = window.setTimeout(() => {
      setShowManualSearch(true);
    }, 3000);

    return () => window.clearTimeout(manualFallbackTimer);
  }, [requestLocation, step]);

  const completeOnboarding = () => {
    localStorage.setItem(STORAGE_KEYS.ONBOARDING_DONE, "true");
    navigate(ROUTES.USER_DASHBOARD, { replace: true });
  };

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#faf8ff_0%,#ffffff_100%)] px-4 py-8 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center justify-center">
        {step === 1 ? (
          <div className="w-full rounded-[36px] border border-[#131b2e]/8 bg-white/92 p-6 shadow-[0_28px_70px_rgba(30,22,51,0.08)] sm:p-8 lg:p-10">
            <OnboardingProgress current={step} total={2} />
            <div className="mx-auto max-w-2xl text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[24px] bg-[#e2e7ff] text-[#4f46e5]">
                <Compass size={28} />
              </div>
              <h1 className="mt-6 text-3xl font-semibold tracking-[-0.05em] text-[#131b2e] sm:text-5xl">
                Find stores near you
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-[#464555] sm:text-base">
                BlipOut connects you to local stores in your area.
              </p>

              <div className="mt-6 rounded-[28px] border border-[#4f46e5]/10 bg-[#faf9ff] p-4">
                <div className="flex items-center justify-center gap-3 text-[#131b2e]">
                  <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#e2e7ff] text-[#4f46e5]">
                    <LocateFixed size={18} className={gpsStatus === "loading" ? "animate-pulse" : ""} />
                    {gpsStatus === "loading" ? (
                      <span className="absolute inset-0 rounded-full border border-[#4f46e5]/40 animate-ping" />
                    ) : null}
                  </span>
                  <div className="text-left">
                    <p className="text-sm font-semibold">
                      {gpsStatus === "loading"
                        ? "Finding your location..."
                        : gpsStatus === "granted"
                          ? "Location found"
                          : "Choose your delivery area"}
                    </p>
                    <p className="text-xs leading-5 text-[#464555]">
                      {gpsStatus === "loading"
                        ? "If this takes more than a moment, search manually below."
                        : "Search by locality, city, or pincode anytime."}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => requestLocation()}
                className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-[24px] bg-[#4f46e5] px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-[#3525cd] sm:w-auto"
              >
                <MapPin size={18} />
                Allow Location Access
              </button>

              <div className={`mt-8 rounded-[28px] border border-[#4f46e5]/10 bg-[#faf9ff] p-4 text-left ${showManualSearch ? "" : "sr-only"}`}>
                <label className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
                  Or search your area or pincode
                </label>
                <div className="relative mt-3">
                  <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#777587]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Search locality, city, or pincode"
                    className="w-full rounded-2xl border border-[#131b2e]/10 bg-white py-3 pl-11 pr-4 text-sm focus:border-[#4f46e5] focus:outline-none"
                  />
                </div>

                {searching ? (
                  <div className="mt-3 text-sm text-[#464555]">{tx("Searching nearby areas...")}</div>
                ) : geoResults.length ? (
                  <div className="mt-3 space-y-2">
                    {geoResults.map((result) => (
                      <button
                        key={`${result.lat}-${result.lon}-${result.display_name}`}
                        type="button"
                        onClick={() => moveToStores(result)}
                        className="w-full rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-3 text-left transition-colors hover:bg-[#f2f3ff]"
                      >
                        <p className="font-medium text-[#131b2e]">{result.display_name}</p>
                        <p className="mt-1 text-xs text-[#777587]">
                          {Number(result.lat).toFixed(4)}, {Number(result.lon).toFixed(4)}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full rounded-[36px] border border-[#131b2e]/8 bg-white/92 p-6 shadow-[0_28px_70px_rgba(30,22,51,0.08)] sm:p-8 lg:p-10">
            <OnboardingProgress current={step} total={2} />
            <div className="flex flex-col gap-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
                  Nearby preview
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-[#131b2e]">
                  Here&apos;s what&apos;s near you
                </h2>
                <p className="mt-3 text-sm leading-7 text-[#464555]">
                  We&apos;ll tailor your dashboard around this area. You can always change it later.
                </p>
              </div>

              {loadingStores ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="h-40 rounded-[26px] bg-[#faf8ff]" />
                  ))}
                </div>
              ) : previewStores.length ? (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    {previewStores.map((store) => (
                      <StorePreviewCard key={store.id || store.business_name} store={store} />
                    ))}
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={completeOnboarding}
                      className="rounded-[24px] bg-[#4f46e5] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd]"
                    >
                      Start Shopping
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="rounded-[24px] border border-[#131b2e]/10 bg-white px-6 py-3.5 text-sm font-semibold text-[#131b2e] transition-colors hover:bg-[#f2f3ff]"
                    >
                      Change location
                    </button>
                  </div>
                </>
              ) : (
                <NotInArea
                  location={location}
                  onContinue={completeOnboarding}
                  onChangeLocation={() => setStep(1)}
                  title="No active store is listed for this exact spot yet."
                  body="Your account can still continue into BlipOut. We will keep this location saved, show stores as soon as they are active nearby, and notify you if you leave your contact."
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function OnboardingProgress({ current, total }) {
  return (
    <div className="mb-8">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#464555]">
        <span>Step {current} of {total}</span>
        <span>{Math.round((current / total) * 100)}% complete</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#e8e5f7]">
        <div
          className="h-full rounded-full bg-[#4f46e5] transition-all duration-500"
          style={{ width: `${(current / total) * 100}%` }}
        />
      </div>
    </div>
  );
}
