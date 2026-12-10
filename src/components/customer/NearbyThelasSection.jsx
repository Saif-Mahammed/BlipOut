import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  Flame,
  Hand,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  RadioTower,
  RefreshCw,
  Wallet,
  Zap,
} from "lucide-react";
import {
  createThelaReservationRazorpayOrder,
  followThela,
  getFollowingThelas,
  getMyThelaReservations,
  getNearbyThelas,
  requestThelaStop,
  reserveThelaItem,
  unfollowThela,
} from "@/lib/api";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";

function loadRazorpayCheckoutScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser required"));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      if (existing.dataset.loaded === "error") {
        existing.remove();
      } else {
        existing.addEventListener("load", () => resolve(window.Razorpay), { once: true });
        existing.addEventListener("error", () => reject(new Error("Could not load Razorpay")), { once: true });
        return;
      }
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve(window.Razorpay);
    };
    script.onerror = () => {
      script.dataset.loaded = "error";
      reject(new Error("Could not load Razorpay"));
    };
    document.body.appendChild(script);
  });
}

export default function NearbyThelasSection({ userCoords, onWalletChanged, showToast }) {
  const [thelas, setThelas] = useState([]);
  const [selectedThelaId, setSelectedThelaId] = useState(null);
  const [myReservations, setMyReservations] = useState([]);
  const [followedIds, setFollowedIds] = useState(new Set());
  const [busyFollowId, setBusyFollowId] = useState(null);
  const [busyStopId, setBusyStopId] = useState(null);
  const [chatTarget, setChatTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reservingItemId, setReservingItemId] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [latestOtpBanner, setLatestOtpBanner] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [nearbyRes, myRes, followRes] = await Promise.all([
        getNearbyThelas(userCoords?.lat, userCoords?.lng),
        getMyThelaReservations().catch(() => ({ data: [] })),
        getFollowingThelas().catch(() => ({ data: [] })),
      ]);
      const list = Array.isArray(nearbyRes?.data?.data) ? nearbyRes.data.data : [];
      setThelas(list);
      setMyReservations(Array.isArray(myRes?.data) ? myRes.data : []);
      const followRows = Array.isArray(followRes?.data) ? followRes.data : [];
      setFollowedIds(new Set(followRows.map((r) => String(r.thela_user_id))));
    } catch {
      // Keep quiet if none live
    } finally {
      setLoading(false);
    }
  }, [userCoords?.lat, userCoords?.lng]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getQty = (itemId, maxStock) => {
    const raw = Number(quantities[itemId] ?? 1);
    return Math.min(Math.max(1, raw), Math.max(1, Number(maxStock || 1)));
  };

  const handleToggleFollow = async (thela) => {
    const id = String(thela.thela_user_id);
    const isFollowing = followedIds.has(id);
    setBusyFollowId(id);
    try {
      if (isFollowing) {
        await unfollowThela(id);
        setFollowedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        showToast?.(`Unsubscribed from ${thela.business_name} proximity alerts.`);
      } else {
        await followThela(id);
        setFollowedIds((prev) => new Set(prev).add(id));
        showToast?.(`You'll be notified when ${thela.business_name} comes within 100m!`);
      }
    } catch (err) {
      showToast?.(getFriendlyErrorMessage(err, "Could not update alert preference."), "error");
    } finally {
      setBusyFollowId(null);
    }
  };

  const handleRequestStop = async (thela) => {
    const id = String(thela.thela_user_id);
    setBusyStopId(id);
    try {
      const coords = userCoords?.lat != null && userCoords?.lng != null
        ? { latitude: userCoords.lat, longitude: userCoords.lng }
        : await new Promise((resolve, reject) => {
            if (!navigator?.geolocation) return reject(new Error("Location is required to request a stop."));
            navigator.geolocation.getCurrentPosition(
              (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
              () => reject(new Error("Allow location access so the cart knows where to stop.")),
              { enableHighAccuracy: true, timeout: 8000 },
            );
          });
      await requestThelaStop(id, coords);
      showToast?.(`Stop request sent to ${thela.business_name}!`);
    } catch (err) {
      showToast?.(getFriendlyErrorMessage(err, "Could not send stop request."), "error");
    } finally {
      setBusyStopId(null);
    }
  };

  const handleReserveWallet = async (item) => {
    const qty = getQty(item.id, item.stockQty);
    setReservingItemId(item.id);
    try {
      const res = await reserveThelaItem(item.id, { quantity: qty, paymentMethod: "wallet" });
      const data = res?.data;
      setLatestOtpBanner({
        otpCode: data?.otpCode,
        itemName: data?.itemName || item.name,
        thelaName: data?.thelaName || "Street Cart",
        quantity: qty,
        unit: item.unit,
      });
      showToast?.(`Reserved! Share OTP ${data?.otpCode} with the Thela seller at your door.`);
      onWalletChanged?.();
      await loadData();
    } catch (err) {
      showToast?.(getFriendlyErrorMessage(err, "Could not reserve with wallet."), "error");
    } finally {
      setReservingItemId(null);
    }
  };

  const handleReserveRazorpay = async (item) => {
    const qty = getQty(item.id, item.stockQty);
    setReservingItemId(item.id);
    try {
      const orderRes = await createThelaReservationRazorpayOrder(item.id, qty);
      const orderData = orderRes?.data;
      if (!orderData?.keyId || !orderData?.razorpayOrderId) {
        throw new Error("Payment gateway is not configured for reservations right now.");
      }
      const RazorpayCtor = await loadRazorpayCheckoutScript();
      await new Promise((resolve, reject) => {
        const rzp = new RazorpayCtor({
          key: orderData.keyId,
          amount: orderData.amountPaise,
          currency: "INR",
          name: "BlipOut Thela Reservation",
          description: `₹5 reservation fee for ${qty} ${item.unit} ${item.name}`,
          order_id: orderData.razorpayOrderId,
          handler: async (payment) => {
            try {
              const verifyRes = await reserveThelaItem(item.id, {
                quantity: qty,
                paymentMethod: "razorpay",
                razorpayOrderId: payment.razorpay_order_id,
                razorpayPaymentId: payment.razorpay_payment_id,
                razorpaySignature: payment.razorpay_signature,
              });
              const data = verifyRes?.data;
              setLatestOtpBanner({
                otpCode: data?.otpCode,
                itemName: data?.itemName || item.name,
                thelaName: data?.thelaName || "Street Cart",
                quantity: qty,
                unit: item.unit,
              });
              showToast?.(`Reserved! Share OTP ${data?.otpCode} with the Thela seller.`);
              await loadData();
              resolve();
            } catch (err) {
              reject(err);
            }
          },
          modal: {
            ondismiss: () => reject(new Error("Payment cancelled.")),
          },
        });
        rzp.on?.("payment.failed", (response) => {
          const reason = response?.error?.description || response?.error?.reason || "Payment failed.";
          reject(new Error(reason));
        });
        rzp.open();
      });
    } catch (err) {
      if (err?.message !== "Payment cancelled.") {
        showToast?.(getFriendlyErrorMessage(err, "Could not complete ₹5 reservation."), "error");
      }
    } finally {
      setReservingItemId(null);
    }
  };

  const activeReservations = myReservations.filter((r) => r.status === "reserved");

  if (!loading && thelas.length === 0 && activeReservations.length === 0 && !latestOtpBanner) {
    return null;
  }

  return (
    <section className="mb-8 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-2xl bg-[#f3e7db] text-[#1c1915]">
            <RadioTower className="size-4" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-[#1c1915]" style={{ fontFamily: "var(--font-display)" }}>
              Live Street Carts (Thelas)
            </h2>
            <p className="text-xs text-[#7b6558]">
              Get notified under 100m · Chat or voice call · Reserve fresh items for ₹5
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setLoading(true);
            loadData();
          }}
          disabled={loading}
          className="min-h-10 rounded-full border-[#d8c7b8] bg-white px-3.5 text-xs font-semibold text-[#1c1915] hover:bg-[#faf7f2]"
        >
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {latestOtpBanner ? (
        <div className="rounded-3xl border border-[#d8c7b8] bg-[#f8f3ed] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7b6558]">
                Reservation Confirmed (₹5 BlipOut Fee Paid)
              </p>
              <p className="mt-1 text-base font-bold text-[#1c1915]">
                {latestOtpBanner.quantity} {latestOtpBanner.unit} × {latestOtpBanner.itemName} ({latestOtpBanner.thelaName})
              </p>
              <p className="mt-1 text-sm text-[#5b4a40]">
                Share this OTP when the Thela seller arrives at your door:
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-2xl bg-[#1c1915] px-5 py-3 text-white">
              <KeyRound className="size-5" />
              <span className="text-2xl font-extrabold tracking-[0.25em]">{latestOtpBanner.otpCode}</span>
            </div>
          </div>
        </div>
      ) : null}

      {activeReservations.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {activeReservations.map((res) => (
            <div key={res.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#d8c7b8] bg-white p-4 shadow-sm">
              <div>
                <p className="text-sm font-bold text-[#1c1915]">
                  {res.quantity} {res.item_unit} × {res.item_name}
                </p>
                <p className="text-xs text-[#7b6558]">
                  {res.thela_name} {res.thela_area ? `· ${res.thela_area}` : ""}
                </p>
              </div>
              <Badge className="rounded-xl bg-[#f3e7db] px-3 py-1.5 text-sm font-extrabold tracking-widest text-[#1c1915]">
                OTP: {res.otp_code}
              </Badge>
            </div>
          ))}
        </div>
      ) : null}

      {thelas.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {thelas.map((thela) => {
            const thelaItems = Array.isArray(thela.items) ? thela.items : [];
            const thelaSpecials = Array.isArray(thela.specials) ? thela.specials : [];
            const isExpanded = selectedThelaId === thela.thela_user_id;
            const isFollowing = followedIds.has(String(thela.thela_user_id));
            const distLabel = thela.distance_km != null
              ? (Number(thela.distance_km) < 1
                  ? `${Math.round(Number(thela.distance_km) * 1000)} m away`
                  : `${Number(thela.distance_km).toFixed(1)} km away`)
              : null;

            return (
              <div key={thela.thela_user_id} className="rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)]">
                <button
                  type="button"
                  onClick={() => setSelectedThelaId((prev) => (prev === thela.thela_user_id ? null : thela.thela_user_id))}
                  className="flex w-full items-start justify-between gap-3 text-left"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#1c1915]">{thela.business_name}</h3>
                      <Badge className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        LIVE
                      </Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#7b6558]">
                      <MapPin className="size-3.5 text-[#5b4a40]" />
                      {thela.locality_name || thela.address_line_1 || "Broadcasting nearby"}
                      {distLabel ? ` · ${distLabel}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#f3e7db] px-3 py-1 text-xs font-semibold text-[#1c1915]">
                    {isExpanded ? "Hide items" : `${thelaItems.length} ${thelaItems.length === 1 ? "item" : "items"} · View`}
                  </span>
                </button>

                {thelaSpecials.length > 0 ? (
                  <div className="mt-3 rounded-2xl border border-[#d8c7b8]/70 bg-[#faf7f2] px-3.5 py-2.5">
                    <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7b6558]">
                      <Flame className="size-3 text-amber-600" /> Today&apos;s offers
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {thelaSpecials.slice(0, 3).map((sp, idx) => (
                        <li key={idx} className="flex items-center justify-between gap-2 text-xs text-[#1c1915]">
                          <span className="truncate font-medium">{sp.name}</span>
                          {sp.price != null ? <span className="shrink-0 font-bold">₹{sp.price}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {/* Quick actions: Notify <100m, Stop Request, Chat & Voice Call */}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyFollowId === String(thela.thela_user_id)}
                    onClick={() => handleToggleFollow(thela)}
                    className={`inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      isFollowing
                        ? "border-[#1c1915] bg-[#1c1915] text-white"
                        : "border-[#d8c7b8] bg-[#faf7f2] text-[#1c1915] hover:bg-[#f3e7db]"
                    }`}
                  >
                    {isFollowing ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
                    {isFollowing ? "Alerting <100m" : "Notify <100m"}
                  </button>
                  <button
                    type="button"
                    disabled={busyStopId === String(thela.thela_user_id)}
                    onClick={() => handleRequestStop(thela)}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-[#d8c7b8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1c1915] hover:bg-[#faf7f2]"
                  >
                    <Hand className="size-3.5" />
                    Stop
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatTarget({ id: thela.thela_user_id, name: thela.business_name })}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-[#f3e7db] px-3 py-1.5 text-xs font-semibold text-[#1c1915] hover:bg-[#ead7c3]"
                  >
                    <MessageSquare className="size-3.5" />
                    <Phone className="size-3" />
                    Chat / Call
                  </button>
                </div>

                {isExpanded ? (
                  <div className="mt-4 space-y-3">
                    {thelaItems.length === 0 ? (
                      <p className="rounded-2xl bg-[#faf7f2] p-3 text-xs text-[#7b6558]">
                        No items listed on this cart yet.
                      </p>
                    ) : (
                      thelaItems.map((item) => {
                        const qty = getQty(item.id, item.stockQty);
                        const isBusy = reservingItemId === item.id;
                        return (
                          <div key={item.id} className="rounded-2xl border border-[#d8c7b8]/70 bg-[#faf7f2] p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-3">
                                {item.imageUrl ? (
                                  <img src={item.imageUrl} alt={`${item.name} photo`} loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
                                ) : (
                                  <div aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-xl bg-[#f3e7db] text-lg font-bold text-[#1c1915]">
                                    {item.name?.charAt(0)?.toUpperCase() || <Package className="size-5" />}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#1c1915]">{item.name}</p>
                                  <p className="text-xs text-[#7b6558]">
                                    ₹{Number(item.priceRupees || 0).toLocaleString("en-IN")} / {item.unit} · {item.stockQty} {item.unit} left
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setQuantities((p) => ({ ...p, [item.id]: Math.max(1, qty - 1) }))}
                                  className="grid size-10 place-items-center rounded-full border border-[#d8c7b8] bg-white text-sm font-bold text-[#1c1915] hover:bg-[#f3e7db]"
                                  aria-label={`Decrease ${item.name} quantity`}
                                >
                                  -
                                </button>
                                <span className="min-w-6 text-center text-sm font-bold text-[#1c1915]">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => setQuantities((p) => ({ ...p, [item.id]: Math.min(item.stockQty, qty + 1) }))}
                                  className="grid size-10 place-items-center rounded-full border border-[#d8c7b8] bg-white text-sm font-bold text-[#1c1915] hover:bg-[#f3e7db]"
                                  aria-label={`Increase ${item.name} quantity`}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            <div className="mt-3 grid grid-cols-2 gap-2">
                              <Button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReserveRazorpay(item)}
                                className="min-h-10 rounded-full bg-[#1c1915] text-xs font-semibold text-white hover:bg-[#332d26]"
                              >
                                {isBusy ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Zap className="mr-1.5 size-3.5" />}
                                Reserve · ₹5
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => handleReserveWallet(item)}
                                className="min-h-10 rounded-full border-[#d8c7b8] bg-white text-xs font-semibold text-[#1c1915] hover:bg-[#f3e7db]"
                              >
                                <Wallet className="mr-1.5 size-3.5" />
                                Wallet · ₹5
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      <ThelaChatCallModal
        open={Boolean(chatTarget)}
        onClose={() => setChatTarget(null)}
        mode="customer"
        peerId={chatTarget?.id}
        peerName={chatTarget?.name}
        showToast={showToast}
      />
    </section>
  );
}
