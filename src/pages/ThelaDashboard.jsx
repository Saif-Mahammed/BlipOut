import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Wallet,
} from "lucide-react";
import {
  createRazorpayOrder,
  createThelaProduct,
  deleteThelaProduct,
  getProductReservations,
  getPublicConfig,
  getThelaPayoutSetup,
  getThelaProducts,
  getThelaFollowers,
  getThelaStopRequests,
  getWalletSummary,
  getWalletWithdrawalRequests,
  renewThelaSubscription,
  requestWalletWithdrawal,
  startThelaBroadcast,
  updateThelaBroadcast,
  stopThelaBroadcast,
  updateThelaPayoutSetup,
  updateThelaStopRequest,
} from "@/lib/api";
import { USER_ROLES } from "@/lib/app-config";
import { useClerk, useUser } from "@/lib/auth-hooks";
import { Circle, MapContainer, Marker, Popup } from "@/components/MapPrimitives";
import BackToTop from "@/components/BackToTop";
import { AppShellTopBar, MobileBottomNav } from "@/components/AppShell";
import { getDashboardGreeting } from "@/lib/greeting";

const tabs = ["Go Live", "Stop Requests", "Inventory", "Earnings", "Access"];
const LAUNCH_OFFER_ENDS_AT = Date.UTC(2026, 5, 15, 18, 29, 59, 999);
function isFreeMonthOfferActive(platformConfig = {}) {
  return (
    Date.now() <= LAUNCH_OFFER_ENDS_AT &&
    platformConfig.free_month_is_back_enabled === true &&
    platformConfig.thela_first_working_month_free_enabled === true
  );
}

async function loadRazorpayCheckout() {
  if (typeof window === "undefined") return false;
  if (window.Razorpay) return true;
  const existingScript = document.querySelector('script[data-razorpay-checkout="true"]');
  if (existingScript) {
    await new Promise((resolve, reject) => {
      if (window.Razorpay) {
        resolve();
        return;
      }
      existingScript.addEventListener("load", resolve, { once: true });
      existingScript.addEventListener("error", reject, { once: true });
    });
    return Boolean(window.Razorpay);
  }
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpayCheckout = "true";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Razorpay checkout failed to load."));
    document.body.appendChild(script);
  });
  return Boolean(window.Razorpay);
}

function formatDate(value) {
  if (!value) return "Not set";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function currency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function createThelaCartIcon(isLive) {
  const bodyColor = isLive ? "#f59e0b" : "#4f46e5";
  const canopyColor = isLive ? "#facc15" : "#c4b5fd";
  return {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#131b2e" flood-opacity=".22"/></filter><g filter="url(#s)"><circle cx="36" cy="36" r="27" fill="white"/><path d="M18 28h36l-5-10H23z" fill="${canopyColor}"/><path d="M21 29h30v19H21z" rx="4" fill="${bodyColor}"/><path d="M51 35h7v13h-7z" fill="${bodyColor}"/><circle cx="27" cy="52" r="5" fill="#131b2e"/><circle cx="51" cy="52" r="5" fill="#131b2e"/><path d="M27 22v26M45 22v26" stroke="#131b2e" stroke-width="3" stroke-linecap="round"/></g></svg>`
    )}`,
    scaledSize: { width: 48, height: 48 },
    anchor: { x: 24, y: 48 },
  };
}

function EmptyState({ title, body }) {
  return (
    <div className="rounded-[28px] border border-[#131b2e]/10 bg-[#faf9ff] px-5 py-10 text-center">
      <p className="text-lg font-semibold text-[#131b2e]">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#464555]">{body}</p>
    </div>
  );
}

export default function ThelaDashboard() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const [activeTab, setActiveTab] = useState("Go Live");
  const [isLive, setIsLive] = useState(false);
  const [followers, setFollowers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [items, setItems] = useState([]);
  const [newItem, setNewItem] = useState({ name: "", price: "", stock: "" });
  const [reservations, setReservations] = useState([]);
  const [payoutSetup, setPayoutSetup] = useState(null);
  const [payoutDraft, setPayoutDraft] = useState({
    razorpayRouteAccountId: "",
    payoutAccountName: "",
    payoutUpiId: "",
    bankAccountNumber: "",
    ifsc: "",
  });
  const [payoutSaving, setPayoutSaving] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [withdrawalMethod, setWithdrawalMethod] = useState("upi");
  const [withdrawalAccount, setWithdrawalAccount] = useState("");
  const [withdrawalLoading, setWithdrawalLoading] = useState(false);
  const [withdrawalMsg, setWithdrawalMsg] = useState(null);
  const [withdrawalHistory, setWithdrawalHistory] = useState([]);
  const [broadcastLocation, setBroadcastLocation] = useState(null);
  const watchIdRef = useRef(null);
  const [platformConfig, setPlatformConfig] = useState({});
  const expiresAt = user?.subscription_expires_at || user?.publicMetadata?.subscriptionExpiresAt;
  const active = !expiresAt || new Date(expiresAt) > new Date();
  const freeMonthOfferActive = isFreeMonthOfferActive(platformConfig);
  const vendorName = user?.fullName || user?.firstName || "Vendor";

  const load = useCallback(async () => {
    const [
      followerResult,
      requestResult,
      walletResult,
      productResult,
      reservationResult,
      payoutResult,
    ] = await Promise.allSettled([
      getThelaFollowers(),
      getThelaStopRequests(),
      getWalletSummary(USER_ROLES.THELA_VENDOR),
      getThelaProducts(USER_ROLES.THELA_VENDOR),
      getProductReservations({ limit: 20 }, USER_ROLES.THELA_VENDOR),
      getThelaPayoutSetup(USER_ROLES.THELA_VENDOR),
    ]);
    if (followerResult.status === "fulfilled") setFollowers(followerResult.value?.data || []);
    if (requestResult.status === "fulfilled") setRequests(requestResult.value?.data || []);
    if (walletResult.status === "fulfilled") setWallet(walletResult.value?.data || null);
    if (productResult.status === "fulfilled") {
      setItems((productResult.value?.data || []).map((item) => ({
        id: item.id,
        name: item.name,
        price: Number(item.price),
        stock: Number(item.stock_qty),
        backendId: item.id,
      })));
    }
    if (reservationResult.status === "fulfilled") setReservations(reservationResult.value?.data || []);
    if (payoutResult.status === "fulfilled") {
      const setup = payoutResult.value?.data || null;
      setPayoutSetup(setup);
      setPayoutDraft((current) => ({
        ...current,
        razorpayRouteAccountId: setup?.razorpayRouteAccountId || current.razorpayRouteAccountId,
        payoutAccountName: setup?.payoutAccountName || current.payoutAccountName,
        payoutUpiId: setup?.payoutUpiId || current.payoutUpiId,
      }));
      setWithdrawalAccount((prev) => prev || setup?.payoutUpiId || "");
    }
    getWalletWithdrawalRequests(USER_ROLES.THELA_VENDOR)
      .then((result) => setWithdrawalHistory(Array.isArray(result?.data) ? result.data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    getPublicConfig()
      .then((response) => {
        if (alive) setPlatformConfig(response?.data?.platformConfig || {});
      })
      .catch(() => {
        if (alive) setPlatformConfig({});
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab !== "Stop Requests") return undefined;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        load();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [activeTab, load]);

  const goLive = () => {
    if (!navigator.geolocation) {
      setErrorMsg("Location is not available on this device.");
      return;
    }
    const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        try {
          await startThelaBroadcast({ lat, lon });
          setBroadcastLocation({ lat, lon });
          setIsLive(true);
          setErrorMsg("");
          setSuccessMsg("You are live. Nearby customers can now see your location.");

          // Continuously update position as vendor moves
          let consecutiveFailures = 0;
          watchIdRef.current = navigator.geolocation.watchPosition(
            (pos) => {
              const nextLat = pos.coords.latitude;
              const nextLon = pos.coords.longitude;
              setBroadcastLocation({ lat: nextLat, lon: nextLon });
              updateThelaBroadcast({ lat: nextLat, lon: nextLon })
                .then(() => { consecutiveFailures = 0; })
                .catch(() => {
                  consecutiveFailures += 1;
                  if (consecutiveFailures >= 3) {
                    setErrorMsg("Location broadcast is having trouble reaching the server. Your live status may be stale — try going offline and back online.");
                  }
                });
            },
            () => {},
            options,
          );
        } catch (err) {
          setSuccessMsg("");
          setErrorMsg(err.message || "Could not start broadcast. Please try again.");
        }
      },
      () => setErrorMsg("Location permission is required before going live."),
      options,
    );
  };

  const stopLive = async () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    try {
      await stopThelaBroadcast();
      setIsLive(false);
      setBroadcastLocation(null);
      setErrorMsg("");
      setSuccessMsg("Live broadcast stopped.");
    } catch (err) {
      setSuccessMsg("");
      setErrorMsg(err.message || "Could not stop broadcast. Try again.");
    }
  };

  const renew = async () => {
    try {
      const orderResponse = await createRazorpayOrder({ type: "thela" }, USER_ROLES.THELA_VENDOR);
      const order = orderResponse?.data || {};
      const ready = await loadRazorpayCheckout();
      if (!ready || !window.Razorpay) {
        setErrorMsg("Payment checkout is not available right now.");
        return;
      }
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency || "INR",
        order_id: order.orderId,
        name: "BlipOut",
        description: "Vendor access renewal",
        handler: async (payment) => {
          await renewThelaSubscription(payment);
          setErrorMsg("");
          setSuccessMsg("Access renewed.");
          load();
        },
      });
      checkout.open();
    } catch (error) {
      setSuccessMsg("");
      setErrorMsg(error.message || "Could not start renewal.");
    }
  };

  const earnings = useMemo(() => {
    const balance = Number(wallet?.wallet?.current_balance || wallet?.balance || 0);
    return { total: balance };
  }, [wallet]);

  const addItem = async (event) => {
    event.preventDefault();
    try {
      await createThelaProduct(
        {
          name: newItem.name.trim(),
          price: Number(newItem.price),
          stock_qty: Number(newItem.stock),
        },
        USER_ROLES.THELA_VENDOR
      );
      setNewItem({ name: "", price: "", stock: "" });
      setErrorMsg("");
      setSuccessMsg("Catalog item added.");
      await load();
    } catch (err) {
      setSuccessMsg("");
      setErrorMsg(err.message || "Could not add that item.");
    }
  };

  const removeItem = async (item) => {
    try {
      await deleteThelaProduct(item.backendId, USER_ROLES.THELA_VENDOR);
      setErrorMsg("");
      setSuccessMsg("Catalog item deleted.");
      await load();
    } catch (err) {
      setSuccessMsg("");
      setErrorMsg(err.message || "Could not delete that item.");
    }
  };

  const savePayoutSetup = async () => {
    setPayoutSaving(true);
    try {
      const response = await updateThelaPayoutSetup(payoutDraft, USER_ROLES.THELA_VENDOR);
      setPayoutSetup(response?.data || null);
      setSuccessMsg("Razorpay seller payout setup saved.");
      setErrorMsg("");
    } catch (err) {
      setSuccessMsg("");
      setErrorMsg(err.message || "Could not save payout setup.");
    } finally {
      setPayoutSaving(false);
    }
  };

  const handleWithdraw = async () => {
    const amtNum = Number(withdrawalAmount);
    const balance = Number(wallet?.wallet?.current_balance || wallet?.balance || 0);
    if (!amtNum || amtNum < 10) { setWithdrawalMsg({ type: "error", text: "Minimum withdrawal is ₹10." }); return; }
    if (amtNum > balance) { setWithdrawalMsg({ type: "error", text: "Insufficient wallet balance." }); return; }
    if (!withdrawalAccount.trim()) { setWithdrawalMsg({ type: "error", text: "Enter your UPI ID or bank account." }); return; }
    setWithdrawalLoading(true);
    setWithdrawalMsg(null);
    try {
      await requestWalletWithdrawal({ amount: amtNum, method: withdrawalMethod, accountDetail: withdrawalAccount.trim() }, USER_ROLES.THELA_VENDOR);
      setWithdrawalMsg({ type: "success", text: `₹${amtNum.toLocaleString("en-IN")} withdrawal requested. Processing within 1–2 business days.` });
      setWithdrawalAmount("");
      getWalletWithdrawalRequests(USER_ROLES.THELA_VENDOR)
        .then((result) => setWithdrawalHistory(Array.isArray(result?.data) ? result.data : []))
        .catch(() => {});
    } catch (err) {
      setWithdrawalMsg({ type: "error", text: err.message || "Withdrawal failed." });
    } finally {
      setWithdrawalLoading(false);
    }
  };

  const stats = [
    { label: "Followers", value: followers.length, icon: Activity },
    { label: "Pending stops", value: requests.length, icon: Clock },
    { label: "Seller payout", value: payoutSetup?.payoutSetupStatus === "active" ? "Ready" : "Setup needed", icon: Wallet },
  ];
  const vendorSetupChecklist = useMemo(
    () => [
      {
        label: "Access active",
        detail: active ? `Available until ${formatDate(expiresAt)}` : "Renew access before broadcasting.",
        done: active,
        tab: "Access",
        cta: active ? "View access" : "Renew",
        icon: CheckCircle2,
      },
      {
        label: "Seller payout",
        detail: payoutSetup?.payoutSetupStatus === "active" ? "Razorpay seller payout is ready." : "Add payout details for clean money flow.",
        done: payoutSetup?.payoutSetupStatus === "active",
        tab: "Earnings",
        cta: "Setup payout",
        icon: Wallet,
      },
      {
        label: "Mobile catalog",
        detail: items.length ? `${items.length} item${items.length === 1 ? "" : "s"} listed.` : "Add at least one real item.",
        done: items.length > 0,
        tab: "Inventory",
        cta: "Add item",
        icon: Plus,
      },
      {
        label: "Broadcast location",
        detail: isLive ? "Customers can discover your live radius." : "Go live only when you are available.",
        done: isLive || Boolean(broadcastLocation),
        tab: "Go Live",
        cta: isLive ? "View live map" : "Go live",
        icon: Radio,
      },
      {
        label: "Stop requests",
        detail: requests.length ? `${requests.length} customer request${requests.length === 1 ? "" : "s"} waiting.` : "Incoming customer stop requests land here.",
        done: requests.length > 0,
        tab: "Stop Requests",
        cta: "Review requests",
        icon: Clock,
      },
    ],
    [active, broadcastLocation, expiresAt, isLive, items.length, payoutSetup?.payoutSetupStatus, requests.length],
  );

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_72%)] px-4 py-5 pb-24 text-[#131b2e] sm:px-6">
      <AppShellTopBar />
      <section className="mx-auto max-w-7xl">
        <header className="rounded-[32px] border border-[#131b2e]/10 bg-white/92 p-5 shadow-[0_24px_70px_rgba(30,22,51,0.08)] sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#4f46e5]">Vendor dashboard</p>
              <h1 className="mt-2 text-3xl font-semibold sm:text-5xl">
                {getDashboardGreeting(vendorName, "vendor")}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[#464555]">
                Broadcast your location, handle stop requests, review wallet activity, and keep your mobile catalog tidy.
              </p>
            </div>
            <button className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#131b2e]/10 px-5 text-sm font-semibold transition-colors hover:bg-[#f2f3ff]" onClick={signOut}>
              <LogOut className="mr-2 size-4" /> Sign out
            </button>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {stats.map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-3xl border border-[#4f46e5]/10 bg-[#faf9ff] p-4">
                <Icon className="text-[#4f46e5]" size={20} />
                <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">{label}</p>
                <p className="mt-1 text-2xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
        </header>

        {successMsg ? (
          <div className="mt-4 rounded-2xl border border-[#1f8f4f]/20 bg-[#edf9f1] px-4 py-3 text-sm font-semibold text-[#1f8f4f]">
            {successMsg}
          </div>
        ) : null}
        {errorMsg ? (
          <div className="mt-4 rounded-2xl border border-[#fca5a5] bg-[#fff5f5] px-4 py-3 text-sm font-semibold text-[#dc2626]">
            {errorMsg}
          </div>
        ) : null}

        <section className="mt-5 rounded-[32px] border border-[#131b2e]/10 bg-white/92 p-5 shadow-[0_18px_46px_rgba(30,22,51,0.06)] sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">Setup checklist</p>
              <h2 className="mt-1 text-2xl font-semibold">Broadcast, payments, and requests in one flow</h2>
            </div>
            <p className="text-sm font-semibold text-[#464555]">
              {vendorSetupChecklist.filter((item) => item.done).length}/{vendorSetupChecklist.length} complete
            </p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {vendorSetupChecklist.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setActiveTab(item.tab)}
                  className="min-h-[132px] rounded-[24px] border border-[#4f46e5]/10 bg-[#faf9ff] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#4f46e5]/25 hover:shadow-[0_14px_30px_rgba(30,22,51,0.08)] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/25"
                >
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${item.done ? "bg-[#e9f8ef] text-[#1f8f4f]" : "bg-[#fff7e8] text-[#b66b07]"}`}>
                    {item.done ? <CheckCircle2 size={17} /> : <Icon size={17} />}
                  </span>
                  <span className="mt-3 block text-sm font-semibold">{item.label}</span>
                  <span className="mt-1 block text-xs leading-5 text-[#464555]">{item.detail}</span>
                  <span className="mt-2 inline-flex text-xs font-bold text-[#4f46e5]">{item.cta}</span>
                </button>
              );
            })}
          </div>
        </section>

        <nav aria-label="Main navigation" className="mt-5 flex gap-2 overflow-x-auto rounded-[24px] border border-[#131b2e]/10 bg-white/80 p-2 shadow-[0_16px_40px_rgba(30,22,51,0.06)]">
          {tabs.map((tab) => (
            <button
              key={tab}
              className={`min-h-11 shrink-0 rounded-2xl px-4 text-sm font-semibold transition-colors ${
                activeTab === tab ? "bg-[#4f46e5] text-white" : "text-[#464555] hover:bg-[#f2f3ff] hover:text-[#131b2e]"
              }`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </nav>

        <section className="mt-5 rounded-[32px] border border-[#131b2e]/10 bg-white/94 p-5 shadow-[0_24px_70px_rgba(30,22,51,0.08)] sm:p-6">
          {activeTab === "Go Live" ? (
            <div className="grid gap-6 lg:grid-cols-[1fr_0.95fr]">
              <div>
                <span className={`inline-flex rounded-full px-4 py-2 text-sm font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                  {active ? `Active until ${formatDate(expiresAt)}` : "Access expired"}
                </span>
                <h2 className="mt-5 text-3xl font-semibold leading-tight">Go live when you are ready to serve nearby customers.</h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-[#464555]">
                  Your location is shared only while the broadcast is active. Customers nearby can send a stop request from their app.
                </p>
                <div className="mt-7">
                  {isLive ? (
                    <button className="inline-flex min-h-14 items-center rounded-full bg-[#dc2626] px-7 text-base font-semibold text-white" onClick={stopLive}>
                      <Radio className="mr-2 size-5" /> Stop broadcast
                    </button>
                  ) : (
                    <button disabled={!active} className="inline-flex min-h-14 items-center rounded-full bg-[#0f766e] px-7 text-base font-semibold text-white disabled:opacity-50" onClick={goLive}>
                      <MapPin className="mr-2 size-5" /> Go live
                    </button>
                  )}
                </div>
              </div>
              <div className="rounded-[28px] border border-[#4f46e5]/10 bg-[#faf9ff] p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">Broadcast status</p>
                <div className="mt-5 flex items-center gap-3">
                  <span className={`h-3 w-3 rounded-full ${isLive ? "bg-emerald-500" : "bg-[#d1d5db]"}`} />
                  <p className="text-lg font-semibold">{isLive ? "Live now" : "Not broadcasting"}</p>
                </div>
                <p className="mt-3 text-sm leading-6 text-[#464555]">
                  {isLive ? "Nearby customers can discover you and request a stop." : "Start a broadcast only when you are physically available."}
                </p>
                <div className="mt-5 overflow-hidden rounded-[24px] border border-[#4f46e5]/10 bg-white">
                  {broadcastLocation ? (
                    <MapContainer
                      center={[broadcastLocation.lat, broadcastLocation.lon]}
                      zoom={13}
                      style={{ height: 280, width: "100%" }}
                    >
                      <Marker
                        position={[broadcastLocation.lat, broadcastLocation.lon]}
                        icon={createThelaCartIcon(isLive)}
                        animation={isLive ? "bounce" : undefined}
                        label="Cart"
                        title={isLive ? "Live push-cart vendor" : "Push-cart vendor"}
                      >
                        <Popup>Current broadcast location</Popup>
                      </Marker>
                      <Circle
                        center={[broadcastLocation.lat, broadcastLocation.lon]}
                        radius={3000}
                        pathOptions={{ color: "#4f46e5", fillColor: "#4f46e5", fillOpacity: 0.12 }}
                      />
                    </MapContainer>
                  ) : (
                    <div className="grid h-[280px] place-items-center px-6 text-center text-sm font-semibold text-[#464555]">
                      Start broadcasting to show your live 3km customer radius.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "Stop Requests" ? (
            <div className="space-y-4">
              <button className="inline-flex min-h-11 items-center rounded-full border border-[#131b2e]/10 px-4 text-sm font-semibold hover:bg-[#f2f3ff]" onClick={load}>
                <RefreshCw className="mr-2 size-4" /> Refresh
              </button>
              {requests.length ? requests.map((request) => (
                <div key={request.id} className="rounded-[24px] border border-[#131b2e]/10 p-4">
                  <p className="font-semibold">{request.customer_name || "Customer"}</p>
                  <p className="text-sm text-[#464555]">{formatDate(request.created_at)}</p>
                  <button className="mt-3 min-h-11 rounded-full bg-[#4f46e5] px-5 text-sm font-semibold text-white" onClick={() => updateThelaStopRequest(request.id, { status: "acknowledged" }).then(load).catch((err) => setErrorMsg(err.message || "Could not update stop request."))}>
                    On my way
                  </button>
                </div>
              )) : <EmptyState title="No pending stop requests" body="When nearby customers ask you to stop, their requests will appear here." />}
            </div>
          ) : null}

          {activeTab === "Inventory" ? (
            <div>
              <form className="grid gap-3 rounded-[24px] border border-[#131b2e]/10 p-4 md:grid-cols-[1fr_140px_140px_auto]" onSubmit={addItem}>
                <input
                  className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 text-sm focus:border-[#4f46e5] focus:outline-none"
                  value={newItem.name}
                  onChange={(event) => setNewItem((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Item name"
                  required
                />
                <input
                  className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 text-sm focus:border-[#4f46e5] focus:outline-none"
                  min="0"
                  step="0.01"
                  type="number"
                  inputMode="decimal"
                  value={newItem.price}
                  onChange={(event) => setNewItem((current) => ({ ...current, price: event.target.value }))}
                  placeholder="Price"
                  required
                />
                <input
                  className="rounded-2xl border border-[#131b2e]/10 px-4 py-3 text-sm focus:border-[#4f46e5] focus:outline-none"
                  min="0"
                  step="1"
                  type="number"
                  inputMode="numeric"
                  value={newItem.stock}
                  onChange={(event) => setNewItem((current) => ({ ...current, stock: event.target.value }))}
                  placeholder="Stock"
                  required
                />
                <button className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#4f46e5] px-5 text-sm font-semibold text-white" type="submit">
                  <Plus className="mr-2 size-4" /> Add item
                </button>
              </form>
              <div className="mt-4 grid gap-3">
                {items.length ? items.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 rounded-[24px] border border-[#131b2e]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-sm text-[#464555]">{currency(item.price)} · Stock {item.stock}</p>
                    </div>
                    <button className="min-h-10 rounded-full border border-[#dc2626]/20 px-4 text-sm font-semibold text-[#dc2626]" type="button" onClick={() => removeItem(item)}>
                      Delete
                    </button>
                  </div>
                )) : <EmptyState title="No catalog items yet" body="Add the first item when your real catalog is ready. Empty catalogs stay private and clean." />}
              </div>
              <div className="mt-6 rounded-[24px] border border-[#131b2e]/10 p-4">
                <p className="font-semibold">Reservation requests</p>
                <p className="mt-1 text-sm text-[#464555]">Customers can pre-book low-stock or sold-out items from your mobile catalog.</p>
                <div className="mt-4 grid gap-3">
                  {reservations.length ? reservations.map((reservation) => (
                    <div key={reservation.id} className="rounded-2xl bg-[#faf9ff] px-4 py-3">
                      <p className="font-semibold">{reservation.product_name}</p>
                      <p className="text-sm text-[#464555]">
                        {reservation.customer_name || "Customer"} reserved {reservation.quantity} · stock {reservation.product_stock_qty}
                      </p>
                    </div>
                  )) : (
                    <p className="rounded-2xl bg-[#faf9ff] px-4 py-3 text-sm text-[#464555]">No reservations yet.</p>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "Earnings" ? (
            <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
              <div className="space-y-4">
                <div className="rounded-[24px] border border-[#131b2e]/10 p-5">
                  <Wallet className="mb-4 text-[#4f46e5]" />
                  <p className="text-sm text-[#464555]">Wallet balance</p>
                  <p className="mt-1 text-2xl font-semibold">{currency(earnings.total)}</p>
                  <p className="mt-3 text-sm text-[#464555]">New customer payments require Razorpay Route payout setup.</p>
                </div>
                <div className="rounded-[24px] border border-[#131b2e]/10 p-5">
                  <p className="font-semibold text-[#131b2e]">Withdraw from wallet</p>
                  <p className="mt-1 text-sm text-[#464555]">
                    Available: <span className="font-semibold text-[#131b2e]">₹{earnings.total.toLocaleString("en-IN")}</span>
                  </p>
                  <div className="mt-3 space-y-2">
                    <input
                      type="number"
                      min="10"
                      max={earnings.total}
                      value={withdrawalAmount}
                      onChange={(e) => setWithdrawalAmount(e.target.value)}
                      placeholder="Amount (₹)"
                      className="w-full rounded-2xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                    />
                    <select
                      value={withdrawalMethod}
                      onChange={(e) => setWithdrawalMethod(e.target.value)}
                      className="w-full rounded-2xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                    >
                      <option value="upi">UPI</option>
                      <option value="bank">Bank transfer (NEFT/IMPS)</option>
                    </select>
                    <input
                      type="text"
                      value={withdrawalAccount}
                      onChange={(e) => setWithdrawalAccount(e.target.value)}
                      placeholder={withdrawalMethod === "upi" ? "yourname@upi" : "Account number"}
                      className="w-full rounded-2xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                    />
                  </div>
                  {withdrawalMsg && (
                    <div className={`mt-2 rounded-xl px-4 py-2 text-sm font-medium ${withdrawalMsg.type === "success" ? "bg-[#edf9f1] text-[#1f8f4f]" : "bg-[#fff5f5] text-[#dc2626]"}`}>
                      {withdrawalMsg.text}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={withdrawalLoading || earnings.total < 10}
                    onClick={handleWithdraw}
                    className="mt-3 min-h-11 w-full rounded-full bg-[#4f46e5] px-5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {withdrawalLoading ? "Requesting..." : "Request withdrawal"}
                  </button>
                </div>
                {withdrawalHistory.length > 0 && (
                  <div className="rounded-[24px] border border-[#131b2e]/10 p-5">
                    <p className="font-semibold text-[#131b2e]">Withdrawal history</p>
                    <div className="mt-3 divide-y divide-[#f2f3ff]">
                      {withdrawalHistory.map((txn) => {
                        const reqStatus = txn.request_status || txn.status || "pending";
                        const statusLabel = reqStatus === "processed" ? "Sent" : reqStatus === "rejected" ? "Rejected" : "Pending";
                        const statusCls = reqStatus === "processed" ? "bg-[#edf9f1] text-[#1f8f4f]" : reqStatus === "rejected" ? "bg-[#fff5f5] text-[#dc2626]" : "bg-[#fff8e6] text-[#92600a]";
                        const utr = txn.admin_note?.startsWith("UTR:") ? txn.admin_note : null;
                        return (
                          <div key={txn.id} className="py-3 space-y-1">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-[#131b2e]">₹{Number(txn.amount).toLocaleString("en-IN")}</p>
                                {txn.account_detail && (
                                  <p className="text-xs text-[#777587]">{(txn.method || "upi").toUpperCase()} · {txn.account_detail}</p>
                                )}
                                <p className="text-xs text-[#777587]">
                                  {txn.created_at ? new Date(txn.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""}
                                </p>
                              </div>
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusCls}`}>{statusLabel}</span>
                            </div>
                            {utr && (
                              <p className="text-xs font-mono text-[#1f8f4f] bg-[#edf9f1] rounded-lg px-3 py-1.5">{utr}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="rounded-[24px] border border-[#131b2e]/10 p-5">
                <p className="font-semibold">Razorpay seller payout setup</p>
                <p className="mt-1 text-sm text-[#464555]">
                  Add your Route linked account id so customer payments can transfer to your seller account.
                </p>
                <div className="mt-3 inline-flex rounded-full bg-[#e2e7ff] px-3 py-1 text-xs font-semibold text-[#3525cd]">
                  {payoutSetup?.payoutSetupStatus === "active" ? "Route payout active" : "Route payout setup needed"}
                </div>
                <div className="mt-4 grid gap-3">
                  {[
                    ["razorpayRouteAccountId", "Razorpay linked account id", "acc_xxxxxxxxxxxxx"],
                    ["payoutAccountName", "Account holder name", "Full name as per bank"],
                    ["payoutUpiId", "UPI ID", "yourname@upi"],
                    ["bankAccountNumber", "Bank account number", payoutSetup?.payoutBankAccountLast4 ? `Saved ending ${payoutSetup.payoutBankAccountLast4}` : "Account number"],
                    ["ifsc", "IFSC", payoutSetup?.payoutIfscLast4 ? `Saved ending ${payoutSetup.payoutIfscLast4}` : "IFSC"],
                  ].map(([key, label, placeholder]) => (
                    <label key={key} className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                      {label}
                      <input
                        className="mt-1 w-full rounded-2xl border border-[#131b2e]/10 px-4 py-3 text-sm normal-case tracking-normal focus:border-[#4f46e5] focus:outline-none"
                        value={payoutDraft[key] || ""}
                        placeholder={placeholder}
                        onChange={(event) => setPayoutDraft((current) => ({ ...current, [key]: event.target.value }))}
                      />
                    </label>
                  ))}
                </div>
                <button
                  className="mt-4 min-h-12 rounded-full bg-[#4f46e5] px-6 text-sm font-semibold text-white disabled:opacity-60"
                  type="button"
                  disabled={payoutSaving}
                  onClick={savePayoutSetup}
                >
                  {payoutSaving ? "Saving..." : "Save payout setup"}
                </button>
              </div>
            </div>
          ) : null}

          {activeTab === "Access" ? (
            <div className="max-w-2xl">
              <CheckCircle2 className="mb-4 text-[#4f46e5]" />
              <h2 className="text-3xl font-semibold leading-tight">{active ? "Access active" : "Access expired"}</h2>
              {freeMonthOfferActive ? (
                <div className="mt-4 rounded-[24px] border border-[#22c55e]/20 bg-[#f7fdf8] p-5">
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#16a34a]">
                    New vendor offer
                  </span>
                  <p className="mt-4 text-sm text-[#464555]">
                    <span className="font-mono line-through text-[#9ca3af]">₹99/month</span>{" "}
                    <span className="text-2xl font-bold text-[#22c55e]">FREE</span>
                  </p>
                  <p className="mt-2 text-sm font-semibold text-[#131b2e]">
                    Free for your first working month from 15/05/2026 to 15/06/2026.
                  </p>
                </div>
              ) : null}
              <p className="mt-3 text-sm leading-6 text-[#464555]">Renewals keep location broadcasting enabled for nearby customers.</p>
              <button className="mt-6 min-h-12 rounded-full bg-[#4f46e5] px-6 text-sm font-semibold text-white" onClick={renew}>
                Renew - ₹99
              </button>
            </div>
          ) : null}
        </section>
      </section>
      <MobileBottomNav
        label="Small vendor mobile navigation"
        items={[
          { id: "Go Live", label: "Live", icon: <Radio size={17} /> },
          { id: "Stop Requests", label: "Stops", icon: <MapPin size={17} /> },
          { id: "Inventory", label: "Items", icon: <Plus size={17} /> },
          { id: "Earnings", label: "Earn", icon: <Wallet size={17} /> },
          { id: "Access", label: "Access", icon: <CheckCircle2 size={17} /> },
        ]}
        activeId={activeTab}
        onSelect={setActiveTab}
      />
      <BackToTop />
    </main>
  );
}
