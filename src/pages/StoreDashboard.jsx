import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Bike, Phone, PhoneCall, PhoneIncoming, PhoneOff, RefreshCw, Store } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { playOpenAiVoice, startRingtone, stopAiVoice, stopRingtone, unlockVoiceAudio } from "@/lib/voiceCall";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toStore, toOrder, toProduct, inr, isToday } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Shell, Kpi, ListSkeleton } from "@/components/Dash";
import { EmptyState, ErrorState } from "@/components/Primitives";
import { VendorBadge } from "@/components/Cards";
import AccountDeletionZone from "@/components/AccountDeletionZone";
import OrderQueue from "@/components/store/OrderQueue";
import CatalogManager from "@/components/store/CatalogManager";
import Settlements from "@/components/store/Settlements";
import CoverUpload from "@/components/store/CoverUpload";
import SpecialsEditor from "@/components/store/SpecialsEditor";
import SellerKyc from "@/components/store/SellerKyc";
import StoreMessages from "@/components/store/StoreMessages";
import AriaRelayInbox from "@/components/store/AriaRelayInbox";
import DeliveryPartners from "@/components/store/DeliveryPartners";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";
import { openRazorpay } from "@/lib/razorpay";

const FINAL = ["delivered", "cancelled"];

export default function StoreDashboard() {
  const { user, loading: authLoading, sessionError, retrySession } = useAuth();
  const storeId = user?.store_id ?? user?.storeId ?? user?.store?.id ?? user?.store?._id ?? null;
  const store = useLoad(() => api.store(storeId).then((d) => toStore(d.store || d)), [storeId], !!storeId);
  const orders = useLoad(() => api.storeOrders(storeId).then((d) => asList(d, "orders").map(toOrder)), [storeId], !!storeId, 20000);
  const inquiries = useLoad(() => api.storeInquiries(storeId).then((d) => asList(d, "inquiries")), [storeId], !!storeId, 20000);
  const storeInboxLoad = useLoad(() => api.getStoreChatInbox(storeId).then((d) => (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [])), [storeId], !!storeId, 5000);
  const disputes = useLoad(() => api.storeDisputes(storeId).then((d) => asList(d, "disputes")), [storeId], !!storeId, 15000);
  const catalogProducts = useLoad(() => api.storeProducts(storeId).then((d) => asList(d, "products").map(toProduct)), [storeId], !!storeId);
  const [params, setParams] = useSearchParams();
  const TABS = ["orders", "messages", "delivery", "storefront", "catalog", "settlements"];
  const tab = TABS.includes(params.get("tab")) ? params.get("tab") : "orders";
  const setTab = (t) => { setParams(t === "orders" ? {} : { tab: t }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const [subscriptionBusy, setSubscriptionBusy] = useState(false);
  const [storeSettingsBusy, setStoreSettingsBusy] = useState(false);
  const [incomingCallOpen, setIncomingCallOpen] = useState(false);
  const [callAnswered, setCallAnswered] = useState(false);
  const [callBusy, setCallBusy] = useState(false);
  const [activeChatCustomer, setActiveChatCustomer] = useState(null);
  const alertedDisputesRef = useRef(new Set());
  const ringingCustomerRef = useRef(false);

  const storeInbox = storeInboxLoad.data || [];
  const incomingCustomerCall = storeInbox.find((t) => t.has_active_call);
  const incomingCallId = incomingCustomerCall?.customer_user_id || null;

  useEffect(() => {
    if (incomingCallId && !activeChatCustomer) {
      ringingCustomerRef.current = true;
      startRingtone();
      return () => {
        if (ringingCustomerRef.current) {
          ringingCustomerRef.current = false;
          stopRingtone();
        }
      };
    }
    if (ringingCustomerRef.current) {
      ringingCustomerRef.current = false;
      stopRingtone();
    }
    return undefined;
  }, [incomingCallId, activeChatCustomer]);

  const urgentDispute = (disputes.data || []).find(
    (d) => ["open", "opened"].includes(d.status) && d.seller_call_triggered_at && !d.escalated_to_telegram_at,
  );

  useEffect(() => {
    if (!urgentDispute || alertedDisputesRef.current.has(urgentDispute.id)) return;
    alertedDisputesRef.current.add(urgentDispute.id);
    setCallAnswered(false);
    setIncomingCallOpen(true);
    startRingtone();
    toast.warning("Incoming urgent dispute call from Aria · BlipOut Care");
    return () => stopRingtone();
  }, [urgentDispute]);

  const answerSellerCall = () => {
    if (!urgentDispute) return;
    unlockVoiceAudio();
    stopRingtone();
    setCallAnswered(true);
    const firstName = String(user?.full_name || s?.name || "").trim().split(/\s+/)[0] || "there";
    const msg = `Hi ${firstName}, I'm Aria from BlipOut Care. You have an urgent customer dispute: ${String(urgentDispute.description || "").slice(0, 140)}. You have less than 5 minutes left to approve a refund or resolve it before it escalates to BlipOut support.`;
    playOpenAiVoice(msg);
  };

  const quickResolveFromCall = async (action) => {
    if (!urgentDispute || callBusy) return;
    setCallBusy(true);
    try {
      await api.sellerResolveDispute(urgentDispute.id, {
        action,
        resolutionSummary: action === "resolve_refund" ? "Store approved refund during AI call." : "Store resolved issue during AI call.",
      });
      toast.success("Dispute resolved!");
      stopAiVoice();
      setIncomingCallOpen(false);
      await disputes.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCallBusy(false);
    }
  };

  const s = store.data;
  const patchStore = async (body) => {
    const prev = s;
    setStoreSettingsBusy(true);
    store.setData((x) => ({ ...x, ...(body.is_open !== undefined && { isOpen: body.is_open }), ...(body.delivery_enabled !== undefined && { deliveryEnabled: body.delivery_enabled }) }));
    try { await api.updateStore(storeId, body); toast.success("Store updated"); }
    catch (e) { store.setData(prev); toast.error(errorMessage(e)); }
    finally { setStoreSettingsBusy(false); }
  };

  const subscribeDiscovery = async () => {
    setSubscriptionBusy(true);
    try {
      const order = await api.createProDiscoverySubscription(storeId);
      const payment = await openRazorpay(order, { user, description: "BlipOut Pro Discovery · 30 days" });
      await api.verifyProDiscoverySubscription(storeId, {
        razorpayOrderId: payment.razorpay_order_id,
        razorpayPaymentId: payment.razorpay_payment_id,
        razorpaySignature: payment.razorpay_signature,
      });
      toast.success("Pro Discovery is active for 30 days");
      await store.reload();
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setSubscriptionBusy(false); }
  };

  const list = orders.data || [];
  const today = list.filter((o) => isToday(o.createdAt));
  const gross = today.filter((o) => o.status !== "cancelled").reduce((a, o) => a + o.total, 0);
  const active = list.filter((o) => !FINAL.includes(o.status)).length;
  const needsAction = list.filter((o) => ["pending", "placed", "new"].includes(o.status)).length;
  const unreadInquiries = (inquiries.data || []).filter((inq) => inq.status === "NEEDS_SELLER" || !inq.seller_reply).length;
  const openDisputesCount = (disputes.data || []).filter((d) => !["resolved", "resolved_for_user", "resolved_for_store", "rejected", "refunded"].includes(d.status)).length;

  return (
    <Shell
      glow
      testid="page-store"
      title={s?.name || "Store dashboard"}
      subtitle={s ? <span className="flex flex-wrap items-center gap-2"><VendorBadge type={s.vendorType} testid="store-vendor-badge" /><span>{s.isOpen ? "Visible to nearby buyers" : "Hidden from buyers"}</span></span> : "Manage orders, catalog and payouts."}
      actions={s && (
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-aria-target="store-open-switch"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold ${s.isOpen ? "border-teal-200 bg-teal-50 text-teal-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}
          >
            <span className={`h-2 w-2 rounded-full ${s.isOpen ? "bg-[#E59500]" : "bg-rose-600"}`} />
            {s.isOpen ? "Open now" : "Closed"}
          </span>
          <span
            data-aria-target="store-delivery-switch"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-xs font-semibold text-[#3D4449]"
          >
            <Bike className="h-3.5 w-3.5 text-[#E59500]" />
            {s.deliveryEnabled ? "Delivery On" : "Get it myself Only"}
          </span>
          {tab !== "storefront" && (
            <button
              type="button"
              onClick={() => setTab("storefront")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F0CE86] bg-[#FDF3DC] px-3.5 text-xs font-semibold text-[#E59500] transition-colors hover:bg-[#E59500] hover:text-[#22252A]"
            >
              <Store className="h-3.5 w-3.5" /> Manage status
            </button>
          )}
        </div>
      )}
    >
      {!storeId ? (
        <div className="mt-8">
          {authLoading ? <ListSkeleton rows={2} />
            : sessionError ? <ErrorState testid="session-error" message={sessionError} onRetry={retrySession} />
            : <EmptyState testid="no-store" title="No store linked to this account" text="Sign in with a store owner account to manage your store." />}
        </div>
      ) : (
        <>
          {store.error && <div className="mt-5"><ErrorState testid="store-error" message={store.error} onRetry={store.reload} /></div>}
          {incomingCustomerCall && !activeChatCustomer ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-[#E8ECEB] px-4 py-3 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#2E7D4F] text-[#F7F8F7]">
                  <PhoneIncoming className="h-5 w-5 animate-pulse" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-emerald-950">Incoming voice call from {incomingCustomerCall.customer_name || "Customer"}</p>
                  <p className="text-xs text-emerald-800">Tap Answer to speak with them directly.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveChatCustomer({ id: incomingCustomerCall.customer_user_id, name: incomingCustomerCall.customer_name || "Customer" })}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2E7D4F] px-4 text-xs font-semibold text-[#F7F8F7] hover:bg-emerald-700"
              >
                <Phone className="h-3.5 w-3.5" />
                Answer Call
              </button>
            </div>
          ) : urgentDispute && tab !== "settlements" ? (
            <button
              type="button"
              onClick={() => { setIncomingCallOpen(true); }}
              className="mt-4 flex w-full animate-pulse items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-left text-sm font-semibold text-rose-900"
            >
              <span className="flex items-center gap-2"><PhoneCall className="h-4 w-4 shrink-0" />Urgent dispute call — under 5 min left before escalation</span>
              <span className="shrink-0 underline underline-offset-4">Answer Call</span>
            </button>
          ) : openDisputesCount > 0 && tab !== "settlements" ? (
            <button
              type="button"
              onClick={() => setTab("settlements")}
              className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-orange-50/80 px-4 py-3 text-left text-sm font-medium text-orange-950 transition-colors hover:bg-orange-100/70"
            >
              <span>{openDisputesCount} open {openDisputesCount === 1 ? "dispute" : "disputes"} waiting for your resolution (15m SLA)</span>
              <span className="shrink-0 font-semibold underline underline-offset-4">Resolve Now</span>
            </button>
          ) : unreadInquiries > 0 && tab !== "messages" ? (
            <button
              type="button"
              onClick={() => setTab("messages")}
              className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-left text-sm font-medium text-indigo-950 transition-colors hover:bg-indigo-100/70"
            >
              <span>{unreadInquiries} customer {unreadInquiries === 1 ? "message" : "messages"} waiting for your reply</span>
              <span className="shrink-0 font-semibold underline underline-offset-4">Open Messages</span>
            </button>
          ) : null}
          <Dialog open={incomingCallOpen && !!urgentDispute} onOpenChange={(v) => { if (!v) { stopRingtone(); stopAiVoice(); } setIncomingCallOpen(v); }}>
            <DialogContent className="max-w-md bg-[#F7F8F7]">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-[#22252A]">
                  <PhoneCall className="h-5 w-5 text-[#4E5659]" />
                  {callAnswered ? "Connected · Aria (BlipOut Care)" : "Incoming Urgent Call · BlipOut Care"}
                </DialogTitle>
                <DialogDescription className="text-[#4E5659]">
                  Less than 5 minutes left to resolve this dispute before Telegram escalation.
                </DialogDescription>
              </DialogHeader>
              {!callAnswered ? (
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => { stopRingtone(); setIncomingCallOpen(false); }}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-rose-600 text-sm font-semibold text-[#F7F8F7]"
                  >
                    <PhoneOff className="h-4 w-4" />Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={answerSellerCall}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#2E7D4F] text-sm font-semibold text-[#F7F8F7]"
                  >
                    <Phone className="h-4 w-4" />Answer Call
                  </button>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-3 text-xs text-[#22252A]">
                    {urgentDispute?.description}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={callBusy}
                      onClick={() => quickResolveFromCall("resolve_refund")}
                      className="h-10 flex-1 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-[#F7F8F7]"
                    >
                      Approve Refund
                    </button>
                    <button
                      type="button"
                      disabled={callBusy}
                      onClick={() => quickResolveFromCall("resolve_replacement")}
                      className="h-10 flex-1 rounded-xl bg-[#22252A] px-3 text-xs font-semibold text-[#F7F8F7]"
                    >
                      Resolve Directly
                    </button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
          <div className="mt-5 space-y-5">
            {tab === "orders" && (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi testid="kpi-today-orders" label="Today's Orders" value={orders.data ? today.length : null} loading={orders.loading} />
            <Kpi testid="kpi-needs-action" label="Needs your attention" value={orders.data ? needsAction : null} loading={orders.loading} />
            <Kpi testid="kpi-active-orders" label="Active Orders" value={orders.data ? active : null} loading={orders.loading} />
            <Kpi testid="kpi-gross-sales" label="Today's sales" value={orders.data ? inr(gross) : null} loading={orders.loading} hint="Excludes cancelled orders" />
          </div>
                <div className="flex items-center justify-between gap-3 pt-2"><p className="text-xs text-[#4E5659]">Orders refresh automatically every 20 seconds.</p><button type="button" data-testid="orders-refresh" onClick={orders.reload} aria-label="Refresh orders" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] text-[#4E5659] hover:border-[#4E5659] hover:text-[#22252A]"><RefreshCw className="h-4 w-4" /></button></div>
                <OrderQueue orders={orders} storeId={storeId} />
              </>
            )}
            {tab === "messages" && (
              <>
                <AriaRelayInbox />
                <StoreMessages
                  storeId={storeId}
                  inquiries={inquiries}
                  chatThreads={storeInbox}
                  onOpenChat={(thread) => setActiveChatCustomer({ id: thread.customer_user_id, name: thread.customer_name || "Customer" })}
                />
              </>
            )}
            {tab === "delivery" && <DeliveryPartners storeId={storeId} />}
            {tab === "storefront" && (
              <>
              {s && <SellerKyc storeId={storeId} store={s} onSubmitted={store.reload} />}
              <div className="grid gap-3 md:grid-cols-2">
            <label className="flex min-h-[92px] items-center gap-3 rounded-2xl border border-[#BCC5C2] bg-[#E8ECEB] p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F7F8F7] text-[#E59500] ring-1 ring-[#CFD6D4]"><Store className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#22252A]">Store listing</span><span className="mt-0.5 block text-xs leading-5 text-[#4E5659]">{s?.isOpen ? "Visible to nearby customers" : "Hidden from customers"}</span></span>
              <Switch data-testid="store-open-switch" checked={!!s?.isOpen} onCheckedChange={(v) => patchStore({ is_open: v })} disabled={storeSettingsBusy} className="data-[state=checked]:bg-[#E59500]" />
            </label>
            <label className="flex min-h-[92px] items-center gap-3 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FDF3DC] text-[#7A4E00]"><Bike className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#22252A]">Delivery</span><span className="mt-0.5 block text-xs leading-5 text-[#4E5659]">Optional; delivery is handled directly by your store.</span></span>
              <Switch data-testid="store-delivery-switch" checked={!!s?.deliveryEnabled} onCheckedChange={(v) => patchStore({ delivery_enabled: v })} disabled={storeSettingsBusy} className="data-[state=checked]:bg-[#E59500]" />
            </label>
          </div>
          {s?.listing_tier !== "PRO_DISCOVERY" && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BCC5C2] bg-[#FDF3DC]/80 p-4">
            <div><p className="text-sm font-semibold text-[#22252A]">Get discovered nearby</p><p className="mt-0.5 text-xs text-[#4E5659]">Pro Discovery boosts your listing within nearby distance bands.</p></div>
            <button type="button" disabled={subscriptionBusy} onClick={subscribeDiscovery} className="h-11 w-full rounded-xl bg-[#22252A] px-4 text-sm font-semibold text-[#E8ECEB] hover:bg-[#2E333A] disabled:opacity-60 sm:w-auto">{subscriptionBusy ? "Opening checkout…" : "Activate Pro Discovery"}</button>
          </div>}
              </>
            )}
            {tab === "storefront" && s && (
              <div className="grid gap-4 lg:grid-cols-2">
                <SpecialsEditor key={s.specialsUpdatedAt || "new"} storeId={storeId} store={s} products={catalogProducts.data || []} onSaved={(specials, at) => store.setData((x) => ({ ...x, specials, specialsUpdatedAt: at }))} />
                <CoverUpload
                  storeId={storeId}
                  store={s}
                  onSaved={(image) => store.setData((x) => ({ ...x, image }))}
                  onSavedLogo={(logo) => store.setData((x) => ({ ...x, logo }))}
                />
              </div>
            )}
            {tab === "catalog" && <CatalogManager storeId={storeId} />}
            {tab === "settlements" && <Settlements storeId={storeId} />}
          </div>
        </>
      )}
      {user?.role === "store_owner" && tab === "storefront" && <AccountDeletionZone accountLabel="Store account" />}
      <ThelaChatCallModal
        kind="store"
        mode="vendor"
        storeId={storeId}
        open={Boolean(activeChatCustomer)}
        onClose={() => { setActiveChatCustomer(null); storeInboxLoad.reload(); }}
        peerId={activeChatCustomer?.id}
        peerName={activeChatCustomer?.name || "Customer"}
      />
    </Shell>
  );
}
