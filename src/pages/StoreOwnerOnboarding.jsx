import { useEffect, useMemo, useState } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { Loader2, MapPin, Search, Store as StoreIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createRazorpayOrder, createStore, createStoreProduct, getPublicConfig, searchGeocoding, verifyStoreOnboarding } from "@/lib/api";
import { ROUTES } from "@/lib/app-config";
import { useUser } from "@/lib/auth-hooks";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { useToast } from "@/components/toast-context";
import GoogleMap from "@/components/GoogleMap";

const LAUNCH_OFFER_ENDS_AT = Date.UTC(2026, 5, 15, 18, 29, 59, 999);
const LAUNCH_OFFER_ACTIVE = Date.now() <= LAUNCH_OFFER_ENDS_AT;
const LAUNCH_OFFER_DATES = "15/05/2026 to 15/06/2026";

const categoryOptions = [
  "Grocery",
  "Pharmacy",
  "Electronics",
  "Food",
  "Clothing",
  "Other",
];

const vendorTypeOptions = [
  {
    value: "KIRANA",
    label: "Kirana",
    description: "Small fixed-location grocery or everyday essentials store.",
  },
  {
    value: "BIG_STORE",
    label: "Big Store",
    description: "Larger local shop, supermarket, or bigger retail vendor.",
  },
];

const defaultHours = [
  ["Mon", true, "09:00", "21:00"],
  ["Tue", true, "09:00", "21:00"],
  ["Wed", true, "09:00", "21:00"],
  ["Thu", true, "09:00", "21:00"],
  ["Fri", true, "09:00", "21:00"],
  ["Sat", true, "09:00", "21:00"],
  ["Sun", false, "09:00", "21:00"],
].map(([day, enabled, open, close]) => ({ day, enabled, open, close }));

function normalizeBrowserLocation(position) {
  const latitude = Number(position?.coords?.latitude);
  const longitude = Number(position?.coords?.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return {
    lat: latitude,
    lng: longitude,
    accuracy: Number.isFinite(Number(position.coords.accuracy))
      ? Number(position.coords.accuracy)
      : null,
  };
}

async function loadRazorpayCheckout() {
  if (typeof window === "undefined") {
    return false;
  }

  if (window.Razorpay) {
    return true;
  }

  const existingScript = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
  if (existingScript) {
    if (existingScript.dataset.loaded === "error") {
      existingScript.remove();
    } else {
      await new Promise((resolve, reject) => {
        if (window.Razorpay) {
          resolve();
          return;
        }
        existingScript.addEventListener("load", resolve, { once: true });
        existingScript.addEventListener("error", () => reject(new Error("Razorpay checkout failed to load.")), { once: true });
      });
      return Boolean(window.Razorpay);
    }
  }

  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpayCheckout = "true";
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => {
      script.dataset.loaded = "error";
      reject(new Error("Razorpay checkout failed to load. Check your internet connection and try again."));
    };
    document.body.appendChild(script);
  });

  return Boolean(window.Razorpay);
}

export default function StoreOwnerOnboarding() {
  const { tx } = useAutoTranslate();

  const navigate = useNavigate();
  const { user } = useUser();
  const { showToast } = useToast();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [platformConfig, setPlatformConfig] = useState({});
  const [detectedLocation, setDetectedLocation] = useState(null);
  const [locatingStore, setLocatingStore] = useState(true);
  const [locationMessage, setLocationMessage] = useState("");
  const [form, setForm] = useState({
    storeName: "",
    vendorType: "KIRANA",
    category: "Grocery",
    description: "",
    phone: "",
    email: user?.email || "",
    address: null,
    hours: defaultHours,
    firstProduct: {
      name: "",
      price: "",
      category: "",
      stockQty: "",
      imageUrl: "",
    },
  });

  const mapPosition = useMemo(
    () => form.address?.coords || detectedLocation,
    [detectedLocation, form.address]
  );
  const activationAmount = Number(platformConfig.big_store_subscription_price ?? 499);
  const activationBase = activationAmount / 1.18;
  const activationGst = activationAmount - activationBase;
  const selectedVendorType = form.vendorType === "BIG_STORE" ? "BIG_STORE" : "KIRANA";
  const isBigStore = selectedVendorType === "BIG_STORE";
  const launchFreeEnabled = LAUNCH_OFFER_ACTIVE && Boolean(
    platformConfig.free_month_is_back_enabled === true &&
    (platformConfig.store_first_working_month_free_enabled ??
      (isBigStore ? platformConfig.big_store_launch_free_enabled : platformConfig.kirana_launch_free_enabled))
  );
  const activationDueToday = isBigStore && !launchFreeEnabled ? activationAmount : 0;

  useEffect(() => {
    let cancelled = false;
    getPublicConfig()
      .then((response) => {
        if (!cancelled) {
          setPlatformConfig(response?.data?.platformConfig || {});
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPlatformConfig({});
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocatingStore(false);
      setLocationMessage("Location is not available on this device. Search your address to pin the store.");
      return undefined;
    }

    let cancelled = false;
    let watchId = null;
    const applyLocation = (position) => {
      const nextLocation = normalizeBrowserLocation(position);
      if (!nextLocation || cancelled) return;

      setDetectedLocation(nextLocation);
      setForm((current) => {
        if (current.address?.coords) return current;
        return {
          ...current,
          address: {
            formattedAddress: "Current precise store location",
            coords: { lat: nextLocation.lat, lng: nextLocation.lng },
          },
        };
      });
      setLocationMessage(
        nextLocation.accuracy
          ? `Using current GPS location. Accuracy about ${Math.round(nextLocation.accuracy)}m.`
          : "Using current GPS location."
      );
      setLocatingStore(false);
    };
    const handleLocationError = () => {
      if (cancelled) return;
      setLocatingStore(false);
      setLocationMessage("Allow location access or search your store address to place the pin accurately.");
    };
    const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };

    navigator.geolocation.getCurrentPosition(applyLocation, handleLocationError, options);
    watchId = navigator.geolocation.watchPosition(applyLocation, handleLocationError, options);

    return () => {
      cancelled = true;
      if (watchId != null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, []);

  useEffect(() => {
    if (searchTerm.trim().length < 3) {
      setSearchResults([]);
      return;
    }

    const timeoutId = window.setTimeout(async () => {
      try {
        setSearching(true);
        const response = await searchGeocoding(searchTerm.trim(), 5);
        setSearchResults(response?.data || []);
      } catch (error) {
        showToast({
          message: error.message || "Could not search that store location right now.",
          type: "error",
        });
      } finally {
        setSearching(false);
      }
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm, showToast]);

  const applyGeocodeResult = (result) => {
    setForm((current) => ({
      ...current,
      address: {
        formattedAddress: result.display_name,
        coords: {
          lat: Number(result.lat),
          lng: Number(result.lon),
        },
      },
    }));
  };

  const handleHourChange = (index, patch) => {
    setForm((current) => ({
      ...current,
      hours: current.hours.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, ...patch } : entry
      ),
    }));
  };

  const goLive = async (skipProduct = false) => {
    if (!form.address?.coords) {
      showToast({ message: "Set your store location first.", type: "error" });
      return;
    }

    try {
      setSubmitting(true);
      const formattedAddress = form.address.formattedAddress || "";
      const parts = formattedAddress.split(",").map((part) => part.trim()).filter(Boolean);
      const city = parts.at(-3) || "City";
      const state = parts.at(-2) || "State";
      const pincodeMatch = formattedAddress.match(/\b\d{4,6}\b/);
      const pincode = pincodeMatch?.[0] || "000000";
      const locality = parts.at(-4) || city;
      const addressLine1 = parts[0] || formattedAddress || "Store address";

      const storeResponse = await createStore({
        businessName: form.storeName,
        legalName: form.storeName,
        vendorType: selectedVendorType,
        description: form.description,
        phone: form.phone,
        email: form.email || user?.email || "owner@blipout.com",
        addressLine1,
        locality,
        city,
        state,
        pincode,
        latitude: form.address.coords.lat,
        longitude: form.address.coords.lng,
        billingAddress: formattedAddress || addressLine1,
        gstRegistered: false,
      }, "store_owner");

      const createdStore = storeResponse?.data?.store || storeResponse?.data;

      if (!skipProduct && form.firstProduct.name.trim()) {
        await createStoreProduct({
          storeId: createdStore.id,
          name: form.firstProduct.name.trim(),
          price: Number(form.firstProduct.price || 0),
          categoryId: undefined,
          description: `${form.firstProduct.category || "General"} listing`,
          stockQty: Number(form.firstProduct.stockQty || 0),
          unit: "unit",
          imageUrl: form.firstProduct.imageUrl.trim() || undefined,
          isActive: true,
          gstRate: 0,
          gstMode: "no_gst",
        }, "store_owner");
      }

      showToast({ message: "Store onboarding saved. Opening your dashboard now.", type: "success" });
      navigate(ROUTES.STORE_DASHBOARD, { replace: true });
    } catch (error) {
      showToast({
        message: error.message || "Could not finish store onboarding right now.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const payAndGoLive = async () => {
    if (!form.address?.coords) {
      showToast({ message: "Set your store location first.", type: "error" });
      return;
    }
    try {
      setSubmitting(true);
      const orderResponse = await createRazorpayOrder({ type: "store" }, "store_owner");
      const order = orderResponse?.data || {};
      const razorpayReady = await loadRazorpayCheckout();
      if (!razorpayReady || !window.Razorpay) {
        throw new Error("Razorpay checkout is not available.");
      }
      const formattedAddress = form.address.formattedAddress || "";
      const parts = formattedAddress.split(",").map((part) => part.trim()).filter(Boolean);
      const storeData = {
        businessName: form.storeName,
        legalName: form.storeName,
        vendorType: selectedVendorType,
        description: form.description,
        phone: form.phone,
        email: form.email || user?.email || "owner@blipout.com",
        address: formattedAddress,
        locality: parts.at(-4) || "Locality",
        city: parts.at(-3) || "City",
        state: parts.at(-2) || "State",
        pincode: formattedAddress.match(/\b\d{4,6}\b/)?.[0] || "000000",
        lat: form.address.coords.lat,
        lon: form.address.coords.lng,
      };
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency || "INR",
        order_id: order.orderId,
        name: "BlipOut",
        description: "Store Activation",
        handler: async (payment) => {
          try {
            await verifyStoreOnboarding({ ...payment, storeData }, "store_owner");
            showToast({ message: "Store activated. Opening your dashboard now.", type: "success" });
            navigate(ROUTES.STORE_DASHBOARD, { replace: true });
          } catch (verifyError) {
            showToast({
              message: getFriendlyErrorMessage(verifyError, "Payment succeeded, but store activation failed. Please contact support."),
              type: "error",
            });
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },
      });
      checkout.on?.("payment.failed", (response) => {
        const reason = response?.error?.description || response?.error?.reason || "Payment failed. Please try again.";
        showToast({ message: reason, type: "error" });
        setSubmitting(false);
      });
      checkout.open();
    } catch (error) {
      showToast({ message: getFriendlyErrorMessage(error, "Could not start payment."), type: "error" });
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#faf8ff_0%,#ffffff_100%)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl rounded-[36px] border border-[#131b2e]/8 bg-white/92 p-6 shadow-[0_28px_70px_rgba(30,22,51,0.08)] sm:p-8 lg:p-10">
        <OnboardingProgress current={step} total={5} />
        <div className="mb-8">
          <div className="flex h-16 w-16 items-center justify-center rounded-[24px] bg-[#e2e7ff] text-[#4f46e5]">
            <StoreIcon size={28} />
          </div>
          <h1 className="mt-5 text-3xl font-semibold tracking-[-0.05em] text-[#131b2e] sm:text-5xl">
            Set up your store
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#464555]">
            Add the essentials once, then we&apos;ll take you straight into store operations.
          </p>
        </div>

        {step === 1 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <input
              type="text"
              value={form.storeName}
              onChange={(event) => setForm((current) => ({ ...current, storeName: event.target.value }))}
              placeholder="Store name"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            />
            <select
              value={form.category}
              onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            >
              {categoryOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <div className="md:col-span-2">
              <p className="mb-2 text-sm font-semibold text-[#131b2e]">{tx("Store type")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {vendorTypeOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, vendorType: option.value }))}
                    className={`rounded-2xl border px-4 py-3 text-left transition-colors ${
                      selectedVendorType === option.value
                        ? "border-[#4f46e5] bg-[#f4f1ff] text-[#131b2e]"
                        : "border-[#131b2e]/10 bg-white text-[#4c4863] hover:bg-[#faf9ff]"
                    }`}
                  >
                    <span className="block font-bold">{option.label}</span>
                    <span className="mt-1 block text-xs leading-5 text-[#464555]">{option.description}</span>
                  </button>
                ))}
              </div>
            </div>
            <textarea
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value.slice(0, 200) }))}
              placeholder="Short store description"
              className="min-h-[120px] rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none md:col-span-2"
            />
            <input
              type="text"
              value={form.phone}
              onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              placeholder="Store phone number"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            />
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="Store email"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            />
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#777587]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search your store address"
                className="w-full rounded-2xl border border-[#131b2e]/10 py-3 pl-11 pr-4 focus:border-[#4f46e5] focus:outline-none"
              />
            </div>

            {searching ? <p className="text-sm text-[#464555]">{tx("Searching addresses...")}</p> : null}

            {searchResults.length ? (
              <div className="space-y-2">
                {searchResults.map((result) => (
                  <button
                    key={`${result.lat}-${result.lon}-${result.display_name}`}
                    type="button"
                    onClick={() => applyGeocodeResult(result)}
                    className="w-full rounded-2xl border border-[#4f46e5]/10 bg-[#faf9ff] px-4 py-3 text-left transition-colors hover:bg-[#f3f0ff]"
                  >
                    {result.display_name}
                  </button>
                ))}
              </div>
            ) : null}

            {locationMessage ? <p className="text-sm text-[#464555]">{locationMessage}</p> : null}

            <div className="overflow-hidden rounded-[28px] border border-[#4f46e5]/10">
              {mapPosition ? (
                <GoogleMap
                  center={mapPosition}
                  className="h-[320px] w-full"
                  markers={[{ position: mapPosition, label: "Store" }]}
                  circles={
                    mapPosition.accuracy
                      ? [
                          {
                            center: mapPosition,
                            radius: Math.max(Number(mapPosition.accuracy), 25),
                            pathOptions: {
                              fillColor: "#06b6d4",
                              fillOpacity: 0.1,
                              color: "#0284c7",
                              weight: 1,
                            },
                          },
                        ]
                      : []
                  }
                  draggableMarker
                  onMarkerDrag={(coords) =>
                    setForm((current) => ({
                      ...current,
                      address: {
                        formattedAddress: current.address?.formattedAddress || "Pinned store location",
                        coords: { lat: coords.lat, lng: coords.lon },
                      },
                    }))
                  }
                />
              ) : (
                <div className="grid h-[320px] place-items-center bg-[#f2f3ff] px-6 text-center">
                  <div>
                    <MapPin className="mx-auto text-[#4f46e5]" size={28} />
                    <p className="mt-3 text-sm font-semibold text-[#131b2e]">
                      {locatingStore ? "Finding your precise location..." : "Search your store address"}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-[#464555]">
                      {locatingStore
                        ? "The map will center on your GPS position instead of a preselected city."
                        : "No random city is selected. Pick an address result to place the map pin."}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#f2f3ff] px-4 py-3 text-sm text-[#4b4484]">
              <span className="font-semibold">{tx("Selected address:")}</span>{" "}
              {form.address?.formattedAddress || "Search for an address or drag the pin to the exact storefront."}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-3">
            {form.hours.map((entry, index) => (
              <div
                key={entry.day}
                className="grid gap-3 rounded-2xl border border-[#131b2e]/8 bg-[#faf9ff] px-4 py-3 sm:grid-cols-[80px_100px_1fr_1fr]"
              >
                <p className="font-semibold text-[#131b2e]">{entry.day}</p>
                <label className="flex items-center gap-2 text-sm text-[#464555]">
                  <input
                    type="checkbox"
                    checked={entry.enabled}
                    onChange={(event) => handleHourChange(index, { enabled: event.target.checked })}
                  />
                  Open
                </label>
                <input
                  type="time"
                  value={entry.open}
                  disabled={!entry.enabled}
                  onChange={(event) => handleHourChange(index, { open: event.target.value })}
                  className="rounded-xl border border-[#131b2e]/10 px-3 py-2 focus:border-[#4f46e5] focus:outline-none disabled:opacity-50"
                />
                <input
                  type="time"
                  value={entry.close}
                  disabled={!entry.enabled}
                  onChange={(event) => handleHourChange(index, { close: event.target.value })}
                  className="rounded-xl border border-[#131b2e]/10 px-3 py-2 focus:border-[#4f46e5] focus:outline-none disabled:opacity-50"
                />
              </div>
            ))}
          </div>
        ) : null}

        {step === 4 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <input
              type="text"
              value={form.firstProduct.name}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  firstProduct: { ...current.firstProduct, name: event.target.value },
                }))
              }
              placeholder="Product name"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            />
            <input
              type="number"
              value={form.firstProduct.price}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  firstProduct: { ...current.firstProduct, price: event.target.value },
                }))
              }
              placeholder="Price"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            />
            <input
              type="text"
              value={form.firstProduct.category}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  firstProduct: { ...current.firstProduct, category: event.target.value },
                }))
              }
              placeholder="Category"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            />
            <input
              type="number"
              value={form.firstProduct.stockQty}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  firstProduct: { ...current.firstProduct, stockQty: event.target.value },
                }))
              }
              placeholder="Stock quantity"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none"
            />
            <input
              type="url"
              value={form.firstProduct.imageUrl}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  firstProduct: { ...current.firstProduct, imageUrl: event.target.value },
                }))
              }
              placeholder="Optional image URL"
              className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 focus:border-[#4f46e5] focus:outline-none md:col-span-2"
            />
          </div>
        ) : null}

        <div className={`mt-8 flex flex-col items-start gap-3 ${step === 5 ? "max-w-xl" : "sm:flex-row sm:justify-between"}`}>
          <button
            type="button"
            onClick={() => setStep((current) => Math.max(1, current - 1))}
            className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-[#131b2e]/10 bg-white px-5 py-3 text-sm font-semibold text-[#131b2e] transition-colors hover:bg-[#f2f3ff] disabled:cursor-not-allowed disabled:opacity-45"
            disabled={step === 1 || submitting}
          >
            Back
          </button>

          <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-start">
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((current) => Math.min(5, current + 1))}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-[#4f46e5] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd]"
              >
                Continue
              </button>
            ) : step === 4 ? (
              <>
                <button
                  type="button"
                  onClick={() => goLive(true)}
                  disabled={submitting}
                  className="rounded-2xl border border-[#131b2e]/10 bg-white px-5 py-3 text-sm font-semibold text-[#131b2e] transition-colors hover:bg-[#f2f3ff] disabled:opacity-60"
                >
                  Go Live Without Catalog
                </button>
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  disabled={submitting}
                  className="inline-flex items-center justify-center rounded-2xl bg-[#4f46e5] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd] disabled:opacity-60"
                >
                  {submitting ? <Loader2 size={16} className="mr-2 animate-spin" /> : null}
                  {activationDueToday === 0 ? "Review Free Activation" : "Review Activation Fee"}
                </button>
              </>
            ) : (
              <div className="w-full rounded-[28px] border border-[#131b2e]/10 bg-white p-5 shadow-[0_18px_42px_rgba(30,22,51,0.08)] sm:w-[420px]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold">{tx("Activate Your Store")}</h2>
                    <p className="mt-1 text-sm text-[#464555]">
                      {activationDueToday === 0
                        ? isBigStore && launchFreeEnabled
                          ? `New vendor offer active ${LAUNCH_OFFER_DATES}.`
                          : "Kirana launch access is currently free."
                        : "One-time, non-refundable platform access fee"}
                    </p>
                  </div>
                  {launchFreeEnabled ? (
                    <span className="rounded-full bg-[#ecfdf3] px-3 py-1 text-xs font-bold text-[#16a34a]">
                      Limited time offer
                    </span>
                  ) : null}
                </div>
                <div className="mt-4 space-y-2 text-sm">
                  {activationDueToday === 0 ? (
                    <>
                      <div className="flex items-baseline justify-between rounded-2xl bg-[#f7fdf8] px-4 py-3">
                        <span className="text-[#464555]">
                          {isBigStore ? (
                            <>
                              <span className="font-mono line-through text-[#9ca3af]">₹499</span>{" "}
                              for your first working month
                            </>
                          ) : (
                            "Kirana activation"
                          )}
                        </span>
                        <b className="text-2xl font-bold text-[#22c55e]">{tx("FREE")}</b>
                      </div>
                      <p className="text-sm font-semibold text-[#131b2e]">
                        {isBigStore
                          ? "₹499/month after the first working month when subscriptions are enabled."
                          : "Kirana subscription billing is currently disabled for launch."}
                      </p>
                      <div className="grid gap-2 rounded-2xl bg-[#faf9ff] p-4 text-[#4b4484]">
                        {[
                          "Your store listed on BlipOut",
                          "Unlimited orders",
                          "Razorpay payout setup for direct seller payments",
                          "Customer reviews & ratings",
                          "WhatsApp order notifications",
                        ].map((item) => (
                          <div key={item} className="flex gap-2">
                            <span className="font-bold text-[#22c55e]">✓</span>
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                      <div className="border-t pt-2 flex justify-between text-base"><span>{tx("Due today")}</span><b className="font-mono">₹0.00</b></div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between"><span>{tx("Platform access fee")}</span><b className="font-mono">₹{activationBase.toFixed(2)}</b></div>
                      <div className="flex justify-between"><span>{tx("GST @ 18%")}</span><b className="font-mono">₹{activationGst.toFixed(2)}</b></div>
                      <div className="border-t pt-2 flex justify-between text-base"><span>{tx("Total")}</span><b className="font-mono">₹{activationAmount.toFixed(2)}</b></div>
                    </>
                  )}
                </div>
                <p className="mt-3 text-xs text-[#464555]">
                  {launchFreeEnabled
                    ? "Your store setup is saved now. This offer is controlled by BlipOut launch settings."
                    : "The activation fee is non-refundable. Your store goes live immediately after successful payment."}
                </p>
                <button
                  type="button"
                  onClick={activationDueToday === 0 ? () => goLive(false) : payAndGoLive}
                  disabled={submitting}
                  className="mt-4 min-h-12 w-full rounded-2xl bg-[#4f46e5] px-5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {submitting ? <Loader2 size={16} className="mr-2 inline animate-spin" /> : null}
                  {activationDueToday === 0 ? "Activate Free & Continue" : `Pay ₹${activationDueToday.toFixed(0)} & Continue`}
                </button>
              </div>
            )}
          </div>
        </div>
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
