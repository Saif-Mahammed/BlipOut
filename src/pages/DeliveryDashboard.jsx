import { useState } from "react";
import { toast } from "sonner";
import { Bike, CheckCircle2, MapPin, Package, Phone, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import { inr, toOrder } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Shell, Kpi, Panel, ListSkeleton, when } from "@/components/Dash";
import { Btn, EmptyState, ErrorState } from "@/components/Primitives";
import RiderDeliveryMap from "@/components/RiderDeliveryMap";
import { openBlipOutDialer } from "@/lib/voiceCall";

export default function DeliveryDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [page, setPage] = useState(1);
  const [mapOrderId, setMapOrderId] = useState(null);
  const orders = useLoad(() => api.deliveryPartnerOrders({ scope: "all", page, limit: 20 }), [user?.id, page], !!user, 15000);
  const partner = useLoad(() => api.deliveryPartnerProfile(), [user?.id], !!user, 15000);
  const [otps, setOtps] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const available = partner.data?.is_available;

  const toggleAvailability = async () => {
    if (!partner.data || availabilityBusy) return;
    const next = !available;
    setAvailabilityBusy(true);
    try {
      const updated = await api.partnerAvailability(next);
      partner.setData((current) => ({ ...current, is_available: updated.is_available }));
      toast.success(next ? "You are now available for deliveries" : "You are marked offline");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setAvailabilityBusy(false);
    }
  };

  const markOutForDelivery = async (order) => {
    setBusyId(order.id);
    try {
      await api.updateOrderStatus(order.id, "out_for_delivery");
      toast.success(`Order #${order.code} is now out for delivery`);
      await orders.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const completeDelivery = async (order) => {
    const otp = String(otps[order.id] || "").trim();
    if (!/^\d{4}$/.test(otp)) {
      toast.error("Enter the customer's 4-digit delivery code");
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

  const list = asList(orders.data, "orders").map(toOrder);
  const activeOrders = list.filter((o) => !["delivered", "cancelled", "returned", "delivery_failed"].includes(o.status));
  const completedOrders = list.filter((o) => o.status === "delivered").slice(0, 10);
  const pagination = orders.data?.pagination;
  const mapOrder = activeOrders.find(order => order.id === mapOrderId) || activeOrders.find(order => ["ready_for_pickup", "store_handoff", "out_for_delivery"].includes(order.status));

  return (
    <Shell
      glow
      testid="page-delivery"
      title={user?.name || user?.full_name ? `Hi, ${(user.name || user.full_name).split(" ")[0]}` : "Delivery Dashboard"}
      subtitle={partner.loading && !partner.data ? "Checking availability…" : partner.error ? "Availability could not be loaded" : available ? "Online — ready for store assignments" : "Offline — tap Go Online when ready"}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-aria-target="delivery-online-btn"
            onClick={toggleAvailability}
            disabled={!partner.data || Boolean(partner.error) || availabilityBusy}
            className={`inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 ${available ? "bg-[#E59500] text-[#22252A] hover:bg-[#C98200]" : "bg-[#E59500] text-[#22252A] hover:bg-[#C98200]"}`}
          >
            <Bike className="h-4 w-4" />
            {availabilityBusy ? "Saving…" : partner.data ? (available ? "Online · Tap to Pause" : "Go Online") : "Checking…"}
          </button>
          <button
            type="button"
            onClick={() => openBlipOutDialer()}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm font-semibold text-[#22252A] shadow-sm hover:border-[#E59500]/40 hover:bg-[#FDF3DC]"
          >
            <Phone className="h-4 w-4 text-[#E59500]" />
            <span>Call Desk</span>
          </button>
          <button
            type="button"
            onClick={() => { orders.reload(); partner.reload(); }}
            aria-label="Refresh deliveries"
            className="grid h-11 w-11 place-items-center rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] text-[#22252A] shadow-sm hover:border-[#E59500]/40 hover:bg-[#FDF3DC]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      }
    >
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi label="Active deliveries" value={orders.data ? activeOrders.length : null} loading={orders.loading} />
        <Kpi label="Completed" value={orders.data ? completedOrders.length : null} loading={orders.loading} />
        <Kpi className="col-span-2 sm:col-span-1" label="Status" value={partner.data ? (available ? "Online" : "Offline") : null} hint={partner.data && (available ? "Receiving jobs" : "Paused")} />
      </div>
      {partner.error && <div className="mt-3"><ErrorState message={partner.error} onRetry={partner.reload} /></div>}
      {mapOrder && <div className="mt-5"><RiderDeliveryMap key={mapOrder.id} order={mapOrder} /></div>}

      <div className="mt-5 space-y-4">
        <Panel title={<span className="flex items-center gap-2"><Package className="h-4 w-4 text-[#4E5659]" />Assigned Deliveries</span>} meta={`${activeOrders.length} open`}>
          {(authLoading || (orders.loading && !list.length)) ? (
            <div className="p-4"><ListSkeleton rows={3} /></div>
          ) : orders.error ? (
            <div className="p-4"><ErrorState message={orders.error} onRetry={orders.reload} /></div>
          ) : !activeOrders.length ? (
            <div className="p-4">
              <EmptyState title="No active deliveries" text="When your store assigns an order to you, it will appear right here." />
            </div>
          ) : (
            <ul className="divide-y divide-[#CFD6D4]">
              {activeOrders.map((o) => (
                <li key={o.id} data-testid={`delivery-order-${o.id}`} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-semibold text-[#22252A]">Order #{o.code} · {inr(o.total)}</p>
                      {o.storeName && <p className="mt-1 text-sm text-[#4E5659]">Pickup from {o.storeName}</p>}
                      <p className="mt-0.5 text-xs text-[#4E5659]">{o.customerName || "Customer"} {o.createdAt ? `· ${when(o.createdAt)}` : ""}</p>
                    </div>
                    <span className="rounded-full bg-[#E8ECEB] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#4E5659] ring-1 ring-[#CFD6D4]">
                      {String(o.status || "").replaceAll("_", " ")}
                    </span>
                  </div>

                  {o.addressLabel && (
                    <p className="flex items-start gap-1.5 text-xs text-[#4E5659]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4E5659]" />
                      <span>{o.addressLabel}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {["ready_for_pickup", "store_handoff", "out_for_delivery"].includes(o.status) && <Btn variant="secondary" onClick={() => setMapOrderId(o.id)}>View route</Btn>}
                    {o.customerCallNumber && ["ready_for_pickup", "store_handoff", "out_for_delivery"].includes(o.status) && (
                      <Btn variant="secondary" onClick={() => openBlipOutDialer({ number: o.customerCallNumber })}>
                        <Phone className="h-3.5 w-3.5" />Call Customer
                      </Btn>
                    )}
                    {["ready_for_pickup", "store_handoff"].includes(o.status) && (
                      <Btn data-testid={`start-delivery-${o.id}`} disabled={Boolean(busyId) || Boolean(orders.error)} onClick={() => markOutForDelivery(o)} className="h-14 bg-[#E59500] text-[#22252A] hover:bg-[#C98200]">
                        Start Delivery
                      </Btn>
                    )}
                    {o.status === "out_for_delivery" && (
                      <div className="flex flex-1 flex-wrap items-center gap-2 sm:flex-none">
                        <input
                          inputMode="numeric"
                          aria-label={`Customer delivery code for order ${o.code}`}
                          data-testid={`delivery-otp-${o.id}`}
                          autoComplete="one-time-code"
                          maxLength={4}
                          value={otps[o.id] || ""}
                          onChange={(e) => setOtps((prev) => ({ ...prev, [o.id]: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
                          placeholder="4-digit code"
                          className="h-14 w-36 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-base text-[#22252A] outline-none focus:border-[#E59500]"
                        />
                        <Btn data-testid={`complete-delivery-${o.id}`} disabled={Boolean(busyId) || Boolean(orders.error) || !/^\d{4}$/.test(otps[o.id] || "")} onClick={() => completeDelivery(o)} className="h-14 bg-[#E59500] text-[#22252A] hover:bg-[#C98200]">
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
            <ul className="divide-y divide-[#CFD6D4]">
              {completedOrders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="font-medium text-[#22252A]">#{o.code}</span>
                  <span className="text-xs text-[#4E5659]">{inr(o.total)} · Delivered</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {pagination && pagination.total > pagination.limit && (
          <div className="flex items-center justify-between gap-3">
            <Btn variant="secondary" disabled={page <= 1 || orders.loading} onClick={() => setPage((current) => current - 1)}>Previous</Btn>
            <span className="text-sm text-[#4E5659]">Page {page}</span>
            <Btn variant="secondary" disabled={!pagination.hasMore || orders.loading} onClick={() => setPage((current) => current + 1)}>Next</Btn>
          </div>
        )}
      </div>
    </Shell>
  );
}
