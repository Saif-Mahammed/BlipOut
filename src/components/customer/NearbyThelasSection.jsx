import { useCallback, useEffect, useState } from "react";
import { KeyRound, Loader2, MapPin, Package, RadioTower, RefreshCw, Wallet, Zap } from "lucide-react";
import {
  createThelaReservationRazorpayOrder,
  getMyThelaReservations,
  getNearbyThelas,
  reserveThelaItem,
} from "@/lib/api";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
  const [loading, setLoading] = useState(true);
  const [reservingItemId, setReservingItemId] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [latestOtpBanner, setLatestOtpBanner] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [nearbyRes, myRes] = await Promise.all([
        getNearbyThelas(userCoords?.lat, userCoords?.lng),
        getMyThelaReservations().catch(() => ({ data: [] })),
      ]);
      const list = Array.isArray(nearbyRes?.data?.data) ? nearbyRes.data.data : [];
      setThelas(list);
      setMyReservations(Array.isArray(myRes?.data) ? myRes.data : []);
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
          <span className="grid size-9 place-items-center rounded-xl bg-[#f0eeff] text-[#4f46e5]">
            <RadioTower className="size-4" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-[#131b2e]" style={{ fontFamily: "var(--font-display)" }}>
              Live Street Carts (Thelas)
            </h2>
            <p className="text-xs text-[#464555]">
              Reserve fresh items for ₹5 · Pay the seller at your doorstep with OTP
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
          className="min-h-10 rounded-xl border-[#4f46e5]/20 bg-white px-3 text-xs font-semibold text-[#4f46e5] hover:bg-[#f0eeff]"
        >
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {latestOtpBanner ? (
        <div className="rounded-3xl border border-[#4f46e5]/25 bg-[#f5f3ff] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#4f46e5]">
                Reservation Confirmed (₹5 BlipOut Fee Paid)
              </p>
              <p className="mt-1 text-base font-bold text-[#131b2e]">
                {latestOtpBanner.quantity} {latestOtpBanner.unit} × {latestOtpBanner.itemName} ({latestOtpBanner.thelaName})
              </p>
              <p className="mt-1 text-sm text-[#464555]">
                Share this OTP when the Thela seller arrives at your door:
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-2xl bg-[#4f46e5] px-5 py-3 text-white">
              <KeyRound className="size-5" />
              <span className="text-2xl font-extrabold tracking-[0.25em]">{latestOtpBanner.otpCode}</span>
            </div>
          </div>
        </div>
      ) : null}

      {activeReservations.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {activeReservations.map((res) => (
            <div key={res.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#4f46e5]/15 bg-white p-4 shadow-sm">
              <div>
                <p className="text-sm font-bold text-[#131b2e]">
                  {res.quantity} {res.item_unit} × {res.item_name}
                </p>
                <p className="text-xs text-[#464555]">
                  {res.thela_name} {res.thela_area ? `· ${res.thela_area}` : ""}
                </p>
              </div>
              <Badge className="rounded-xl bg-[#f0eeff] px-3 py-1.5 text-sm font-extrabold tracking-widest text-[#4f46e5]">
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
            const isExpanded = selectedThelaId === thela.thela_user_id;
            return (
            <div key={thela.thela_user_id} className="rounded-3xl border border-[#131b2e]/8 bg-white p-5 shadow-[0_2px_10px_rgba(30,22,51,0.06)]">
              <button
                type="button"
                onClick={() => setSelectedThelaId((prev) => (prev === thela.thela_user_id ? null : thela.thela_user_id))}
                className="flex w-full items-start justify-between gap-3 text-left"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#131b2e]">{thela.business_name}</h3>
                    <Badge className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      LIVE
                    </Badge>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#464555]">
                    <MapPin className="size-3.5 text-[#4f46e5]" />
                    {thela.locality_name || thela.address_line_1 || "Broadcasting nearby"}
                    {thela.distance_km != null ? ` · ${Number(thela.distance_km).toFixed(1)} km` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#f0eeff] px-3 py-1 text-xs font-semibold text-[#4f46e5]">
                  {isExpanded ? "Hide items" : `${thelaItems.length} ${thelaItems.length === 1 ? "item" : "items"} · View`}
                </span>
              </button>

              {isExpanded ? (
              <div className="mt-4 space-y-3">
                {thelaItems.length === 0 ? (
                  <p className="rounded-2xl bg-[#faf8ff] p-3 text-xs text-[#464555]">
                    No items listed on this cart yet.
                  </p>
                ) : (
                  thelaItems.map((item) => {
                    const qty = getQty(item.id, item.stockQty);
                    const isBusy = reservingItemId === item.id;
                    return (
                      <div key={item.id} className="rounded-2xl border border-[#131b2e]/8 bg-[#faf8ff] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-3">
                            {item.imageUrl ? (
                              <img src={item.imageUrl} alt={`${item.name} photo`} loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
                            ) : (
                              <div aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#f0eeff] to-[#e0d9ff] text-lg font-bold text-[#4f46e5]">
                                {item.name?.charAt(0)?.toUpperCase() || <Package className="size-5" />}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-[#131b2e]">{item.name}</p>
                              <p className="text-xs text-[#464555]">
                                ₹{Number(item.priceRupees || 0).toLocaleString("en-IN")} / {item.unit} · {item.stockQty} {item.unit} available
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQuantities((p) => ({ ...p, [item.id]: Math.max(1, qty - 1) }))}
                              className="grid size-10 place-items-center rounded-xl border border-[#131b2e]/12 bg-white text-sm font-bold hover:bg-[#f0eeff]"
                              aria-label={`Decrease ${item.name} quantity`}
                            >
                              -
                            </button>
                            <span className="min-w-6 text-center text-sm font-bold">{qty}</span>
                            <button
                              type="button"
                              onClick={() => setQuantities((p) => ({ ...p, [item.id]: Math.min(item.stockQty, qty + 1) }))}
                              className="grid size-10 place-items-center rounded-xl border border-[#131b2e]/12 bg-white text-sm font-bold hover:bg-[#f0eeff]"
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
                            className="min-h-10 rounded-xl bg-[#4f46e5] text-xs font-semibold text-white hover:bg-[#4338ca]"
                          >
                            {isBusy ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Zap className="mr-1.5 size-3.5" />}
                            Reserve · ₹5
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleReserveWallet(item)}
                            className="min-h-10 rounded-xl border-[#4f46e5]/25 text-xs font-semibold text-[#4f46e5] hover:bg-[#f0eeff]"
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
    </section>
  );
}
