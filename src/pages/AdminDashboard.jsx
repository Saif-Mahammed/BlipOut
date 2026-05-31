import { useCallback, useEffect, useRef, useState } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import {
  BadgeCheck,
  Banknote,
  ChevronRight,
  Eye,
  EyeOff,
  MapPin,
  Package,
  Plus,
  Search,
  Settings,
  Shield,
  Store,
  Tag,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  createAdminLocality,
  getAdminAllStores,
  getAdminConfig,
  getAdminLocalities,
  getAdminReports,
  getAdminStats,
  getAdminStoreProducts,
  getAdminUsers,
  getAdminCoupons,
  createAdminCoupon,
  getPendingStores,
  patchAdminFeatureFlags,
  patchAdminTaxes,
  setAdminStoreVisibility,
  updateStoreApproval,
} from "@/lib/api";
import { useToast } from "@/components/toast-context";
import { Skeleton } from "@/components/ui/skeleton";
import BackToTop from "@/components/BackToTop";
import { getDashboardGreeting } from "@/lib/greeting";
import { resolveAssetUrl } from "@/lib/asset-url";

const MotionDiv = motion.div;

// ─── Approval Modal ────────────────────────────────────────────────────────────
function ApprovalModal({ store, onClose, onConfirm, action }) {
  const { tx } = useAutoTranslate();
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
          {isApprove ? tx("Approve store") : tx("Reject store")}
        </h3>
        <p className="mt-1 text-sm text-[#464555]">
          <span className="font-semibold">{store.business_name}</span>
          {store.city ? ` · ${store.city}` : ""}
        </p>
        <div className="mt-4">
          <label className="block text-xs font-black uppercase tracking-widest text-[#464555]">
            {isApprove ? tx("Note (optional)") : tx("Reason for rejection")}
          </label>
          <textarea
            className="mt-2 w-full resize-none rounded-2xl border border-[#131b2e]/10 p-3 text-sm focus:border-[#4f46e5] focus:outline-none"
            rows={3}
            placeholder={isApprove ? tx("Internal note for the record…") : tx("Let the team know why…")}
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
            {busy ? tx("Saving…") : isApprove ? tx("Approve store") : tx("Reject store")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#131b2e]/10 px-5 py-3 text-sm font-bold text-[#131b2e] hover:border-[#4f46e5]/30"
          >
            {tx("Cancel")}
          </button>
        </div>
      </MotionDiv>
    </div>
  );
}

// ─── Store Detail Drawer ────────────────────────────────────────────────────────
function StoreDetailDrawer({ store, onClose, onApprove, onReject }) {
  const { tx } = useAutoTranslate();
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);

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
        <div className="flex shrink-0 items-start justify-between border-b border-[#131b2e]/6 p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="size-12 shrink-0 overflow-hidden rounded-2xl border border-[#131b2e]/8 bg-[#f0ece8]">
              {store.logo_url ? (
                <img
                  src={resolveAssetUrl(store.logo_url)}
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
        <div className="flex-1 overflow-y-auto">
          {store.banner_url && (
            <div className="h-32 w-full overflow-hidden bg-[#f0ece8]">
              <img
                src={resolveAssetUrl(store.banner_url)}
                alt="Store banner"
                className="h-full w-full object-cover"
                onError={(e) => { e.currentTarget.parentElement.style.display = "none"; }}
              />
            </div>
          )}
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap gap-2">
              <StatusChip status={store.onboarding_status} />
              {store.vendor_type && (
                <span className="rounded-full border border-[#131b2e]/10 px-2.5 py-1 text-xs font-bold capitalize text-[#464555]">
                  {store.vendor_type}
                </span>
              )}
              {store.is_active && (
                <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">{tx("Active")}</span>
              )}
              {store.visibility_active && (
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">{tx("Visible")}</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#131b2e]/6 bg-[#fafaf8] p-4">
              <InfoRow label="Phone" value={store.phone} />
              <InfoRow label="Email" value={store.email} />
              <InfoRow label="Address" value={store.address_line_1} />
              <InfoRow label="City" value={[store.city, store.state].filter(Boolean).join(", ")} />
              <InfoRow label="Locality" value={store.locality_name} />
              <InfoRow label="Joined" value={store.created_at ? new Date(store.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null} />
            </div>
            <div>
              <p className="mb-3 text-xs font-black uppercase tracking-widest text-[#777587]">{tx("Products listed")}</p>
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
                    <div key={p.id} className="flex items-center justify-between rounded-2xl border border-[#131b2e]/6 bg-[#fafaf8] p-3.5">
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
        {isPending && (
          <div className="shrink-0 border-t border-[#131b2e]/6 p-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { onApprove(store); onClose(); }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#4f46e5] py-3 text-sm font-black text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)] hover:bg-[#3d35c7]"
              >
                <BadgeCheck size={15} />
                {tx("Approve store")}
              </button>
              <button
                type="button"
                onClick={() => { onReject(store); onClose(); }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-red-50 py-3 text-sm font-bold text-red-600 hover:bg-red-100"
              >
                <XCircle size={15} />
                {tx("Reject")}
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
    <div className={`rounded-[24px] border p-5 shadow-[0_12px_32px_rgba(30,22,51,0.06)] ${accent ? "border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50" : "border-[#e8e4e0] bg-white"}`}>
      {loading ? (
        <Skeleton className="h-24 w-full rounded-2xl" />
      ) : (
        <>
          <div className={`flex size-9 items-center justify-center rounded-xl ${accent ? "bg-amber-100" : "bg-[#f0ece8]"}`}>
            <Icon size={18} className={accent ? "text-amber-700" : "text-[#4f46e5]"} />
          </div>
          <p className={`mt-4 text-xs font-bold uppercase tracking-widest ${accent ? "text-amber-700/80" : "text-[#777587]"}`}>{label}</p>
          <p className={`mt-1.5 text-3xl font-black ${accent ? "text-amber-900" : "text-[#131b2e]"}`}>{value}</p>
        </>
      )}
    </div>
  );
}

// ─── Tax/Fee config row ────────────────────────────────────────────────────────
function TaxConfigRow({ config, onToggle, onRateChange, saving }) {
  const { tx } = useAutoTranslate();
  const [localRate, setLocalRate] = useState(String(config.rate ?? ""));
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[#131b2e]/6 bg-[#fafaf8] p-4">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-[#131b2e]">{config.name}</p>
        {config.description && (
          <p className="mt-1 text-xs leading-relaxed text-[#777587]">{config.description}</p>
        )}
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs text-[#464555]">{tx("Rate:")}</span>
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={localRate}
            onChange={(e) => setLocalRate(e.target.value)}
            onBlur={() => {
              const v = parseFloat(localRate);
              if (!Number.isNaN(v)) onRateChange(config.code, v);
            }}
            className="w-20 rounded-xl border border-[#131b2e]/10 px-2 py-1 text-sm font-semibold text-[#131b2e] focus:border-[#4f46e5] focus:outline-none"
          />
          <span className="text-xs text-[#464555]">%</span>
        </div>
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => onToggle(config.code, !config.is_enabled)}
        className={`shrink-0 rounded-full px-4 py-2 text-xs font-black transition disabled:opacity-60 ${
          config.is_enabled
            ? "bg-[#4f46e5] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]"
            : "border border-[#131b2e]/10 bg-white text-[#464555]"
        }`}
      >
        {config.is_enabled ? "Enabled" : "Disabled"}
      </button>
    </div>
  );
}

// ─── Feature flag row ──────────────────────────────────────────────────────────
function FeatureFlagRow({ flag, onToggle, saving }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#131b2e]/6 bg-[#fafaf8] p-4">
      <div className="min-w-0">
        <p className="text-sm font-bold text-[#131b2e]">{flag.key}</p>
        {flag.description && (
          <p className="mt-0.5 text-xs text-[#777587]">{flag.description}</p>
        )}
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => onToggle(flag.key, !flag.is_enabled)}
        className={`shrink-0 rounded-full px-4 py-2 text-xs font-black transition disabled:opacity-60 ${
          flag.is_enabled
            ? "bg-[#4f46e5] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]"
            : "border border-[#131b2e]/10 bg-white text-[#464555]"
        }`}
      >
        {flag.is_enabled ? "On" : "Off"}
      </button>
    </div>
  );
}

// ─── Tabs ──────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "pending", label: "Pending" },
  { id: "stores", label: "Stores" },
  { id: "users", label: "Users" },
  { id: "revenue", label: "Revenue" },
  { id: "config", label: "Config" },
  { id: "localities", label: "Localities" },
  { id: "coupons", label: "Coupons" },
];

// ─── Main Component ────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const { tx } = useAutoTranslate();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [pendingStores, setPendingStores] = useState([]);
  const [allStores, setAllStores] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState("pending");
  const [userQuery, setUserQuery] = useState("");
  const [storeQuery, setStoreQuery] = useState("");
  const [modal, setModal] = useState(null);
  const [productDrawer, setProductDrawer] = useState(null);
  const loadedRef = useRef(false);

  // Revenue
  const [reports, setReports] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(false);

  // Config
  const [config, setConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);
  const [pendingTaxRates, setPendingTaxRates] = useState({});

  // Localities
  const [localities, setLocalities] = useState([]);
  const [localitiesLoading, setLocalitiesLoading] = useState(false);
  const [localitySearch, setLocalitySearch] = useState("");
  const [newLocality, setNewLocality] = useState({ name: "", city: "", state: "", pincode: "" });
  const [addingLocality, setAddingLocality] = useState(false);
  const [showLocalityForm, setShowLocalityForm] = useState(false);

  // Coupons
  const [coupons, setCoupons] = useState([]);
  const [couponsLoading, setCouponsLoading] = useState(false);
  const [newCoupon, setNewCoupon] = useState({ code: "", discountType: "fixed", discountValue: "", minOrderAmount: "", maxUsageCount: "" });
  const [addingCoupon, setAddingCoupon] = useState(false);
  const [showCouponForm, setShowCouponForm] = useState(false);

  // Visibility saving state
  const [visibilitySaving, setVisibilitySaving] = useState({});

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

  const loadReports = useCallback(async () => {
    if (reports) return;
    setReportsLoading(true);
    try {
      const res = await getAdminReports("admin");
      setReports(res?.data || null);
    } catch {
      showToast({ message: "Could not load reports.", type: "error" });
    } finally {
      setReportsLoading(false);
    }
  }, [reports, showToast]);

  const loadConfig = useCallback(async () => {
    if (config) return;
    setConfigLoading(true);
    try {
      const res = await getAdminConfig("admin");
      setConfig(res?.data || null);
    } catch {
      showToast({ message: "Could not load configuration.", type: "error" });
    } finally {
      setConfigLoading(false);
    }
  }, [config, showToast]);

  const loadLocalities = useCallback(async () => {
    setLocalitiesLoading(true);
    try {
      const res = await getAdminLocalities({ search: localitySearch }, "admin");
      setLocalities(Array.isArray(res?.data?.data) ? res.data.data : Array.isArray(res?.data) ? res.data : []);
    } catch {
      showToast({ message: "Could not load localities.", type: "error" });
    } finally {
      setLocalitiesLoading(false);
    }
  }, [localitySearch, showToast]);

  const loadCoupons = useCallback(async () => {
    if (coupons.length) return;
    setCouponsLoading(true);
    try {
      const res = await getAdminCoupons("admin");
      setCoupons(Array.isArray(res?.data) ? res.data : []);
    } catch {
      showToast({ message: "Could not load coupons.", type: "error" });
    } finally {
      setCouponsLoading(false);
    }
  }, [coupons.length, showToast]);

  useEffect(() => {
    if (activeTab === "revenue") loadReports();
    if (activeTab === "config") loadConfig();
    if (activeTab === "localities") loadLocalities();
    if (activeTab === "coupons") loadCoupons();
  }, [activeTab, loadReports, loadConfig, loadLocalities, loadCoupons]);

  const handleApprovalConfirm = async (storeId, status) => {
    try {
      await updateStoreApproval(storeId, { onboardingStatus: status }, "admin");
      showToast({ message: status === "approved" ? "Store approved." : "Store rejected.", type: "success" });
      await loadData();
    } catch (error) {
      showToast({ message: error.message || "Could not update store.", type: "error" });
    }
  };

  const handleVisibilityToggle = async (store) => {
    setVisibilitySaving((prev) => ({ ...prev, [store.id]: true }));
    try {
      await setAdminStoreVisibility(store.id, { visibilityActive: !store.visibility_active }, "admin");
      setAllStores((prev) => prev.map((s) => s.id === store.id ? { ...s, visibility_active: !s.visibility_active } : s));
      showToast({ message: store.visibility_active ? "Store hidden from listing." : "Store now visible.", type: "success" });
    } catch (error) {
      showToast({ message: error.message || "Could not update visibility.", type: "error" });
    } finally {
      setVisibilitySaving((prev) => ({ ...prev, [store.id]: false }));
    }
  };

  const handleTaxToggle = async (code, isEnabled) => {
    setConfigSaving(true);
    try {
      const rate = pendingTaxRates[code] ?? config?.taxConfigurations?.[code]?.rate ?? 0;
      await patchAdminTaxes([{ code, isEnabled, rate: Number(rate) }]);
      setConfig((prev) => ({
        ...prev,
        taxConfigurations: {
          ...prev.taxConfigurations,
          [code]: { ...prev.taxConfigurations[code], is_enabled: isEnabled },
        },
      }));
      showToast({ message: `${code} ${isEnabled ? "enabled" : "disabled"}.`, type: "success" });
    } catch (error) {
      showToast({ message: error.message || "Could not update tax config.", type: "error" });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleTaxRateChange = async (code, rate) => {
    setPendingTaxRates((prev) => ({ ...prev, [code]: rate }));
    setConfigSaving(true);
    try {
      const isEnabled = config?.taxConfigurations?.[code]?.is_enabled ?? false;
      await patchAdminTaxes([{ code, isEnabled, rate: Number(rate) }]);
      setConfig((prev) => ({
        ...prev,
        taxConfigurations: {
          ...prev.taxConfigurations,
          [code]: { ...prev.taxConfigurations[code], rate },
        },
      }));
      showToast({ message: `${code} rate updated to ${rate}%.`, type: "success" });
    } catch (error) {
      showToast({ message: error.message || "Could not update tax rate.", type: "error" });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleFeatureFlagToggle = async (key, isEnabled) => {
    setConfigSaving(true);
    try {
      await patchAdminFeatureFlags([{ key, isEnabled }]);
      setConfig((prev) => ({
        ...prev,
        featureFlags: { ...prev.featureFlags, [key]: { ...prev.featureFlags[key], is_enabled: isEnabled } },
      }));
      showToast({ message: `${key} ${isEnabled ? "enabled" : "disabled"}.`, type: "success" });
    } catch (error) {
      showToast({ message: error.message || "Could not update feature flag.", type: "error" });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleAddLocality = async () => {
    if (!newLocality.name || !newLocality.city || !newLocality.state || !newLocality.pincode) {
      showToast({ message: "All fields are required.", type: "error" });
      return;
    }
    setAddingLocality(true);
    try {
      await createAdminLocality({ ...newLocality, isActive: true }, "admin");
      setNewLocality({ name: "", city: "", state: "", pincode: "" });
      setShowLocalityForm(false);
      showToast({ message: "Locality created.", type: "success" });
      setLocalities([]);
      loadLocalities();
    } catch (error) {
      showToast({ message: error.message || "Could not create locality.", type: "error" });
    } finally {
      setAddingLocality(false);
    }
  };

  const handleAddCoupon = async () => {
    if (!newCoupon.code || !newCoupon.discountValue) {
      showToast({ message: "Code and discount value are required.", type: "error" });
      return;
    }
    setAddingCoupon(true);
    try {
      await createAdminCoupon({
        code: newCoupon.code.toUpperCase(),
        discountType: newCoupon.discountType,
        discountValue: Number(newCoupon.discountValue),
        minOrderAmount: newCoupon.minOrderAmount ? Number(newCoupon.minOrderAmount) : null,
        maxUsageCount: newCoupon.maxUsageCount ? Number(newCoupon.maxUsageCount) : null,
        isActive: true,
      }, "admin");
      setNewCoupon({ code: "", discountType: "fixed", discountValue: "", minOrderAmount: "", maxUsageCount: "" });
      setShowCouponForm(false);
      setCoupons([]);
      loadCoupons();
      showToast({ message: "Coupon created.", type: "success" });
    } catch (error) {
      showToast({ message: error.message || "Could not create coupon.", type: "error" });
    } finally {
      setAddingCoupon(false);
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

  const taxConfigList = config
    ? Object.values(config.taxConfigurations || {}).map((v) => ({ ...v }))
    : [];
  const featureFlagList = config
    ? Object.values(config.featureFlags || {}).map((v) => ({ ...v }))
    : [];

  return (
    <div className="min-h-screen bg-[#f8f6f0]">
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
          <StoreDetailDrawer
            key="products-drawer"
            store={productDrawer}
            onClose={() => setProductDrawer(null)}
            onApprove={(s) => setModal({ store: s, action: "approved" })}
            onReject={(s) => setModal({ store: s, action: "rejected" })}
          />
        )}
      </AnimatePresence>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Header */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eeeaff] px-3 py-1">
              <Shield size={12} className="text-[#4f46e5]" />
              <span className="text-xs font-black uppercase tracking-widest text-[#4f46e5]">{tx("Admin")}</span>
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-[#131b2e] sm:text-3xl">
              {getDashboardGreeting("Admin", "admin")}
            </h1>
            <p className="mt-1 text-sm text-[#464555]">{tx("Platform overview — stores, users, approvals, revenue, and configuration.")}</p>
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
          <StatCard icon={Users} label={tx("Total users")} value={users.length || "—"} loading={loading} />
          <StatCard icon={Store} label={tx("Pending stores")} value={pendingStores.length || "0"} loading={loading} accent />
          <StatCard icon={Package} label={tx("Total orders")} value={stats?.total_orders ?? "—"} loading={loading} />
          <StatCard
            icon={Banknote}
            label={tx("Platform revenue")}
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
              className={`relative flex min-h-[40px] flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
                activeTab === tab.id
                  ? "bg-[#4f46e5] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]"
                  : "text-[#464555] hover:text-[#131b2e]"
              }`}
            >
              {tx(tab.label)}
              {tab.id === "pending" && pendingStores.length > 0 && (
                <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-xs font-black ${activeTab === "pending" ? "bg-white/25 text-white" : "bg-[#4f46e5]/10 text-[#4f46e5]"}`}>
                  {pendingStores.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <AnimatePresence mode="wait">
          {/* ─── Pending Approval ─── */}
          {activeTab === "pending" && (
            <MotionDiv key="pending" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
              {loading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-3xl" />)}
                </div>
              ) : pendingStores.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#d8dcf0] bg-white p-12 text-center">
                  <BadgeCheck size={32} className="mx-auto text-green-400" />
                  <p className="mt-3 text-base font-bold text-[#131b2e]">{tx("All caught up!")}</p>
                  <p className="mt-1 text-sm text-[#464555]">{tx("No stores are waiting for approval right now.")}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingStores.map((store) => (
                    <div key={store.id} className="rounded-[24px] border border-[#131b2e]/6 bg-white p-4 shadow-[0_8px_24px_rgba(30,22,51,0.06)] sm:p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 gap-3">
                          <div className="size-12 shrink-0 overflow-hidden rounded-xl border border-[#131b2e]/8 bg-[#f0ece8]">
                            {store.logo_url ? (
                              <img src={resolveAssetUrl(store.logo_url)} alt={store.business_name} className="size-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                            ) : (
                              <div className="flex size-full items-center justify-center"><Store size={18} className="text-[#4f46e5]/40" /></div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-base font-black text-[#131b2e]">{store.business_name}</p>
                            <p className="mt-0.5 text-sm text-[#464555]">{[store.locality_name, store.city, store.state].filter(Boolean).join(", ") || "Location not provided"}</p>
                            {(store.phone || store.email) && (
                              <p className="mt-0.5 text-xs text-[#777587]">{[store.phone, store.email].filter(Boolean).join(" · ")}</p>
                            )}
                            <div className="mt-2 flex flex-wrap gap-2"><StatusChip status={store.onboarding_status} /></div>
                          </div>
                        </div>
                        <button type="button" onClick={() => setProductDrawer(store)} className="flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-[#131b2e]/10 bg-[#fafaf8] px-3 py-2 text-xs font-bold text-[#464555] hover:border-[#4f46e5]/30 hover:text-[#4f46e5]">
                          <Package size={13} />
                          View products
                          <ChevronRight size={13} />
                        </button>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" onClick={() => setModal({ store, action: "approved" })} className="flex items-center gap-1.5 rounded-full bg-[#4f46e5] px-5 py-2.5 text-sm font-black text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)] transition hover:bg-[#3d35c7]">
                          <BadgeCheck size={15} />
                          {tx("Approve")}
                        </button>
                        <button type="button" onClick={() => setModal({ store, action: "rejected" })} className="flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-100">
                          <XCircle size={15} />
                          {tx("Reject")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </MotionDiv>
          )}

          {/* ─── All Stores ─── */}
          {activeTab === "stores" && (
            <MotionDiv key="stores" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-black text-[#131b2e]">
                  All stores <span className="ml-2 text-sm font-bold text-[#777587]">{allStores.length}</span>
                </h2>
                <div className="relative w-full sm:max-w-xs">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#777587]" />
                  <input type="text" value={storeQuery} onChange={(e) => setStoreQuery(e.target.value)} placeholder="Search stores" className="w-full rounded-2xl border border-[#131b2e]/10 py-2.5 pl-9 pr-4 text-sm focus:border-[#4f46e5] focus:outline-none" />
                </div>
              </div>
              {loading ? (
                <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}</div>
              ) : (
                <div className="overflow-hidden rounded-[24px] border border-[#e8e4e0] bg-white shadow-[0_4px_16px_rgba(30,22,51,0.04)]">
                  {filteredStores.length === 0 ? (
                    <div className="py-12 text-center text-sm text-[#464555]">{tx("No stores found.")}</div>
                  ) : (
                    filteredStores.map((store, i) => (
                      <div key={store.id} className={`flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 ${i > 0 ? "border-t border-[#131b2e]/6" : ""}`}>
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="size-9 shrink-0 overflow-hidden rounded-xl border border-[#131b2e]/8 bg-[#f0ece8]">
                            {store.logo_url ? (
                              <img src={resolveAssetUrl(store.logo_url)} alt={store.business_name} className="size-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                            ) : (
                              <div className="flex size-full items-center justify-center"><Store size={14} className="text-[#4f46e5]/40" /></div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-bold text-[#131b2e]">{store.business_name}</p>
                              {store.onboarding_status === "approved" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-bold text-green-700">
                                  <BadgeCheck size={11} />
                                  Approved
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#777587]">{[store.locality_name, store.city].filter(Boolean).join(", ") || "—"}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusChip status={store.onboarding_status} />
                          <button
                            type="button"
                            disabled={visibilitySaving[store.id]}
                            onClick={() => handleVisibilityToggle(store)}
                            title={store.visibility_active ? "Hide from listing" : "Make visible"}
                            className={`rounded-xl border p-2 transition disabled:opacity-50 ${store.visibility_active ? "border-[#4f46e5]/20 bg-[#eeeaff] text-[#4f46e5]" : "border-[#131b2e]/10 text-[#777587] hover:border-[#4f46e5]/30"}`}
                          >
                            {store.visibility_active ? <Eye size={14} /> : <EyeOff size={14} />}
                          </button>
                          <button type="button" onClick={() => setProductDrawer(store)} className="rounded-xl border border-[#131b2e]/10 p-2 text-[#464555] hover:border-[#4f46e5]/30 hover:text-[#4f46e5]">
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

          {/* ─── Users ─── */}
          {activeTab === "users" && (
            <MotionDiv key="users" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-black text-[#131b2e]">
                  All users <span className="ml-2 text-sm font-bold text-[#777587]">{users.length}</span>
                </h2>
                <div className="relative w-full sm:max-w-xs">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#777587]" />
                  <input type="text" value={userQuery} onChange={(e) => setUserQuery(e.target.value)} placeholder="Search by name, email, or role" className="w-full rounded-2xl border border-[#131b2e]/10 py-2.5 pl-9 pr-4 text-sm focus:border-[#4f46e5] focus:outline-none" />
                </div>
              </div>
              {loading ? (
                <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-2xl" />)}</div>
              ) : (
                <div className="overflow-hidden rounded-[24px] border border-[#e8e4e0] bg-white shadow-[0_4px_16px_rgba(30,22,51,0.04)]">
                  <div className="sm:hidden">
                    {filteredUsers.length === 0 ? (
                      <div className="py-10 text-center text-sm text-[#464555]">{tx("No users found.")}</div>
                    ) : filteredUsers.map((u, i) => (
                      <div key={u.id} className={`px-4 py-3.5 ${i > 0 ? "border-t border-[#131b2e]/6" : ""}`}>
                        <p className="text-sm font-bold text-[#131b2e]">{u.full_name || "Unnamed user"}</p>
                        <p className="mt-0.5 text-xs text-[#777587]">{u.email || "—"}</p>
                        <p className="mt-1 text-xs font-semibold capitalize text-[#4f46e5]">{u.default_role || "—"}</p>
                      </div>
                    ))}
                  </div>
                  <table className="hidden w-full text-left text-sm sm:table">
                    <thead className="border-b border-[#131b2e]/6 bg-[#fafaf8]">
                      <tr>
                        <th className="px-5 py-3 text-xs font-black uppercase tracking-widest text-[#777587]">{tx("Name")}</th>
                        <th className="px-5 py-3 text-xs font-black uppercase tracking-widest text-[#777587]">{tx("Email")}</th>
                        <th className="px-5 py-3 text-xs font-black uppercase tracking-widest text-[#777587]">{tx("Role")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.length === 0 ? (
                        <tr><td colSpan={3} className="px-5 py-8 text-center text-sm text-[#464555]">{tx("No users found.")}</td></tr>
                      ) : filteredUsers.map((u, i) => (
                        <tr key={u.id} className={i > 0 ? "border-t border-[#131b2e]/6" : ""}>
                          <td className="px-5 py-3 font-semibold text-[#131b2e]">{u.full_name || "Unnamed user"}</td>
                          <td className="px-5 py-3 text-[#464555]">{u.email || "—"}</td>
                          <td className="px-5 py-3 capitalize text-[#464555]">{u.default_role || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </MotionDiv>
          )}

          {/* ─── Revenue ─── */}
          {activeTab === "revenue" && (
            <MotionDiv key="revenue" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
              <h2 className="text-base font-black text-[#131b2e]">{tx("Revenue &amp; Reports")}</h2>
              {reportsLoading ? (
                <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}</div>
              ) : !reports ? (
                <div className="rounded-3xl border border-dashed border-[#d8dcf0] bg-white p-12 text-center text-sm text-[#464555]">{tx("No report data available.")}</div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    { label: "Total orders", value: reports.total_orders ?? "—" },
                    { label: "Completed orders", value: reports.completed_orders ?? "—" },
                    { label: "Pending orders", value: reports.pending_orders ?? "—" },
                    { label: "Platform revenue", value: reports.total_platform_revenue != null ? `₹${Math.round(Number(reports.total_platform_revenue)).toLocaleString("en-IN")}` : "—" },
                    { label: "Total GMV", value: reports.total_gmv != null ? `₹${Math.round(Number(reports.total_gmv)).toLocaleString("en-IN")}` : "—" },
                    { label: "Store payouts", value: reports.total_store_payouts != null ? `₹${Math.round(Number(reports.total_store_payouts)).toLocaleString("en-IN")}` : "—" },
                    { label: "TCS — GST collected", value: reports.total_tcs_gst != null ? `₹${Math.round(Number(reports.total_tcs_gst)).toLocaleString("en-IN")}` : "₹0" },
                    { label: "TCS — IT collected", value: reports.total_tcs_it != null ? `₹${Math.round(Number(reports.total_tcs_it)).toLocaleString("en-IN")}` : "₹0" },
                    { label: "Avg. order value", value: reports.avg_order_value != null ? `₹${Math.round(Number(reports.avg_order_value)).toLocaleString("en-IN")}` : "—" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-[20px] border border-[#e8e4e0] bg-white p-5 shadow-[0_8px_24px_rgba(30,22,51,0.05)]">
                      <div className="flex size-9 items-center justify-center rounded-xl bg-[#eeeaff]">
                        <TrendingUp size={16} className="text-[#4f46e5]" />
                      </div>
                      <p className="mt-3 text-xs font-bold uppercase tracking-widest text-[#777587]">{item.label}</p>
                      <p className="mt-1 text-2xl font-black text-[#131b2e]">{item.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </MotionDiv>
          )}

          {/* ─── Configuration ─── */}
          {activeTab === "config" && (
            <MotionDiv key="config" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-6">
              {configLoading ? (
                <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}</div>
              ) : !config ? (
                <div className="rounded-3xl border border-dashed border-[#d8dcf0] bg-white p-12 text-center text-sm text-[#464555]">{tx("No configuration loaded.")}</div>
              ) : (
                <>
                  {/* Tax Configurations */}
                  <section>
                    <div className="mb-3 flex items-center gap-2">
                      <div className="flex size-8 items-center justify-center rounded-xl bg-[#eeeaff]">
                        <Banknote size={15} className="text-[#4f46e5]" />
                      </div>
                      <h3 className="text-sm font-black uppercase tracking-widest text-[#131b2e]">{tx("Tax Configurations")}</h3>
                    </div>
                    {taxConfigList.length === 0 ? (
                      <p className="text-sm text-[#777587]">{tx("No tax configurations.")}</p>
                    ) : (
                      <div className="space-y-3">
                        {taxConfigList.map((tc) => (
                          <TaxConfigRow
                            key={tc.code}
                            config={tc}
                            saving={configSaving}
                            onToggle={handleTaxToggle}
                            onRateChange={handleTaxRateChange}
                          />
                        ))}
                      </div>
                    )}
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                      <strong>{tx("TCS note:")}</strong> Enable TCS — GST and/or TCS — Income Tax to activate statutory deductions from seller payouts. Both are off by default. Consult your CA before enabling on live orders.
                    </div>
                  </section>

                  {/* Feature Flags */}
                  <section>
                    <div className="mb-3 flex items-center gap-2">
                      <div className="flex size-8 items-center justify-center rounded-xl bg-[#eeeaff]">
                        <Settings size={15} className="text-[#4f46e5]" />
                      </div>
                      <h3 className="text-sm font-black uppercase tracking-widest text-[#131b2e]">{tx("Feature Flags")}</h3>
                    </div>
                    {featureFlagList.length === 0 ? (
                      <p className="text-sm text-[#777587]">{tx("No feature flags.")}</p>
                    ) : (
                      <div className="space-y-3">
                        {featureFlagList.map((ff) => (
                          <FeatureFlagRow
                            key={ff.key}
                            flag={ff}
                            saving={configSaving}
                            onToggle={handleFeatureFlagToggle}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </MotionDiv>
          )}

          {/* ─── Localities ─── */}
          {activeTab === "localities" && (
            <MotionDiv key="localities" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-black text-[#131b2e]">{tx("Localities")}</h2>
                <div className="flex gap-2">
                  <div className="relative">
                    <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#777587]" />
                    <input type="text" value={localitySearch} onChange={(e) => { setLocalitySearch(e.target.value); setLocalities([]); }} placeholder="Search localities" className="w-full rounded-2xl border border-[#131b2e]/10 py-2.5 pl-9 pr-4 text-sm focus:border-[#4f46e5] focus:outline-none" />
                  </div>
                  <button type="button" onClick={() => setShowLocalityForm((v) => !v)} className="flex items-center gap-1.5 rounded-full bg-[#4f46e5] px-4 py-2 text-sm font-black text-white hover:bg-[#3d35c7]">
                    <Plus size={14} />
                    Add
                  </button>
                </div>
              </div>

              {showLocalityForm && (
                <div className="rounded-2xl border border-[#e2defa] bg-[#fafaf8] p-4 space-y-3">
                  <p className="text-xs font-black uppercase tracking-widest text-[#464555]">{tx("New locality")}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { key: "name", placeholder: "Locality name" },
                      { key: "city", placeholder: "City" },
                      { key: "state", placeholder: "State" },
                      { key: "pincode", placeholder: "Pincode" },
                    ].map((f) => (
                      <input
                        key={f.key}
                        type="text"
                        placeholder={f.placeholder}
                        value={newLocality[f.key]}
                        onChange={(e) => setNewLocality((prev) => ({ ...prev, [f.key]: e.target.value }))}
                        className="rounded-xl border border-[#131b2e]/10 px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none"
                      />
                    ))}
                  </div>
                  <button type="button" disabled={addingLocality} onClick={handleAddLocality} className="rounded-full bg-[#4f46e5] px-5 py-2.5 text-sm font-black text-white disabled:opacity-60 hover:bg-[#3d35c7]">
                    {addingLocality ? "Creating…" : "Create locality"}
                  </button>
                </div>
              )}

              {localitiesLoading ? (
                <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-2xl" />)}</div>
              ) : (
                <div className="overflow-hidden rounded-[24px] border border-[#e8e4e0] bg-white shadow-[0_4px_16px_rgba(30,22,51,0.04)]">
                  {localities.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#464555]">{tx("No localities found.")}</div>
                  ) : localities.map((loc, i) => (
                    <div key={loc.id} className={`flex items-center gap-3 px-5 py-3.5 ${i > 0 ? "border-t border-[#131b2e]/6" : ""}`}>
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#eeeaff]">
                        <MapPin size={13} className="text-[#4f46e5]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#131b2e]">{loc.name}</p>
                        <p className="mt-0.5 text-xs text-[#777587]">{[loc.city, loc.state, loc.pincode].filter(Boolean).join(", ")}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${loc.is_active ? "bg-green-50 text-green-700" : "bg-[#f0f0f0] text-[#777587]"}`}>
                        {loc.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </MotionDiv>
          )}

          {/* ─── Coupons ─── */}
          {activeTab === "coupons" && (
            <MotionDiv key="coupons" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-[#131b2e]">{tx("Coupons")}</h2>
                <button type="button" onClick={() => setShowCouponForm((v) => !v)} className="flex items-center gap-1.5 rounded-full bg-[#4f46e5] px-4 py-2 text-sm font-black text-white hover:bg-[#3d35c7]">
                  <Plus size={14} />
                  New coupon
                </button>
              </div>

              {showCouponForm && (
                <div className="rounded-2xl border border-[#e2defa] bg-[#fafaf8] p-4 space-y-3">
                  <p className="text-xs font-black uppercase tracking-widest text-[#464555]">{tx("New coupon")}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <input type="text" placeholder="Coupon code (e.g. SAVE20)" value={newCoupon.code} onChange={(e) => setNewCoupon((p) => ({ ...p, code: e.target.value.toUpperCase() }))} className="rounded-xl border border-[#131b2e]/10 px-3 py-2 text-sm font-mono uppercase focus:border-[#4f46e5] focus:outline-none" />
                    <select value={newCoupon.discountType} onChange={(e) => setNewCoupon((p) => ({ ...p, discountType: e.target.value }))} className="rounded-xl border border-[#131b2e]/10 px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none">
                      <option value="fixed">{tx("Fixed (₹)")}</option>
                      <option value="percentage">{tx("Percentage (%)")}</option>
                    </select>
                    <input type="number" placeholder={newCoupon.discountType === "fixed" ? "Discount ₹" : "Discount %"} value={newCoupon.discountValue} onChange={(e) => setNewCoupon((p) => ({ ...p, discountValue: e.target.value }))} className="rounded-xl border border-[#131b2e]/10 px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none" />
                    <input type="number" placeholder="Min order amount (₹)" value={newCoupon.minOrderAmount} onChange={(e) => setNewCoupon((p) => ({ ...p, minOrderAmount: e.target.value }))} className="rounded-xl border border-[#131b2e]/10 px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none" />
                    <input type="number" placeholder="Max uses (blank = unlimited)" value={newCoupon.maxUsageCount} onChange={(e) => setNewCoupon((p) => ({ ...p, maxUsageCount: e.target.value }))} className="col-span-2 rounded-xl border border-[#131b2e]/10 px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none" />
                  </div>
                  <button type="button" disabled={addingCoupon} onClick={handleAddCoupon} className="rounded-full bg-[#4f46e5] px-5 py-2.5 text-sm font-black text-white disabled:opacity-60 hover:bg-[#3d35c7]">
                    {addingCoupon ? "Creating…" : "Create coupon"}
                  </button>
                </div>
              )}

              {couponsLoading ? (
                <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-2xl" />)}</div>
              ) : (
                <div className="overflow-hidden rounded-[24px] border border-[#e8e4e0] bg-white shadow-[0_4px_16px_rgba(30,22,51,0.04)]">
                  {coupons.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#464555]">{tx("No coupons yet.")}</div>
                  ) : coupons.map((coupon, i) => (
                    <div key={coupon.id} className={`flex items-center gap-3 px-5 py-3.5 ${i > 0 ? "border-t border-[#131b2e]/6" : ""}`}>
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#eeeaff]">
                        <Tag size={13} className="text-[#4f46e5]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black tracking-wide text-[#131b2e]">{coupon.code}</p>
                        <p className="mt-0.5 text-xs text-[#777587]">
                          {coupon.discount_type === "fixed"
                            ? `₹${Number(coupon.discount_value).toLocaleString("en-IN")} off`
                            : `${coupon.discount_value}% off`}
                          {coupon.min_order_amount ? ` · min ₹${Number(coupon.min_order_amount).toLocaleString("en-IN")}` : ""}
                          {coupon.max_usage_count ? ` · max ${coupon.max_usage_count} uses` : " · unlimited"}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${coupon.is_active ? "bg-green-50 text-green-700" : "bg-[#f0f0f0] text-[#777587]"}`}>
                        {coupon.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                  ))}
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
