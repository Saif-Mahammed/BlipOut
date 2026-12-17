import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Bike, PhoneCall, RefreshCw, Store } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toStore, toOrder, toProduct, inr, isToday } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import { Shell, Kpi, SubTabs, ListSkeleton } from "@/components/Dash";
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
import DeliveryPartners from "@/components/store/DeliveryPartners";
import { openRazorpay } from "@/lib/razorpay";

const FINAL = ["delivered", "cancelled"];

export default function StoreDashboard() {
  const { user, loading: authLoading, sessionError, retrySession } = useAuth();
  const storeId = user?.store_id ?? user?.storeId ?? user?.store?.id ?? user?.store?._id ?? null;
  const store = useLoad(() => api.store(storeId).then((d) => toStore(d.store || d)), [storeId], !!storeId);
  const orders = useLoad(() => api.storeOrders(storeId).then((d) => asList(d, "orders").map(toOrder)), [storeId], !!storeId, 20000);
  const inquiries = useLoad(() => api.storeInquiries(storeId).then((d) => asList(d, "inquiries")), [storeId], !!storeId, 20000);
  const disputes = useLoad(() => api.storeDisputes(storeId).then((d) => asList(d, "disputes")), [storeId], !!storeId, 15000);
  const catalogProducts = useLoad(() => api.products({ storeId }).then((d) => asList(d, "products").map(toProduct)), [storeId], !!storeId);
  const [params, setParams] = useSearchParams();
  const TABS = ["orders", "messages", "delivery", "storefront", "catalog", "settlements"];
  const tab = TABS.includes(params.get("tab")) ? params.get("tab") : "orders";
  const setTab = (t) => { setParams(t === "orders" ? {} : { tab: t }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const [subscriptionBusy, setSubscriptionBusy] = useState(false);
  const [storeSettingsBusy, setStoreSettingsBusy] = useState(false);
  const alertedDisputesRef = useRef(new Set());

  const urgentDispute = (disputes.data || []).find(
    (d) => ["open", "opened"].includes(d.status) && d.seller_call_triggered_at && !d.escalated_to_telegram_at,
  );

  useEffect(() => {
    if (!urgentDispute || alertedDisputesRef.current.has(urgentDispute.id)) return;
    alertedDisputesRef.current.add(urgentDispute.id);
    const msg = "Urgent alert from BlipOut. You have an unresolved customer dispute with less than 5 minutes remaining before it escalates to support. Please review and resolve it now.";
    api.disputeAiTts(msg, "nova")
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        return audio.play();
      })
      .catch(() => null);
  }, [urgentDispute]);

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

  return (
    <Shell testid="page-store" title={s?.name || "Store dashboard"} subtitle={s ? <span className="flex flex-wrap gap-1.5"><VendorBadge type={s.vendorType} testid="store-vendor-badge" /></span> : "Manage orders, catalog and payouts."}>
      {!storeId ? (
        <div className="mt-8">
          {authLoading ? <ListSkeleton rows={2} />
            : sessionError ? <ErrorState testid="session-error" message={sessionError} onRetry={retrySession} />
            : <EmptyState testid="no-store" title="No store linked to this account" text="Sign in with a store owner account to manage your store." />}
        </div>
      ) : (
        <>
          {store.error && <div className="mt-6"><ErrorState testid="store-error" message={store.error} onRetry={store.reload} /></div>}
          <div className="sticky top-[65px] z-30 -mx-4 mt-5 border-b border-slate-200/70 bg-[#FAF7F2]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-3">
            <SubTabs prefix="store-tab" value={tab} onChange={setTab} tabs={[["orders", "Orders", needsAction], ["messages", "Messages", unreadInquiries], ["delivery", "Delivery Team"], ["storefront", "Store info"], ["catalog", "Products"], ["settlements", "Payouts & returns"]]} />
          </div>
          {urgentDispute && tab !== "settlements" && (
            <button
              type="button"
              onClick={() => setTab("settlements")}
              className="mt-4 flex w-full animate-pulse items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-left text-sm font-semibold text-rose-900"
            >
              <span className="flex items-center gap-2"><PhoneCall className="h-4 w-4 shrink-0" />Urgent: 10m AI Call Alert — less than 5 mins left to resolve dispute before Telegram escalation</span>
              <span className="shrink-0 underline underline-offset-4">Resolve Now</span>
            </button>
          )}
          {unreadInquiries > 0 && tab !== "messages" && (
            <button
              type="button"
              onClick={() => setTab("messages")}
              className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#D8CBB8] bg-[#FAF7F2] px-4 py-3 text-left text-sm font-medium text-[#1C1915] transition-colors hover:bg-[#F3ECE0]"
            >
              <span>💬 {unreadInquiries} customer {unreadInquiries === 1 ? "message" : "messages"} waiting for your reply</span>
              <span className="shrink-0 font-semibold underline underline-offset-4">Open Messages</span>
            </button>
          )}
          <div className="mt-5 space-y-4">
            {tab === "orders" && (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi testid="kpi-today-orders" label="Today's Orders" value={orders.data ? today.length : null} loading={orders.loading} />
            <Kpi testid="kpi-needs-action" label="Needs your attention" value={orders.data ? needsAction : null} loading={orders.loading} />
            <Kpi testid="kpi-active-orders" label="Active Orders" value={orders.data ? active : null} loading={orders.loading} />
            <Kpi testid="kpi-gross-sales" label="Today's sales" value={orders.data ? inr(gross) : null} loading={orders.loading} hint="Excludes cancelled orders" />
          </div>
                <div className="flex items-center justify-between gap-3 pt-2"><p className="text-xs text-slate-500">Orders refresh automatically every 20 seconds.</p><button type="button" data-testid="orders-refresh" onClick={orders.reload} aria-label="Refresh orders" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700"><RefreshCw className="h-4 w-4" /></button></div>
                <OrderQueue orders={orders} />
              </>
            )}
            {tab === "messages" && <StoreMessages storeId={storeId} inquiries={inquiries} />}
            {tab === "delivery" && <DeliveryPartners storeId={storeId} />}
            {tab === "storefront" && (
              <>
              {s && <SellerKyc storeId={storeId} store={s} onSubmitted={store.reload} />}
              <div className="grid gap-3 md:grid-cols-2">
            <label className="flex min-h-[92px] items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-indigo-700"><Store className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">Store listing</span><span className="mt-0.5 block text-xs leading-5 text-slate-600">{s?.isOpen ? "Visible to nearby customers" : "Hidden from customers"}</span></span>
              <Switch data-testid="store-open-switch" checked={!!s?.isOpen} onCheckedChange={(v) => patchStore({ is_open: v })} disabled={storeSettingsBusy} className="data-[state=checked]:bg-slate-900" />
            </label>
            <label className="flex min-h-[92px] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-600"><Bike className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">Store-arranged delivery</span><span className="mt-0.5 block text-xs leading-5 text-slate-600">Optional; delivery is handled directly by your store.</span></span>
              <Switch data-testid="store-delivery-switch" checked={!!s?.deliveryEnabled} onCheckedChange={(v) => patchStore({ delivery_enabled: v })} disabled={storeSettingsBusy} className="data-[state=checked]:bg-slate-900" />
            </label>
          </div>
          {s?.listing_tier !== "PRO_DISCOVERY" && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4">
            <div><p className="text-sm font-semibold text-slate-900">Get discovered nearby</p><p className="mt-0.5 text-xs text-slate-600">Pro Discovery boosts your listing within nearby distance bands.</p></div>
            <button type="button" disabled={subscriptionBusy} onClick={subscribeDiscovery} className="h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-60">{subscriptionBusy ? "Opening checkout…" : "Activate Pro Discovery"}</button>
          </div>}
              </>
            )}
            {tab === "storefront" && s && (
              <div className="grid gap-4 lg:grid-cols-2">
                <SpecialsEditor key={s.specialsUpdatedAt || "new"} storeId={storeId} store={s} products={catalogProducts.data || []} onSaved={(specials, at) => store.setData((x) => ({ ...x, specials, specialsUpdatedAt: at }))} />
                <CoverUpload storeId={storeId} store={s} onSaved={(image) => store.setData((x) => ({ ...x, image }))} />
              </div>
            )}
            {tab === "catalog" && <CatalogManager storeId={storeId} />}
            {tab === "settlements" && <Settlements storeId={storeId} />}
          </div>
        </>
      )}
      {user?.role === "store_owner" && tab === "storefront" && <AccountDeletionZone accountLabel="Store account" />}
    </Shell>
  );
}
