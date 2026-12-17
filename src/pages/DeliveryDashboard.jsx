import { useState } from "react";
import { toast } from "sonner";
import { Bike, CheckCircle2, MapPin, Package, Phone, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import { inr, toOrder } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Shell, Panel, ListSkeleton, when } from "@/components/Dash";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";

export default function DeliveryDashboard() {
  const { user, loading: authLoading } = useAuth();
  const orders = useLoad(() => api.deliveryPartnerOrders().then((d) => asList(d, "orders").map(toOrder)), [], !!user, 15000);
  const [otps, setOtps] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [available, setAvailable] = useState(true);

  const toggleAvailability = async () => {
    const next = !available;
    setAvailable(next);
    try {
      await api.partnerAvailability(next);
      toast.success(next ? "You are now available for deliveries" : "You are marked offline");
    } catch (e) {
      setAvailable(!next);
      toast.error(errorMessage(e));
    }
  };

  const markOutForDelivery = async (order) => {
    setBusyId(order.id);
    try {
      await api.updateOrderStatus(order.id, "out_for_delivery");
      toast.success(`Order #${order.number || order.id.slice(0, 8)} is now Out for Delivery`);
      await orders.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const completeDelivery = async (order) => {
    const otp = String(otps[order.id] || "").trim();
    if (otp.length < 4) {
      toast.error("Enter the 4–6 digit delivery OTP from the customer");
      return;
    }
    setBusyId(order.id);
    try {
      await api.verifyDeliveryOtp(order.id, otp);
      toast.success("Delivery completed!");
      setOtps((prev) => ({ ...prev, [order.id]: "" }));
      await orders.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const list = orders.data || [];
  const activeOrders = list.filter((o) => !["delivered", "cancelled"].includes(o.status));
  const completedOrders = list.filter((o) => o.status === "delivered").slice(0, 10);

  return (
    <Shell
      testid="page-delivery"
      title={user?.name || user?.full_name ? `Hi, ${(user.name || user.full_name).split(" ")[0]}` : "Delivery Dashboard"}
      subtitle="View your assigned store deliveries and confirm drop-offs."
    >
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DDD0] bg-white p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#FAF7F2] text-[#7C5E3C] ring-1 ring-[#E5DDD0]">
            <Bike className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#1C1915]">{activeOrders.length} active {activeOrders.length === 1 ? "delivery" : "deliveries"}</p>
            <p className="text-xs text-[#5C544B]">{available ? "Available for store assignments" : "Currently offline"}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleAvailability}
            className={`h-11 rounded-xl px-4 text-xs font-semibold transition-colors ${available ? "bg-emerald-600 text-white hover:bg-emerald-700" : "border border-[#E5DDD0] bg-[#FAF7F2] text-[#1C1915] hover:bg-[#F3EEE6]"}`}
          >
            {available ? "Online" : "Offline"}
          </button>
          <button
            type="button"
            onClick={() => orders.reload()}
            aria-label="Refresh deliveries"
            className="grid h-11 w-11 place-items-center rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] text-[#1C1915] hover:bg-[#F3EEE6]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <Panel title={<span className="flex items-center gap-2"><Package className="h-4 w-4 text-[#7C5E3C]" />Assigned Deliveries</span>} meta={`${activeOrders.length} open`}>
          {(authLoading || (orders.loading && !list.length)) ? (
            <div className="p-4"><ListSkeleton rows={3} /></div>
          ) : orders.error ? (
            <div className="p-4"><ErrorState message={orders.error} onRetry={orders.reload} /></div>
          ) : !activeOrders.length ? (
            <div className="p-4">
              <EmptyState title="No active deliveries" text="When your store assigns an order to you, it will appear right here." />
            </div>
          ) : (
            <ul className="divide-y divide-[#EDE6DA]">
              {activeOrders.map((o) => (
                <li key={o.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#1C1915]">Order #{o.number || o.id.slice(0, 8)} · {inr(o.total)}</p>
                      <p className="mt-0.5 text-xs text-[#5C544B]">{o.customerName || "Customer"} {o.createdAt ? `· ${when(o.createdAt)}` : ""}</p>
                    </div>
                    <span className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#7C5E3C] ring-1 ring-[#E5DDD0]">
                      {String(o.status || "").replaceAll("_", " ")}
                    </span>
                  </div>

                  {o.address && (
                    <p className="flex items-start gap-1.5 text-xs text-[#5C544B]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7C5E3C]" />
                      <span>{o.address}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {o.customerPhone && (
                      <a href={`tel:${o.customerPhone}`} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 text-xs font-semibold text-[#1C1915] hover:bg-[#EFE8DC]">
                        <Phone className="h-3.5 w-3.5" />Call Customer
                      </a>
                    )}
                    {o.status !== "out_for_delivery" && (
                      <Btn disabled={busyId === o.id} onClick={() => markOutForDelivery(o)} className="h-11 bg-[#1C1915] text-white hover:bg-[#332D26]">
                        Start Delivery
                      </Btn>
                    )}
                    {o.status === "out_for_delivery" && (
                      <div className="flex flex-1 flex-wrap items-center gap-2 sm:flex-none">
                        <input
                          inputMode="numeric"
                          value={otps[o.id] || ""}
                          onChange={(e) => setOtps((prev) => ({ ...prev, [o.id]: e.target.value }))}
                          placeholder="Delivery OTP"
                          className="h-11 w-36 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 text-sm text-[#1C1915] outline-none focus:border-[#7C5E3C]"
                        />
                        <Btn disabled={busyId === o.id} onClick={() => completeDelivery(o)} className="h-11 bg-emerald-700 text-white hover:bg-emerald-800">
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Verify & Deliver
                        </Btn>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {completedOrders.length > 0 && (
          <Panel title="Recent Completed Deliveries" meta={`${completedOrders.length}`}>
            <ul className="divide-y divide-[#EDE6DA]">
              {completedOrders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="font-medium text-[#1C1915]">#{o.number || o.id.slice(0, 8)}</span>
                  <span className="text-xs text-[#5C544B]">{inr(o.total)} · Delivered</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </Shell>
  );
}
