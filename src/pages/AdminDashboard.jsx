import { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Banknote,
  ChevronRight,
  Package,
  Search,
  Shield,
  Store,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  getAdminAllStores,
  getAdminStats,
  getAdminStoreProducts,
  getAdminUsers,
  getPendingStores,
  updateStoreApproval,
} from "@/lib/api";
import { useToast } from "@/components/toast-context";
import { Skeleton } from "@/components/ui/skeleton";
import BackToTop from "@/components/BackToTop";
import { getDashboardGreeting } from "@/lib/greeting";

const MotionDiv = motion.div;

// ─── Approval Modal ────────────────────────────────────────────────────────────
function ApprovalModal({ store, onClose, onConfirm, action }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const isApprove = action === "approved";

  const handleSubmit = async () => {
    setBusy(true);
    await onConfirm(store.id, action, note.trim());
    setBusy(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <MotionDiv
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md rounded-t-[2rem] bg-white p-6 shadow-2xl sm:rounded-[2rem]"
      >
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full p-1.5 text-[#464555] hover:bg-[#f0f0f8]">
          <X size={18} />
        </button>

        <div className={`flex size-12 items-center justify-center rounded-2xl ${isApprove ? "bg-[#eeeaff]" : "bg-red-50"}`}>
          {isApprove ? <BadgeCheck size={24} className="text-[#4f46e5]" /> : <XCircle size={24} className="text-red-500" />}
        </div>

        <h3 className="mt-4 text-lg font-black text-[#131b2e]">
          {isApprove ? "Approve store" : "Reject store"}
        </h3>
        <p className="mt-1 text-sm text-[#464555]">
          <span className="font-semibold">{store.business_name}</span>
          {store.city ? ` · ${store.city}` : ""}
        </p>

        <div className="mt-4">
          <label className="block text-xs font-black uppercase tracking-widest text-[#464555]">
            {isApprove ? "Note (optional)" : "Reason for rejection"}
          </label>
          <textarea
            className="mt-2 w-full resize-none rounded-2xl border border-[#131b2e]/10 p-3 text-sm focus:border-[#4f46e5] focus:outline-none"
            rows={3}
            placeholder={isApprove ? "Internal note for the record…" : "Let the team know why…"}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSubmit}
            className={`flex-1 rounded-full py-3 text-sm font-black text-white transition disabled:opacity-60 ${
              isApprove
                ? "bg-[#4f46e5] shadow-[0_8px_20px_rgba(79,70,229,0.28)] hover:bg-[#3d35c7]"
                : "bg-red-500 shadow-[0_8px_20px_rgba(239,68,68,0.25)] hover:bg-red-600"
            }`}
          >
            {busy ? "Saving…" : isApprove ? "Approve store" : "Reject store"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#131b2e]/10 px-5 py-3 text-sm font-bold text-[#131b2e] hover:border-[#4f46e5]/30"
          >
            Cancel
          </button>
        </div>
      </MotionDiv>
    </div>
  );
}

// ─── Store Detail Drawer ────────────────────────────────────────────────────────
function StoreDetailDrawer({ store, onClose, onApprove, onReject }) {
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const API_BASE = "https://api.blipout.com";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await getAdminStoreProducts(store.id, "admin");
        if (!cancelled) setProducts(Array.isArray(response?.data) ? response.data : []);
      } catch {
        // silent
      } finally {
        if (!cancelled) setProductsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [store.id]);

  const isPending = store.onboarding_status === "pending";

  const InfoRow = ({ label, value }) =>
    value ? (
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] font-black uppercase tracking-widest text-[#777587]">{label}</span>
        <span className="text-sm font-semibold text-[#131b2e]">{value}</span>
      </div>
    ) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <MotionDiv
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex w-full max-w-xl flex-col rounded-t-[2rem] bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-[2rem]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between border-b border-[#131b2e]/6 p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="size-12 shrink-0 overflow-hidden rounded-2xl border border-[#131b2e]/8 bg-[#f0eeff]">
              {store.logo_url ? (
                <img
                  src={`${API_BASE}${store.logo_url}`}
                  alt={store.business_name}
                  className="size-full object-cover"
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                />
              ) : (
                <div className="flex size-full items-center justify-center">
                  <Store size={18} className="text-[#4f46e5]/40" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-black text-[#131b2e]">{store.business_name}</p>
              <p className="mt-0.5 text-xs text-[#777587]">
                {[store.locality_name, store.city, store.state].filter(Boolean).join(", ") || "Location not set"}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="ml-3 shrink-0 rounded-full p-1.5 text-[#464555] hover:bg-[#f0f0f8]">
            <X size={18} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          {/* Banner */}
          {store.banner_url && (
            <div className="h-32 w-full overflow-hidden bg-[#f0eeff]">
              <img
                src={`${API_BASE}${store.banner_url}`}
                alt="Store banner"
                className="h-full w-full object-cover"
                onError={(e) => { e.currentTarget.parentElement.style.display = "none"; }}
              />
            </div>
          )}

          <div className="space-y-5 p-5">
            {/* Status + vendor type */}
            <div className="flex flex-wrap gap-2">
              <StatusChip status={store.onboarding_status} />
              {store.vendor_type && (
                <span className="rounded-full border border-[#131b2e]/10 px-2.5 py-1 text-xs font-bold capitalize text-[#464555]">
                  {store.vendor_type}
                </span>
              )}
              {store.is_active && (
                <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">Active</span>
              )}
              {store.visibility_active && (
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">Visible</span>
              )}
            </div>

            {/* Contact & address */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#131b2e]/6 bg-[#faf9ff] p-4">
              <InfoRow label="Phone" value={store.phone} />
              <InfoRow label="Email" value={store.email} />
              <InfoRow label="Address" value={store.address_line_1} />
              <InfoRow label="City" value={[store.city, store.state].filter(Boolean).join(", ")} />
              <InfoRow label="Locality" value={store.locality_name} />
              <InfoRow label="Joined" value={store.created_at ? new Date(store.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null} />
            </div>

            {/* Products */}
            <div>
              <p className="mb-3 text-xs font-black uppercase tracking-widest text-[#777587]">
                Products listed
              </p>
              {productsLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-2xl" />)}
                </div>
              ) : products.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d8dcf0] py-8 text-center text-sm text-[#777587]">
                  No products listed yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {products.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-2xl border border-[#131b2e]/6 bg-[#faf9ff] p-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#131b2e]">{p.name}</p>
                        <p className="mt-0.5 text-xs text-[#777587]">{p.category || "Uncategorised"}</p>
                      </div>
                      <div className="ml-4 flex shrink-0 items-center gap-3">
                        <span className="text-sm font-black text-[#131b2e]">₹{Number(p.price).toLocaleString("en-IN")}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${p.is_available ? "bg-green-50 text-green-700" : "bg-[#f0f0f0] text-[#777587]"}`}>
                          {p.is_available ? `${p.stock_quantity ?? "—"} in stock` : "Unavailable"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer actions — only for pending stores */}
        {isPending && (
          <div className="shrink-0 border-t border-[#131b2e]/6 p-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { onApprove(store); onClose(); }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#4f46e5] py-3 text-sm font-black text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)] hover:bg-[#3d35c7]"
              >
                <BadgeCheck size={15} />
                Approve store
              </button>
              <button
                type="button"
                onClick={() => { onReject(store); onClose(); }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-red-50 py-3 text-sm font-bold text-red-600 hover:bg-red-100"
              >
                <XCircle size={15} />
                Reject
              </button>
            </div>
          </div>
        )}
      </MotionDiv>
    </div>
  );
}

// ─── Status chip ───────────────────────────────────────────────────────────────
function StatusChip({ status }) {
  const map = {
    approved: "bg-green-50 text-green-700",
    pending: "bg-[#eeeaff] text-[#4f46e5]",
    rejected: "bg-red-50 text-red-600",
    blocked: "bg-red-50 text-red-600",
    suspended: "bg-amber-50 text-amber-700",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold capitalize ${map[status] || "bg-[#f0f0f0] text-[#777587]"}`}>
      {status === "approved" && <BadgeCheck size={11} className="mr-1" />}
      {status}
    </span>
  );
}

// ─── Stat Card ─────────────────────────────────────────────────────────────────
function StatCard({ icon: IconComponent, label, value, loading, accent = false }) {
  const Icon = IconComponent;
  return (
    <div className={`rounded-[24px] border p-5 shadow-[0_12px_32px_rgba(30,22,51,0.06)] ${accent ? "border-[#4f46e5]/20 bg-[#4f46e5]" : "border-[#4f46e5]/10 bg-white"}`}>
      {loading ? (
        <Skeleton className="h-24 w-full rounded-2xl" />
      ) : (
        <>
          <div className={`flex size-9 items-center justify-center rounded-xl ${accent ? "bg-white/20" : "bg-[#eeeaff]"}`}>
            <Icon size={18} className={accent ? "text-white" : "text-[#4f46e5]"} />
          </div>
          <p className={`mt-4 text-xs font-bold uppercase tracking-widest ${accent ? "text-white/70" : "text-[#777587]"}`}>{label}</p>
          <p className={`mt-1.5 text-3xl font-black ${accent ? "text-white" : "text-[#131b2e]"}`}>{value}</p>
        </>
      )}
    </div>
  );
}

// ─── Tabs ──────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "pending", label: "Pending approval" },
  { id: "stores", label: "All stores" },
  { id: "users", label: "Users" },
];

// ─── Main Component ────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [pendingStores, setPendingStores] = useState([]);
  const [allStores, setAllStores] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState("pending");
  const [userQuery, setUserQuery] = useState("");
  const [storeQuery, setStoreQuery] = useState("");
  const [modal, setModal] = useState(null); // { store, action }
  const [productDrawer, setProductDrawer] = useState(null); // store
  const loadedRef = useRef(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [statsRes, pendingRes, allRes, usersRes] = await Promise.allSettled([
        getAdminStats("admin"),
        getPendingStores("admin"),
        getAdminAllStores({}, "admin"),
        getAdminUsers("admin"),
      ]);

      const unwrap = (r) =>
        r.status === "fulfilled"
          ? Array.isArray(r.value?.data) ? r.value.data : r.value?.data?.data || []
          : [];

      setStats(statsRes.status === "fulfilled" ? statsRes.value?.data || null : null);
      setPendingStores(unwrap(pendingRes));
      setAllStores(unwrap(allRes));
      setUsers(unwrap(usersRes));
    } catch (error) {
      showToast({ message: error.message || "Could not load dashboard.", type: "error" });
    } finally {
      setLoading(false);
      loadedRef.current = true;
    }
  }, [showToast]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleApprovalConfirm = async (storeId, status) => {
    try {
      await updateStoreApproval(storeId, { onboardingStatus: status }, "admin");
      showToast({
        message: status === "approved" ? "Store approved." : "Store rejected.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      showToast({ message: error.message || "Could not update store.", type: "error" });
    }
  };

  const filteredUsers = users.filter((u) => {
    const hay = `${u.full_name || ""} ${u.email || ""} ${u.default_role || ""}`.toLowerCase();
    return hay.includes(userQuery.trim().toLowerCase());
  });

  const filteredStores = allStores.filter((s) => {
    if (!storeQuery.trim()) return true;
    const hay = `${s.business_name || ""} ${s.city || ""} ${s.locality_name || ""}`.toLowerCase();
    return hay.includes(storeQuery.trim().toLowerCase());
  });

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#faf8ff_0%,#f5f6ff_100%)]">
      {/* Modals */}
      <AnimatePresence>
        {modal && (
          <ApprovalModal
            key="approval-modal"
            store={modal.store}
            action={modal.action}
            onClose={() => setModal(null)}
            onConfirm={handleApprovalConfirm}
          />
        )}
        {productDrawer && (
          <StoreProductsDrawer
            key="products-drawer"
            store={productDrawer}
            onClose={() => setProductDrawer(null)}
          />
        )}
      </AnimatePresence>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Header */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eeeaff] px-3 py-1">
              <Shield size={12} className="text-[#4f46e5]" />
              <span className="text-xs font-black uppercase tracking-widest text-[#4f46e5]">Admin</span>
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-[#131b2e] sm:text-3xl">
              {getDashboardGreeting("Admin", "admin")}
            </h1>
            <p className="mt-1 text-sm text-[#464555]">
              Platform overview — stores, users, approvals, and revenue.
            </p>
          </div>
          {pendingStores.length > 0 && (
            <div className="mt-3 flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-4 py-2 sm:mt-0">
              <span className="size-2 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-xs font-bold text-amber-700">
                {pendingStores.length} store{pendingStores.length !== 1 ? "s" : ""} awaiting approval
              </span>
            </div>
          )}
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard icon={Users} label="Total users" value={users.length || "—"} loading={loading} />
          <StatCard icon={Store} label="Pending stores" value={pendingStores.length || "0"} loading={loading} accent />
          <StatCard icon={Package} label="Total orders" value={stats?.total_orders ?? "—"} loading={loading} />
          <StatCard
            icon={Banknote}
            label="Platform revenue"
            value={stats?.total_platform_revenue != null
              ? `₹${Math.round(Number(stats.total_platform_revenue)).toLocaleString("en-IN")}`
              : "—"}
            loading={loading}
          />
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 overflow-x-auto rounded-2xl border border-[#131b2e]/6 bg-white p-1 shadow-[0_4px_16px_rgba(30,22,51,0.05)]">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex min-h-[40px] flex-1 items-center justify-center whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                activeTab === tab.id
                  ? "bg-[#4f46e5] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]"
                  : "text-[#464555] hover:text-[#131b2e]"
              }`}
            >
              {tab.label}
              {tab.id === "pending" && pendingStores.length > 0 && (
                <span className={`ml-2 rounded-full px-1.5 py-0.5 text-xs font-black ${activeTab === "pending" ? "bg-white/25 text-white" : "bg-[#4f46e5]/10 text-[#4f46e5]"}`}>
                  {pendingStores.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <AnimatePresence mode="wait">
          {/* Pending Approval */}
          {activeTab === "pending" && (
            <MotionDiv
              key="pending"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              {loading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-3xl" />)}
                </div>
              ) : pendingStores.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#d8dcf0] bg-white p-12 text-center">
                  <BadgeCheck size={32} className="mx-auto text-green-400" />
                  <p className="mt-3 text-base font-bold text-[#131b2e]">All caught up!</p>
                  <p className="mt-1 text-sm text-[#464555]">No stores are waiting for approval right now.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingStores.map((store) => (
                    <div
                      key={store.id}
                      className="rounded-[24px] border border-[#131b2e]/6 bg-white p-4 shadow-[0_8px_24px_rgba(30,22,51,0.06)] sm:p-5"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 gap-3">
                          {/* Store logo */}
                          <div className="size-12 shrink-0 overflow-hidden rounded-xl border border-[#131b2e]/8 bg-[#f0eeff]">
                            {store.logo_url ? (
                              <img
                                src={`https://api.blipout.com${store.logo_url}`}
                                alt={store.business_name}
                                className="size-full object-cover"
                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                              />
                            ) : (
                              <div className="flex size-full items-center justify-center">
                                <Store size={18} className="text-[#4f46e5]/40" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-base font-black text-[#131b2e]">{store.business_name}</p>
                            <p className="mt-0.5 text-sm text-[#464555]">
                              {[store.locality_name, store.city, store.state].filter(Boolean).join(", ") || "Location not provided"}
                            </p>
                            {(store.phone || store.email) && (
                              <p className="mt-0.5 text-xs text-[#777587]">
                                {[store.phone, store.email].filter(Boolean).join(" · ")}
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap gap-2">
                              <StatusChip status={store.onboarding_status} />
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setProductDrawer(store)}
                          className="flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-[#131b2e]/10 bg-[#faf9ff] px-3 py-2 text-xs font-bold text-[#464555] hover:border-[#4f46e5]/30 hover:text-[#4f46e5]"
                        >
                          <Package size={13} />
                          View products
                          <ChevronRight size={13} />
                        </button>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setModal({ store, action: "approved" })}
                          className="flex items-center gap-1.5 rounded-full bg-[#4f46e5] px-5 py-2.5 text-sm font-black text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)] transition hover:bg-[#3d35c7]"
                        >
                          <BadgeCheck size={15} />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setModal({ store, action: "rejected" })}
                          className="flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-100"
                        >
                          <XCircle size={15} />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </MotionDiv>
          )}

          {/* All Stores */}
          {activeTab === "stores" && (
            <MotionDiv
              key="stores"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-black text-[#131b2e]">
                  All stores <span className="ml-2 text-sm font-bold text-[#777587]">{allStores.length}</span>
                </h2>
                <div className="relative w-full sm:max-w-xs">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#777587]" />
                  <input
                    type="text"
                    value={storeQuery}
                    onChange={(e) => setStoreQuery(e.target.value)}
                    placeholder="Search stores"
                    className="w-full rounded-2xl border border-[#131b2e]/10 py-2.5 pl-9 pr-4 text-sm focus:border-[#4f46e5] focus:outline-none"
                  />
                </div>
              </div>

              {loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}
                </div>
              ) : (
                <div className="overflow-hidden rounded-[24px] border border-[#131b2e]/6 bg-white shadow-[0_8px_24px_rgba(30,22,51,0.06)]">
                  {filteredStores.length === 0 ? (
                    <div className="py-12 text-center text-sm text-[#464555]">No stores found.</div>
                  ) : (
                    filteredStores.map((store, i) => (
                      <div
                        key={store.id}
                        className={`flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 ${i > 0 ? "border-t border-[#131b2e]/6" : ""}`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="size-9 shrink-0 overflow-hidden rounded-xl border border-[#131b2e]/8 bg-[#f0eeff]">
                            {store.logo_url ? (
                              <img
                                src={`https://api.blipout.com${store.logo_url}`}
                                alt={store.business_name}
                                className="size-full object-cover"
                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                              />
                            ) : (
                              <div className="flex size-full items-center justify-center">
                                <Store size={14} className="text-[#4f46e5]/40" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-bold text-[#131b2e]">{store.business_name}</p>
                              {store.onboarding_status === "approved" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-bold text-green-700">
                                  <BadgeCheck size={11} />
                                  Approved by BlipOut
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#777587]">
                              {[store.locality_name, store.city].filter(Boolean).join(", ") || "—"}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusChip status={store.onboarding_status} />
                          <button
                            type="button"
                            onClick={() => setProductDrawer(store)}
                            className="rounded-xl border border-[#131b2e]/10 p-2 text-[#464555] hover:border-[#4f46e5]/30 hover:text-[#4f46e5]"
                          >
                            <Package size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </MotionDiv>
          )}

          {/* Users */}
          {activeTab === "users" && (
            <MotionDiv
              key="users"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-black text-[#131b2e]">
                  All users <span className="ml-2 text-sm font-bold text-[#777587]">{users.length}</span>
                </h2>
                <div className="relative w-full sm:max-w-xs">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#777587]" />
                  <input
                    type="text"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Search by name, email, or role"
                    className="w-full rounded-2xl border border-[#131b2e]/10 py-2.5 pl-9 pr-4 text-sm focus:border-[#4f46e5] focus:outline-none"
                  />
                </div>
              </div>

              {loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-2xl" />)}
                </div>
              ) : (
                <div className="overflow-hidden rounded-[24px] border border-[#131b2e]/6 bg-white shadow-[0_8px_24px_rgba(30,22,51,0.06)]">
                  {/* Mobile: card list */}
                  <div className="sm:hidden">
                    {filteredUsers.length === 0 ? (
                      <div className="py-10 text-center text-sm text-[#464555]">No users found.</div>
                    ) : filteredUsers.map((u, i) => (
                      <div key={u.id} className={`px-4 py-3.5 ${i > 0 ? "border-t border-[#131b2e]/6" : ""}`}>
                        <p className="text-sm font-bold text-[#131b2e]">{u.full_name || "Unnamed user"}</p>
                        <p className="mt-0.5 text-xs text-[#777587]">{u.email || "—"}</p>
                        <p className="mt-1 text-xs font-semibold capitalize text-[#4f46e5]">{u.default_role || "—"}</p>
                      </div>
                    ))}
                  </div>
                  {/* Desktop: table */}
                  <table className="hidden w-full text-left text-sm sm:table">
                    <thead className="border-b border-[#131b2e]/6 bg-[#faf9ff]">
                      <tr>
                        <th className="px-5 py-3 text-xs font-black uppercase tracking-widest text-[#777587]">Name</th>
                        <th className="px-5 py-3 text-xs font-black uppercase tracking-widest text-[#777587]">Email</th>
                        <th className="px-5 py-3 text-xs font-black uppercase tracking-widest text-[#777587]">Role</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-5 py-8 text-center text-sm text-[#464555]">
                            No users found.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u, i) => (
                          <tr key={u.id} className={i > 0 ? "border-t border-[#131b2e]/6" : ""}>
                            <td className="px-5 py-3 font-semibold text-[#131b2e]">{u.full_name || "Unnamed user"}</td>
                            <td className="px-5 py-3 text-[#464555]">{u.email || "—"}</td>
                            <td className="px-5 py-3 capitalize text-[#464555]">{u.default_role || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </MotionDiv>
          )}
        </AnimatePresence>
      </div>

      <BackToTop />
    </div>
  );
}
