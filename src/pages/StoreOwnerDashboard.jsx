import { lazy, useState, useEffect, useMemo, useCallback, Suspense, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { useNavigate } from "react-router-dom";
import { useUser, useClerk } from "@/lib/auth-hooks";
import { normalizeStatusMedia } from "@/lib/status-media";
import { formatAddress } from "@/lib/utils";
import { resolveAssetUrl } from "@/lib/asset-url";
import { getDashboardGreeting } from "@/lib/greeting";
import { Circle, MapContainer, Marker, Polyline, Popup } from "@/components/MapPrimitives";
import BackToTop from "@/components/BackToTop";
import { AppShellTopBar, MobileBottomNav, LanguageSwitcher } from "@/components/AppShell";

// Import shadcn/ui components
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  Ban,
  Bell,
  Camera,
  CheckCircle,
  FileText,
  ImageOff,
  Inbox,
  Languages,
  Loader2,
  Menu,
  MessageSquare,
  Mic,
  Package,
  MapPin,
  RadioTower,
  ScanSearch,
  Send,
  ShieldOff,
  Sparkles,
  Star,
  Store,
  Trash2,
  User,
  Wand2,
  X,
} from "lucide-react";
import {
  APP_NAME,
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  normalizeRole,
} from "@/lib/app-config";
import {
  addDisputeMessage,
  addOrderComment,
  createStoreProduct as createBackendStoreProduct,
  deleteStoreProduct as deleteBackendStoreProduct,
  downloadOrderInvoice,
  getBackendHealth,
  getOrders as getBackendOrders,
  getDisputeDetails,
  getDisputes,
  getOrderDetails,
  getSessionBootstrap,
  getSessionProfile,
  getThelaStatus,
  getProductReservations,
  getStorePayoutSetup,
  getStoreProducts as getBackendStoreProducts,
  getWalletSummary,
  getWalletWithdrawalRequests,
  sendAssistantChat,
  resolveDispute,
  uploadOrderProof,
  uploadProductImage,
  uploadStoreBanner,
  uploadStoreLogo,
  updateStore as updateBackendStore,
  updateStorePayoutSetup,
  updateThelaBroadcast,
  updateStoreProduct as updateBackendStoreProduct,
  updateOrderStatus as updateBackendOrderStatus,
  requestWalletWithdrawal,
  analyzeProductImage,
  voiceToProduct,
} from "@/lib/api";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import StoreApprovalPending from "@/pages/StoreApprovalPending";


function mergeOrdersById(baseOrders = [], incomingOrders = []) {
  const merged = new Map();
  [...baseOrders, ...incomingOrders].forEach((order) => {
    const key = order?.backendOrderId || order?.id || order?.orderNumber;
    if (!key) return;
    merged.set(key, { ...(merged.get(key) || {}), ...order });
  });
  return Array.from(merged.values());
}

function WithdrawalRequestPanel({ walletBalance, lockedBalance = 0, payoutSetup, storeOwnerRole }) {
  const { tx } = useAutoTranslate();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("upi");
  const [accountDetail, setAccountDetail] = useState(payoutSetup?.payoutUpiId || "");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    try {
      const result = await getWalletWithdrawalRequests(storeOwnerRole);
      setHistory(Array.isArray(result?.data) ? result.data : []);
    } catch {
      // non-critical — silently ignore
    } finally {
      setHistoryLoading(false);
    }
  }, [storeOwnerRole]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const handleWithdraw = async () => {
    const amtNum = Number(amount);
    if (!amtNum || amtNum < 10) { setMsg({ type: "error", text: "Minimum withdrawal is ₹10." }); return; }
    if (amtNum > walletBalance) { setMsg({ type: "error", text: "Insufficient wallet balance." }); return; }
    if (!accountDetail.trim()) { setMsg({ type: "error", text: "Enter your UPI ID or bank account." }); return; }
    setLoading(true);
    setMsg(null);
    try {
      await requestWalletWithdrawal({ amount: amtNum, method, accountDetail: accountDetail.trim() }, storeOwnerRole);
      setMsg({ type: "success", text: `₹${amtNum.toLocaleString("en-IN")} withdrawal requested. Processing within 1–2 business days.` });
      setAmount("");
      loadHistory();
    } catch (err) {
      setMsg({ type: "error", text: err.message || "Withdrawal failed." });
    } finally {
      setLoading(false);
    }
  };

  const statusColor = (s) =>
    s === "processed" ? "text-[#1f8f4f] bg-[#edf9f1]"
      : s === "rejected" ? "text-[#dc2626] bg-[#fff5f5]"
      : "text-[#92600a] bg-[#fff8e6]";

  const statusLabel = (txn) => {
    const s = txn.request_status || txn.status || "pending";
    if (s === "processed") return "Sent";
    if (s === "rejected") return "Rejected";
    return "Pending";
  };

  const utrFromNote = (txn) => {
    const note = txn.admin_note || "";
    return note.startsWith("UTR:") ? note : null;
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-2xl border border-[#4f46e5]/10 bg-white p-5 shadow-sm">
        <p className="font-semibold text-[#131b2e]">{tx("Withdraw from wallet")}</p>
        <p className="mt-1 text-sm text-[#464555]">
          Total balance: <span className="font-semibold text-[#131b2e]">₹{walletBalance.toLocaleString("en-IN")}</span>
        </p>
        {lockedBalance > 0 && (
          <div className="mt-2 rounded-xl bg-[#fff8e6] px-3 py-2 text-xs text-[#92600a]">
            <span className="font-semibold">₹{lockedBalance.toLocaleString("en-IN")} held</span> {tx("— 7-day return window. Available to withdraw:")} <span className="font-semibold">₹{Math.max(0, walletBalance - lockedBalance).toLocaleString("en-IN")}</span>
          </div>
        )}
        <div className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">{tx("Amount (₹)")}</label>
            <input
              type="number"
              min="10"
              max={walletBalance}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter amount"
              className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">{tx("Method")}</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
            >
              <option value="upi">{tx("UPI")}</option>
              <option value="bank">{tx("Bank transfer (NEFT/IMPS)")}</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
              {method === "upi" ? "UPI ID" : "Bank account number"}
            </label>
            <input
              type="text"
              value={accountDetail}
              onChange={(e) => setAccountDetail(e.target.value)}
              placeholder={method === "upi" ? "yourname@upi" : "Account number"}
              className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
            />
          </div>
        </div>
        {msg && (
          <div className={`mt-3 rounded-xl px-4 py-2.5 text-sm font-medium ${msg.type === "success" ? "bg-[#edf9f1] text-[#1f8f4f]" : "bg-[#fff5f5] text-[#dc2626]"}`}>
            {msg.text}
          </div>
        )}
        <button
          type="button"
          onClick={handleWithdraw}
          disabled={loading || walletBalance < 10}
          className="mt-4 rounded-2xl bg-[#4f46e5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Requesting..." : "Request withdrawal"}
        </button>
      </div>

      <div className="rounded-2xl border border-[#4f46e5]/10 bg-white p-5 shadow-sm">
        <p className="font-semibold text-[#131b2e]">{tx("Withdrawal history")}</p>
        {historyLoading ? (
          <p className="mt-3 text-sm text-[#777587]">{tx("Loading…")}</p>
        ) : history.length ? (
          <div className="mt-3 divide-y divide-[#f2f3ff]">
            {history.map((txn) => (
              <div key={txn.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#131b2e]">
                      ₹{Number(txn.amount).toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-[#777587]">
                      {txn.account_detail ? `${(txn.method || "upi").toUpperCase()} · ${txn.account_detail}` : ""}
                    </p>
                    <p className="text-xs text-[#777587]">
                      {txn.created_at ? new Date(txn.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusColor(txn.request_status || txn.status || "pending")}`}>
                    {statusLabel(txn)}
                  </span>
                </div>
                {utrFromNote(txn) && (
                  <p className="text-xs font-mono text-[#1f8f4f] bg-[#edf9f1] rounded-lg px-3 py-1.5">
                    {utrFromNote(txn)}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#777587]">{tx("No withdrawals yet.")}</p>
        )}
      </div>
    </div>
  );
}

function OrderRowSkeleton() {
  return <div className="h-14 w-full rounded-lg bg-white/5" />;
}

function InventoryRowSkeleton() {
  return <div className="h-12 w-full rounded-lg bg-white/5" />;
}

const activeStoreIcon = "active-store";
const warningStoreIcon = "warning-store";

const buildInventoryEmojiPlaceholder = (glyph = "BL") =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="24" fill="#faf8ff"/><rect x="8" y="8" width="80" height="80" rx="20" fill="#e2e7ff"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Outfit, Arial, sans-serif" font-size="24" font-weight="700" letter-spacing="2" fill="#4f46e5">${glyph}</text></svg>`
  )}`;

const STORE_ASSET_MAX_BYTES = 2 * 1024 * 1024;
const STORE_ASSET_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function StoreAssetUploadField({ id, label, description, previewUrl, isUploading, onFileSelect, previewClassName }) {
  return (
    <div className="rounded-[1.25rem] border border-[#4f46e5]/10 bg-white p-3 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Label htmlFor={id} className="text-sm font-black text-[#131b2e]">{label}</Label>
          <p className="mt-1 text-xs font-semibold text-[#464555]">{isUploading ? "Uploading..." : description}</p>
        </div>
        <label
          htmlFor={id}
          className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-black shadow-sm transition ${
            isUploading ? "bg-[#e5e7eb] text-[#6b7280]" : "bg-[#4f46e5] text-white hover:bg-[#3525cd]"
          }`}
        >
          {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
          {isUploading ? "Uploading" : "Choose image"}
        </label>
      </div>
      {previewUrl ? (
        <img
          src={previewUrl}
          alt={`${label} preview`}
          className={`mt-3 border border-[#131b2e]/8 ${previewClassName || "h-24 w-full rounded-2xl object-cover"}`}
          loading="lazy"
        />
      ) : (
        <div className="mt-3 flex min-h-20 items-center justify-center rounded-2xl border border-dashed border-[#4f46e5]/20 bg-[#faf8ff] text-xs font-bold text-[#777587]">
          No image uploaded yet
        </div>
      )}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={isUploading}
        onChange={(event) => {
          onFileSelect(event.target.files?.[0] || null);
          event.target.value = "";
        }}
      />
    </div>
  );
}

function isStoreUsableAfterOnboarding(store) {
  if (!store) return false;
  const status = String(store.onboarding_status || "").trim().toLowerCase();
  return status === "approved";
}

function isStoreAwaitingApproval(store) {
  if (!store) return false;
  const status = String(store.onboarding_status || "").trim().toLowerCase();
  return ["pending", "under_review", "submitted"].includes(status);
}

function isStoreRejected(store) {
  if (!store) return false;
  const status = String(store.onboarding_status || "").trim().toLowerCase();
  return ["rejected", "blocked", "suspended"].includes(status);
}

const KNOWN_INVENTORY_IMAGE_OVERRIDES = {
  peanuts:
    "https://images.unsplash.com/photo-1546545584-c03ac781caaf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  tomato:
    "https://images.unsplash.com/photo-1533499513792-8c4483a36c9a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "farm fresh eggs":
    "https://images.unsplash.com/photo-1685552285979-ec5e04a4efa1?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "organic toor dal":
    "https://images.unsplash.com/photo-1615485500551-a968b29b07fa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "premium basmati rice":
    "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80",
};

const OWNER_LANGUAGE_OPTIONS = [
  { value: "en", label: "English", speech: "en-IN" },
  { value: "hi", label: "Hindi", speech: "hi-IN" },
  { value: "te", label: "Telugu", speech: "te-IN" },
  { value: "ta", label: "Tamil", speech: "ta-IN" },
  { value: "kn", label: "Kannada", speech: "kn-IN" },
  { value: "ml", label: "Malayalam", speech: "ml-IN" },
];

const extractLocalName = (description = "") => {
  const match = String(description).match(/Local name:\s*(.+)/i);
  return match?.[1]?.trim() || "";
};

const stripLocalNameFromDescription = (description = "") =>
  String(description)
    .replace(/Local name:\s*.+/i, "")
    .replace(/\n{2,}/g, "\n\n")
    .trim();

const buildProductDescription = ({ localName, description }) => {
  const parts = [];
  if (localName?.trim()) {
    parts.push(`Local name: ${localName.trim()}`);
  }
  if (description?.trim()) {
    parts.push(description.trim());
  }
  return parts.join("\n\n");
};

const extractJsonBlock = (value = "") => {
  const fencedMatch = String(value).match(/```json\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const braceMatch = String(value).match(/\{[\s\S]*\}/);
  return braceMatch?.[0] || "";
};

const getCategoryEmoji = (category = "") => {
  switch (String(category).trim().toLowerCase()) {
    case "produce":
      return "PR";
    case "dairy":
      return "DA";
    case "bakery":
      return "BK";
    case "beverages":
      return "BV";
    case "confectionery":
      return "CF";
    case "grains":
      return "GR";
    case "oils":
      return "OL";
    case "sweeteners":
      return "SW";
    case "pulses":
      return "PU";
    default:
      return "BL";
  }
};

const getProductGlyph = (name = "", category = "") => {
  const normalizedName = String(name || "").trim();
  if (normalizedName) {
    const compact = normalizedName.replace(/[^a-zA-Z0-9]/g, "");
    if (compact) {
      return compact.slice(0, 2).toUpperCase();
    }
  }
  return getCategoryEmoji(category);
};

const mapBackendProductToInventoryItem = (product) => {
  const category = product.category_name || "Groceries";
  const unit = product.unit || "unit";
  const stockLevel = Math.max(0, Math.min(100, Number(product.stock_qty || 0)));
  const image = getProductGlyph(product.name, category);
  const localName = extractLocalName(product.description);

  return {
    id: product.sku || String(product.id),
    backendProductId: product.id,
    name: product.name,
    localName,
    category,
    price: `${Number(product.price || 0)} units/${unit}`,
    stockLevel,
    supplier: product.supplier_name || "BlipOut Supply",
    status: stockLevel > 50 ? "In Stock" : stockLevel > 0 ? "Low Stock" : "Out of Stock",
    lastRestocked:
      product.updated_at?.slice(0, 10) ||
      product.created_at?.slice(0, 10) ||
      new Date().toISOString().slice(0, 10),
    shelfLife: product.shelf_life || "30 days",
    purchaseDate:
      product.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    image,
    imageUrl:
      resolveAssetUrl(product.image_url?.trim()) ||
      KNOWN_INVENTORY_IMAGE_OVERRIDES[String(product.name || "").trim().toLowerCase()] ||
      buildInventoryEmojiPlaceholder(image),
    description:
      stripLocalNameFromDescription(product.description) ||
      `${product.name} - ${category}`,
    barcode: product.sku || String(product.id),
    weight: "",
    storageInstructions: "Store in a cool, dry place",
    featured: Boolean(product.is_featured),
    gstRate: Number(product.gst_rate || 0),
    gstMode: product.gst_mode || "no_gst",
  };
};

// Store Animation Component
const StoreActivityAnimation = ({ positions, orderId, status, activityLevel }) => {
  const { tx } = useAutoTranslate();
  const [currentPosition, setCurrentPosition] = useState(positions[0]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (currentIndex < positions.length - 1) {
      const timer = setTimeout(() => {
        setCurrentIndex((prev) => prev + 1);
        setCurrentPosition(positions[currentIndex + 1]);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [currentIndex, positions]);

  const icon = activityLevel < 30 ? warningStoreIcon : activeStoreIcon;

  return (
    <Marker position={currentPosition} icon={icon}>
      <Popup>
        <div className="text-black">
          <p className="font-bold">{tx("Active Store")}</p>
          <p>Order #{orderId}</p>
          <p>Status: {status}</p>
          <p>Activity: {activityLevel}%</p>
          <div className="mt-2 w-full bg-gray-200 rounded-full h-2.5">
            <div
              className={`h-2.5 rounded-full ${
                activityLevel > 50
                  ? "bg-green-500"
                  : activityLevel > 20
                    ? "bg-yellow-500"
                    : "bg-red-500"
              }`}
              style={{ width: `${activityLevel}%` }}
            ></div>
          </div>
        </div>
      </Popup>
    </Marker>
  );
};

// Expanded initial orders with more variety
const initialOrders = [];

const storeLocations = [];

// Historical orders for completed orders section
const historicalOrders = [];

const isLinkedStoreWalletOrder = (order = {}) =>
  Boolean(order.ownerDashboardLinked || order.isBackendOrder || order.backendOrderId);

const getOrderPayoutAmount = (order = {}) => {
  const directPayout = Number(order.storePayoutAmount ?? order.store_payout_amount);
  if (Number.isFinite(directPayout) && directPayout > 0) {
    return directPayout;
  }

  const price = Number(order.price ?? order.grand_total ?? order.total);
  return Number.isFinite(price) && price > 0 ? price : 0;
};

const getStoreOwnerEarnings = (orders = []) => {
  const activeCapturedStatuses = new Set([
    "Pending",
    "Accepted",
    "Preparing",
    "Ready for Pickup",
  ]);

  return orders.reduce(
    (summary, order) => {
      if (!isLinkedStoreWalletOrder(order)) {
        return summary;
      }

      const payoutAmount = getOrderPayoutAmount(order);

      if (payoutAmount <= 0) {
        return summary;
      }

      if (order.status === "Completed") {
        summary.settled += payoutAmount;
        return summary;
      }

      if (activeCapturedStatuses.has(order.status)) {
        summary.captured += payoutAmount;
      }

      return summary;
    },
    { captured: 0, settled: 0 }
  );
};

const ACTIVE_OWNER_STATUSES = [
  "Accepted",
  "Preparing",
  "Ready for Pickup",
];

const getDisplayEarnings = (orders = []) =>
  getStoreOwnerEarnings(orders).settled;

const mapBackendOrderToOwnerCard = (order) => {
  let status = "Pending";
  if (order.status === "confirmed") {
    status = "Accepted";
  } else if (order.status === "preparing") {
    status = "Preparing";
  } else if (order.status === "ready_for_pickup") {
    status = "Ready for Pickup";
  } else if (["store_handoff", "out_for_delivery"].includes(order.status)) {
    status = "Store Handoff";
  } else if (order.status === "delivered") {
    status = "Completed";
  } else if (order.status === "cancelled") {
    status = "Rejected";
  } else if (order.status === "delivery_failed") {
    status = "Failed Delivery";
  }

  const totalAmount = Math.round(
    Number(order.store_payout_amount || order.grand_total || 0)
  );
  const priority =
    totalAmount >= 700 ? "High" : totalAmount >= 300 ? "Medium" : "Low";

  return {
    id: order.id,
    orderNumber: order.order_number,
    customer: order.customer_name || order.customerName || order.customer || "Customer",
    location: null,
    status,
    distance: null,
    price: totalAmount,
    priority,
    type: "Store order",
    quantity: `${Number(order.paid_via_wallet_amount || 0) > 0 ? "Wallet" : "Mixed"} payment`,
    createdAt: order.created_at || new Date().toISOString(),
    eta: null,
    customerPhone: order.customer_phone || order.phone || null,
    address: order.delivery_address_line || order.address_label || "Address on file",
    specialInstructions: order.special_instructions || "",
    storeId: order.store_id,
    storeName: "Your store",
    ownerDashboardLinked: true,
    item: "Store order",
    items: [],
    storePayoutAmount: Number(order.store_payout_amount || 0),
    subtotal: Number(order.subtotal || 0),
    productTaxTotal: Number(order.product_tax_total || 0),
    vendorCommission: Number(order.vendor_commission || 0),
    tcsGstAmount: Number(order.tcs_gst_amount || 0),
    tcsItAmount: Number(order.tcs_it_amount || 0),
    paymentMethod:
      order.payment_method === "wallet"
        ? "Wallet"
        : "Online payment",
    totalAmount: `₹${totalAmount.toLocaleString("en-IN")}`,
    payoutStatus:
      status === "Completed"
        ? `Received ₹${totalAmount.toLocaleString("en-IN")}`
        : Number(order.paid_via_wallet_amount || 0) > 0
          ? `Wallet captured: ₹${Number(order.paid_via_wallet_amount).toLocaleString("en-IN")}`
          : "Payment pending",
    backendOrderId: order.id,
    isBackendOrder: true,
  };
};

// Store inventory data
const storeInventory = [];

// Monthly data for trend analysis
const monthlyData = [];

const baseEarnings = monthlyData.reduce((sum, month) => sum + month.sales, 0);

// Weekly activity data for charts
const weeklyActivityData = [];

// Daily activity data
const dailyActivityData = [];

// Order type distribution
const orderTypeData = [];

// Customer data for analytics
const customerData = [];

// Order status distribution
const orderStatusData = [];

// Weekly sales data for charts

// Daily sales data by hour
const dailySalesData = [];

// COLORS for pie charts
const COLORS = [
  "#f97316", // orange-500
  "#16a34a", // green-600
  "#facc15", // amber-400
  "#f43f5e", // rose-500
  "#8884d8",
  "#82ca9d",
];

// Store Owner Dashboard Component
const ThelaSellerPanel = () => {
  const { user } = useUser();
  const { signOut } = useClerk();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [coordinates, setCoordinates] = useState(null);
  const [error, setError] = useState("");
  const watcherId = useRef(null);
  const heartbeatTimer = useRef(null);
  const currentCoordinates = useRef(null);
  const lastLocationSentAt = useRef(0);

  const stopLocationWatch = useCallback(() => {
    if (watcherId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watcherId.current);
      watcherId.current = null;
    }
    if (heartbeatTimer.current !== null) {
      window.clearInterval(heartbeatTimer.current);
      heartbeatTimer.current = null;
    }
  }, []);

  const startLocationWatch = useCallback(() => {
    if (!navigator.geolocation || watcherId.current !== null) return;
    watcherId.current = navigator.geolocation.watchPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        currentCoordinates.current = { lat, lng };
        setCoordinates({ lat, lng, updatedAt: new Date().toISOString() });
        if (Date.now() - lastLocationSentAt.current < 10_000) return;
        lastLocationSentAt.current = Date.now();
        updateThelaBroadcast({ isBroadcasting: true, lat, lng }).catch((requestError) => {
          setError(getFriendlyErrorMessage(requestError, "Live location could not be updated."));
        });
      },
      (locationError) => {
        setError(locationError.message || "Location access was interrupted. Check your device settings.");
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
    heartbeatTimer.current = window.setInterval(() => {
      const point = currentCoordinates.current;
      if (!point) return;
      lastLocationSentAt.current = Date.now();
      updateThelaBroadcast({ isBroadcasting: true, ...point }).catch((requestError) => {
        setError(getFriendlyErrorMessage(requestError, "Live location could not be updated."));
      });
    }, 60_000);
  }, []);

  useEffect(() => {
    let mounted = true;
    getThelaStatus()
      .then((response) => {
        if (!mounted) return;
        const status = response?.data || {};
        setIsBroadcasting(Boolean(status.isBroadcasting));
        if (Number.isFinite(status.lat) && Number.isFinite(status.lng)) {
          currentCoordinates.current = { lat: status.lat, lng: status.lng };
          setCoordinates({ lat: status.lat, lng: status.lng, updatedAt: status.locationUpdatedAt });
        }
        if (status.isBroadcasting) startLocationWatch();
      })
      .catch((requestError) => {
        if (mounted) setError(getFriendlyErrorMessage(requestError, "Could not load your Thela account."));
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
      stopLocationWatch();
    };
  }, [startLocationWatch, stopLocationWatch]);

  const handleBroadcastToggle = async () => {
    setError("");
    setIsSaving(true);
    try {
      if (isBroadcasting) {
        await updateThelaBroadcast({ isBroadcasting: false });
        stopLocationWatch();
        setIsBroadcasting(false);
        return;
      }

      if (!navigator.geolocation) {
        throw new Error("This device does not support location sharing.");
      }
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          maximumAge: 5_000,
          timeout: 20_000,
        });
      });
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      currentCoordinates.current = { lat, lng };
      const response = await updateThelaBroadcast({ isBroadcasting: true, lat, lng });
      setCoordinates({ lat, lng, updatedAt: response?.data?.locationUpdatedAt || new Date().toISOString() });
      setIsBroadcasting(true);
      lastLocationSentAt.current = Date.now();
      startLocationWatch();
    } catch (requestError) {
      setError(getFriendlyErrorMessage(requestError, "Could not update your live location."));
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = user?.fullName || user?.name || "Thela seller";

  return (
    <main className="min-h-screen bg-[#faf8ff] px-4 py-6 text-[#131b2e] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#4f46e5]">BlipOut Seller</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Thela workspace</h1>
            <p className="mt-1 text-sm text-[#464555]">Welcome, {displayName}. Your account stays in the unified seller app.</p>
          </div>
          <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => signOut()}>
            Sign out
          </Button>
        </header>

        <section className="mt-7 rounded-3xl bg-white p-5 shadow-[0_2px_8px_rgba(30,22,51,0.06)] sm:p-7" aria-labelledby="thela-live-title">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#f0eeff] text-[#4f46e5]">
              <RadioTower aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="thela-live-title" className="text-lg font-semibold">Live location</h2>
              <p className="mt-1 text-sm leading-6 text-[#464555]">
                Share your current location with customers who follow your street cart. Location sharing stops when you turn it off.
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-[#131b2e]/8 bg-[#faf8ff] p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="size-4 text-[#4f46e5]" aria-hidden="true" />
              {isLoading ? "Checking your live status…" : isBroadcasting ? "You are sharing your location" : "Location sharing is off"}
            </p>
            {coordinates ? (
              <p className="mt-2 pl-6 text-sm text-[#464555]">
                {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}
                {coordinates.updatedAt ? ` · Updated ${new Date(coordinates.updatedAt).toLocaleTimeString()}` : ""}
              </p>
            ) : null}
          </div>

          {error ? (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}

          <Button
            className={`mt-5 min-h-12 w-full rounded-xl font-semibold ${isBroadcasting ? "bg-red-600 text-white hover:bg-red-700" : "bg-[#4f46e5] text-white hover:bg-[#4338ca]"}`}
            onClick={handleBroadcastToggle}
            disabled={isLoading || isSaving}
          >
            {isSaving ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : null}
            {isSaving ? "Updating…" : isBroadcasting ? "Stop sharing location" : "Start sharing location"}
          </Button>
          <p className="mt-3 text-xs leading-5 text-[#464555]">
            Location permission is requested only when you start sharing. Use HTTPS and allow location access on your device.
          </p>
        </section>
      </div>
    </main>
  );
};

const StoreOwnerDashboardContent = () => {
  const { t } = useTranslation();
  const { tx } = useAutoTranslate();
  const { user } = useUser();
  const { signOut } = useClerk();
  const navigate = useNavigate();
  const [backendProfile, setBackendProfile] = useState(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState(null);
  const [backendStoreId, setBackendStoreId] = useState(null);
  const [ownerSyncStamp, setOwnerSyncStamp] = useState(null);
  const [ownerWalletBalance, setOwnerWalletBalance] = useState(0);
  const [ownerLockedBalance, setOwnerLockedBalance] = useState(0);
  const ownerDisplayName =
    backendProfile?.full_name || user?.fullName || user?.firstName || "Store owner";
  const ownerEmail =
    backendProfile?.email ||
    user?.primaryEmailAddress?.emailAddress ||
    "owner@blipout.com";
  const ownerInitial = ownerDisplayName.trim().charAt(0).toUpperCase();
  const pendingInitialOrders = [];
  const initialCompletedOrders = [];

  // Core state
  const [orders, setOrders] = useState(pendingInitialOrders);
  const [activityPoints, setActivityPoints] = useState(320);
  const [completedOrders, setCompletedOrders] = useState(
    initialCompletedOrders.length
  );
  const [activeOrders, setActiveOrders] = useState(0);
  const [earnings, setEarnings] = useState(
    getDisplayEarnings(initialCompletedOrders)
  );
  const [centerPosition, setCenterPosition] = useState([13.6347, 79.4212]);
  const [notification, setNotification] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [availableProducts, setAvailableProducts] = useState(0);
  const [ownerReservations, setOwnerReservations] = useState([]);
  const [payoutSetup, setPayoutSetup] = useState(null);
  const [isSavingPayoutSetup, setIsSavingPayoutSetup] = useState(false);
  const [pendingStoreData, setPendingStoreData] = useState(null);

  const syncOwnerBackendData = useCallback(async () => {
    if (ownerSyncInFlightRef.current) {
      return;
    }

    ownerSyncInFlightRef.current = true;

    try {
    const [healthResponse, profileResponse, bootstrapResponse, walletResponse] = await Promise.all([
      getBackendHealth(),
      getSessionProfile("store_owner"),
      getSessionBootstrap("store_owner"),
      getWalletSummary("store_owner"),
    ]);

    const ownerStore = bootstrapResponse?.data?.stores?.[0] || null;

    if (!ownerStore) {
      navigate(ROUTES.STORE_OWNER_ONBOARDING, { replace: true });
      return;
    }

    if (isStoreAwaitingApproval(ownerStore) || isStoreRejected(ownerStore)) {
      setPendingStoreData(ownerStore);
      return;
    }

    if (!isStoreUsableAfterOnboarding(ownerStore)) {
      navigate(ROUTES.STORE_OWNER_ONBOARDING, { replace: true });
      return;
    }

    setPendingStoreData(null);

    setBackendOnline(Boolean(healthResponse?.success));
    setBackendProfile(profileResponse?.data?.profile || null);
    setBackendStoreId(ownerStore?.id || null);

    setOwnerWalletBalance(Number(walletResponse?.data?.wallet?.current_balance || 0));
    setOwnerLockedBalance(Number(walletResponse?.data?.wallet?.locked_balance || 0));

    const mergedSettings = {
      ...(ownerStore
        ? {
            backendStoreId: ownerStore.id,
            name: ownerStore.business_name || "Your store",
            address: ownerStore.address_line_1 || "",
            phone: ownerStore.phone || "",
            email: ownerStore.email || "",
            logoUrl: resolveAssetUrl(ownerStore.logo_url),
            bannerUrl: resolveAssetUrl(ownerStore.banner_url),
            isOpen: ownerStore.visibility_active !== false,
            onboardingStatus: ownerStore.onboarding_status || "",
            vendorType: ownerStore.vendor_type || "KIRANA",
            gstRegistered: Boolean(ownerStore.gst_registered),
            gstin: ownerStore.gstin || "",
            billingAddress: ownerStore.billing_address || ownerStore.address_line_1 || "",
          }
        : {}),
    };

    if (Object.keys(mergedSettings).length > 0) {
      setStoreSettings((prev) => ({ ...prev, ...mergedSettings }));
      if (mergedSettings.name) {
        setStoreName(mergedSettings.name);
      }
    }

    if (ownerStore) {
      const [
        backendOrdersResponse,
        backendProductsResponse,
        payoutResponse,
        reservationResponse,
      ] = await Promise.all([
        getBackendOrders({ storeId: ownerStore.id }, "store_owner"),
        getBackendStoreProducts({ storeId: ownerStore.id }, "store_owner"),
        getStorePayoutSetup(ownerStore.id, "store_owner"),
        getProductReservations({ limit: 20 }, "store_owner"),
      ]);
      setPayoutSetup(payoutResponse?.data || null);
      setOwnerReservations(reservationResponse?.data || []);
      const backendOrdersList = Array.isArray(backendOrdersResponse?.data)
        ? backendOrdersResponse.data
        : backendOrdersResponse?.orders ||
          backendOrdersResponse?.items ||
          backendOrdersResponse?.data?.data ||
          backendOrdersResponse?.data?.orders ||
          backendOrdersResponse?.data?.items ||
          [];
      const backendOrders = backendOrdersList.map(
        mapBackendOrderToOwnerCard
      );
      const mergedOwnerOrders = backendOrders;
      const backendProductsList = Array.isArray(backendProductsResponse?.data)
        ? backendProductsResponse.data
        : backendProductsResponse?.products ||
          backendProductsResponse?.items ||
          backendProductsResponse?.data?.data ||
          backendProductsResponse?.data?.products ||
          backendProductsResponse?.data?.items ||
          [];
      const backendInventory = backendProductsList.map(
        mapBackendProductToInventoryItem
      );

      const nextOrders = mergeOrdersById(
        [],
        mergedOwnerOrders.filter((order) => !["Completed", "Store Handoff"].includes(order.status))
      );
      const nextCompletedOrders = mergeOrdersById(
        [],
        mergedOwnerOrders.filter((order) => ["Completed", "Store Handoff"].includes(order.status))
      );

      setOrders(nextOrders);
      setCompletedOrdersList(nextCompletedOrders);
      setCompletedOrders(nextCompletedOrders.length);
      setActiveOrders(
        nextOrders.filter((order) => ACTIVE_OWNER_STATUSES.includes(order.status)).length
      );
      setEarnings(getDisplayEarnings(nextCompletedOrders));
      const payoutSummary = getStoreOwnerEarnings(mergedOwnerOrders);
      const nextOwnerWalletBalance = Number(
        walletResponse?.data?.wallet?.current_balance ??
          payoutSummary.captured + payoutSummary.settled
      );
      setOwnerWalletBalance(nextOwnerWalletBalance);
      syncInventoryState(backendInventory);

      if (mergedOwnerOrders.some((order) => order.status === "Pending")) {
        showToast(
          `New order from ${
            mergedOwnerOrders.find(o =>
              o.status === 'Pending' || o.status === 'pending'
            )?.customer || 'a customer'
          }! Go to Orders to accept.`,
          'info'
        );
        setOrdersTab("pending");
      }
    } else {
      setOrders([]);
      setCompletedOrdersList([]);
      setCompletedOrders(0);
      setActiveOrders(0);
      setEarnings(getDisplayEarnings([]));
    }
    setOwnerSyncStamp(Date.now());
    } finally {
      ownerSyncInFlightRef.current = false;
    }
  }, []);

  const refreshOwnerDashboard = useCallback(() => {
    syncOwnerBackendData().catch(() => {});
  }, [syncOwnerBackendData]);

  const ownerBackendStatusLabel = useMemo(() => {
    if (!backendOnline) {
      return "Offline";
    }

    if (
      ownerSyncStamp ||
      backendProfile ||
      orders.length > 0 ||
      inventory.length > 0 ||
      backendStoreId
    ) {
      return "Live";
    }

    if (!ownerSyncStamp) {
      return "Connecting";
    }

    return "Live";
  }, [backendOnline, backendProfile, backendStoreId, inventory.length, orders.length, ownerSyncStamp]);

  const ownerLastSyncedLabel = useMemo(() => {
    if (
      !ownerSyncStamp &&
      backendOnline &&
      (backendProfile || orders.length > 0 || inventory.length > 0 || backendStoreId)
    ) {
      return "Updated just now";
    }

    if (!ownerSyncStamp) {
      return "Waiting for live data";
    }

    return `Updated ${new Date(ownerSyncStamp).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }, [backendOnline, backendProfile, backendStoreId, inventory.length, orders.length, ownerSyncStamp]);

  useEffect(() => {
    let isMounted = true;
    let intervalId;

    async function syncBackendSession() {
      if (document.visibilityState === "hidden") {
        return;
      }

      try {
        await syncOwnerBackendData();

        if (!isMounted) {
          return;
        }
      } catch {
        if (!isMounted) {
          return;
        }

        setBackendOnline(false);
        setBackendProfile(null);
      }
    }

    syncBackendSession();
    intervalId = window.setInterval(syncBackendSession, 30000);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, [syncOwnerBackendData]);

  // UI state
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [ordersTab, setOrdersTab] = useState("pending");
  const [notificationCount, setNotificationCount] = useState(0);
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [ownerChatOpen, setOwnerChatOpen] = useState(false);
  const [ownerChatInput, setOwnerChatInput] = useState("");
  const [ownerChatLoading, setOwnerChatLoading] = useState(false);
  const [ownerChatMessages, setOwnerChatMessages] = useState([
    {
      id: "owner-chat-1",
      type: "bot",
      text: "Hi, I’m the BlipOut assistant. I can help with orders, payouts, products, and store operations.",
      timestamp: new Date(),
    },
  ]);
  const ownerChatScrollRef = useRef(null);
  const ownerChatMessageIdRef = useRef(2);
  const ownerSyncInFlightRef = useRef(false);
  const pendingOrderCountRef = useRef(null);
  const notificationTimerRef = useRef(null);
  const storeBrandingSectionRef = useRef(null);
  const payoutSectionRef = useRef(null);
  const storeInfoSectionRef = useRef(null);
  const visibilitySectionRef = useRef(null);
  const [isMobile, setIsMobile] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isStoreVisibilitySaving, setIsStoreVisibilitySaving] = useState(false);

  // Modal states
  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderDetailState, setOrderDetailState] = useState({
    comments: [],
    proofs: [],
    dispute: null,
    disputeMessages: [],
  });
  const [orderCommentDraft, setOrderCommentDraft] = useState("");
  const [disputeReplyDraft, setDisputeReplyDraft] = useState("");
  const [isOrderDetailLoading, setIsOrderDetailLoading] = useState(false);
  const [isSubmittingOrderComment, setIsSubmittingOrderComment] = useState(false);
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const [isResolvingDispute, setIsResolvingDispute] = useState(false);
  const [showLocationDetails, setShowLocationDetails] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showEditProductModal, setShowEditProductModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordError, setPasswordError] = useState("");

  // Filter states
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    priority: "",
    type: "",
    minPrice: "",
    maxPrice: "",
    maxDistance: "",
    sortBy: "createdAt",
  });

  // Location filters
  const [locationFilters, setLocationFilters] = useState({
    type: "",
    search: "",
    sortBy: "name",
  });

  // Store status
  const [storeStatus, setStoreStatus] = useState({
    inventory: 0,
    maintenance: "Unknown",
    lastChecked: "Never",
  });

  // Completed orders state with historical data
  const [completedOrdersList, setCompletedOrdersList] =
    useState(initialCompletedOrders);

  // System notifications
  const [systemNotifications, setSystemNotifications] = useState([]);

  // New product form state
  const [newProduct, setNewProduct] = useState({
    name: "",
    localName: "",
    localLanguage: "te",
    aiPrompt: "",
    category: "",
    price: "",
    stockLevel: 80,
    supplier: "",
    status: "In Stock",
    shelfLife: "",
    description: "",
    barcode: "",
    weightUnit: "g",
    weight: "",
    storageInstructions: "",
    featured: false,
    emoji: "📦",
    imageUrl: "",
    photoFileName: "",
    gstRate: 0,
    gstMode: "no_gst",
  });
  const [productAssistLoading, setProductAssistLoading] = useState(false);
  const [productImageScanLoading, setProductImageScanLoading] = useState(false);
  const [productVoiceLoading, setProductVoiceLoading] = useState(false);
  const [productImageUploadLoading, setProductImageUploadLoading] = useState(false);
  const [voiceCaptureTarget, setVoiceCaptureTarget] = useState("");
  const [addProductTab, setAddProductTab] = useState("basic");
  const productCameraInputRef = useRef(null);
  const productScanInputRef = useRef(null);

  // Additional Analytics state
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState("week");
  // Settings state
  const [storeSettings, setStoreSettings] = useState(() => ({
    name: "",
    address: "",
    phone: "",
    email: "",
    operatingHours: "",
    deliveryRadius: 10,
    notifications: true,
    autoAccept: false,
    logoUrl: "",
    bannerUrl: "",
    onboardingStatus: "",
    vendorType: "KIRANA",
    gstRegistered: false,
    gstin: "",
    billingAddress: "",
  }));
  const [storeAssetUploadState, setStoreAssetUploadState] = useState({
    logo: false,
    banner: false,
  });
  const [storeStatusDraft, setStoreStatusDraft] = useState(() => {
    if (typeof window === "undefined") {
      return {
        status: "Steady orders",
        title: "Fresh produce arriving daily",
        body: "Direct from local farms with regular neighbourhood deliveries.",
        mediaType: "image",
        mediaUrl: "",
      };
    }

    try {
      const raw = window.localStorage.getItem("blipout_store_status_updates");
      const parsed = raw ? JSON.parse(raw) : {};
      const saved = parsed[String(backendStoreId || "")] || null;

      return {
        status: saved?.status || "Steady orders",
        title: saved?.title || "Fresh produce arriving daily",
        body:
          saved?.body ||
          "Direct from local farms with regular neighbourhood deliveries.",
        mediaType: saved?.mediaType || "image",
        mediaUrl: saved?.mediaUrl || "",
      };
    } catch {
      return {
        status: "Steady orders",
        title: "Fresh produce arriving daily",
        body: "Direct from local farms with regular neighbourhood deliveries.",
        mediaType: "image",
        mediaUrl: "",
      };
    }
  });

  // Store display name (synced with store settings)
  const [storeName, setStoreName] = useState(storeSettings.name);

  useEffect(() => {
    if (!ownerChatScrollRef.current) {
      return;
    }

    ownerChatScrollRef.current.scrollTo({
      top: ownerChatScrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [ownerChatMessages, ownerChatLoading]);

  useEffect(() => {
    const activeCount = orders.filter((order) =>
      ACTIVE_OWNER_STATUSES.includes(order.status)
    ).length;
    setActiveOrders(activeCount);
  }, [orders]);

  useEffect(() => {
    // Simulate loading for better UX
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1500);

    // Check if device is mobile
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
      if (window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
    };

    // Initial check
    handleResize();
    window.addEventListener("resize", handleResize);

    // Check user role
    const userRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.USER_ROLE));
    if (userRole === USER_ROLES.CUSTOMER) {
      navigate(ROUTES.USER_DASHBOARD);
    }

    const shouldSimulate =
      activeTab === "dashboard" &&
      orders.some((order) => order.status === "Accepted");
    const interval = shouldSimulate
      ? setInterval(() => {
          setOrders((prevOrders) =>
            prevOrders.map((order) => {
              if (order.status === "Accepted" && order.location) {
                const newLat = order.location[0] + (Math.random() * 0.001 - 0.0005);
                const newLng = order.location[1] + (Math.random() * 0.001 - 0.0005);
                return { ...order, location: [newLat, newLng] };
              }
              return order;
            })
          );
        }, 3000)
      : null;

    return () => {
      clearTimeout(timer);
      if (interval) {
        clearInterval(interval);
      }
      window.removeEventListener("resize", handleResize);
    };
  }, [activeTab, navigate, orders]);

  useEffect(() => {
    if (activeTab !== "orders") return undefined;
    const interval = setInterval(() => {
      refreshOwnerDashboard();
    }, 30000);
    return () => clearInterval(interval);
  }, [activeTab, refreshOwnerDashboard]);

  // Filtered store locations based on location filters
  const filteredLocations = useMemo(() => {
    return storeLocations
      .filter((location) => {
        if (locationFilters.type && location.type !== locationFilters.type)
          return false;
        if (locationFilters.search) {
          const searchTerm = locationFilters.search.toLowerCase();
          return (
            location.name.toLowerCase().includes(searchTerm) ||
            location.description.toLowerCase().includes(searchTerm) ||
            location.type.toLowerCase().includes(searchTerm)
          );
        }
        return true;
      })
      .sort((a, b) => {
        switch (locationFilters.sortBy) {
          case "name":
            return a.name.localeCompare(b.name);
          case "type":
            return a.type.localeCompare(b.type);
          case "staff":
            return b.staff - a.staff;
          default:
            return 0;
        }
      });
  }, [locationFilters]);

  // Get available entrepreneurs
  const entrepreneurs = useMemo(() => {
    return storeLocations.filter(
      (location) => location.type === "entrepreneur"
    );
  }, []);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders
      .filter((order) => {
        if (ordersTab === "pending" && order.status !== "Pending") return false;
        if (ordersTab === "active" && !ACTIVE_OWNER_STATUSES.includes(order.status)) return false;

        // Apply filters
        if (filters.priority && order.priority !== filters.priority)
          return false;
        if (filters.type && order.type !== filters.type) return false;
        if (filters.minPrice && order.price < Number(filters.minPrice))
          return false;
        if (filters.maxPrice && order.price > Number(filters.maxPrice))
          return false;
        if (
          filters.maxDistance &&
          parseFloat(order.distance) > Number(filters.maxDistance)
        )
          return false;

        return true;
      })
      .sort((a, b) => {
        // Apply sorting
        switch (filters.sortBy) {
          case "price-asc":
            return a.price - b.price;
          case "price-desc":
            return b.price - a.price;
          case "distance-asc":
            return parseFloat(a.distance) - parseFloat(b.distance);
          case "distance-desc":
            return parseFloat(b.distance) - parseFloat(a.distance);
          case "priority":
            const priorityOrder = { High: 1, Medium: 2, Low: 3 };
            return priorityOrder[a.priority] - priorityOrder[b.priority];
          default:
            return new Date(b.createdAt) - new Date(a.createdAt); // Default sort by creation date (newest first)
        }
      });
  }, [orders, ordersTab, filters]);

  const linkedWalletEarnings = useMemo(
    () => getStoreOwnerEarnings([...orders, ...completedOrdersList]),
    [orders, completedOrdersList]
  );

  const linkedCapturedWalletOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          isLinkedStoreWalletOrder(order) &&
          (order.status === "Pending" || ACTIVE_OWNER_STATUSES.includes(order.status))
      ),
    [orders]
  );

  const latestLinkedWalletOrder = linkedCapturedWalletOrders[0] || null;

  const ownerTodayStats = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayOrders = [...orders, ...completedOrdersList].filter((order) => {
      const orderDate = order.createdAt || order.timestamp || order.updatedAt;
      return orderDate ? new Date(orderDate).toISOString().slice(0, 10) === todayKey : false;
    });
    return {
      orders: todayOrders.length,
      revenue: getStoreOwnerEarnings(todayOrders).settled,
      pending: orders.filter((order) => order.status === "Pending" || order.status === "pending").length,
    };
  }, [completedOrdersList, orders]);

  const ownerOnboardingChecklist = useMemo(() => {
    const hasPhoto = Boolean(storeSettings.logoUrl || storeSettings.bannerUrl || storeSettings.logo || storeSettings.imageUrl || storeSettings.coverImageUrl);
    const hasFiveProducts = inventory.length >= 5;
    const hasPhone = Boolean(storeSettings.phone || backendProfile?.phone);
    const hasPayoutSetup = payoutSetup?.payoutSetupStatus === "active" || Boolean(storeSettings.razorpayRouteAccountId);
    const hasDeliveryRadius = Number(storeSettings.deliveryRadius || 0) > 0;
    const isStoreOpen = storeSettings.isOpen !== false;
    const hasAcceptedOrder = [...orders, ...completedOrdersList].some((order) =>
      ["Accepted", "Preparing", "Ready", "Ready for Pickup", "Completed", "Store Handoff"].includes(order.status)
    );
    const items = [
      {
        label: "Add your store photo",
        detail: hasPhoto ? "Store branding is ready." : "Add a logo or storefront image in settings.",
        done: hasPhoto,
        tab: "settings",
        cta: "Open settings",
        target: "branding",
      },
      {
        label: "Add at least 5 products",
        detail: `${inventory.length}/5 products ready for customers.`,
        done: hasFiveProducts,
        tab: "inventory",
        cta: "Add products",
        openProductComposer: true,
      },
      {
        label: "Verify your phone number",
        detail: hasPhone ? "Customers and support can reach you." : "Add the store support phone.",
        done: hasPhone,
        tab: "settings",
        cta: "Add phone",
        target: "storeInfo",
      },
      {
        label: "Bank details for withdrawals",
        detail: hasPayoutSetup ? "Bank details saved — you can request withdrawals." : "Add UPI/bank details to request wallet withdrawals (optional).",
        done: hasPayoutSetup,
        tab: "settings",
        cta: "Setup payout",
        target: "payout",
      },
      {
        label: "Set store service area",
        detail: hasDeliveryRadius ? `${storeSettings.deliveryRadius} km discovery area set.` : "Set an area for nearby store discovery.",
        done: hasDeliveryRadius,
        tab: "settings",
        cta: "Set radius",
        target: "storeInfo",
      },
      {
        label: "Open store",
        detail: isStoreOpen ? "Customers can find and order from you." : "Open store when inventory and payout are ready.",
        done: isStoreOpen,
        tab: "dashboard",
        cta: isStoreOpen ? "View status" : "Open now",
        openStore: !isStoreOpen,
        target: "visibility",
      },
      {
        label: "Accept first order",
        detail: hasAcceptedOrder ? "Your fulfilment flow has started." : "Accept an order to begin preparing it.",
        done: hasAcceptedOrder,
        tab: "orders",
        cta: "View orders",
      },
    ];
    return {
      items,
      percent: Math.round((items.filter((item) => item.done).length / items.length) * 100),
    };
  }, [backendProfile?.phone, completedOrdersList, inventory.length, orders, payoutSetup?.payoutSetupStatus, storeSettings]);

  const syncInventoryState = useCallback((nextInventory) => {
    setInventory(nextInventory);
    setAvailableProducts(
      nextInventory.filter((product) => product.status !== "Out of Stock").length
    );
  }, []);

  // Notification display
  const showNotificationMsg = (message, type = "info") => {
    setNotification({ message, type });
    if (notificationTimerRef.current) {
      window.clearTimeout(notificationTimerRef.current);
    }
    notificationTimerRef.current = window.setTimeout(() => {
      setNotification(null);
      notificationTimerRef.current = null;
    }, 5000);
  };
  const showToast = showNotificationMsg;

  useEffect(() => {
    const pendingCount = ownerTodayStats.pending;
    const previousCount = pendingOrderCountRef.current;
    pendingOrderCountRef.current = pendingCount;

    if (previousCount === null || pendingCount <= previousCount) {
      return;
    }

    showNotificationMsg("New pending order received. Please review it now.", "info");

    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const audioContext = new AudioContext();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(720, audioContext.currentTime);
      gain.gain.setValueAtTime(0.001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, audioContext.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.35);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.38);
      window.setTimeout(() => audioContext.close().catch(() => {}), 500);
    } catch {
      // Browser autoplay policies may block this until the owner has interacted.
    }
  }, [ownerTodayStats.pending]);

  useEffect(() => () => {
    if (notificationTimerRef.current) {
      window.clearTimeout(notificationTimerRef.current);
    }
  }, []);

  const advanceBackendOrderStatus = useCallback(
    async (targetOrder, nextBackendStatus, successMessage) => {
      if (!targetOrder?.backendOrderId) {
        return false;
      }

      try {
        await updateBackendOrderStatus(
          targetOrder.backendOrderId,
          { status: nextBackendStatus, note: successMessage },
          "store_owner"
        );
        await syncOwnerBackendData();
        showNotificationMsg(successMessage, "success");
        return true;
      } catch (error) {
        console.error("Could not update backend order status.", error);
        showNotificationMsg("Could not update this live order right now.", "error");
        return false;
      }
    },
    [syncOwnerBackendData]
  );

  // Mark all notifications as read
  const markAllNotificationsAsRead = () => {
    setSystemNotifications((prev) =>
      prev.map((note) => ({ ...note, read: true }))
    );
    setNotificationCount(0);
  };

  // Handle order actions
  const handleAccept = async (orderId) => {
    const targetOrder = orders.find((order) => order.id === orderId);
    if (!targetOrder) {
      return;
    }

    // Check if enough products are available
    if (availableProducts <= 0) {
      showNotificationMsg(
        "No products available! Please restock your inventory.",
        "error"
      );
      return;
    }

    if (targetOrder.backendOrderId) {
      const updated = await advanceBackendOrderStatus(
        targetOrder,
        "preparing",
        `Order ${targetOrder.orderNumber || orderId} accepted and preparation has started.`
      );
      if (updated) {
        return;
      }
    }
    showNotificationMsg("This order is not connected to the live backend yet.", "error");
  };

  const handleReject = async (orderId) => {
    const targetOrder = orders.find((order) => order.id === orderId);
    if (targetOrder?.backendOrderId) {
      try {
        await updateBackendOrderStatus(
          targetOrder.backendOrderId,
          { status: "cancelled", note: "Rejected by store owner." },
          "store_owner"
        );
        await syncOwnerBackendData();
        showNotificationMsg(
          `Order ${targetOrder.orderNumber || orderId} rejected.`,
          "info"
        );
        return;
      } catch (error) {
        console.error("Could not reject backend order.", error);
        showNotificationMsg("Could not reject this live order right now.", "error");
        return;
      }
    }

    showNotificationMsg("This order is not connected to the live backend yet.", "error");
  };

  const handleAdvanceOrderStage = async (orderId, nextStatus) => {
    const targetOrder = orders.find((order) => order.id === orderId);
    if (!targetOrder) {
      return;
    }

    const stageMap = {
      Preparing: {
        backend: "preparing",
        message: `Order ${targetOrder.orderNumber || orderId} is now being prepared.`,
      },
      "Ready for Pickup": {
        backend: "ready_for_pickup",
        message: `Order ${targetOrder.orderNumber || orderId} is packed and ready.`,
      },
    };

    const nextStage = stageMap[nextStatus];
    if (!nextStage) {
      return;
    }

    if (targetOrder.backendOrderId) {
      const updated = await advanceBackendOrderStatus(
        targetOrder,
        nextStage.backend,
        nextStage.message
      );
      if (updated) {
        return;
      }
    }

    showNotificationMsg("This order is not connected to the live backend yet.", "error");
  };

  const handleDownloadInvoice = useCallback(async (order) => {
    if (!order?.backendOrderId && !order?.id) {
      showNotificationMsg("Invoice is available once the order is synced to the backend.", "error");
      return;
    }
    const invoiceId = order.backendOrderId || order.id;
    try {
      const blob = await downloadOrderInvoice(invoiceId, "store_owner");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `blipout-invoice-${String(invoiceId).slice(0, 8)}.html`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotificationMsg("Invoice downloaded — open the file and use Print → Save as PDF.", "success");
    } catch (err) {
      showNotificationMsg(err.message || "Could not download invoice right now.", "error");
    }
  }, []);

  // View order details
  const handleViewOrderDetails = useCallback(async (order) => {
    setSelectedOrder(order);
    setShowOrderDetails(true);
    setOrderCommentDraft("");
    setDisputeReplyDraft("");
    setOrderDetailState({
      comments: [],
      proofs: [],
      dispute: null,
      disputeMessages: [],
    });

    if (!order?.backendOrderId) {
      setOrderDetailState({
        comments: [],
        proofs: [],
        dispute: null,
        disputeMessages: [],
      });
      showNotificationMsg(
        "This order does not have a live backend detail record yet.",
        "error"
      );
      return;
    }

    setIsOrderDetailLoading(true);
    try {
      const [orderDetailsResponse, disputesResponse] = await Promise.all([
        getOrderDetails(order.backendOrderId, "store_owner"),
        getDisputes("store_owner"),
      ]);

      const linkedDispute = (disputesResponse?.data || []).find(
        (dispute) => String(dispute.order_id) === String(order.backendOrderId)
      );

      let disputePayload = { dispute: null, messages: [] };
      if (linkedDispute?.id) {
        const disputeDetailResponse = await getDisputeDetails(
          linkedDispute.id,
          "store_owner"
        );
        disputePayload = {
          dispute: disputeDetailResponse?.data?.dispute || linkedDispute,
          messages: disputeDetailResponse?.data?.messages || [],
        };
      }

      setOrderDetailState({
        comments: orderDetailsResponse?.data?.comments || [],
        proofs: orderDetailsResponse?.data?.proofs || [],
        dispute: disputePayload.dispute,
        disputeMessages: disputePayload.messages,
      });
    } catch (error) {
      console.error("Could not load store-owner order details.", error);
      showNotificationMsg("Could not load full order details right now.", "error");
    } finally {
      setIsOrderDetailLoading(false);
    }
  }, [showNotificationMsg]);

  const handleSubmitOwnerComment = useCallback(async () => {
    if (!selectedOrder || !orderCommentDraft.trim()) {
      return;
    }

    const message = orderCommentDraft.trim();

    if (!selectedOrder.backendOrderId) {
      setOrderDetailState((prev) => ({
        ...prev,
        comments: [
          ...prev.comments,
          {
            id: `owner-comment-${Date.now()}`,
            sender_role: "store_owner",
            sender_name: storeName,
            message,
            created_at: new Date().toISOString(),
          },
        ],
      }));
      setOrderCommentDraft("");
      showNotificationMsg("Order comment added locally.", "success");
      return;
    }

    setIsSubmittingOrderComment(true);
    try {
      const response = await addOrderComment(
        selectedOrder.backendOrderId,
        { message },
        "store_owner"
      );
      setOrderDetailState((prev) => ({
        ...prev,
        comments: [...prev.comments, response?.data || {
          id: `owner-comment-${Date.now()}`,
          sender_role: "store_owner",
          sender_name: storeName,
          message,
          created_at: new Date().toISOString(),
        }],
      }));
      setOrderCommentDraft("");
      showNotificationMsg("Message sent to the order thread.", "success");
    } catch (error) {
      console.error("Could not send owner order comment.", error);
      showNotificationMsg("Could not send that message right now.", "error");
    } finally {
      setIsSubmittingOrderComment(false);
    }
  }, [orderCommentDraft, selectedOrder, showNotificationMsg, storeName]);

  const handleUploadProof = useCallback(async (proofType, file) => {
    if (!selectedOrder || !file) {
      return;
    }

    if (!selectedOrder.backendOrderId) {
      setOrderDetailState((prev) => ({
        ...prev,
        proofs: [
          ...prev.proofs,
          {
            id: `local-proof-${Date.now()}`,
            proof_type: proofType,
            file_url: URL.createObjectURL(file),
            created_at: new Date().toISOString(),
          },
        ],
      }));
      showNotificationMsg(`${proofType.replaceAll("_", " ")} saved for the order.`, "success");
      return;
    }

    setIsUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append("proofType", proofType);
      formData.append("file", file);
      formData.append("note", `${proofType} uploaded by ${storeName}`);
      const response = await uploadOrderProof(
        selectedOrder.backendOrderId,
        formData,
        "store_owner"
      );
      setOrderDetailState((prev) => ({
        ...prev,
        proofs: [...prev.proofs, response?.data].filter(Boolean),
      }));
      showNotificationMsg(`${proofType.replaceAll("_", " ")} uploaded.`, "success");
    } catch (error) {
      console.error("Could not upload order proof.", error);
      showNotificationMsg("Could not upload that proof right now.", "error");
    } finally {
      setIsUploadingProof(false);
    }
  }, [selectedOrder, showNotificationMsg, storeName]);

  const handleResolveSelectedDispute = useCallback(async (status) => {
    if (!selectedOrder?.backendOrderId || !orderDetailState.dispute?.id) {
      return;
    }

    setIsResolvingDispute(true);
    try {
      await resolveDispute(
        orderDetailState.dispute.id,
        {
          status,
          refundAmount: 0,
          resolutionSummary:
            status === "resolved_for_store"
              ? "Store owner reviewed the issue and provided clarification."
              : "Store owner rejected the dispute after review.",
          adminNotes: disputeReplyDraft.trim() || undefined,
        },
        "store_owner"
      );

      const disputeDetailResponse = await getDisputeDetails(
        orderDetailState.dispute.id,
        "store_owner"
      );
      setOrderDetailState((prev) => ({
        ...prev,
        dispute: disputeDetailResponse?.data?.dispute || prev.dispute,
        disputeMessages: disputeDetailResponse?.data?.messages || prev.disputeMessages,
      }));
      setDisputeReplyDraft("");
      showNotificationMsg("Dispute updated successfully.", "success");
    } catch (error) {
      console.error("Could not resolve dispute.", error);
      showNotificationMsg("Could not update the dispute right now.", "error");
    } finally {
      setIsResolvingDispute(false);
    }
  }, [disputeReplyDraft, orderDetailState.dispute, selectedOrder, showNotificationMsg]);

  const handleSubmitDisputeReply = useCallback(async () => {
    if (!orderDetailState.dispute?.id || !disputeReplyDraft.trim()) {
      return;
    }

    try {
      const response = await addDisputeMessage(
        orderDetailState.dispute.id,
        { message: disputeReplyDraft.trim() },
        "store_owner"
      );
      setOrderDetailState((prev) => ({
        ...prev,
        disputeMessages: [...prev.disputeMessages, response?.data].filter(Boolean),
        dispute: {
          ...(prev.dispute || {}),
          status: "under_review",
        },
      }));
      setDisputeReplyDraft("");
      showNotificationMsg("Dispute reply sent.", "success");
    } catch (error) {
      console.error("Could not send dispute reply.", error);
      showNotificationMsg("Could not send dispute reply right now.", "error");
    }
  }, [disputeReplyDraft, orderDetailState.dispute, showNotificationMsg]);

  // View location details
  const handleViewLocationDetails = (location) => {
    setSelectedLocation(location);
    setShowLocationDetails(true);
  };

  // Reset filters
  const handleResetFilters = () => {
    setFilters({
      priority: "",
      type: "",
      minPrice: "",
      maxPrice: "",
      maxDistance: "",
      sortBy: "createdAt",
    });
  };

  const handleResetLocationFilters = () => {
    setLocationFilters({
      type: "",
      search: "",
      sortBy: "name",
    });
  };

  // Filter changes
  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleLocationFilterChange = (e) => {
    const { name, value } = e.target;
    setLocationFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Handle add product form
  const handleProductFormChange = (e) => {
    const { name, value, type, checked } = e.target;
    setNewProduct((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const resetNewProductDraft = useCallback(() => {
    setNewProduct({
      name: "",
      localName: "",
      localLanguage: "te",
      aiPrompt: "",
      category: "",
      price: "",
      stockLevel: 80,
      supplier: "",
      status: "In Stock",
      shelfLife: "",
      description: "",
      barcode: "",
      weightUnit: "g",
      weight: "",
      storageInstructions: "",
      featured: false,
      emoji: "📦",
      imageUrl: "",
      photoFileName: "",
      gstRate: 0,
      gstMode: "no_gst",
    });
    setAddProductTab("basic");
    setVoiceCaptureTarget("");
  }, []);

  const handleAddProductImage = useCallback((event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      setNewProduct((prev) => ({
        ...prev,
        imageUrl: result,
        photoFileName: file.name,
      }));
    };
    reader.readAsDataURL(file);
  }, []);

  const startVoiceCapture = useCallback(
    (target = "aiPrompt") => {
      const Recognition =
        typeof window !== "undefined"
          ? window.SpeechRecognition || window.webkitSpeechRecognition
          : null;

      if (!Recognition) {
        showNotificationMsg(
          "Voice capture is not supported in this browser. You can still type the product details.",
          "error"
        );
        return;
      }

      const recognition = new Recognition();
      recognition.lang =
        OWNER_LANGUAGE_OPTIONS.find(
          (option) => option.value === newProduct.localLanguage
        )?.speech || "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setVoiceCaptureTarget(target);

      recognition.onresult = (voiceEvent) => {
        const transcript = voiceEvent.results?.[0]?.[0]?.transcript?.trim() || "";
        if (!transcript) {
          return;
        }
        setNewProduct((prev) => ({
          ...prev,
          [target]:
            target === "aiPrompt" && prev.aiPrompt
              ? `${prev.aiPrompt}. ${transcript}`
              : transcript,
        }));
      };

      recognition.onerror = () => {
        showNotificationMsg("Could not capture voice right now. Please try again.", "error");
        setVoiceCaptureTarget("");
      };

      recognition.onend = () => {
        setVoiceCaptureTarget("");
      };

      recognition.start();
    },
    [newProduct.localLanguage, showNotificationMsg]
  );

  const handleProductAiAssist = useCallback(async () => {
    const basePrompt = newProduct.aiPrompt.trim() || newProduct.name.trim();
    if (!basePrompt) {
      showNotificationMsg("Give the assistant a product name or describe the product first.", "error");
      return;
    }

    setProductAssistLoading(true);
    try {
      const response = await sendAssistantChat(
        {
          message:
            `Turn this store-owner product note into a clean product draft. ` +
            `Return only JSON with keys: englishName, localName, category, description, unit, supplierHint, emoji. ` +
            `English is primary. Local language should be ${OWNER_LANGUAGE_OPTIONS.find((option) => option.value === newProduct.localLanguage)?.label || "the selected local language"}. ` +
            `If you are unsure, leave fields as empty strings rather than inventing prices.\n\nInput: ${basePrompt}`,
          context: {
            productName: newProduct.name || basePrompt,
            storeName,
          },
        },
        "store_owner"
      );

      const payload = JSON.parse(extractJsonBlock(response?.data?.text || "{}") || "{}");
      setNewProduct((prev) => ({
        ...prev,
        name: payload.englishName?.trim() || prev.name,
        localName: payload.localName?.trim() || prev.localName,
        category: payload.category?.trim() || prev.category,
        description: payload.description?.trim() || prev.description,
        weightUnit: payload.unit?.trim() || prev.weightUnit,
        supplier: payload.supplierHint?.trim() || prev.supplier,
        emoji: payload.emoji?.trim() || prev.emoji,
      }));
      setAddProductTab("details");
      showNotificationMsg("Product details prepared. You can review price, unit, and stock now.", "success");
    } catch (error) {
      console.error("Could not generate product draft.", error);
      showNotificationMsg("The assistant could not prepare the product right now.", "error");
    } finally {
      setProductAssistLoading(false);
    }
  }, [
    newProduct.aiPrompt,
    newProduct.localLanguage,
    newProduct.name,
    showNotificationMsg,
    storeName,
  ]);

  const handleProductImageScan = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.split(",")[1];
      const mimeType = file.type || "image/jpeg";

      setNewProduct((prev) => ({ ...prev, imageUrl: dataUrl, photoFileName: file.name }));
      setProductImageScanLoading(true);

      try {
        const response = await analyzeProductImage(base64, mimeType);
        const product = response?.data;
        if (!product) throw new Error("No data");

        setNewProduct((prev) => ({
          ...prev,
          name: product.name || prev.name,
          description: product.description || prev.description,
          category: product.category || prev.category,
          price: product.price ? String(product.price) : prev.price,
          weightUnit: product.unit || prev.weightUnit,
        }));
        setAddProductTab("details");
        showNotificationMsg("Product details filled from image. Review and adjust before saving.", "success");
      } catch {
        showNotificationMsg("Image scan did not return details. Fill in manually.", "error");
      } finally {
        setProductImageScanLoading(false);
      }
    };
    reader.readAsDataURL(file);
  }, [showNotificationMsg]);

  const handleVoiceToProduct = useCallback((currentLanguage) => {
    const Recognition =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!Recognition) {
      showNotificationMsg("Voice input not supported in this browser. Please use Chrome.", "error");
      return;
    }

    const recognition = new Recognition();
    const langMap = { te: "te-IN", hi: "hi-IN", ta: "ta-IN", kn: "kn-IN", ml: "ml-IN", en: "en-IN" };
    recognition.lang = langMap[currentLanguage] || "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;
    recognition.continuous = false;
    setProductVoiceLoading(true);

    let apiCallPending = false;

    recognition.onresult = async (voiceEvent) => {
      apiCallPending = true;
      const transcript = voiceEvent.results?.[0]?.[0]?.transcript?.trim() || "";
      if (!transcript) { setProductVoiceLoading(false); return; }

      try {
        const response = await voiceToProduct(transcript, currentLanguage);
        const product = response?.data;
        if (!product) throw new Error("No data");

        setNewProduct((prev) => ({
          ...prev,
          name: product.name || prev.name,
          description: product.description || prev.description,
          category: product.category || prev.category,
          price: product.price ? String(product.price) : prev.price,
          weightUnit: product.unit || prev.weightUnit,
          stockLevel: product.quantity || prev.stockLevel,
        }));
        setAddProductTab("details");
        showNotificationMsg(`Heard: "${transcript.slice(0, 60)}" — fields filled. Review before saving.`, "success");
      } catch {
        showNotificationMsg("AI could not extract product details. Please try again.", "error");
      } finally {
        setProductVoiceLoading(false);
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") {
        showNotificationMsg("No speech detected. Hold the button and speak clearly.", "error");
      } else if (event.error === "not-allowed") {
        showNotificationMsg("Microphone access denied. Allow mic permission in your browser.", "error");
      } else {
        showNotificationMsg(`Voice error: ${event.error}. Try again.`, "error");
      }
      setProductVoiceLoading(false);
    };

    // onend fires after result — only clear if no API call is in flight
    recognition.onend = () => { if (!apiCallPending) setProductVoiceLoading(false); };

    try {
      recognition.start();
    } catch {
      showNotificationMsg("Could not start voice input. Allow microphone access and try again.", "error");
      setProductVoiceLoading(false);
    }
  }, [showNotificationMsg]);

  // Handle edit product form
  const handleEditProductChange = (e) => {
    const { name, value, type, checked } = e.target;
    setSelectedProduct((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleEditProductImageUpload = useCallback(async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedProduct?.backendProductId) {
      return;
    }

    setProductImageUploadLoading(true);
    try {
      const response = await uploadProductImage(
        selectedProduct.backendProductId,
        file,
        "store_owner",
      );
      const nextImageUrl = resolveAssetUrl(response?.data?.product?.image_url || response?.data?.image?.image_url || "");
      setSelectedProduct((prev) => ({
        ...prev,
        imageUrl: nextImageUrl || prev.imageUrl,
      }));
      await syncOwnerBackendData();
      showNotificationMsg("Product image uploaded.", "success");
    } catch (error) {
      console.error("Could not upload product image.", error);
      showNotificationMsg("Product image upload failed. Use JPEG, PNG, or WebP under 2MB.", "error");
    } finally {
      setProductImageUploadLoading(false);
    }
  }, [selectedProduct?.backendProductId, showNotificationMsg, syncOwnerBackendData]);

  const handleAddProduct = () => {
    // Enhanced validation
    if (!newProduct.name || !newProduct.category || !newProduct.price) {
      showNotificationMsg("Please fill out all required fields.", "error");
      return;
    }

    // Generate a unique ID with timestamp for better uniqueness
    const timestamp = new Date().getTime().toString().slice(-6);
    const newId = `PRD-${timestamp}`;

    // Generate appropriate emoji based on category
    let productEmoji = "BL";
    switch (newProduct.category) {
      case "Produce":
        productEmoji = "PR";
        break;
      case "Dairy":
        productEmoji = "DA";
        break;
      case "Bakery":
        productEmoji = "BK";
        break;
      case "Beverages":
        productEmoji = "BV";
        break;
      case "Confectionery":
        productEmoji = "CF";
        break;
      case "Grains":
        productEmoji = "GR";
        break;
      case "Oils":
        productEmoji = "OL";
        break;
      case "Sweeteners":
        productEmoji = "SW";
        break;
      default:
        productEmoji = "BL";
    }

    const normalizedPrice = String(newProduct.price).trim();
    const fallbackProductImage =
      newProduct.imageUrl?.trim() || buildInventoryEmojiPlaceholder(newProduct.emoji?.trim() || productEmoji);

    const productToAdd = {
      id: newId,
      name: newProduct.name,
      localName: newProduct.localName?.trim(),
      category: newProduct.category,
      price: `${normalizedPrice} units${newProduct.weightUnit ? `/${newProduct.weightUnit}` : ""}`,
      stockLevel: parseInt(newProduct.stockLevel) || 0,
      supplier: newProduct.supplier,
      status:
        parseInt(newProduct.stockLevel) > 0
          ? parseInt(newProduct.stockLevel) <= 15
            ? "Low Stock"
            : "In Stock"
          : "Out of Stock",
      lastRestocked: new Date().toISOString().split("T")[0],
      shelfLife: newProduct.shelfLife || "30 days",
      purchaseDate: new Date().toISOString().split("T")[0],
      image: newProduct.emoji?.trim() || productEmoji,
      imageUrl: fallbackProductImage,
      description:
        buildProductDescription({
          localName: newProduct.localName,
          description:
            newProduct.description || `${newProduct.name} - ${newProduct.category}`,
        }) || `${newProduct.name} - ${newProduct.category}`,
      barcode:
        newProduct.barcode || `BRC${Math.floor(Math.random() * 10000000)}`,
      weight: newProduct.weight
        ? `${newProduct.weight}${newProduct.weightUnit}`
        : "",
      storageInstructions:
        newProduct.storageInstructions || "Store in a cool, dry place",
      featured: newProduct.featured,
    };

    const nextInventory = [productToAdd, ...inventory];
    syncInventoryState(nextInventory);

    const resetNewProduct = () => {
      resetNewProductDraft();
      setShowAddProductModal(false);
    };

    const persist = async () => {
      const resolvedBackendStoreId = backendStoreId || storeSettings.backendStoreId;

      if (!backendOnline || !resolvedBackendStoreId) {
        showNotificationMsg(
          "Product creation needs the backend and a live store connection right now.",
          "error"
        );
        return;
      }

      try {
        await createBackendStoreProduct(
          {
            storeId: resolvedBackendStoreId,
            name: productToAdd.name,
            description: productToAdd.description,
            sku: productToAdd.id,
            price: Number(normalizedPrice || 0),
            stockQty: Number(productToAdd.stockLevel || 0),
            unit: newProduct.weightUnit || "unit",
            imageUrl: productToAdd.imageUrl || undefined,
            isActive: productToAdd.status !== "Out of Stock",
            gstRate: Number(newProduct.gstRate || 0),
            gstMode: newProduct.gstMode || "no_gst",
          },
          "store_owner"
        );
        await syncOwnerBackendData();
        resetNewProduct();
        showNotificationMsg(
          `Product ${productToAdd.name} added successfully!`,
          "success"
        );
      } catch (error) {
        console.error("Could not persist new product to backend.", error);
        resetNewProduct();
        const errorMessage = String(error?.message || "");
        const backendUnavailable =
          errorMessage.includes("Failed to fetch") ||
          errorMessage.includes("ERR_CONNECTION_REFUSED") ||
          errorMessage.includes("Could not connect");
        showNotificationMsg(
          backendUnavailable
            ? "Saved locally. The backend is offline right now, so the live product create could not run."
            : "Saved locally, but the live backend product create did not complete.",
          "error"
        );
      }
    };

    persist();
  };

  const handleSaveEditedProduct = () => {
    if (!selectedProduct) return;

    // Make sure the status is updated based on stock level
    const updatedStatus =
      selectedProduct.stockLevel > 0
        ? selectedProduct.stockLevel <= 15
          ? "Low Stock"
          : "In Stock"
        : "Out of Stock";

    const nextInventory = inventory.map((product) =>
      product.id === selectedProduct.id
        ? {
            ...selectedProduct,
            status: updatedStatus,
            lastRestocked: new Date().toISOString().split("T")[0],
          }
        : product
    );
    syncInventoryState(nextInventory);

    const closeEdit = () => {
      setShowEditProductModal(false);
      showNotificationMsg(
        `Product ${selectedProduct.name} updated successfully!`,
        "success"
      );
    };

    const persist = async () => {
      if (!backendOnline || !selectedProduct.backendProductId) {
        showNotificationMsg(
          "Product updates need the backend and a live product record right now.",
          "error"
        );
        return;
      }

      try {
        const numericPrice = Number(
          String(selectedProduct.price || "").replace(/[^\d.]/g, "")
        );
        const unit =
          String(selectedProduct.price || "").includes("/")
            ? String(selectedProduct.price).split("/").pop()
            : "unit";

        await updateBackendStoreProduct(
          selectedProduct.backendProductId,
          {
            name: selectedProduct.name,
            description: selectedProduct.description,
            price: Number.isFinite(numericPrice) ? numericPrice : undefined,
            stockQty: Number(selectedProduct.stockLevel || 0),
            unit,
            imageUrl: selectedProduct.imageUrl || "",
            isActive: updatedStatus !== "Out of Stock",
            gstRate: Number(selectedProduct.gstRate || 0),
            gstMode: selectedProduct.gstMode || "no_gst",
          },
          "store_owner"
        );
        await syncOwnerBackendData();
        closeEdit();
      } catch (error) {
        console.error("Could not persist product update to backend.", error);
        setShowEditProductModal(false);
        showNotificationMsg(
          "Saved locally, but the live backend product update did not complete.",
          "error"
        );
      }
    };

    persist();
  };

  const handleDeleteProduct = useCallback(
    async (product) => {
      if (!backendOnline || !product.backendProductId) {
        showNotificationMsg("Could not reach the live inventory. The product was not deleted.", "error");
        return;
      }

      setDeletingProductId(product.id);
      try {
        await deleteBackendStoreProduct(product.backendProductId, USER_ROLES.STORE_OWNER);
        syncInventoryState(inventory.filter((item) => item.id !== product.id));
        if (selectedProduct?.id === product.id) {
          setSelectedProduct(null);
          setShowEditProductModal(false);
        }
        showNotificationMsg(`${product.name} deleted successfully.`, "success");
        syncOwnerBackendData().catch((refreshError) => {
          console.error("Product was deleted, but the inventory refresh failed.", refreshError);
        });
      } catch (error) {
        console.error("Could not persist product delete to backend.", error);
        showNotificationMsg(
          getFriendlyErrorMessage(error, "The product could not be deleted. Please try again."),
          "error",
        );
      } finally {
        setDeletingProductId(null);
      }
    },
    [
      backendOnline,
      inventory,
      selectedProduct,
      showNotificationMsg,
      syncOwnerBackendData,
      syncInventoryState,
    ]
  );

  const handleQuickStockToggle = useCallback(
    async (product) => {
      const nextInStock = product.status === "Out of Stock";
      const nextStockLevel = nextInStock ? Math.max(Number(product.stockLevel || 0), 25) : 0;
      const nextInventory = inventory.map((item) =>
        item.id === product.id
          ? {
              ...item,
              stockLevel: nextStockLevel,
              status: nextInStock ? "In Stock" : "Out of Stock",
              lastRestocked: nextInStock ? new Date().toISOString().split("T")[0] : item.lastRestocked,
            }
          : item
      );
      syncInventoryState(nextInventory);

      if (backendOnline && product.backendProductId) {
        try {
          await updateBackendStoreProduct(
            product.backendProductId,
            {
              stockQty: nextStockLevel,
              isActive: nextInStock,
              imageUrl: product.imageUrl || "",
            },
            "store_owner"
          );
          await syncOwnerBackendData();
        } catch (error) {
          console.error("Could not persist quick stock update to backend.", error);
          showNotificationMsg(
            "Stock changed locally, but the live backend update did not complete.",
            "error"
          );
          return;
        }
      }

      showNotificationMsg(
        `${product.name} marked ${nextInStock ? "in stock" : "out of stock"}.`,
        "success"
      );
    },
    [
      backendOnline,
      inventory,
      showNotificationMsg,
      syncInventoryState,
      syncOwnerBackendData,
    ]
  );

  // Generate paths for active orders
  const generateDeliveryPaths = () => {
    const paths = [];
    const storeLocation = [13.6347, 79.4212]; // Your store location

    orders
      .filter((order) => order.status === "Accepted" && order.location)
      .forEach((order) => {
        paths.push({
          id: order.id,
          path: [storeLocation, order.location],
          color:
            order.priority === "High"
              ? "#f43f5e" // rose-500
              : order.priority === "Medium"
                ? "#f97316" // orange-500
                : "#16a34a", // green-600
          weight:
            order.priority === "High" ? 4 : order.priority === "Medium" ? 3 : 2,
          dashArray: order.priority === "High" ? "" : "5,10",
        });
      });

    return paths;
  };

  // Handle settings change
  const handleSettingsChange = (e) => {
    const { name, value, type, checked } = e.target;
    const newValue = type === "checkbox" ? checked : value;

    setStoreSettings((prev) => ({
      ...prev,
      [name]: newValue,
    }));

    // Update store name in real-time if that's what changed
    if (name === "name") {
      setStoreName(newValue);
    }
  };

  const handleSaveStoreSettings = () => {
    const nextSettings = {
      ...storeSettings,
      backendStoreId,
    };

    setStoreSettings(nextSettings);

    const persist = async () => {
      if (!backendStoreId || !backendOnline) {
        showNotificationMsg(
          "Store settings need the backend and a live store connection right now.",
          "error"
        );
        return;
      }

      try {
        const isBigStore = nextSettings.vendorType === "BIG_STORE";
        const response = await updateBackendStore(
          backendStoreId,
          {
            businessName: nextSettings.name,
            phone: nextSettings.phone,
            email: nextSettings.email,
            addressLine1: nextSettings.address,
            gstRegistered: isBigStore ? Boolean(nextSettings.gstRegistered) : false,
            gstin: isBigStore && nextSettings.gstRegistered ? nextSettings.gstin || null : null,
            billingAddress: nextSettings.billingAddress || nextSettings.address,
          },
          "store_owner"
        );

        const updatedStore = response?.data;
        if (updatedStore?.business_name) {
          setStoreName(updatedStore.business_name);
          setStoreSettings((prev) => ({
            ...prev,
            ...nextSettings,
            name: updatedStore.business_name,
            phone: updatedStore.phone || nextSettings.phone,
            email: updatedStore.email || nextSettings.email,
            address: updatedStore.address_line_1 || nextSettings.address,
            gstRegistered: Boolean(updatedStore.gst_registered),
            gstin: updatedStore.gstin || "",
            vendorType: updatedStore.vendor_type || nextSettings.vendorType || "KIRANA",
            billingAddress: updatedStore.billing_address || nextSettings.billingAddress || nextSettings.address,
            backendStoreId: updatedStore.id,
          }));
        }

        showNotificationMsg("Store settings saved successfully!", "success");
      } catch (error) {
        console.error("Could not save store settings to backend.", error);
        showNotificationMsg(
          "Live store settings could not be saved right now.",
          "error"
        );
      }
    };

    persist();
  };

  const handleStoreAssetUpload = useCallback(async (assetType, file) => {
    if (!file) return;
    if (!STORE_ASSET_MIME_TYPES.has(file.type)) {
      showNotificationMsg("Use a JPEG, PNG, or WebP image.", "error");
      return;
    }
    if (file.size > STORE_ASSET_MAX_BYTES) {
      showNotificationMsg("Brand asset must be under 2MB.", "error");
      return;
    }
    if (!backendStoreId || !backendOnline) {
      showNotificationMsg("Connect to your backend store before uploading brand assets.", "error");
      return;
    }

    setStoreAssetUploadState((prev) => ({ ...prev, [assetType]: true }));
    try {
      const response =
        assetType === "banner"
          ? await uploadStoreBanner(backendStoreId, file, "store_owner")
          : await uploadStoreLogo(backendStoreId, file, "store_owner");
      const updatedStore = response?.data || {};
      setStoreSettings((prev) => ({
        ...prev,
        logoUrl: resolveAssetUrl(updatedStore.logo_url) || prev.logoUrl,
        bannerUrl: resolveAssetUrl(updatedStore.banner_url) || prev.bannerUrl,
      }));
      showNotificationMsg(
        assetType === "banner" ? "Store banner uploaded." : "Store logo uploaded.",
        "success",
      );
    } catch (error) {
      console.error("Could not upload store brand asset.", error);
      showNotificationMsg("Brand asset upload failed. Use JPEG, PNG, or WebP under 2MB.", "error");
    } finally {
      setStoreAssetUploadState((prev) => ({ ...prev, [assetType]: false }));
    }
  }, [backendOnline, backendStoreId, showNotificationMsg]);

  const handleSavePayoutSetup = useCallback(async () => {
    if (!backendStoreId || !backendOnline) {
      showNotificationMsg("Connect to your backend store before saving payout setup.", "error");
      return;
    }

    setIsSavingPayoutSetup(true);
    try {
      const response = await updateStorePayoutSetup(
        backendStoreId,
        {
          razorpayRouteAccountId: storeSettings.razorpayRouteAccountId || "",
          payoutAccountName: storeSettings.accountName || "",
          payoutUpiId: storeSettings.upiId || "",
          bankAccountNumber: storeSettings.bankAccountNumber || "",
          ifsc: storeSettings.ifsc || "",
        },
        "store_owner",
      );
      setPayoutSetup(response?.data || null);
      showNotificationMsg("Razorpay seller payout setup saved.", "success");
    } catch (error) {
      showNotificationMsg(error?.message || "Could not save payout setup.", "error");
    } finally {
      setIsSavingPayoutSetup(false);
    }
  }, [backendOnline, backendStoreId, showNotificationMsg, storeSettings]);

  const handleOwnerAssistantSend = useCallback(async (event) => {
    if (event) {
      event.preventDefault();
    }

    const message = ownerChatInput.trim();
    if (!message || ownerChatLoading) {
      return;
    }

    const userMessageId = `owner-chat-${ownerChatMessageIdRef.current++}`;
    const botMessageId = `owner-chat-${ownerChatMessageIdRef.current++}`;

    setOwnerChatMessages((prev) => [
      ...prev,
      {
        id: userMessageId,
        type: "user",
        text: message,
        timestamp: new Date(),
      },
    ].slice(-30));
    setOwnerChatInput("");
    setOwnerChatLoading(true);

    const pendingOrderCount = orders.filter(
      (o) => o.status === "pending" || o.status === "Pending"
    ).length;
    const lowStockCount = inventory.filter(
      (p) => p.stockLevel === 0 || p.status === "Out of Stock" || p.status === "Low Stock"
    ).length;

    try {
      const response = await sendAssistantChat(
        {
          message,
          role: "store_owner",
          context: {
            activeTab,
            storeName,
            userName: ownerDisplayName,
            walletBalance: ownerWalletBalance,
            pendingOrderCount,
            totalOrderCount: orders.length,
            earnings,
            inventoryCount: inventory.length,
            lowStockCount,
            availableProductCount: availableProducts,
          },
        },
        "store_owner"
      );

      setOwnerChatMessages((prev) => [
        ...prev,
        {
          id: botMessageId,
          type: "bot",
          text:
            response?.data?.text ||
            "I can help with orders, payouts, inventory, and store operations.",
          timestamp: new Date(),
        },
      ].slice(-30));
    } catch (error) {
      console.error("Store-owner assistant failed", error);
      setOwnerChatMessages((prev) => [
        ...prev,
        {
          id: `owner-chat-error-${botMessageId}`,
          type: "bot",
          text:
            "The assistant is unavailable right now. Please try again in a moment.",
          timestamp: new Date(),
        },
      ].slice(-30));
    } finally {
      setOwnerChatLoading(false);
    }
  }, [activeTab, availableProducts, earnings, inventory, orders, ownerChatInput, ownerChatLoading, ownerDisplayName, ownerWalletBalance, storeName]);

  // Handle password form changes
  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear any previous errors when user types
    if (passwordError) {
      setPasswordError("");
    }
  };

  // Handle password update
  const handlePasswordSubmit = () => {
    // Simple validation
    if (
      !passwordForm.currentPassword ||
      !passwordForm.newPassword ||
      !passwordForm.confirmPassword
    ) {
      setPasswordError("All password fields are required");
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters");
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("New passwords do not match");
      return;
    }

    // Simulate password change success
    showNotificationMsg("Password updated successfully!", "success");
    setShowPasswordModal(false);
  };

  // Theme colors stay light-only while the retired dark classes remain inert.
  const theme = {
    primary: "bg-[#4f46e5] hover:bg-[#3525cd]",
    secondary: "bg-[#e2dfff] hover:bg-[#c3c0ff]",
    accent: "bg-[#f3f0ff] hover:bg-[#e8e3ff]",
    warning: "bg-[#fff1df] hover:bg-[#ffe7ca]",
    background: "bg-[#faf8ff]",
    text: "text-[#131b2e]",
    muted: "text-[#464555]",
    card: "bg-white",
    border: "border-[#131b2e]/8",
    input: "bg-white border-[#131b2e]/10",
    primaryText: "text-[#4f46e5]",
    secondaryText: "text-[#4f46e5]",
    accentText: "text-[#4b4484]",
    warningText: "text-[#9a6400]",
  };

  const handleStoreVisibilityToggle = useCallback(
    async (nextVisibility) => {
      if (!backendOnline || !backendStoreId || isStoreVisibilitySaving) {
        showToast("Store status needs the live backend connection first.", "error");
        return false;
      }

      const prev = storeSettings.isOpen;
      setIsStoreVisibilitySaving(true);
      setStoreSettings((s) => ({ ...s, isOpen: nextVisibility }));

      try {
        await updateBackendStore(
          backendStoreId,
          { visibilityActive: nextVisibility },
          "store_owner"
        );
        showToast(
          nextVisibility
            ? "Store is open and visible to customers."
            : "Store is closed and hidden from customers.",
          "success"
        );
        await syncOwnerBackendData();
        return true;
      } catch (e) {
        console.error("Could not update store visibility.", e);
        setStoreSettings((s) => ({ ...s, isOpen: prev }));
        showToast("Could not update store visibility.", "error");
        return false;
      } finally {
        setIsStoreVisibilitySaving(false);
      }
    },
    [
      backendOnline,
      backendStoreId,
      isStoreVisibilitySaving,
      showToast,
      storeSettings.isOpen,
      syncOwnerBackendData,
    ]
  );

  const handleOwnerChecklistAction = useCallback(
    async (item) => {
      if (!item) return;
      if (item.openStore) {
        await handleStoreVisibilityToggle(true);
      }
      if (item.tab) {
        setActiveTab(item.tab);
      }
      if (item.openProductComposer) {
        setShowAddProductModal(true);
      }
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          const targets = {
            branding: storeBrandingSectionRef.current,
            payout: payoutSectionRef.current,
            storeInfo: storeInfoSectionRef.current,
            visibility: visibilitySectionRef.current,
          };
          const target = targets[item.target];
          if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "center" });
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }, 80);
      }
    },
    [handleStoreVisibilityToggle]
  );

  // Notification badge colors
  const getNotificationBadgeColor = (priority) => {
    switch (priority) {
      case "high":
        return "bg-rose-100 text-rose-800";
      case "medium":
        return "bg-[#e2dfff] text-[#4f46e5]";
      default:
        return "bg-[#f3f0ff] text-[#4b4484]";
    }
  };

  // Priority badge colors
  const getPriorityBadgeColor = (priority) => {
    switch (priority) {
      case "High":
        return "bg-rose-100 text-rose-800";
      case "Medium":
        return "bg-[#e2dfff] text-[#4f46e5]";
      default:
        return "bg-[#f3f0ff] text-[#4b4484]";
    }
  };

  // Status badge colors
  const getStatusBadgeColor = (status) => {
    switch (status) {
      case "Pending":
        return "bg-[#e2dfff] text-[#4f46e5]";
      case "Accepted":
        return "bg-[#f3f0ff] text-[#4b4484]";
      case "Preparing":
        return "bg-amber-100 text-amber-800";
      case "Ready for Pickup":
        return "bg-sky-100 text-sky-800";
      case "Store Handoff":
        return "bg-[#e2e7ff] text-[#4f46e5]";
      case "Completed":
        return "bg-[#4f46e5] text-white";
      default:
        return "bg-[#f3f0ff] text-[#4b4484]";
    }
  };

  // Stock status colors
  const getStockStatusColor = (status) => {
    switch (status) {
      case "In Stock":
        return "bg-[#2ecc71] text-white";
      case "Low Stock":
        return "bg-[#fff1df] text-[#9a6400]";
      case "Out of Stock":
        return "bg-rose-100 text-rose-800";
      default:
        return "bg-[#f3f0ff] text-[#4b4484]";
    }
  };

  // Maintenance status colors
  const getMaintenanceStatusColor = (status) => {
    switch (status) {
      case "Good":
        return "bg-[#ece8ff] text-[#3525cd]";
      case "Needs Attention":
        return "bg-[#fff4e6] text-[#b66b07]";
      case "Critical":
        return "bg-rose-100 text-rose-800";
      default:
        return "bg-[#faf8ff] text-[#464555]";
    }
  };

  // Sidebar content based on active tab
  const renderSidebarContent = () => {
    return (
      <>
        <div className="p-2 sm:p-4 space-y-1">
          <Button
            variant={activeTab === "dashboard" ? "default" : "ghost"}
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto"
            onClick={() => {
              setActiveTab("dashboard");
              if (isMobile) setIsSidebarOpen(false);
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
              />
            </svg>
            {t("dashboard")}
          </Button>

          <Button
            variant={activeTab === "orders" ? "default" : "ghost"}
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto relative"
            onClick={() => {
              setActiveTab("orders");
              if (isMobile) setIsSidebarOpen(false);
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2 M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
              />
            </svg>
            {t("orders")}
            {orders.filter((o) => o.status === "Pending" || o.status === "pending").length > 0 && (
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] text-white">
                {orders.filter((o) => o.status === "Pending" || o.status === "pending").length}
              </span>
            )}
          </Button>

          <Button
            variant={activeTab === "inventory" ? "default" : "ghost"}
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto"
            onClick={() => {
              setActiveTab("inventory");
              if (isMobile) setIsSidebarOpen(false);
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
            {t("inventory")}
          </Button>

          <Button
            variant={activeTab === "settings" ? "default" : "ghost"}
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto"
            onClick={() => {
              setActiveTab("settings");
              if (isMobile) setIsSidebarOpen(false);
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            {t("settings")}
          </Button>

          <Separator className="my-3 sm:my-4" />

          <Button
            variant="destructive"
            className="w-full justify-start rounded-2xl text-sm sm:text-base py-2 sm:py-3 h-auto bg-[#fef1ef] text-[#b24738] hover:bg-[#fee4df]"
            onClick={async () => {
              try {
                await signOut();
                navigate(ROUTES.HOME);
              } catch (err) {
                console.error(err);
              }
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
            {t("logout")}
          </Button>
        </div>
      </>
    );
  };

  // Dashboard content
  const renderDashboardContent = () => {
    return (
      <div className="space-y-6">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
          <Card className="h-full overflow-hidden border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] shadow-[0_18px_42px_rgba(30,22,51,0.07)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_56px_rgba(30,22,51,0.1)]">
            <div className="p-4 sm:p-5 flex flex-col h-full">
              <div className="mb-1 sm:mb-2">
                <div className="flex items-center gap-2">
                  <div className="rounded-xl bg-[#e2e7ff] p-2">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-[#4f46e5]">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <CardDescription className="text-xs sm:text-sm font-medium text-[#464555]">
                    {tx("Today's Orders")}
                  </CardDescription>
                </div>
              </div>
              <CardTitle className="mb-auto text-2xl font-bold text-[#131b2e] sm:text-3xl md:text-4xl">
                {isLoading ? (
                  <Skeleton className="h-8 sm:h-10 w-16 sm:w-20 bg-gray-200" />
                ) : (
                  ownerTodayStats.orders
                )}
              </CardTitle>
              <div className="text-xs sm:text-sm mt-2 sm:mt-3 flex justify-between items-center">
                <span className="font-medium text-[#464555]">
                  {tx("Pending today")}
                </span>
                <Badge
                  variant="outline"
                  className="whitespace-nowrap border-[#c7c4d8] bg-[#e2e7ff] px-1.5 py-0.5 text-xs text-[#3525cd]"
                >
                  {isLoading ? (
                    <Skeleton className="h-3 sm:h-4 w-6 sm:w-8 bg-gray-200" />
                  ) : (
                    ownerTodayStats.pending
                  )}
                </Badge>
              </div>
            </div>
          </Card>

          <Card className="h-full overflow-hidden border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] shadow-[0_18px_42px_rgba(30,22,51,0.07)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_56px_rgba(30,22,51,0.1)]">
            <div className="p-4 sm:p-5 flex flex-col h-full">
              <div className="mb-1 sm:mb-2">
                <div className="flex items-center gap-2">
                  <div className="rounded-xl bg-[#eef6f1] p-2">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-[#2ecc71]">
                      <path d="M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />
                      <path fillRule="evenodd" d="M.664 10.59a1.651 1.651 0 010-1.186A10.004 10.004 0 0110 3c4.257 0 7.893 2.66 9.336 6.41.147.381.146.804 0 1.186A10.004 10.004 0 0110 17c-4.257 0-7.893-2.66-9.336-6.41zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <CardDescription className="text-xs sm:text-sm font-medium text-[#464555]">
                    {tx("Today's Revenue")}
                  </CardDescription>
                </div>
              </div>
              <CardTitle className="mb-auto text-2xl font-bold text-[#131b2e] sm:text-3xl md:text-4xl">
                {isLoading ? (
                  <Skeleton className="h-8 sm:h-10 w-16 sm:w-20 bg-gray-200" />
                ) : (
                  `₹${ownerTodayStats.revenue.toLocaleString("en-IN")}`
                )}
              </CardTitle>
              <div className="text-xs sm:text-sm mt-2 sm:mt-3 flex justify-between items-center">
                <span className="font-medium text-[#464555]">{tx("Active orders")}</span>
                <Badge
                  className={`py-0.5 px-1.5 text-xs whitespace-nowrap ${
                    isLoading
                      ? "bg-gray-200"
                      : activeOrders > 0
                        ? "border-[#fff0d3] bg-[#fff7e8] text-[#b66b07]"
                        : "border-[#c4d7d0] bg-[#e9f2ee] text-[#406055]"
                  }`}
                >
                  {isLoading ? (
                    <Skeleton className="h-3 sm:h-4 w-8 sm:w-10 bg-gray-200" />
                  ) : activeOrders}
                </Badge>
              </div>
            </div>
          </Card>

          <Card className="h-full overflow-hidden border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] shadow-[0_18px_42px_rgba(30,22,51,0.07)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_56px_rgba(30,22,51,0.1)]">
            <div className="p-4 sm:p-5 flex flex-col h-full">
              <div className="mb-1 sm:mb-2">
                <div className="flex items-center gap-2">
                  <div className="rounded-xl bg-[#fff4e6] p-2">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-[#f39c12]">
                      <path d="M10 2a1 1 0 00-1 1v1.07A7.002 7.002 0 003 11a7 7 0 1014 0 7.002 7.002 0 00-6-6.93V3a1 1 0 00-1-1z" />
                    </svg>
                  </div>
                  <CardDescription className="text-xs sm:text-sm font-medium text-[#464555]">
                    Wallet Balance
                  </CardDescription>
                </div>
              </div>
              <CardTitle className="mb-auto text-2xl font-bold text-[#131b2e] sm:text-3xl md:text-4xl">
                {isLoading ? (
                  <Skeleton className="h-8 sm:h-10 w-24 bg-gray-200" />
                ) : (
                  `₹${ownerWalletBalance.toLocaleString("en-IN")}`
                )}
              </CardTitle>
              <div className="mt-2 space-y-1.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-[#5f625f]">
                    Awaiting acceptance
                  </span>
                  <Badge
                    variant="outline"
                    className="border-[#fff0d3] bg-[#fff7e8] px-1.5 py-0.5 text-xs text-[#b66b07]"
                  >
                    {linkedCapturedWalletOrders.length} order
                    {linkedCapturedWalletOrders.length === 1 ? "" : "s"}
                  </Badge>
                </div>
                <p className="text-[#464555]">
                  {latestLinkedWalletOrder
                    ? `${latestLinkedWalletOrder.customer} paid ${latestLinkedWalletOrder.totalAmount || `₹${Number(latestLinkedWalletOrder.price || 0).toLocaleString("en-IN")}`} from the BlipOut wallet.`
                    : "New wallet payments from your live store appear here instantly."}
                </p>
              </div>
            </div>
          </Card>

          <Card className="h-full overflow-hidden border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] shadow-[0_18px_42px_rgba(30,22,51,0.07)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_56px_rgba(30,22,51,0.1)]">
            <div className="p-4 sm:p-5 flex flex-col h-full">
              <div className="mb-1 sm:mb-2">
                <div className="flex items-center gap-2">
                  <div className="rounded-xl bg-[#e2e7ff] p-2">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-[#4f46e5]">
                      <path fillRule="evenodd" d="M1 11.27c0-.246.033-.492.099-.73l1.523-5.521A2.75 2.75 0 015.273 3h9.454a2.75 2.75 0 012.651 2.019l1.523 5.52c.066.239.099.485.099.732V15a2 2 0 01-2 2H3a2 2 0 01-2-2v-3.73zm3.068-5.852A1.25 1.25 0 015.273 4.5h9.454a1.25 1.25 0 011.205.918l1.523 5.52c.006.02.01.041.015.062H3.53a1.053 1.053 0 00.015-.062l1.523-5.52z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <CardDescription className="text-xs sm:text-sm font-medium text-[#464555]">
                    {tx("Available Products")}
                  </CardDescription>
                </div>
              </div>
              <CardTitle className="mb-2 text-2xl font-bold text-[#131b2e] sm:text-3xl md:text-4xl">
                {isLoading ? (
                  <Skeleton className="h-8 sm:h-10 w-16 sm:w-20 bg-gray-200" />
                ) : (
                  availableProducts
                )}
              </CardTitle>
              <div className="flex flex-col gap-1 mt-auto">
                {isLoading ? (
                  <Skeleton className="h-2 w-full bg-gray-200 rounded-full" />
                ) : (
                  <div className="h-2 overflow-hidden rounded-full bg-[#ece8ff]">
                    <div
                      className={`h-full rounded-full ${
                        availableProducts > 8
                          ? "bg-[#2ecc71]"
                          : availableProducts > 4
                            ? "bg-[#4f46e5]"
                            : "bg-rose-500"
                      }`}
                      style={{ width: `${Math.round(((inventory.length ? availableProducts / inventory.length : 0)) * 100)}%` }}
                    />
                  </div>
                )}
                <div className="text-xs sm:text-sm flex justify-between items-center">
                  <span className="font-medium text-[#464555]">
                    Stock Status
                  </span>
                  <span className="font-semibold">
                    {isLoading ? (
                      <Skeleton className="h-3 sm:h-4 w-8 sm:w-10 bg-gray-200 inline-block" />
                    ) : (
                      `${Math.round(((inventory.length ? availableProducts / inventory.length : 0)) * 100)}%`
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-[#777587]">
                  Settled wallet receipts: ₹{linkedWalletEarnings.settled.toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          </Card>
        </div>

        <Card className="border border-[#4f46e5]/10 bg-white p-5 shadow-[0_18px_42px_rgba(30,22,51,0.06)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
                Launch checklist
              </p>
              <h3 className="mt-2 text-xl font-semibold text-[#131b2e]">
                Your store is {ownerOnboardingChecklist.percent}% ready
              </h3>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#ece8ff] lg:w-64">
              <div
                className="h-full rounded-full bg-[#4f46e5]"
                style={{ width: `${ownerOnboardingChecklist.percent}%` }}
              />
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ownerOnboardingChecklist.items.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleOwnerChecklistAction(item)}
                className="flex min-h-[116px] items-start gap-3 rounded-2xl border border-[#4f46e5]/10 bg-[#faf9ff] px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-[#4f46e5]/25 hover:shadow-[0_14px_30px_rgba(30,22,51,0.08)] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/30"
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    item.done ? "bg-[#e9f8ef] text-[#1f8f4f]" : "bg-[#fff7e8] text-[#b66b07]"
                  }`}
                >
                  {item.done ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[#131b2e]">
                    {item.label}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-[#464555]">
                    {item.detail}
                  </span>
                  <span className="mt-2 inline-flex text-xs font-bold text-[#4f46e5]">
                    {item.cta}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </Card>

        <Card className="border border-[#4f46e5]/10 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
            Customer ratings
          </p>
          <div className="mt-3 flex items-center gap-3">
            <p className="text-4xl font-bold text-[#131b2e]">
              {storeSettings.rating || "4.5"}
            </p>
            <div>
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    size={14}
                    fill={s <= Math.round(storeSettings.rating || 4.5) ? "#f39c12" : "none"}
                    className="text-[#f39c12]"
                  />
                ))}
              </div>
              <p className="mt-0.5 text-xs text-[#464555]">
                {tx("Based on")} {completedOrders} {tx("orders")}
              </p>
            </div>
          </div>
        </Card>

        <Card className="border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#f8f7ff_100%)] p-5 shadow-[0_18px_42px_rgba(30,22,51,0.07)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
                Work faster
              </p>
              <h3 className="mt-2 text-xl font-semibold text-[#131b2e]">
                Jump into the next store task
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <button
                onClick={() => {
                  setActiveTab("orders");
                  setOrdersTab("pending");
                }}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fff7e8] text-[#b66b07]">
                  <AlertTriangle size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">{tx("Review pending orders")}</p>
                <p className="mt-1 text-sm text-[#464555]">
                  {orders.filter((order) => order.status === "Pending" || order.status === "pending").length} waiting for action
                </p>
              </button>

              <button
                onClick={() => setActiveTab("inventory")}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef9f1] text-[#1f8f4f]">
                  <CheckCircle size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">{tx("Update inventory")}</p>
                <p className="mt-1 text-sm text-[#464555]">
                  Keep products, stock, and pricing accurate
                </p>
              </button>

              <button
                onClick={() => setActiveTab("settings")}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#e2e7ff] text-[#4f46e5]">
                  <Sparkles size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">{tx("Publish store status")}</p>
                <p className="mt-1 text-sm text-[#464555]">
                  Update neighbourhood messaging and store visibility
                </p>
              </button>

              <button
                onClick={() => setOwnerChatOpen(true)}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef3ff] text-[#06b6d4]">
                  <MessageSquare size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">{tx("Ask assistant")}</p>
                <p className="mt-1 text-sm text-[#464555]">
                  Get help with pricing, stock, or order handling
                </p>
              </button>
            </div>
          </div>
        </Card>

        {/* Main Dashboard Grid */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6">
          {/* Orders Management */}
          <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)]">
            <Card className="min-h-[360px] overflow-hidden border border-gray-100 shadow-sm transition-all duration-200 hover:border-gray-200 hover:shadow">
              <CardHeader className="pb-2 px-4 sm:px-6 pt-4 sm:pt-5">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                  <CardTitle className="text-xl sm:text-2xl font-bold">{tx("Orders")}</CardTitle>
                  <Tabs
                    defaultValue="pending"
                    value={ordersTab}
                    onValueChange={setOrdersTab}
                    className="w-full sm:w-auto"
                  >
                    <TabsList className="grid h-auto w-full grid-cols-3 rounded-2xl bg-[#f3f0ff] p-1">
                      <TabsTrigger
                        value="pending"
                        className="rounded-xl text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-[#131b2e] sm:text-sm"
                      >
                        Pending
                      </TabsTrigger>
                      <TabsTrigger
                        value="active"
                        className="rounded-xl text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-[#131b2e] sm:text-sm"
                      >
                        Active
                      </TabsTrigger>
                      <TabsTrigger
                        value="completed"
                        className="rounded-xl text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-[#131b2e] sm:text-sm"
                      >
                        History
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
                {latestLinkedWalletOrder && (
                  <div className="mt-4 rounded-2xl border border-[#ead9c5] bg-[#fff8f0] px-4 py-3 text-sm text-[#5b5147] shadow-[0_12px_28px_rgba(165,99,63,0.08)]">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="font-semibold text-[#171b1a]">
                          Wallet payment received from {latestLinkedWalletOrder.customer}
                        </div>
                        <div>
                          {latestLinkedWalletOrder.totalAmount || `₹${Number(latestLinkedWalletOrder.price || 0).toLocaleString("en-IN")}`} captured for{" "}
                          {latestLinkedWalletOrder.item || "the latest order"}.
                        </div>
                      </div>
                      <Badge className="border-[#d8c6b5] bg-[#f5e6d7] text-[#8d5d3f]">
                        Pending review
                      </Badge>
                    </div>
                  </div>
                )}
              </CardHeader>
              <CardContent className="px-0">
                <Tabs value={ordersTab} className="w-full">
                  <TabsContent value="pending" className="mt-0">
                    <div className="flex justify-between items-center px-4 sm:px-6 py-3 sm:py-4 flex-wrap gap-2">
                      <h3 className="text-base sm:text-lg md:text-xl font-semibold text-[#2b3939]">
                        Pending Orders
                      </h3>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs sm:text-sm px-2 sm:px-3 py-1 h-8 sm:h-9"
                        onClick={() => setShowFilters(!showFilters)}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4 sm:h-5 sm:w-5 mr-1 sm:mr-2"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                          />
                        </svg>
                        {showFilters ? "Hide Filters" : "Filters"}
                      </Button>
                    </div>

                    {/* Filters Section */}
                    {showFilters && (
                      <div className={`p-4 sm:p-6 border-t ${theme.border}`}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                          <div className="space-y-2">
                            <Label htmlFor="priority">{tx("Priority")}</Label>
                            <Select
                              value={filters.priority || "all"}
                              onValueChange={(value) =>
                                setFilters((prev) => ({
                                  ...prev,
                                  priority: value === "all" ? "" : value,
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Any Priority" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">{tx("Any Priority")}</SelectItem>
                                <SelectItem value="High">{tx("High")}</SelectItem>
                                <SelectItem value="Medium">{tx("Medium")}</SelectItem>
                                <SelectItem value="Low">{tx("Low")}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="type">{tx("Order Type")}</Label>
                            <Select
                              value={filters.type || "all"}
                              onValueChange={(value) =>
                                setFilters((prev) => ({
                                  ...prev,
                                  type: value === "all" ? "" : value,
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Any Type" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">{tx("Any Type")}</SelectItem>
                                <SelectItem value="Food">{tx("Food")}</SelectItem>
                                <SelectItem value="Medicine">
                                  Medicine
                                </SelectItem>
                                <SelectItem value="Electronics">
                                  Electronics
                                </SelectItem>
                                <SelectItem value="Documents">
                                  Documents
                                </SelectItem>
                                <SelectItem value="Groceries">
                                  Groceries
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="minPrice">{tx("Min Price (₹)")}</Label>
                            <Input
                              id="minPrice"
                              type="number"
                              value={filters.minPrice}
                              onChange={handleFilterChange}
                              name="minPrice"
                              placeholder="Min"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="maxPrice">{tx("Max Price (₹)")}</Label>
                            <Input
                              id="maxPrice"
                              type="number"
                              value={filters.maxPrice}
                              onChange={handleFilterChange}
                              name="maxPrice"
                              placeholder="Max"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="maxDistance">
                              Max Distance (km)
                            </Label>
                            <Input
                              id="maxDistance"
                              type="number"
                              value={filters.maxDistance}
                              onChange={handleFilterChange}
                              name="maxDistance"
                              placeholder="Max Distance"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="sortBy">{tx("Sort By")}</Label>
                            <Select
                              value={filters.sortBy}
                              onValueChange={(value) =>
                                setFilters((prev) => ({
                                  ...prev,
                                  sortBy: value,
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Sort By" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="createdAt">
                                  Newest First
                                </SelectItem>
                                <SelectItem value="price-asc">
                                  Price (Low to High)
                                </SelectItem>
                                <SelectItem value="price-desc">
                                  Price (High to Low)
                                </SelectItem>
                                <SelectItem value="distance-asc">
                                  Distance (Near to Far)
                                </SelectItem>
                                <SelectItem value="distance-desc">
                                  Distance (Far to Near)
                                </SelectItem>
                                <SelectItem value="priority">
                                  Priority (High to Low)
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleResetFilters}
                          >
                            {tx("Reset Filters")}
                          </Button>
                        </div>
                      </div>
                    )}

                    <ScrollArea className="max-h-[68vh]">
                      {isLoading ? (
                        <div className="px-6 py-2 space-y-2">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <OrderRowSkeleton key={n} />
                          ))}
                        </div>
                      ) : filteredOrders.length > 0 ? (
                        <div className="px-3 sm:px-6 py-2 space-y-3 sm:space-y-4">
                          {filteredOrders.map((order) => (
                            <Card key={order.id} className="overflow-hidden border border-gray-200 hover:border-gray-300 transition-all duration-200 shadow-sm hover:shadow">
                              <div className="flex flex-col">
                                <div className="p-3 sm:p-5">
                                  <div className="flex items-start justify-between gap-2 mb-3">
                                    <h4 className="font-bold text-base sm:text-lg">
                                        {order.orderNumber || `Order #${order.id}`}
                                    </h4>
                                    <Badge
                                      variant="secondary"
                                      className={`${getPriorityBadgeColor(
                                        order.priority
                                      )} text-xs sm:text-sm py-1 px-2 whitespace-nowrap`}
                                    >
                                      {order.priority}
                                    </Badge>
                                  </div>
                                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:text-base mb-3">
                                    <div className="flex flex-col">
                                      <span className="text-gray-500 text-xs">{tx("Customer")}</span>
                                      <span className="font-medium truncate">{order.customer}</span>
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="text-gray-500 text-xs">{tx("Type")}</span>
                                      <span className="font-medium truncate">{order.type} ({order.quantity})</span>
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="text-gray-500 text-xs">{tx("Distance")}</span>
                                      <span className="font-medium">{order.distance}</span>
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="text-gray-500 text-xs">{tx("ETA")}</span>
                                      <span className="font-medium">{order.eta}</span>
                                    </div>
                                  </div>
                                  <div className="mb-4">
                                    <div className="text-gray-500 text-xs">{tx("Amount")}</div>
                                    <div className="font-semibold text-blue-600 text-lg">
                                      ₹{Math.round(Number(order.price || 0)).toLocaleString("en-IN")}
                                    </div>
                                    <div className="text-xs text-[#6c5b52]">
                                      {order.paymentMethod || "Pending payment"}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center border-t border-gray-200">
                                  <Button
                                    size="sm"
                                    className="flex-1 m-0 rounded-none py-3 h-auto text-sm font-semibold bg-[#4f46e5] hover:bg-[#3525cd] text-white"
                                    onClick={() => handleAccept(order.id)}
                                  >
                                    Accept
                                  </Button>
                                  <div className="w-px h-10 bg-gray-200"></div>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="flex-1 m-0 rounded-none py-3 h-auto text-sm font-medium text-gray-600 hover:bg-gray-100"
                                    onClick={() => handleReject(order.id)}
                                  >
                                    Reject
                                  </Button>
                                  <div className="w-px h-10 bg-gray-200"></div>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="flex-1 m-0 rounded-none py-3 h-auto text-sm font-medium text-gray-600 hover:bg-gray-100"
                                    onClick={() => handleViewOrderDetails(order)}
                                  >
                                    Details
                                  </Button>
                                </div>
                              </div>
                            </Card>
                          ))}
                        </div>
                      ) : (
                        <div className="py-8 text-center">
                          <p className={`${theme.muted} text-base`}>
                            No pending orders match your filters
                          </p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="active" className="mt-0">
                    <ScrollArea className="max-h-[68vh]">
                      {isLoading ? (
                        <div className="px-6 py-2 space-y-2">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <OrderRowSkeleton key={n} />
                          ))}
                        </div>
                      ) : orders.filter((order) => ACTIVE_OWNER_STATUSES.includes(order.status))
                          .length > 0 ? (
                        <div className="px-3 sm:px-6 py-2 space-y-3 sm:space-y-4">
                          {orders
                            .filter((order) => ACTIVE_OWNER_STATUSES.includes(order.status))
                            .map((order) => (
                              <Card key={order.id} className="overflow-hidden border border-gray-200 hover:border-gray-300 transition-all duration-200 shadow-sm hover:shadow">
                                <div className="flex flex-col">
                                  <div className="p-3 sm:p-5">
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                      <div className="flex items-center gap-2">
                                        <div className="bg-blue-100 text-blue-700 rounded-full w-6 h-6 flex items-center justify-center">
                                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm.75-13a.75.75 0 00-1.5 0v5c0 .414.336.75.75.75h4a.75.75 0 000-1.5h-3.25V5z" clipRule="evenodd" />
                                          </svg>
                                        </div>
                                        <h4 className="font-bold text-base sm:text-lg">
                                          {order.orderNumber || `Active #${order.id}`}
                                        </h4>
                                      </div>
                                      <Badge
                                        variant="secondary"
                                        className={`${getPriorityBadgeColor(
                                          order.priority
                                        )} text-xs sm:text-sm py-1 px-2 whitespace-nowrap`}
                                      >
                                        {order.priority}
                                      </Badge>
                                    </div>

                                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:text-base mb-3">
                                      <div className="flex flex-col">
                                        <span className="text-gray-500 text-xs">{tx("Customer")}</span>
                                        <span className="font-medium truncate">{order.customer}</span>
                                      </div>
                                      <div className="flex flex-col">
                                        <span className="text-gray-500 text-xs">{tx("Type")}</span>
                                        <span className="font-medium truncate">{order.type} ({order.quantity})</span>
                                      </div>
                                      <div className="flex flex-col">
                                        <span className="text-gray-500 text-xs">{tx("Distance")}</span>
                                        <span className="font-medium">{order.distance}</span>
                                      </div>
                                      <div className="flex flex-col">
                                        <span className="text-gray-500 text-xs">{tx("ETA")}</span>
                                        <span className="font-medium">{order.eta}</span>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between mb-3">
                                      <div>
                                        <div className="text-gray-500 text-xs">{tx("Amount received")}</div>
                                        <div className="font-semibold text-green-600 text-lg">
                                          ₹{Math.round(Number(order.price || 0)).toLocaleString("en-IN")}
                                        </div>
                                        <div className="text-xs text-[#6c5b52]">
                                          {order.payoutStatus || order.paymentMethod || "Settlement pending"}
                                        </div>
                                      </div>
                                      <div className="bg-blue-50 rounded-lg px-3 py-2 flex flex-col items-center">
                                        <span className="text-xs text-gray-500">{tx("Live stage")}</span>
                                        <span className="font-semibold text-blue-600">{order.status}</span>
                                      </div>
                                    </div>

                                    {/* Progress bar */}
                                    <div className="mt-2 px-1">
                                      <div className="flex justify-between text-xs font-medium mb-1">
                                        <span>{tx("Accepted")}</span>
                                        <span>{tx("Ready")}</span>
                                        <span>{tx("Delivered")}</span>
                                      </div>
                                      <Progress
                                        value={
                                          order.status === "Accepted"
                                            ? 25
                                            : order.status === "Preparing"
                                              ? 50
                                              : order.status === "Ready for Pickup"
                                                ? 75
                                                : 92
                                        }
                                        className="h-2 rounded-full"
                                        indicatorclassname="bg-gradient-to-r from-blue-500 to-green-500 rounded-full"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex items-center border-t border-gray-200">
                                    {order.status === "Accepted" ? (
                                      <Button
                                        size="sm"
                                        className="flex-1 m-0 rounded-none py-3 h-auto text-sm font-medium bg-amber-100 hover:bg-amber-200 text-amber-900"
                                        onClick={() => handleAdvanceOrderStage(order.id, "Preparing")}
                                      >
                                        Mark Preparing
                                      </Button>
                                    ) : order.status === "Preparing" ? (
                                      <Button
                                        size="sm"
                                        className="flex-1 m-0 rounded-none py-3 h-auto text-sm font-medium bg-sky-100 hover:bg-sky-200 text-sky-900"
                                        onClick={() => handleAdvanceOrderStage(order.id, "Ready for Pickup")}
                                      >
                                        Ready for Pickup
                                      </Button>
                                    ) : (
                                      <div className="flex-1 px-3 py-3 text-center text-xs font-medium text-slate-600">
                                        Ready for pickup or store-arranged fulfilment
                                      </div>
                                    )}
                                    <div className="w-px h-10 bg-gray-200"></div>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="flex-1 m-0 rounded-none py-3 h-auto text-sm font-medium text-gray-600 hover:bg-gray-100"
                                      onClick={() => handleViewOrderDetails(order)}
                                    >
                                      Details
                                    </Button>
                                  </div>
                                </div>
                              </Card>
                            ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center py-14 text-center">
                          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f0eefa]">
                            <Inbox className="h-8 w-8 text-[#4f46e5]" />
                          </div>
                          <h3 className="mt-4 text-base font-semibold text-[#131b2e]">
                            {linkedCapturedWalletOrders.length > 0
                              ? "No active orders yet"
                              : "No active orders right now"}
                          </h3>
                          <p className="mt-1.5 max-w-xs text-sm text-[#464555]">
                            {linkedCapturedWalletOrders.length > 0
                              ? "Your latest wallet order is waiting in Pending."
                              : "New orders will appear here as customers place them."}
                          </p>
                          {linkedCapturedWalletOrders.length > 0 && (
                            <Button
                              variant="outline"
                              className="mt-5 border-[#d8c6b5] bg-[#fff8f0] text-[#8d5d3f] hover:bg-[#f7ebde]"
                              onClick={() => setOrdersTab("pending")}
                            >
                              View pending wallet order
                            </Button>
                          )}
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="completed" className="mt-0">
                    <ScrollArea className="h-[400px]">
                      {isLoading ? (
                        <div className="px-6 py-2 space-y-2">
                          {[1, 2, 3].map((n) => (
                            <Card key={n} className="p-4">
                              <div className="space-y-2">
                                <Skeleton className="h-5 w-1/2 bg-gray-200" />
                                <Skeleton className="h-4 w-1/3 bg-gray-200" />
                                <Skeleton className="h-4 w-1/4 bg-gray-200" />
                                <Skeleton className="h-4 w-2/3 bg-gray-200" />
                                <Skeleton className="h-4 w-1/2 bg-gray-200" />
                              </div>
                            </Card>
                          ))}
                        </div>
                      ) : completedOrdersList.length > 0 ? (
                        <div className="px-3 sm:px-6 py-2 space-y-3 sm:space-y-4">
                          {completedOrdersList.map((order) => (
                            <Card key={order.id} className="overflow-hidden border border-gray-200 hover:border-gray-300 transition-all duration-200 shadow-sm hover:shadow">
                              <div className="p-3 sm:p-4">
                                <div className="flex items-start justify-between gap-2 mb-2">
                                  <div className="flex items-center gap-2">
                                    <div className="bg-green-100 text-green-700 rounded-full w-5 h-5 flex items-center justify-center">
                                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                                        <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
                                      </svg>
                                    </div>
                                    <h4 className="font-bold text-sm sm:text-base">
                                      Order #{order.id}
                                    </h4>
                                  </div>
                                  <Badge
                                    variant="secondary"
                                    className={`${getStatusBadgeColor(
                                      order.status
                                    )} text-xs py-1 px-2 whitespace-nowrap`}
                                  >
                                    {order.status}
                                  </Badge>
                                </div>

                                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:text-sm mb-2">
                                  <div className="flex flex-col">
                                    <span className="text-gray-500 text-2xs sm:text-xs">{tx("Customer")}</span>
                                    <span className="font-medium truncate">{order.customer}</span>
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-gray-500 text-2xs sm:text-xs">{tx("Type")}</span>
                                    <span className="font-medium truncate">{order.type} ({order.quantity})</span>
                                  </div>
                                </div>

                                <div className="flex justify-between items-center mt-2">
                                  <div>
                                    <span className="text-gray-500 text-2xs sm:text-xs">{tx("Earned")}</span>
                                    <div className="font-semibold text-green-600 text-sm sm:text-base">
                                      {order.price} units
                                    </div>
                                  </div>

                                  {/* Rating display */}
                                  {order.customerRating && (
                                    <div className="flex flex-col items-end">
                                      <span className="text-gray-500 text-2xs sm:text-xs mb-1">{tx("Rating")}</span>
                                      <div className="flex text-amber-500">
                                        {[...Array(5)].map((_, i) => (
                                          <span
                                            key={i}
                                            className={
                                              i < order.customerRating
                                                ? "text-amber-500"
                                                : "text-gray-300"
                                            }
                                          >
                                            ★
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {order.feedback && (
                                  <div className="mt-2 bg-gray-50 p-2 rounded-md">
                                    <span className="text-gray-500 text-2xs sm:text-xs">{tx("Feedback")}</span>
                                    <p className="italic text-xs sm:text-sm text-gray-700">
                                      "{order.feedback}"
                                    </p>
                                  </div>
                                )}

                                <div className="mt-2 text-2xs sm:text-xs text-gray-500 border-t border-gray-100 pt-2 flex justify-between items-center">
                                  <span>
                                    Completed on:{" "}
                                    {new Date(
                                      order.completedAt
                                    ).toLocaleString()}
                                  </span>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 text-xs px-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                                    onClick={() => handleViewOrderDetails(order)}
                                  >
                                    Details
                                  </Button>
                                </div>
                              </div>
                            </Card>
                          ))}
                        </div>
                      ) : (
                        <div className="py-8 text-center">
                          <p className={theme.muted}>{tx("No completed orders yet")}</p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            {/* Store Status Card */}
            <Card className="overflow-hidden border border-gray-200 shadow-sm transition-all duration-200 hover:border-gray-300 hover:shadow">
              <CardHeader className="pb-2 sm:pb-3 px-4 sm:px-6 pt-4 sm:pt-5 border-b border-gray-100 flex flex-row items-center justify-between">
                <CardTitle className="text-lg sm:text-xl font-bold">{tx("Store Status")}</CardTitle>
                <Badge className="bg-purple-100 text-purple-800 px-2 py-0.5 text-xs font-medium">
                  {isLoading ? <Skeleton className="h-4 w-12 bg-gray-200" /> : "Real-time"}
                </Badge>
              </CardHeader>
              <CardContent className="p-4 sm:p-6">
                <div className="mb-6">
                  <div className="flex justify-between items-center mb-1">
                    <Label className="text-sm font-medium text-gray-600">
                      Inventory Level
                    </Label>
                    <span className="text-sm font-bold">
                      {isLoading ? (
                        <Skeleton className="h-5 w-10 bg-gray-200 inline-block" />
                      ) : (
                        `${storeStatus.inventory}%`
                      )}
                    </span>
                  </div>
                  {isLoading ? (
                    <Skeleton className="h-2.5 w-full bg-gray-200 rounded-full" />
                  ) : (
                    <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          storeStatus.inventory > 50
                            ? "bg-green-500"
                            : storeStatus.inventory > 20
                              ? "bg-amber-500"
                              : "bg-rose-500"
                        }`}
                        style={{ width: `${storeStatus.inventory}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                    <div className="text-xs text-gray-500 mb-1">{tx("Maintenance")}</div>
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${
                        storeStatus.maintenance === "Good"
                          ? "bg-green-500"
                          : "bg-amber-500"
                      }`}></div>
                      <p className="text-sm font-semibold">
                        {isLoading ? (
                          <Skeleton className="h-5 w-16 bg-gray-200" />
                        ) : (
                          storeStatus.maintenance
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                    <div className="text-xs text-gray-500 mb-1">{tx("Last Inspection")}</div>
                    <p className="text-sm font-semibold">
                      {isLoading ? (
                        <Skeleton className="h-5 w-20 bg-gray-200" />
                      ) : (
                        storeStatus.lastChecked
                      )}
                    </p>
                  </div>

                  <div className="bg-gray-50 rounded-lg p-3 border border-gray-100 col-span-2">
                    <div className="text-xs text-gray-500 mb-1">{tx("Delivery Range")}</div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">
                        {isLoading ? (
                          <Skeleton className="h-5 w-16 bg-gray-200" />
                        ) : (
                          `${storeSettings.deliveryRadius} km`
                        )}
                      </p>
                      <div className="flex items-center text-xs text-gray-500">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 mr-1">
                          <path fillRule="evenodd" d="M9.69 18.933l.003.001C9.89 19.02 10 19 10 19s.11.02.308-.066l.002-.001.006-.003.018-.008a5.741 5.741 0 00.281-.14c.186-.096.446-.24.757-.433.62-.384 1.445-.966 2.274-1.765C15.302 14.988 17 12.493 17 9A7 7 0 103 9c0 3.492 1.698 5.988 3.355 7.584a13.731 13.731 0 002.273 1.765 11.842 11.842 0 00.976.544l.062.029.018.008.006.003zM10 11.25a2.25 2.25 0 100-4.5 2.25 2.25 0 000 4.5z" clipRule="evenodd" />
                        </svg>
                        {storeSettings.address.split(',')[0]}
                      </div>
                    </div>
                  </div>
                </div>

                <Button
                  className="w-full rounded-lg bg-[#efe0d2] py-3 text-sm font-medium text-[#171b1a] hover:bg-[#e7d3c2]"
                  onClick={() => setActiveTab("inventory")}
                >
                  Manage Inventory
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Map and Analytics */}
          <div className="space-y-6">
            <Card className="overflow-hidden border border-[#4f46e5]/10 bg-white shadow-[0_18px_42px_rgba(30,22,51,0.07)]">
              <CardHeader className="px-4 py-4 sm:px-6">
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <CardTitle className="text-xl">{tx("Live Operations Map")}</CardTitle>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant={
                        locationFilters.type === "entrepreneur"
                          ? "default"
                          : "outline"
                      }
                      size="sm"
                      className="text-xs sm:text-base py-1 sm:py-2 px-2 sm:px-4"
                      onClick={() =>
                        setLocationFilters((prev) => ({
                          ...prev,
                          type:
                            prev.type === "entrepreneur" ? "" : "entrepreneur",
                        }))
                      }
                    >
                      Show Partners
                    </Button>

                    <Button
                      variant={showLocationDetails ? "default" : "outline"}
                      size="sm"
                      className="text-xs sm:text-base py-1 sm:py-2 px-2 sm:px-4"
                      onClick={() =>
                        setShowLocationDetails(!showLocationDetails)
                      }
                    >
                      {showLocationDetails
                        ? "Hide Locations"
                        : "Show Locations"}
                    </Button>
                  </div>
                </div>
              </CardHeader>

              {showLocationDetails && (
                <div className={`px-4 sm:px-6 pt-4 border-b ${theme.border}`}>
                  <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
                    <h3 className="font-medium text-base sm:text-lg">
                      Market Network Locations
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <Select
                        value={locationFilters.type || "all"}
                        onValueChange={(value) =>
                          setLocationFilters((prev) => ({
                            ...prev,
                            type: value === "all" ? "" : value,
                          }))
                        }
                      >
                        <SelectTrigger className="w-[120px] sm:w-[180px] h-8 text-xs">
                          <SelectValue placeholder="All Types" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{tx("All Types")}</SelectItem>
                          <SelectItem value="marketplace">
                            Marketplace
                          </SelectItem>
                          <SelectItem value="service">{tx("Service")}</SelectItem>
                          <SelectItem value="retail">{tx("Retail")}</SelectItem>
                          <SelectItem value="entrepreneur">
                            Entrepreneur
                          </SelectItem>
                          <SelectItem value="research">{tx("Research")}</SelectItem>
                          <SelectItem value="hub">{tx("Hub")}</SelectItem>
                          <SelectItem value="supplier">{tx("Supplier")}</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select
                        value={locationFilters.sortBy}
                        onValueChange={(value) =>
                          setLocationFilters((prev) => ({
                            ...prev,
                            sortBy: value,
                          }))
                        }
                      >
                        <SelectTrigger className="w-[120px] sm:w-[180px] h-8 text-xs">
                          <SelectValue placeholder="Sort By" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="name">{tx("Sort by Name")}</SelectItem>
                          <SelectItem value="type">{tx("Sort by Type")}</SelectItem>
                          <SelectItem value="staff">
                            Sort by Staff Size
                          </SelectItem>
                        </SelectContent>
                      </Select>

                      <Input
                        placeholder="Search locations"
                        value={locationFilters.search}
                        onChange={(e) =>
                          setLocationFilters((prev) => ({
                            ...prev,
                            search: e.target.value,
                          }))
                        }
                        className="h-8 text-xs w-24 sm:w-40"
                      />

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleResetLocationFilters}
                        className="h-8 text-xs"
                      >
                        Reset
                      </Button>
                    </div>
                  </div>

                  <ScrollArea className="h-32">
                    {isLoading ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[1, 2, 3, 4].map((n) => (
                          <Card key={n} className="p-3">
                            <div className="flex items-start gap-2">
                              <Skeleton className="h-10 w-10 rounded-full bg-gray-200" />
                              <div className="flex-1 min-w-0">
                                <Skeleton className="h-4 w-3/4 bg-gray-200 mb-1" />
                                <Skeleton className="h-3 w-full bg-gray-200 mb-1" />
                                <Skeleton className="h-3 w-1/2 bg-gray-200" />
                              </div>
                            </div>
                          </Card>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {filteredLocations.map((location) => (
                          <Card
                            key={location.id}
                            className="p-3 cursor-pointer hover:bg-accent"
                            onClick={() => handleViewLocationDetails(location)}
                          >
                            <div className="flex items-start gap-2">
                              <div
                                className={`p-2 rounded-full flex-shrink-0
                                ${
                                  location.type === "marketplace"
                                    ? "bg-purple-500"
                                    : location.type === "service"
                                      ? "bg-orange-500"
                                      : location.type === "retail"
                                        ? "bg-green-500"
                                        : location.type === "entrepreneur"
                                          ? "bg-rose-500"
                                          : location.type === "research"
                                            ? "bg-amber-500"
                                            : location.type === "hub"
                                              ? "bg-orange-500"
                                              : "bg-gray-500"
                                }
                                text-white text-xs sm:text-sm`}
                              >
                                {String(location.type || "st").slice(0, 2).toUpperCase()}
                              </div>
                              <div className="flex-1 min-w-0">
                                <h4 className="font-medium text-xs sm:text-sm truncate">
                                  {location.name}
                                </h4>
                                <p className="text-xs text-muted-foreground truncate">
                                  {location.description}
                                </p>
                                <div className="flex items-center mt-1 text-xs text-muted-foreground">
                                  <span>Staff: {location.staff}</span>
                                  <span className="mx-1">•</span>
                                  <span>Est. {location.establishedYear}</span>
                                </div>
                              </div>
                            </div>
                          </Card>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </div>
              )}

              <CardContent className="h-[320px] overflow-hidden p-0 sm:h-[420px] xl:h-[460px]">
                {storeSettings.deliveryRadius > 0 ? (
                  isLoading ? (
                    <div className="h-full w-full bg-gray-100 flex justify-center items-center">
                      <div className="text-center">
                        <Loader2 className="h-10 w-10 animate-spin text-[#2b3939] mx-auto mb-4" />
                        <p className="text-[#2b3939] font-medium">
                          Loading map...
                        </p>
                      </div>
                    </div>
                  ) : (
                    <Suspense
                      fallback={
                        <div className="h-full w-full bg-gray-100 flex justify-center items-center">
                          <div className="text-center">
                            <Loader2 className="h-10 w-10 animate-spin text-[#2b3939] mx-auto mb-4" />
                            <p className="text-[#2b3939] font-medium">
                              Loading map...
                            </p>
                          </div>
                        </div>
                      }
                    >
                      <MapContainer
                        center={centerPosition}
                        zoom={13}
                        style={{ height: "100%", width: "100%" }}
                        zoomControl={false}
                        zoomAnimation={false}
                        markerZoomAnimation={false}
                        fadeAnimation={false}
                        scrollWheelZoom={false}
                        doubleClickZoom={false}
                        touchZoom={false}
                        boxZoom={false}
                        keyboard={false}
                        key="main-map"
                      >
                        {/* Current Store Position */}
                        <Marker position={centerPosition}>
                          <Popup>{tx("Your Store")}</Popup>
                        </Marker>

                        {/* Store operating radius */}
                        <Circle
                          center={centerPosition}
                          radius={storeSettings.deliveryRadius * 1000} // Convert km to meters
                          pathOptions={{
                            color:
                              storeSettings.deliveryRadius > 5
                                ? "#2b3939"
                                : "#fdd6fd",
                            fillColor:
                              storeSettings.deliveryRadius > 5
                                ? "#2b3939"
                                : "#fdd6fd",
                            fillOpacity: 0.1,
                          }}
                        />

                        {/* Delivery paths for active orders */}
                        {generateDeliveryPaths().map((path) => (
                          <Polyline
                            key={path.id}
                            positions={path.path}
                            pathOptions={{
                              color: path.color,
                              weight: path.weight,
                              dashArray: path.dashArray,
                            }}
                          />
                        ))}

                        {/* Pending Orders */}
                        {orders
                          .filter((order) => order.status === "Pending" && order.location)
                          .map((order) => (
                            <Marker
                              key={order.id}
                              position={order.location}
                            >
                              <Popup>
                                <div className="text-black text-sm">
                                  <p className="font-bold">Order #{order.id}</p>
                                  <p>Customer: {order.customer}</p>
                                  <p>Type: {order.type}</p>
                                  <p>Price: {order.price} units</p>
                                  <p>Distance: {order.distance}</p>
                                  <div className="flex mt-2 space-x-1">
                                    <Button
                                      size="sm"
                                      className="bg-green-600 hover:bg-green-700 text-white h-6 text-xs"
                                      onClick={() => {                                        handleAccept(order.id);
                                      }}
                                    >
                                      Accept
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="bg-orange-600 hover:bg-orange-700 text-white h-6 text-xs"
                                      onClick={() => {                                        handleViewOrderDetails(order);
                                      }}
                                    >
                                      Details
                                    </Button>
                                  </div>
                                </div>
                              </Popup>
                            </Marker>
                          ))}

                        {/* Active Orders */}
                        {orders
                          .filter((order) => ACTIVE_OWNER_STATUSES.includes(order.status))
                          .map((order) => (
                            <StoreActivityAnimation
                              key={order.id}
                              positions={[centerPosition, order.location]}
                              orderId={order.id}
                              status={order.status}
                              activityLevel={
                                Math.floor(Math.random() * 60) + 40
                              }
                            />
                          ))}

                        {/* Market-related locations */}
                        {filteredLocations.map((loc) => (
                          <Marker
                            key={loc.id}
                            position={loc.location}
                            icon={loc.icon}
                          >
                            <Popup>
                              <div className="text-black text-sm">
                                <p className="font-bold">{loc.name}</p>
                                <p>{loc.description}</p>
                                <p className="text-xs mt-2">
                                  Contact: {loc.contactPerson}
                                </p>
                                <p className="text-xs">Phone: {loc.phone}</p>
                                <Button
                                  size="sm"
                                  className="bg-orange-600 hover:bg-orange-700 text-white mt-2 h-6 text-xs"
                                  onClick={() => {                                    handleViewLocationDetails(loc);
                                  }}
                                >
                                  View Details
                                </Button>
                              </div>
                            </Popup>
                          </Marker>
                        ))}
                      </MapContainer>
                    </Suspense>
                  )
                ) : (
                  <div className="flex flex-col items-center justify-center h-full bg-gray-100 rounded-md">
                    <div className="text-6xl mb-2 sm:mb-4">🚫</div>
                    <h3 className="text-xl sm:text-2xl font-bold mb-1 sm:mb-2 text-[#2b3939] text-center">
                      Delivery Service Disabled
                    </h3>
                    <p className="text-sm sm:text-base text-gray-600 text-center max-w-md px-4">
                      Map and delivery features are currently disabled because
                      the delivery radius is set to zero. {tx("Go to Settings")} to
                      enable delivery service by setting a delivery radius.
                    </p>
                    <Button
                      className="mt-4 sm:mt-6 bg-[#2b3939] text-white hover:bg-[#1e2a2a]"
                      onClick={() => setActiveTab("settings")}
                    >
                      {tx("Go to Settings")}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

          </div>
        </div>
      </div>
    );
  };

  // {tx("Inventory Management")} Content
  const renderInventoryContent = () => {
    const stockStatus = {
      "In Stock": inventory.filter((item) => item.status === "In Stock").length,
      "Low Stock": inventory.filter((item) => item.status === "Low Stock")
        .length,
      "Out of Stock": inventory.filter((item) => item.status === "Out of Stock")
        .length,
    };

    return (
      <div className="space-y-4 sm:space-y-6">
        {(() => {
          const lowStock = inventory.filter((p) =>
            Number(p.stock ?? p.quantity ?? p.stock_quantity ?? 999) <= 5);
          if (!lowStock.length) return null;
          return (
            <div className="mb-5 rounded-2xl border border-[#fde68a] bg-[#fffbeb] px-4 py-3">
              <p className="text-sm font-semibold text-[#92400e]">
                Low stock alert: {lowStock.length} product{lowStock.length > 1 ? "s are" : " is"} low
                in stock: {lowStock.slice(0, 3).map((p) => p.name).join(", ")}
                {lowStock.length > 3 ? ` and ${lowStock.length - 3} more` : ""}
              </p>
            </div>
          );
        })()}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
              {tx("Inventory workspace")}
            </p>
            <h2 className="mt-2 text-xl font-bold text-[#131b2e] sm:text-3xl">
              {tx("Inventory Management")}
            </h2>
            <p className="mt-1 text-sm text-[#464555]">
              Keep products, stock levels, and pricing accurate across every customer surface.
            </p>
          </div>
          <Button
            onClick={() => setShowAddProductModal(true)}
            className="w-full bg-[#4f46e5] px-4 py-2 text-sm font-medium text-white hover:bg-[#3525cd] sm:w-auto sm:px-6 sm:py-3 sm:text-base"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 sm:h-5 sm:w-5 mr-1 sm:mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            {tx("Add New Product")}
          </Button>
        </div>

        {/* Low-stock alert banner */}
        {inventory.filter((p) => p.stockLevel > 0 && p.stockLevel <= 5).length > 0 && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-3 mb-2">
            <AlertTriangle size={18} className="mt-0.5 text-red-500" />
            <div className="flex-1">
              <p className="text-sm font-bold text-red-700">{tx("Low Stock Alert")}</p>
              <p className="text-xs text-red-500 mt-0.5">
                {inventory.filter((p) => p.stockLevel > 0 && p.stockLevel <= 5).map((p) => p.name).join(", ")} — {tx("running very low. Consider restocking soon.")}
              </p>
            </div>
          </div>
        )}
        {inventory.filter((p) => p.stockLevel === 0).length > 0 && (
          <div className="rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 flex items-start gap-3 mb-4">
            <Ban size={18} className="mt-0.5 text-orange-500" />
            <div className="flex-1">
              <p className="text-sm font-bold text-orange-700">{tx("Out of Stock")}</p>
              <p className="text-xs text-orange-500 mt-0.5">
                {inventory.filter((p) => p.stockLevel === 0).map((p) => p.name).join(", ")} — currently out of stock and hidden from customers.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Card className="border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#fbfaff_100%)] shadow-sm">
            <CardHeader className="pb-2">
              <CardDescription className="text-base font-medium text-gray-600">
                {tx("In Stock Products")}
              </CardDescription>
              <CardTitle className="text-4xl font-bold text-[#2b3939]">
                {isLoading ? (
                  <Skeleton className="h-12 w-16 bg-gray-200" />
                ) : (
                  stockStatus["In Stock"]
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-2 w-full bg-gray-200" />
              ) : (
                <Progress
                  value={(stockStatus["In Stock"] / inventory.length) * 100}
                  className="h-2"
                  indicatorclassname="bg-green-600"
                />
              )}
            </CardContent>
          </Card>

          <Card className="border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#fbfaff_100%)] shadow-sm">
            <CardHeader className="pb-2">
              <CardDescription className="text-base font-medium text-gray-600">
                {tx("Low Stock Products")}
              </CardDescription>
              <CardTitle className="text-4xl font-bold text-[#2b3939]">
                {isLoading ? (
                  <Skeleton className="h-12 w-16 bg-gray-200" />
                ) : (
                  stockStatus["Low Stock"]
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-2 w-full bg-gray-200" />
              ) : (
                <Progress
                  value={(stockStatus["Low Stock"] / inventory.length) * 100}
                  className="h-2"
                  indicatorclassname="bg-amber-600"
                />
              )}
            </CardContent>
          </Card>

          <Card className="border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#fbfaff_100%)] shadow-sm">
            <CardHeader className="pb-2">
              <CardDescription className="text-base font-medium text-gray-600">
                {tx("Out of Stock Products")}
              </CardDescription>
              <CardTitle className="text-4xl font-bold text-[#2b3939]">
                {isLoading ? (
                  <Skeleton className="h-12 w-16 bg-gray-200" />
                ) : (
                  stockStatus["Out of Stock"]
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-2 w-full bg-gray-200" />
              ) : (
                <Progress
                  value={(stockStatus["Out of Stock"] / inventory.length) * 100}
                  className="h-2"
                  indicatorclassname="bg-rose-600"
                />
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="border border-[#4f46e5]/10 bg-white shadow-[0_18px_42px_rgba(30,22,51,0.06)]">
          <CardHeader className="pb-3">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#2b3939]">
              {tx("Product Inventory")}
            </CardTitle>
            <CardDescription className="text-sm sm:text-base font-medium text-gray-600">
              Manage your store inventory and stock levels
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-80">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4 sm:h-5 sm:w-5 absolute left-3 top-2.5 sm:top-3 text-gray-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <Input
                  placeholder="Search products..."
                  className="pl-10 py-5 sm:py-6 text-sm sm:text-base"
                />
              </div>

              <div className="flex flex-wrap gap-2 sm:gap-3 w-full sm:w-auto">
                <Select defaultValue="all">
                  <SelectTrigger className="w-full sm:w-40 text-sm sm:text-base h-10 sm:h-12">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{tx("All Categories")}</SelectItem>
                    <SelectItem value="produce">{tx("Produce")}</SelectItem>
                    <SelectItem value="dairy">{tx("Dairy")}</SelectItem>
                    <SelectItem value="bakery">{tx("Bakery")}</SelectItem>
                    <SelectItem value="beverages">{tx("Beverages")}</SelectItem>
                    <SelectItem value="confectionery">{tx("Confectionery")}</SelectItem>
                  </SelectContent>
                </Select>

                <Select defaultValue="all">
                  <SelectTrigger className="w-full sm:w-40 text-sm sm:text-base h-10 sm:h-12">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{tx("All Status")}</SelectItem>
                    <SelectItem value="in-stock">{tx("In Stock")}</SelectItem>
                    <SelectItem value="low-stock">{tx("Low Stock")}</SelectItem>
                    <SelectItem value="out-of-stock">{tx("Out of Stock")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="md:hidden">
              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <InventoryRowSkeleton key={n} />
                  ))}
                </div>
              ) : inventory.length ? (
                <div className="space-y-3">
                  {inventory.map((product) => (
                    <div
                      key={product.id}
                      className="rounded-3xl border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-4 shadow-sm"
                    >
                      <div className="flex items-start gap-3">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="h-12 w-12 rounded-2xl border border-gray-200 object-cover"
                            loading="lazy"
                            decoding="async"
                            onError={(event) => {
                              event.currentTarget.src =
                                buildInventoryEmojiPlaceholder(product.image);
                            }}
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3f0ff] text-2xl">
                            {product.image}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#131b2e]">{product.name}</p>
                              {product.localName ? (
                                <p className="text-sm font-medium text-[#4f46e5]">{product.localName}</p>
                              ) : null}
                              <p className="text-xs text-[#777587]">
                                PRD-{String(product.id || product.backendProductId || "").slice(-6).toUpperCase()}
                              </p>
                            </div>
                            <Badge className={`${getStockStatusColor(product.status)} px-3 py-1 text-xs`}>
                              {product.status}
                            </Badge>
                          </div>
                          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                            <div className="rounded-2xl bg-[#faf8ff] px-3 py-2.5">
                              <p className="text-[11px] uppercase tracking-[0.14em] text-[#777587]">{tx("Category")}</p>
                              <p className="mt-1 font-medium text-[#131b2e]">{product.category}</p>
                            </div>
                            <div className="rounded-2xl bg-[#faf8ff] px-3 py-2.5">
                              <p className="text-[11px] uppercase tracking-[0.14em] text-[#777587]">{tx("Price")}</p>
                              <p className="mt-1 font-medium text-[#131b2e]">{product.price}</p>
                            </div>
                          </div>
                          <div className="mt-4">
                            <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#464555]">
                              <span>{tx("Stock level")}</span>
                              <span>{product.stockLevel}%</span>
                            </div>
                            <Progress
                              value={product.stockLevel}
                              className="h-2.5"
                              indicatorclassname={
                                product.stockLevel > 50
                                  ? "bg-[#4f46e5]"
                                  : product.stockLevel > 20
                                    ? "bg-[#f39c12]"
                                    : "bg-rose-600"
                              }
                            />
                            <p className="mt-2 text-xs text-[#777587]">
                              Last restocked {product.lastRestocked || "Recently"}
                            </p>
                          </div>
                          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-10 rounded-2xl border-[#dcd7ff] text-xs"
                              onClick={() => {
                                setSelectedProduct(product);
                                setShowEditProductModal(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-10 rounded-2xl border-[#dcd7ff] text-xs"
                              onClick={async () => {
                                const nextInventory = inventory.map((p) =>
                                  p.id === product.id
                                    ? {
                                        ...p,
                                        stockLevel: 100,
                                        status: "In Stock",
                                        lastRestocked: new Date().toISOString().split("T")[0],
                                      }
                                    : p
                                );
                                syncInventoryState(nextInventory);
                                if (backendOnline && product.backendProductId) {
                                  try {
                                    await updateBackendStoreProduct(
                                      product.backendProductId,
                                      {
                                        stockQty: 100,
                                        isActive: true,
                                        imageUrl: product.imageUrl || "",
                                      },
                                      "store_owner"
                                    );
                                    await syncOwnerBackendData();
                                  } catch (error) {
                                    console.error(
                                      "Could not persist product restock to backend.",
                                      error
                                    );
                                    showNotificationMsg(
                                      "Restocked locally, but the live backend update did not complete.",
                                      "error"
                                    );
                                    return;
                                  }
                                }
                                showNotificationMsg(
                                  `${product.name} has been restocked to 100%`,
                                  "success"
                                );
                              }}
                            >
                              Restock
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-10 rounded-2xl border-[#dcd7ff] text-xs"
                              onClick={() => handleQuickStockToggle(product)}
                            >
                              {product.status === "Out of Stock" ? "In stock" : "Out"}
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-11 rounded-xl border border-red-600 bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:border-red-700 hover:bg-red-700 active:scale-[0.98]"
                                >
                                  <Trash2 className="mr-2 size-4" aria-hidden="true" />
                                  Delete product
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>{tx("Delete this product?")}</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>{tx("Cancel")}</AlertDialogCancel>
                                  <AlertDialogAction
                                    className="min-h-11 rounded-xl bg-red-600 px-5 font-semibold text-white hover:bg-red-700 focus-visible:ring-red-500"
                                    disabled={deletingProductId === product.id}
                                    onClick={() => handleDeleteProduct(product)}
                                  >
                                    <Trash2 className="mr-2 size-4" aria-hidden="true" />
                                    {deletingProductId === product.id ? "Deleting…" : "Delete product"}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-[28px] border border-dashed border-[#d8dcf0] bg-white p-8 text-center">
                  <Package className="mx-auto size-10 text-[#4f46e5]" />
                  <h3 className="mt-4 text-lg font-semibold text-[#131b2e]">
                    You haven&apos;t added any products yet.
                  </h3>
                  <p className="mt-2 text-sm text-[#464555]">
                    Add your first product to get started.
                  </p>
                  <Button className="mt-5 rounded-full bg-[#4f46e5] text-white" onClick={() => setShowAddProductModal(true)}>
                    {tx("Add Product")}
                  </Button>
                </div>
              )}
            </div>

            <div className="hidden overflow-x-auto rounded-md border border-gray-200 md:block">
              {isLoading ? (
                <div className="p-4">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <div key={n} className="mb-2">
                      <InventoryRowSkeleton />
                    </div>
                  ))}
                </div>
              ) : (
                <Table className="min-w-[980px]">
                  <TableHeader className="bg-[#f8f6f0]">
                    <TableRow>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Product
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4 hidden sm:table-cell">
                        Category
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4 hidden md:table-cell">
                        Amount
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Stock Level
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Status
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4 hidden md:table-cell">
                        Last Restocked
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inventory.length ? inventory.map((product) => (
                      <TableRow
                        key={product.id}
                        className="hover:bg-gray-100"
                      >
                        <TableCell className="min-w-[260px] py-3 sm:py-4">
                          <div className="flex items-center gap-2 sm:gap-3">
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                className="h-10 w-10 rounded-xl object-cover border border-gray-200"
                                loading="lazy"
                                decoding="async"
                                onError={(event) => {
                                  event.currentTarget.src =
                                    buildInventoryEmojiPlaceholder(product.image);
                                }}
                              />
                            ) : (
                              <div className="text-xl sm:text-2xl">
                                {product.image}
                              </div>
                            )}
                            <div>
                              <p className="break-words font-medium text-sm sm:text-base text-[#2b3939]">
                                {product.name}
                              </p>
                              {product.localName ? (
                                <p className="text-xs sm:text-sm font-medium text-[#4f46e5]">
                                  {product.localName}
                                </p>
                              ) : null}
                              <p className="text-xs sm:text-sm text-gray-600">
                                PRD-{String(product.id || product.backendProductId || "").slice(-6).toUpperCase()}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm sm:text-base py-3 sm:py-4 hidden sm:table-cell">
                          {product.category}
                        </TableCell>
                        <TableCell className="text-sm sm:text-base font-medium py-3 sm:py-4 hidden md:table-cell">
                          {product.price}
                        </TableCell>
                        <TableCell className="py-3 sm:py-4">
                          <div className="w-full">
                            <Progress
                              value={product.stockLevel}
                              className="h-2 sm:h-3 mb-1 sm:mb-2"
                              indicatorclassname={
                                product.stockLevel > 50
                                  ? "bg-[#2b3939]"
                                  : product.stockLevel > 20
                                    ? "bg-[#fdd6fd]"
                                    : "bg-rose-600"
                              }
                            />
                            <p className="text-xs sm:text-sm font-medium">
                              {product.stockLevel}%
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="py-3 sm:py-4">
                          <Badge
                            className={`${getStockStatusColor(product.status)} py-1 sm:py-1.5 px-2 sm:px-3 text-xs sm:text-sm`}
                          >
                            {product.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm sm:text-base py-3 sm:py-4 hidden md:table-cell">
                          {product.lastRestocked}
                        </TableCell>
                        <TableCell className="min-w-[180px] py-3 sm:py-4">
                          <div className="flex items-center gap-1 whitespace-nowrap sm:gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 sm:h-9 px-2 sm:px-3 text-xs sm:text-sm border-gray-200 hover:bg-gray-100"
                              onClick={() => {
                                setSelectedProduct(product);
                                setShowEditProductModal(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 sm:h-9 px-2 sm:px-3 text-xs sm:text-sm border-gray-200 hover:bg-gray-100"
                              onClick={async () => {
                                const nextInventory = inventory.map((p) =>
                                  p.id === product.id
                                    ? {
                                        ...p,
                                        stockLevel: 100,
                                        status: "In Stock",
                                        lastRestocked: new Date()
                                          .toISOString()
                                          .split("T")[0],
                                      }
                                    : p
                                );
                                syncInventoryState(nextInventory);
                                if (backendOnline && product.backendProductId) {
                                  try {
                                    await updateBackendStoreProduct(
                                      product.backendProductId,
                                      {
                                        stockQty: 100,
                                        isActive: true,
                                        imageUrl: product.imageUrl || "",
                                      },
                                      "store_owner"
                                    );
                                    await syncOwnerBackendData();
                                  } catch (error) {
                                    console.error(
                                      "Could not persist product restock to backend.",
                                      error
                                    );
                                    showNotificationMsg(
                                      "Restocked locally, but the live backend update did not complete.",
                                      "error"
                                    );
                                    return;
                                  }
                                }
                                showNotificationMsg(
                                  `${product.name} has been restocked to 100%`,
                                  "success"
                                );
                              }}
                            >
                              Restock
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 sm:h-9 px-2 sm:px-3 text-xs sm:text-sm border-gray-200 hover:bg-gray-100"
                              onClick={() => handleQuickStockToggle(product)}
                            >
                              {product.status === "Out of Stock" ? "In stock" : "Out"}
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-11 rounded-xl border border-red-600 bg-red-600 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:border-red-700 hover:bg-red-700 active:scale-[0.98] sm:px-4 sm:text-sm"
                                >
                                  <Trash2 className="mr-2 size-4" aria-hidden="true" />
                                  Delete product
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>{tx("Delete this product?")}</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>{tx("Cancel")}</AlertDialogCancel>
                                  <AlertDialogAction
                                    className="min-h-11 rounded-xl bg-red-600 px-5 font-semibold text-white hover:bg-red-700 focus-visible:ring-red-500"
                                    disabled={deletingProductId === product.id}
                                    onClick={() => handleDeleteProduct(product)}
                                  >
                                    <Trash2 className="mr-2 size-4" aria-hidden="true" />
                                    {deletingProductId === product.id ? "Deleting…" : "Delete product"}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    )) : (
                      <TableRow>
                        <TableCell colSpan={7} className="py-12 text-center">
                          <Package className="mx-auto size-10 text-[#4f46e5]" />
                          <h3 className="mt-4 text-lg font-semibold text-[#131b2e]">
                            You haven&apos;t added any products yet.
                          </h3>
                          <p className="mt-2 text-sm text-[#464555]">
                            Add your first product to get started.
                          </p>
                          <Button className="mt-5 rounded-full bg-[#4f46e5] text-white" onClick={() => setShowAddProductModal(true)}>
                            {tx("Add Product")}
                          </Button>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </div>

            <div className="flex items-center justify-between mt-6 flex-wrap gap-3">
              <div className="flex items-center gap-2 sm:gap-3">
                <p className="text-sm sm:text-base font-medium text-[#2b3939]">
                  Showing {inventory.length} products
                </p>
              </div>

              <div className="flex items-center space-x-2 sm:space-x-8">
                <div className="flex items-center space-x-2 sm:space-x-3">
                  <p className="text-sm sm:text-base font-medium text-[#2b3939]">
                    Rows per page
                  </p>
                  <Select defaultValue="10">
                    <SelectTrigger className="h-8 sm:h-10 w-16 sm:w-20 text-sm sm:text-base border-gray-200">
                      <SelectValue placeholder="10" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex w-[90px] sm:w-[120px] items-center justify-center text-sm sm:text-base font-medium text-[#2b3939]">
                  Page 1 of 1
                </div>
                <div className="flex items-center space-x-2 sm:space-x-3">
                  <Button
                    variant="outline"
                    className="h-8 sm:h-10 w-8 sm:w-10 p-0 border-gray-200 hover:bg-gray-100"
                    disabled
                  >
                    <span className="sr-only">{tx("Go to previous page")}</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-4 w-4 sm:h-5 sm:w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 19l-7-7 7-7"
                      />
                    </svg>
                  </Button>
                  <Button
                    variant="outline"
                    className="h-8 sm:h-10 w-8 sm:w-10 p-0 border-gray-200 hover:bg-gray-100"
                    disabled
                  >
                    <span className="sr-only">{tx("Go to next page")}</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-4 w-4 sm:h-5 sm:w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Supplier Information */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#2b3939]">
              Suppliers
            </CardTitle>
            <CardDescription className="text-sm sm:text-base font-medium text-gray-600">
              Manage your product suppliers
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border border-gray-200 overflow-auto">
              {isLoading ? (
                <div className="p-4">
                  <Skeleton className="h-10 w-full bg-gray-200 mb-3" />
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Skeleton
                      key={n}
                      className="h-16 w-full bg-gray-200 mb-2"
                    />
                  ))}
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-[#f8f6f0]">
                    <TableRow>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Supplier Name
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Contact
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4 hidden md:table-cell">
                        Products
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4 hidden md:table-cell">
                        Last Order
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Status
                      </TableHead>
                      <TableHead className="text-[#2b3939] font-semibold text-sm sm:text-base py-3 sm:py-4">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-sm text-[#464555]">
                        Supplier records will appear after real suppliers are added.
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // Settings Content
  const renderSettingsContent = () => {
    const normalizedOnboardingStatus = String(storeSettings.onboardingStatus || "").trim().toLowerCase();
    const isPubliclyApproved =
      !normalizedOnboardingStatus ||
      ["approved", "active", "completed", "complete", "live"].includes(normalizedOnboardingStatus);
    const visibilityMessage = isPubliclyApproved
      ? storeSettings.isOpen !== false
        ? "Your store is visible to customers"
        : "Your store is hidden from customers"
      : "Dashboard is ready. Customer visibility starts after approval.";

    return (
      <div className="space-y-6">
        <div ref={visibilitySectionRef} className="mb-6 flex flex-col gap-4 rounded-2xl border border-[#4f46e5]/10 bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-black text-[#131b2e]">{tx("Store visibility")}</p>
              {!isPubliclyApproved ? (
                <span className="rounded-full bg-[#fff7e8] px-2.5 py-1 text-[0.68rem] font-black text-[#9a6400]">
                  Approval pending
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-sm text-[#464555]">
              {visibilityMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleStoreVisibilityToggle(storeSettings.isOpen === false)}
            disabled={!backendOnline || !backendStoreId || isStoreVisibilitySaving}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-sm font-black shadow-sm transition focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2 ${
              storeSettings.isOpen !== false
                ? "bg-[#4f46e5] text-white hover:bg-[#3525cd]"
                : "bg-[#e5e7eb] text-[#464555] hover:bg-[#d8dbe4]"
            } disabled:cursor-not-allowed disabled:opacity-60`}
            role="switch"
            aria-checked={storeSettings.isOpen !== false}
          >
            {isStoreVisibilitySaving ? <Loader2 className="size-4 animate-spin" /> : <Store className="size-4" />}
            {isStoreVisibilitySaving
              ? "Saving..."
              : storeSettings.isOpen !== false
                ? "Visible"
                : "Hidden"}
          </button>
        </div>
        <div className="rounded-2xl border border-[#4f46e5]/10 bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-[#131b2e]">{tx("Neighbourhood status update")}</p>
              <p className="mt-1 text-sm text-[#464555]">
                Publish a short Street Status story that customers can open from the home feed.
              </p>
            </div>
            <span className="rounded-full bg-[#e2e7ff] px-3 py-1 text-xs font-semibold text-[#3525cd]">
              Live on customer side
            </span>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-[220px_1fr]">
            <div className="space-y-2">
              {["Busy now", "Restocked", "Fast delivery", "Steady orders"].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() =>
                    setStoreStatusDraft((prev) => ({ ...prev, status: label }))
                  }
                  className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                    storeStatusDraft.status === label
                      ? "border-[#4f46e5] bg-[#e2e7ff] text-[#3525cd]"
                      : "border-[#131b2e]/10 bg-[#fafafe] text-[#131b2e] hover:bg-[#f2f3ff]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                  Status title
                </label>
                <input
                  type="text"
                  value={storeStatusDraft.title}
                  onChange={(event) =>
                    setStoreStatusDraft((prev) => ({
                      ...prev,
                      title: event.target.value,
                    }))
                  }
                  placeholder="Example: Fresh greens arrived this evening"
                  className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                  Story text
                </label>
                <textarea
                  rows={4}
                  value={storeStatusDraft.body}
                  onChange={(event) =>
                    setStoreStatusDraft((prev) => ({
                      ...prev,
                      body: event.target.value,
                    }))
                  }
                  placeholder="Tell customers what is fresh, fast, or worth checking first."
                  className="mt-1 w-full rounded-2xl border border-[#131b2e]/10 px-4 py-3 text-sm focus:border-[#4f46e5] focus:outline-none resize-none"
                />
              </div>
              <div className="grid gap-3 md:grid-cols-[160px_1fr]">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                    Media type
                  </label>
                  <select
                    value={storeStatusDraft.mediaType}
                    onChange={(event) =>
                      setStoreStatusDraft((prev) => ({
                        ...prev,
                        mediaType: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                  >
                    <option value="image">{tx("Image")}</option>
                    <option value="video">{tx("Video")}</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                    Media URL
                  </label>
                  <input
                    type="url"
                    value={storeStatusDraft.mediaUrl}
                    onChange={(event) =>
                      setStoreStatusDraft((prev) => ({
                        ...prev,
                        mediaUrl: event.target.value,
                      }))
                    }
                    placeholder="Paste an image or video URL for the status card"
                    className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                  />
                </div>
              </div>
              <div className="rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] p-4">
                {(() => {
                  const previewMedia = normalizeStatusMedia(
                    storeStatusDraft.mediaType,
                    storeStatusDraft.mediaUrl
                  );

                  return (
                    <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#777587]">
                  Preview
                </p>
                {previewMedia ? (
                  <div className="mt-3 overflow-hidden rounded-2xl border border-[#ece8ff] bg-white">
                    {previewMedia.kind === "embed" ? (
                      <iframe
                        src={previewMedia.src}
                        title={storeStatusDraft.title || "Street status video preview"}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        className="h-48 w-full"
                      />
                    ) : previewMedia.kind === "video" ? (
                      <video
                        src={previewMedia.src}
                        controls
                        muted
                        playsInline
                        className="h-48 w-full object-cover"
                      />
                    ) : previewMedia.kind === "unsupported" ? (
                      <div className="flex h-48 items-center justify-center bg-[#131b2e] px-6 text-center text-sm font-medium text-white/88">
                        This link is not a direct video file or supported embed. Use a YouTube, Vimeo, or direct MP4/WebM link.
                      </div>
                    ) : (
                      <img
                        src={previewMedia.src}
                        alt={storeStatusDraft.title || "Street status media"}
                        className="h-48 w-full object-cover"
                      />
                    )}
                  </div>
                ) : null}
                <p className="mt-2 inline-flex rounded-full bg-[#ece8ff] px-3 py-1 text-xs font-semibold text-[#3525cd]">
                  {storeStatusDraft.status}
                </p>
                <h4 className="mt-3 text-base font-semibold text-[#131b2e]">
                  {storeStatusDraft.title || "Your next status headline"}
                </h4>
                <p className="mt-2 text-sm leading-6 text-[#464555]">
                  {storeStatusDraft.body || "Your neighbourhood update will show here."}
                </p>
                    </>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    const raw = window.localStorage.getItem(
                      "blipout_store_status_updates"
                    );
                    const parsed = raw ? JSON.parse(raw) : {};
                    const nextPayload = {
                      status: storeStatusDraft.status,
                      title: storeStatusDraft.title.trim(),
                      body: storeStatusDraft.body.trim(),
                      mediaType: storeStatusDraft.mediaType,
                      mediaUrl: storeStatusDraft.mediaUrl.trim(),
                      updatedAt: new Date().toISOString(),
                    };
                    const nextMap = {
                      ...parsed,
                      ...(backendStoreId
                        ? { [String(backendStoreId)]: nextPayload }
                        : {}),
                    };
                    window.localStorage.setItem(
                      "blipout_store_status_updates",
                      JSON.stringify(nextMap)
                    );
                    showToast("Street Status updated for customers.", "success");
                  } catch {
                    showToast("Could not save store status update.", "error");
                  }
                }}
                className="rounded-2xl bg-[#4f46e5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd]"
              >
                Publish status update
              </button>
            </div>
          </div>
        </div>
        <div ref={payoutSectionRef} className="mt-4 rounded-2xl border border-[#4f46e5]/10 bg-white p-5 shadow-sm">
          <p className="font-semibold text-[#131b2e]">{tx("Bank &amp; withdrawal details")}</p>
          <p className="mt-1 text-sm text-[#464555]">
            Order payments are credited to your BlipOut wallet automatically — no bank setup needed to receive payments. Add your bank or UPI details here to request withdrawals.
          </p>
          <div className="mt-3 inline-flex rounded-full bg-[#edf9f1] px-3 py-1 text-xs font-semibold text-[#1f8f4f]">
            {payoutSetup?.payoutSetupStatus === "active" ? "Bank details saved" : "Bank details optional"}
          </div>
          <div className="mt-4 space-y-3">
            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                Razorpay linked account id
              </label>
              <input
                type="text"
                placeholder="acc_xxxxxxxxxxxxx"
                value={storeSettings.razorpayRouteAccountId || payoutSetup?.razorpayRouteAccountId || ""}
                onChange={(e) =>
                  setStoreSettings((prev) => ({
                    ...prev,
                    razorpayRouteAccountId: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                UPI ID
              </label>
              <input
                type="text"
                placeholder="yourname@upi"
                value={storeSettings.upiId || ""}
                onChange={(e) =>
                  setStoreSettings((prev) => ({
                    ...prev,
                    upiId: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                Account holder name
              </label>
              <input
                type="text"
                placeholder="Full name as per bank"
                value={storeSettings.accountName || ""}
                onChange={(e) =>
                  setStoreSettings((prev) => ({
                    ...prev,
                    accountName: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                  Bank account number
                </label>
                <input
                  type="text"
                  placeholder={payoutSetup?.payoutBankAccountLast4 ? `Saved ending ${payoutSetup.payoutBankAccountLast4}` : "Account number"}
                  value={storeSettings.bankAccountNumber || ""}
                  onChange={(e) =>
                    setStoreSettings((prev) => ({
                      ...prev,
                      bankAccountNumber: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#464555]">
                  IFSC
                </label>
                <input
                  type="text"
                  placeholder={payoutSetup?.payoutIfscLast4 ? `Saved ending ${payoutSetup.payoutIfscLast4}` : "IFSC"}
                  value={storeSettings.ifsc || ""}
                  onChange={(e) =>
                    setStoreSettings((prev) => ({
                      ...prev,
                      ifsc: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                />
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-xl bg-[#f2f3ff] px-4 py-3">
            <p className="text-xs font-medium text-[#464555]">
              Your UPI ID or bank account is used when you request a withdrawal from your BlipOut wallet. Razorpay linked account ID is optional — only needed if you use Razorpay Route.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSavePayoutSetup}
            disabled={isSavingPayoutSetup}
            className="mt-4 rounded-2xl bg-[#4f46e5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSavingPayoutSetup ? "Saving..." : "Save bank details"}
          </button>
        </div>
        <WithdrawalRequestPanel walletBalance={ownerWalletBalance} lockedBalance={ownerLockedBalance} payoutSetup={payoutSetup} storeOwnerRole="store_owner" />
        <div className="mt-4 rounded-2xl border border-[#4f46e5]/10 bg-white p-5">
          <p className="font-semibold text-[#131b2e]">{tx("Reservation requests")}</p>
          <p className="mt-1 text-sm text-[#464555]">
            Customers can reserve low-stock or sold-out items so your team can keep them aside.
          </p>
          <div className="mt-4 space-y-3">
            {ownerReservations.length ? ownerReservations.map((reservation) => (
              <div key={reservation.id} className="rounded-xl border border-[#131b2e]/10 px-4 py-3">
                <p className="font-semibold text-[#131b2e]">{reservation.product_name}</p>
                <p className="mt-1 text-sm text-[#464555]">
                  {reservation.customer_name || "Customer"} reserved {reservation.quantity} · stock now {reservation.product_stock_qty}
                </p>
              </div>
            )) : (
              <p className="rounded-xl bg-[#faf8ff] px-4 py-3 text-sm text-[#464555]">
                No reservation requests yet.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
          <h2 className="text-2xl sm:text-3xl font-bold">{tx("Store Settings")}</h2>
          <Button
            className="w-full bg-[#4f46e5] text-white hover:bg-[#3525cd] sm:w-auto"
            onClick={handleSaveStoreSettings}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 sm:h-5 sm:w-5 mr-1 sm:mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
            {tx("Save Changes")}
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Store Information */}
          <Card ref={storeInfoSectionRef} className="overflow-hidden border-[#4f46e5]/10 bg-white shadow-[0_18px_45px_rgba(79,70,229,0.08)] lg:col-span-2">
            <CardHeader>
              <CardTitle>{tx("Store Information")}</CardTitle>
              <CardDescription>
                Manage your store's basic information
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="storeName">{tx("Store Name")}</Label>
                  <Input
                    id="storeName"
                    value={storeSettings.name}
                    onChange={handleSettingsChange}
                    name="name"
                    className="h-10 sm:h-12 text-sm sm:text-base"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">{tx("Phone Number")}</Label>
                  <Input
                    id="phone"
                    value={storeSettings.phone}
                    onChange={handleSettingsChange}
                    name="phone"
                    className="h-10 sm:h-12 text-sm sm:text-base"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">{tx("Email Address")}</Label>
                <Input
                  id="email"
                  type="email"
                  value={storeSettings.email}
                  onChange={handleSettingsChange}
                  name="email"
                  className="h-10 sm:h-12 text-sm sm:text-base"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">{tx("Store Address")}</Label>
                <Input
                  id="address"
                  value={storeSettings.address}
                  onChange={handleSettingsChange}
                  name="address"
                  className="h-10 sm:h-12 text-sm sm:text-base"
                />
              </div>

              <div className="rounded-2xl border border-[#4f46e5]/10 bg-[#faf8ff] p-4">
                {storeSettings.vendorType === "BIG_STORE" ? (
                  <>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <Label htmlFor="gstRegistered">{tx("GST registered Big Store")}</Label>
                        <p className="mt-1 text-xs text-[#464555]">
                          Enable this only when this Big Store must show GST on invoices.
                        </p>
                      </div>
                      <Switch
                        id="gstRegistered"
                        checked={Boolean(storeSettings.gstRegistered)}
                        onCheckedChange={(checked) =>
                          setStoreSettings((prev) => ({ ...prev, gstRegistered: checked }))
                        }
                      />
                    </div>
                    {storeSettings.gstRegistered ? (
                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="gstin">{tx("GSTIN")}</Label>
                          <Input
                            id="gstin"
                            name="gstin"
                            value={storeSettings.gstin || ""}
                            onChange={handleSettingsChange}
                            placeholder="22AAAAA0000A1Z5"
                            className="h-10 sm:h-12 text-sm sm:text-base"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="billingAddress">{tx("Billing address")}</Label>
                          <Input
                            id="billingAddress"
                            name="billingAddress"
                            value={storeSettings.billingAddress || ""}
                            onChange={handleSettingsChange}
                            placeholder="Use store address if same"
                            className="h-10 sm:h-12 text-sm sm:text-base"
                          />
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div>
                    <p className="text-sm font-semibold text-[#131b2e]">{tx("GST registration")}</p>
                    <p className="mt-1 text-xs text-[#464555]">
                      GST details are available only for Big Stores. Kirana stores stay non-GST unless reclassified.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="operatingHours">{tx("Operating Hours")}</Label>
                  <Input
                    id="operatingHours"
                    value={storeSettings.operatingHours}
                    onChange={handleSettingsChange}
                    name="operatingHours"
                    className="h-10 sm:h-12 text-sm sm:text-base"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="deliveryRadius">
                    Delivery Radius (km): {storeSettings.deliveryRadius}
                  </Label>
                  <div className="rounded-2xl border border-[#4f46e5]/10 bg-[#faf8ff] p-3 shadow-sm sm:p-4">
                    <div className="flex items-center justify-between mb-2 sm:mb-3">
	                      <span className="text-xs font-medium text-[#131b2e] sm:text-sm">
                        {storeSettings.deliveryRadius === 0
                          ? "Disabled"
                          : `Current: ${storeSettings.deliveryRadius} km`}
                      </span>
                      <Badge
                        className={`text-xs py-0.5 px-2 sm:text-sm sm:py-1 sm:px-3 ${
                          storeSettings.deliveryRadius === 0
                            ? "bg-rose-500 text-white"
	                            : storeSettings.deliveryRadius > 5
	                              ? "bg-[#4f46e5] text-white"
	                              : "bg-[#e2e7ff] text-[#3525cd]"
                        }`}
                      >
                        {storeSettings.deliveryRadius === 0
                          ? "Disabled"
                          : storeSettings.deliveryRadius > 5
                            ? "Extended"
                            : "Limited"}
                      </Badge>
                    </div>
                    <div className="flex items-center">
                      <Input
                        id="deliveryRadius"
                        type="range"
                        min="0"
                        max="20"
                        step="1"
                        value={storeSettings.deliveryRadius}
                        onChange={handleSettingsChange}
                        name="deliveryRadius"
	                        className="w-full accent-[#4f46e5]"
                      />
                    </div>
	                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#ece8ff] sm:mt-3">
                      <div
                        className={`h-2 ${
                          storeSettings.deliveryRadius === 0
                            ? "bg-rose-500"
                            : storeSettings.deliveryRadius > 5
	                              ? "bg-[#4f46e5]"
	                              : "bg-[#7c43ab]"
                        }`}
                        style={{
                          width: `${(storeSettings.deliveryRadius / 20) * 100}%`,
                        }}
                      ></div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      {storeSettings.deliveryRadius === 0
                        ? "Delivery service is disabled. Map and orders will be hidden."
                        : `Offering delivery within ${storeSettings.deliveryRadius} km radius`}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Profile */}
          <Card className="overflow-hidden border-[#4f46e5]/10 bg-white shadow-[0_18px_45px_rgba(79,70,229,0.08)]">
            <CardHeader>
              <CardTitle>{tx("Store Profile")}</CardTitle>
              <CardDescription>{tx("Manage your account details")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-[24px] border border-[#4f46e5]/10 bg-[#faf8ff] p-5">
                <div className="flex flex-col items-center text-center">
                  <Avatar className="h-20 w-20 border-4 border-white shadow-[0_12px_24px_rgba(79,70,229,0.18)] sm:h-24 sm:w-24">
                    <AvatarImage src={storeSettings.logoUrl || ""} />
                    <AvatarFallback className="bg-[#4f46e5] text-xl font-semibold text-white">
                      {ownerInitial}
                    </AvatarFallback>
                  </Avatar>
                  <h3 className="mt-4 text-xl font-semibold text-[#131b2e]">
                    {ownerDisplayName}
                  </h3>
                  <p className="text-sm text-[#464555]">{ownerEmail}</p>
                  <div className="mt-4 grid w-full grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-[#4f46e5]/10 bg-white px-3 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#777587]">
                        Role
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#131b2e]">
                        Store owner
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#4f46e5]/10 bg-white px-3 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#777587]">
                        Access
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#131b2e]">
                        Operational
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div ref={storeBrandingSectionRef} className="space-y-3 rounded-[24px] border border-[#4f46e5]/10 bg-[#faf8ff] p-4">
                <StoreAssetUploadField
                  id="storeLogoUpload"
                  label="Store logo"
                  description="JPEG, PNG, or WebP under 2MB."
                  previewUrl={storeSettings.logoUrl}
                  isUploading={storeAssetUploadState.logo}
                  onFileSelect={(file) => handleStoreAssetUpload("logo", file)}
                  previewClassName="mx-auto h-24 w-24 rounded-full object-cover"
                />
                <StoreAssetUploadField
                  id="storeBannerUpload"
                  label="Store banner"
                  description="Shown on customer-facing store surfaces."
                  previewUrl={storeSettings.bannerUrl}
                  isUploading={storeAssetUploadState.banner}
                  onFileSelect={(file) => handleStoreAssetUpload("banner", file)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="fullName">{tx("Full Name")}</Label>
                <Input
                  id="fullName"
                  value={ownerDisplayName}
                  readOnly
                  className="h-10 sm:h-12 text-sm sm:text-base"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="userEmail">{tx("Email Address")}</Label>
                <Input
                  id="userEmail"
                  value={ownerEmail}
                  readOnly
                  className="h-10 sm:h-12 text-sm sm:text-base"
                />
              </div>

              <Button
                variant="outline"
                className="w-full h-10 sm:h-12 text-sm sm:text-base"
                onClick={() => {
                  setPasswordForm({
                    currentPassword: "",
                    newPassword: "",
                    confirmPassword: "",
                  });
                  setShowPasswordModal(true);
                }}
              >
                Change Password
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Application Settings */}
        <Card className="border-[#4f46e5]/10 bg-white shadow-[0_18px_45px_rgba(79,70,229,0.08)]">
          <CardHeader>
            <CardTitle>{tx("Application Settings")}</CardTitle>
            <CardDescription>
              Configure your dashboard preferences
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
	                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#4f46e5]/10 bg-[#faf8ff] p-4">
                  <div className="space-y-0.5">
                    <Label
                      htmlFor="notifications"
                      className="text-sm sm:text-base"
                    >
                      {tx("Push Notifications")}
                    </Label>
	                    <p className="text-xs text-[#464555] sm:text-sm">
                      Receive notifications for new orders and updates
                    </p>
                  </div>
                  <Switch
                    id="notifications"
                    checked={storeSettings.notifications}
                    onCheckedChange={(checked) =>
                      setStoreSettings((prev) => ({
                        ...prev,
                        notifications: checked,
                      }))
                    }
                    name="notifications"
                  />
                </div>

	                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#4f46e5]/10 bg-[#faf8ff] p-4">
                  <div className="space-y-0.5">
                    <Label
                      htmlFor="autoAccept"
                      className="text-sm sm:text-base"
                    >
                      Auto-Accept Orders
                    </Label>
	                    <p className="text-xs text-[#464555] sm:text-sm">
                      Automatically accept new orders when inventory is
                      available
                    </p>
                  </div>
                  <Switch
                    id="autoAccept"
                    checked={storeSettings.autoAccept}
                    onCheckedChange={(checked) =>
                      setStoreSettings((prev) => ({
                        ...prev,
                        autoAccept: checked,
                      }))
                    }
                    name="autoAccept"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-sm sm:text-base">
                    Default Dashboard View
                  </Label>
                  <Select defaultValue="dashboard">
	                  <SelectTrigger className="h-10 border-[#4f46e5]/10 bg-white text-sm sm:h-12 sm:text-base">
                      <SelectValue placeholder="Select default view" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dashboard">{tx("Main Dashboard")}</SelectItem>
                      <SelectItem value="inventory">
                        {tx("Inventory Management")}
                      </SelectItem>
                      <SelectItem value="settings">{tx("Settings")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm sm:text-base">
                    Currency Format
                  </Label>
                  <Select defaultValue="inr">
	                  <SelectTrigger className="h-10 border-[#4f46e5]/10 bg-white text-sm sm:h-12 sm:text-base">
                      <SelectValue placeholder="Select currency format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inr">{tx("Indian Rupee (₹)")}</SelectItem>
                      <SelectItem value="usd">{tx("US Dollar ($)")}</SelectItem>
                      <SelectItem value="eur">{tx("Euro (€)")}</SelectItem>
                      <SelectItem value="gbp">{tx("British Pound (£)")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm sm:text-base">{tx("Date Format")}</Label>
                  <Select defaultValue="dd-mm-yyyy">
	                  <SelectTrigger className="h-10 border-[#4f46e5]/10 bg-white text-sm sm:h-12 sm:text-base">
                      <SelectValue placeholder="Select date format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dd-mm-yyyy">{tx("DD-MM-YYYY")}</SelectItem>
                      <SelectItem value="mm-dd-yyyy">{tx("MM-DD-YYYY")}</SelectItem>
                      <SelectItem value="yyyy-mm-dd">{tx("YYYY-MM-DD")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <Separator />

            <div className="space-y-4">
              <h3 className="text-base sm:text-lg font-medium">
                Data Management
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    className="h-10 w-full border-[#4f46e5]/15 bg-white text-sm text-[#131b2e] hover:bg-[#faf8ff] sm:h-12 sm:text-base"
                    onClick={() => {
                      const allOrders = [...orders, ...completedOrdersList];
                      if (!allOrders.length) return;
                      const header = ["Order Number","Customer","Status","Items","Total (\u20b9)","Payment Method","Date"].join(",");
                      const rows = allOrders.map((o) => [
                        o.orderNumber || o.id,
                        (o.customer || o.customerName || "Customer").replace(/,/g," "),
                        o.status,
                        o.quantity || "",
                        Number(o.price || o.grandTotal || 0).toFixed(2),
                        (o.paymentMethod || "").replace(/,/g," "),
                        o.createdAt ? new Date(o.createdAt).toLocaleDateString("en-IN") : "",
                      ].join(","));
                      const csv = [header,...rows].join("\n");
                      const blob = new Blob([csv],{type:"text/csv"});
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${(storeName||"store").replace(/\s+/g,"-").toLowerCase()}-orders-${new Date().toISOString().slice(0,10)}.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <FileText size={15} className="mr-1.5" />
                    Export Store Data
                  </Button>
                  <p className="text-center text-xs text-[#464555]">
                    Download all orders as CSV
                  </p>
                </div>
                <div className="space-y-2">
                  <Button
                    variant="outline"
	                    className="h-10 w-full border-[#4f46e5]/15 bg-white text-sm text-[#131b2e] hover:bg-[#faf8ff] sm:h-12 sm:text-base"
                  >
                    Backup Settings
                  </Button>
	                  <p className="text-center text-xs text-[#464555]">
                    Create a backup of your current store settings
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

      </div>
    );
  };

  // Global keyboard shortcuts for store owner
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.isContentEditable) return;

      switch (e.key) {
        case "/":
        case "c":
          e.preventDefault();
          setOwnerChatOpen((prev) => !prev);
          break;
        case "d":
          setActiveTab("dashboard");
          break;
        case "i":
          setActiveTab("inventory");
          break;
        case "s":
          setActiveTab("settings");
          break;
        case "Escape":
          setOwnerChatOpen(false);
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab, ordersTab]);

  const renderOrdersContent = () => {
    const ownerLoading = isLoading;
    const pendingOrders = orders.filter((o) =>
      o.status === "Pending" || o.status === "pending"
    );
    const activeOwnerOrders = orders.filter((o) =>
      ["confirmed", "Confirmed", "preparing", "Preparing", "ready_for_pickup", "Ready for Pickup"].includes(o.status)
    );
    const recentCompleted = completedOrdersList
      .filter(
        (o) =>
          new Date(o.createdAt || o.created_at || 0) >=
          new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      )
      .slice(0, 20);

    return (
      <div className="space-y-6 p-4 sm:p-6">
        {storeSettings.isOpen === false && (
          <div className="mx-0 mt-2 flex flex-col gap-3 rounded-2xl border border-[#fbbf24]/30 bg-[#fef3c7] px-4 py-3 sm:mx-4 sm:flex-row sm:items-center">
            <AlertTriangle size={16} className="shrink-0 text-[#92400e]" />
            <p className="text-sm font-medium text-[#92400e]">
              Your store is currently closed. Customers cannot place orders.
            </p>
            <button
              type="button"
              onClick={() => handleStoreVisibilityToggle(true)}
              disabled={!backendOnline || !backendStoreId || isStoreVisibilitySaving}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#4f46e5] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#3525cd] disabled:cursor-not-allowed disabled:opacity-55 sm:ml-auto"
            >
              {isStoreVisibilitySaving ? "Opening..." : "Open store"}
            </button>
          </div>
        )}
        {ownerLoading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="shimmer h-4 w-1/2 rounded-full" />
                <div className="mt-2 shimmer h-3 w-1/3 rounded-full" />
                <div className="mt-4 shimmer h-8 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : null}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Pending", value: pendingOrders.length, color: "border border-[#4f46e5]/10 bg-white text-[#131b2e] shadow-sm" },
            { label: "Active", value: activeOwnerOrders.length, color: "border border-[#4f46e5]/10 bg-white text-[#1f8f4f] shadow-sm" },
            {
              label: "Done today",
              value: completedOrdersList.filter((o) => {
                const d = new Date(o.createdAt || o.created_at || 0);
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                return d >= today;
              }).length,
              color: "border border-[#4f46e5]/10 bg-white text-[#4f46e5] shadow-sm",
            },
          ].map((s) => (
            <div key={s.label} className={`rounded-2xl px-4 py-3 text-center ${s.color}`}>
              <p className="text-2xl font-bold">{s.value}</p>
              <p className="mt-0.5 text-xs font-medium">{s.label}</p>
            </div>
          ))}
        </div>

        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
            Needs action
          </p>
          {pendingOrders.length === 0 ? (
            <div className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-8 text-center">
              <p className="text-sm font-medium text-[#464555]">
                No pending orders · Your store is ready
              </p>
            </div>
          ) : (
            pendingOrders.map((order) => (
              <div
                key={order.id}
                className="mb-3 rounded-2xl border border-[#ead9c5] bg-[#fff8f0] px-4 py-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#131b2e]">
                      {order.customer || "Customer"}
                    </p>
                    <p className="mt-0.5 text-sm text-[#464555]">
                      {(order.items || []).slice(0, 3).map((i) => i.name || i.item).join(", ")}
                      {(order.items || []).length > 3 ? ` +${(order.items || []).length - 3} more` : ""}
                    </p>
                    <p className="mt-1 text-xs text-[#777587]">
                      {order.totalAmount || order.amount || ""}
                      {order.createdAt || order.created_at
                        ? ` · ${Math.round(
                            (Date.now() - new Date(order.createdAt || order.created_at)) / 60000
                          )} min ago`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-2">
                    <button
                      onClick={() => handleAccept(order.id)}
                      className="rounded-xl bg-[#4f46e5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3525cd]"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => handleReject(order.id)}
                      className="rounded-xl border border-[#fca5a5] bg-[#fef2f2] px-4 py-2 text-xs font-semibold text-[#dc2626] transition-colors hover:bg-[#fee2e2]"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {activeOwnerOrders.length > 0 && (
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
              In progress
            </p>
            {activeOwnerOrders.map((order) => (
              <div
                key={order.id}
                className="mb-3 rounded-2xl border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#131b2e]">
                      {order.customer || "Customer"}
                    </p>
                    <p className="mt-0.5 text-xs text-[#464555]">{order.status}</p>
                  </div>
                  {(order.status === "confirmed" ||
                    order.status === "Confirmed" ||
                    order.status === "preparing" ||
                    order.status === "Preparing") && (
                    <button
                      onClick={async () => {
                        try {
                          await updateBackendOrderStatus(
                            order.backendOrderId || order.id,
                            { status: "ready_for_pickup", note: "Order ready for pickup." },
                            "store_owner"
                          );
                          await refreshOwnerDashboard();
                        } catch (e) {
                          showToast("Could not update order status.", "error");
                        }
                      }}
                      className="shrink-0 rounded-xl bg-[#131b2e] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#283044]"
                    >
                      Mark Ready
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
            Completed · Last 7 days
          </p>
          {recentCompleted.length === 0 ? (
            <p className="text-sm text-[#777587]">{tx("No completed orders in the last 7 days.")}</p>
          ) : (
            recentCompleted.map((order) => (
              <div
                key={order.id}
                className="mb-2 flex items-center justify-between rounded-xl border border-[#4f46e5]/8 bg-white px-4 py-3 text-sm"
              >
                <span className="max-w-[60%] truncate font-medium text-[#131b2e]">
                  {order.customer || "Customer"}
                </span>
                <span className="text-[#464555]">{order.totalAmount || order.amount || ""}</span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  // Main render function - renders the appropriate content based on activeTab
  const renderMainContent = () => {
    switch (activeTab) {
      case "dashboard":
        return renderDashboardContent();
      case "orders":
        return renderOrdersContent();
      case "inventory":
        return renderInventoryContent();
      case "settings":
        return renderSettingsContent();
      default:
        return renderDashboardContent();
    }
  };

  if (pendingStoreData) {
    return (
      <StoreApprovalPending
        store={pendingStoreData}
        onRefresh={syncOwnerBackendData}
        refreshing={loading}
      />
    );
  }

  return (
    <div className="store-owner-dashboard min-h-screen max-w-[100vw] overflow-x-hidden bg-[linear-gradient(180deg,#f2f3ff_0%,#eef1ff_100%)] font-['Instrument_Sans',sans-serif] text-[#171b1a] safe-area-inset-bottom touch-manipulation">
      <AppShellTopBar
        rightContent={(
          <>
            <button
              type="button"
              onClick={() => setIsSidebarOpen((open) => !open)}
              className="flex size-11 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white text-[#131b2e]"
              aria-label="Toggle menu"
              aria-expanded={isSidebarOpen}
            >
              <Menu size={18} />
            </button>
            <button
              type="button"
              onClick={() => setOwnerChatOpen(true)}
              className="flex size-11 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white text-[#131b2e]"
              aria-label="Open assistant"
            >
              <MessageSquare size={18} />
            </button>
            <button
              type="button"
              onClick={() => setShowNotificationPanel((open) => !open)}
              className="relative flex size-11 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white text-[#131b2e]"
              aria-label="Notifications"
            >
              <Bell size={18} />
              {notificationCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#4f46e5] px-1 text-[10px] font-bold text-white">
                  {notificationCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className="flex size-11 items-center justify-center rounded-full bg-[#e2e7ff] text-[#4f46e5]"
              aria-label="Store settings"
            >
              <User size={19} />
            </button>
          </>
        )}
      />
      {isMobile && showNotificationPanel && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px] sm:hidden"
            onClick={() => setShowNotificationPanel(false)}
          />
          <Card className="fixed left-3 right-3 top-[74px] z-50 overflow-hidden rounded-[1.4rem] border border-[#4f46e5]/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(245,246,250,0.94))] shadow-[0_24px_60px_rgba(30,22,51,0.16)] sm:hidden">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base font-semibold">{tx("Notifications")}</CardTitle>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={markAllNotificationsAsRead}
                    className="h-8 px-3 py-1 text-xs"
                  >
                    {tx("Mark all read")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowNotificationPanel(false)}
                    className="h-8 w-8"
                    aria-label="Close notifications"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="max-h-[65vh] overflow-y-auto p-0 scrollbar-thin">
              {systemNotifications.length > 0 ? (
                <div>
                  {systemNotifications.map((notification) => (
                    <div
                      key={notification.id}
                      className={`p-3 ${
                        notification.read ? "" : "bg-[#f5f2ff]"
                      } border-b ${theme.border}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          className={`mt-0.5 rounded-full p-1.5 text-xs text-white ${
                            notification.type === "maintenance"
                              ? "bg-rose-500"
                              : notification.type === "weather"
                                ? "bg-amber-500"
                                : notification.type === "system"
                                  ? "bg-orange-500"
                                  : "bg-green-500"
                          }`}
                        >
                          {notification.type === "maintenance" && "MT"}
                          {notification.type === "weather" && "WX"}
                          {notification.type === "system" && "SY"}
                          {notification.type === "order" && "OR"}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className={`text-xs font-medium ${notification.priority === "high" ? "text-rose-500" : ""}`}>
                            {notification.title}
                          </h4>
                          <p className="text-xs text-muted-foreground">{notification.message}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{notification.time}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-muted-foreground">
                  <p className="text-xs">{tx("No notifications")}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
      {/* Header - Mobile Optimized */}
      <header className="safe-area-inset-top sticky top-0 z-40 hidden border-b border-[#131b2e]/8 bg-[rgba(245,246,250,0.92)] px-3 py-2 shadow-[0_18px_45px_rgba(30,22,51,0.08)] backdrop-blur-xl sm:block sm:p-4">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex flex-1 items-center">
            <Button
              variant="ghost"
              size="icon"
              className="mr-2 flex h-12 w-12 items-center justify-center touch-manipulation transition-colors active:bg-[#ece8ff]"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              aria-label="Toggle sidebar"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 sm:h-6 sm:w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </Button>
            <button
              onClick={() => setActiveTab("dashboard")}
              className="flex min-w-0 items-center truncate rounded-xl px-2 py-1 transition-colors hover:bg-[#e2e7ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
              aria-label="Go to store dashboard"
            >
              <div className="flex min-w-0 items-center gap-4">
                <BlipOutWordmark className="scale-[0.68] origin-left sm:scale-[0.76]" />
                <div className="min-w-0">
                    <h1 className="truncate text-base font-bold text-[#131b2e] sm:text-xl md:text-2xl">
                      {getDashboardGreeting(ownerDisplayName, "owner")}
                    </h1>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xs font-medium text-[#464555] sm:text-sm">
                      {storeName}
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        backendOnline
                          ? "bg-[#ece8ff] text-[#3525cd]"
                          : "bg-[#fff1ef] text-[#c04b3e]"
                      }`}
                    >
                      {ownerBackendStatusLabel}
                    </span>
                    <span
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        storeSettings.isOpen !== false
                          ? "bg-[#edf9f1] text-[#1f8f4f]"
                          : "bg-[#fef3c7] text-[#92400e]"
                      }`}
                      onClick={() => setActiveTab("settings")}
                    >
                      {storeSettings.isOpen !== false ? "Open" : "Closed"}
                    </span>
                    <span className="hidden text-[11px] font-medium text-[#777587] sm:inline">
                      {ownerLastSyncedLabel}
                    </span>
                  </div>
                </div>
              </div>
            </button>
          </div>
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:gap-3">
            <div className="hidden sm:block">
              <LanguageSwitcher />
            </div>
            <Button
              variant="ghost"
              onClick={refreshOwnerDashboard}
              className="hidden rounded-full border border-[#4f46e5]/14 bg-white px-3 py-2 text-xs font-semibold text-[#3525cd] shadow-sm hover:bg-[#f4f1ff] sm:flex"
            >
              {tx("Refresh")}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setOwnerChatOpen(true)}
              className="relative flex h-12 w-12 items-center justify-center touch-manipulation transition-colors active:bg-[#ece8ff]"
              aria-label="Open assistant"
            >
              <MessageSquare className="h-5 w-5 sm:h-6 sm:w-6" />
            </Button>
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowNotificationPanel(!showNotificationPanel)}
                className="relative flex h-12 w-12 items-center justify-center touch-manipulation transition-colors active:bg-[#ece8ff]"
                aria-label="Notifications"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                  />
                </svg>
                {notificationCount > 0 && (
                  <span className="absolute top-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-[#4f46e5] text-xs font-bold text-white shadow-sm">
                    {notificationCount}
                  </span>
                )}
              </Button>

              {showNotificationPanel && (
                <>
                  {/* Backdrop overlay */}
                  <div
                    className="fixed inset-0 z-40 bg-transparent"
                    onClick={() => setShowNotificationPanel(false)}
                  ></div>

                  <Card className="absolute right-0 z-50 mt-2 w-[95vw] max-w-[95vw] overflow-hidden rounded-[1.4rem] border border-[#4f46e5]/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(245,246,250,0.94))] shadow-[0_24px_60px_rgba(30,22,51,0.12)] sm:w-80 sm:max-w-[calc(100vw-2rem)]">
                    <CardHeader className="pb-2 sm:pb-3">
                      <div className="flex justify-between items-center">
                  <CardTitle className="text-base font-semibold sm:text-lg">
                          {tx("Notifications")}
                        </CardTitle>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={markAllNotificationsAsRead}
                          className="h-8 text-xs sm:text-sm py-1 px-3"
                        >
                          {tx("Mark all read")}
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="max-h-[70vh] sm:max-h-72 overflow-y-auto p-0 scrollbar-thin">
                      {systemNotifications.length > 0 ? (
                        <div>
                          {systemNotifications.map((notification) => (
                            <div
                              key={notification.id}
                              className={`p-3 sm:p-4 ${
                                notification.read ? "" : "bg-[#f5f2ff]"
                              } border-b ${theme.border} hover:bg-[#e2e7ff]`}
                            >
                              <div className="flex items-start">
                                <div
                                  className={`mt-1 mr-2 sm:mr-3 p-1.5 sm:p-2 rounded-full ${
                                    notification.type === "maintenance"
                                      ? "bg-rose-500"
                                      : notification.type === "weather"
                                        ? "bg-amber-500"
                                        : notification.type === "system"
                                          ? "bg-orange-500"
                                          : "bg-green-500"
                                  } text-white text-xs`}
                                >
                                  {notification.type === "maintenance" && "MT"}
                                  {notification.type === "weather" && "WX"}
                                  {notification.type === "system" && "SY"}
                                  {notification.type === "order" && "OR"}
                                </div>
                                <div>
                                  <h4
                                    className={`font-medium text-xs sm:text-sm ${
                                      notification.priority === "high"
                                        ? "text-rose-500"
                                        : ""
                                    }`}
                                  >
                                    {notification.title}
                                  </h4>
                                  <p className="text-xs text-muted-foreground">
                                    {notification.message}
                                  </p>
                                  <p className="text-xs mt-1 text-muted-foreground">
                                    {notification.time}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-4 text-center text-muted-foreground">
                          <p className="text-xs sm:text-sm">{tx("No notifications")}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
            <div className="flex items-center space-x-1 sm:space-x-2">
                <Avatar className="h-10 w-10 border-2 border-[#eadfd1] shadow-sm sm:h-12 sm:w-12">
                <AvatarImage src="" />
                <AvatarFallback className="bg-[#4f46e5] text-base font-bold text-white sm:text-lg">
                  {ownerInitial}
                </AvatarFallback>
              </Avatar>
              <div className="hidden md:block">
                <p className="text-sm sm:text-base font-medium">
                  {ownerDisplayName}
                </p>
                <p className="text-xs text-[#464555] sm:text-sm">{tx("Store")}</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content with Sidebar */}
      <div className="relative flex">
        {isMobile && isSidebarOpen ? (
          <button
            type="button"
            aria-label="Close sidebar"
            className="fixed inset-0 z-30 bg-[#131b2e]/30 backdrop-blur-sm md:hidden"
            onClick={() => setIsSidebarOpen(false)}
          />
        ) : null}
        {/* Sidebar */}
        <div
          className={`${
            isSidebarOpen ? "w-64" : "w-0 md:w-12 lg:w-16"
          } ${
            isMobile
              ? "fixed left-0 top-[69px] z-40 h-[calc(100vh-69px)] overflow-y-auto"
              : "min-h-[calc(100vh-56px)] sm:min-h-[calc(100vh-64px)]"
          } bg-[linear-gradient(180deg,#f2f3ff_0%,#eef1ff_100%)] shadow-[18px_0_45px_rgba(30,22,51,0.05)] transition-all duration-300 ${
            isMobile && !isSidebarOpen ? "hidden" : ""
          }`}
        >
          {isSidebarOpen ? (
            renderSidebarContent()
          ) : (
            <div className="p-2 sm:p-4 space-y-2 hidden md:block">
              <Button
                variant={activeTab === "dashboard" ? "default" : "ghost"}
                className="w-full p-2 sm:p-3 justify-center"
                onClick={() => setActiveTab("dashboard")}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                  />
                </svg>
              </Button>

              <Button
                variant={activeTab === "orders" ? "default" : "ghost"}
                className="w-full p-2 sm:p-3 justify-center"
                onClick={() => setActiveTab("orders")}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2 M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  />
                </svg>
              </Button>

              <Button
                variant={activeTab === "inventory" ? "default" : "ghost"}
                className="w-full p-2 sm:p-3 justify-center"
                onClick={() => setActiveTab("inventory")}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                  />
                </svg>
              </Button>

              <Button
                variant={activeTab === "settings" ? "default" : "ghost"}
                className="w-full p-2 sm:p-3 justify-center"
                onClick={() => setActiveTab("settings")}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                </svg>
              </Button>

              <Separator className="my-3 sm:my-4" />

              <Button
                variant="outline"
                className="mb-2 w-full justify-center gap-2 border-red-200 bg-red-50 p-2 text-xs font-semibold text-red-700 hover:bg-red-100 sm:p-3"
                onClick={() => navigate(ROUTES.DELETE_ACCOUNT)}
              >
                Delete Store Account
              </Button>

              <Button
                variant="destructive"
                className="w-full justify-center bg-[#efe0d2] p-2 text-[#171b1a] hover:bg-[#e7d3c2] sm:p-3"
                onClick={async () => {
                  try {
                    await signOut();
                    navigate(ROUTES.HOME);
                  } catch (err) {
                    console.error(err);
                  }
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                  />
                </svg>
              </Button>
            </div>
          )}
        </div>

        {/* Main Content */}
        <div className="flex-1">
          <div className="mx-auto w-full max-w-[1600px] p-3 pb-20 sm:p-6 sm:pb-6 xl:px-8">
            {renderMainContent()}
          </div>
        </div>

        <MobileBottomNav
          label="Store owner mobile navigation"
          items={[
            {
              id: "orders",
              label: t("my_orders"),
              icon: (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
              ),
            },
            {
              id: "inventory",
              label: t("inventory"),
              icon: (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                </svg>
              ),
            },
            {
              id: "dashboard",
              label: t("analytics"),
              icon: (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 19V5m0 14h16M8 16V9m4 7V7m4 9v-4" />
                </svg>
              ),
            },
            {
              id: "settings",
              label: t("store_settings"),
              icon: (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              ),
            },
          ]}
          activeId={activeTab}
          onSelect={(tabId) => {
            setActiveTab(tabId);
            setIsSidebarOpen(false);
          }}
        />
      </div>

      {/* Order Details Dialog */}
      <Dialog open={showOrderDetails} onOpenChange={setShowOrderDetails}>
        <DialogContent className="max-h-[88vh] max-w-[96vw] overflow-y-auto rounded-[28px] border border-[#4f46e5]/10 bg-white p-0 shadow-2xl sm:max-w-[720px] lg:max-w-[980px]">
          <DialogHeader>
            <DialogTitle>Order #{selectedOrder?.id} Details</DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="grid grid-cols-1 gap-4 overflow-x-hidden px-4 pb-4 md:grid-cols-2 md:px-6 md:pb-6">
              <div>
                <h3 className="font-medium mb-2 text-sm">{tx("Order Information")}</h3>
                <Card className="p-4">
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">
                        Status
                      </span>
                      <Badge
                        className={getStatusBadgeColor(selectedOrder.status)}
                      >
                        {selectedOrder.status}
                      </Badge>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Type
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.type}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Priority
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.priority}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Quantity
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.quantity}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Distance
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.distance}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Price
                      </span>
                      <p className="font-medium text-sm">
                        ₹{Number(selectedOrder.price || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Created At
                      </span>
                      <p className="font-medium text-sm">
                        {new Date(selectedOrder.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">{tx("ETA")}</span>
                      <p className="font-medium text-sm">{selectedOrder.eta}</p>
                    </div>
                  </div>
                </Card>
              </div>

              {/* Payment breakdown */}
              <div>
                <h3 className="font-medium mb-2 text-sm">{tx("Payout Breakdown")}</h3>
                <Card className="p-4">
                  <div className="space-y-2 text-sm">
                    {[
                      { label: "Product subtotal", value: selectedOrder.subtotal, show: selectedOrder.subtotal > 0 },
                      { label: "Product GST", value: selectedOrder.productTaxTotal, show: selectedOrder.productTaxTotal > 0 },
                      { label: "BlipOut commission", value: -selectedOrder.vendorCommission, show: selectedOrder.vendorCommission > 0, negative: true },
                      { label: "TCS — GST (Sec. 52)", value: -selectedOrder.tcsGstAmount, show: selectedOrder.tcsGstAmount > 0, negative: true, legal: true },
                      { label: "TCS — IT (Sec. 194-O)", value: -selectedOrder.tcsItAmount, show: selectedOrder.tcsItAmount > 0, negative: true, legal: true },
                    ].map((row) => row.show && (
                      <div key={row.label} className="flex justify-between">
                        <span className={`text-muted-foreground text-xs ${row.legal ? "italic" : ""}`}>{row.label}</span>
                        <span className={`font-semibold text-xs ${row.negative ? "text-red-600" : "text-[#131b2e]"}`}>
                          {row.negative ? "−" : "+"}₹{Math.abs(row.value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                    <div className="border-t border-[#131b2e]/8 pt-2 flex justify-between">
                      <span className="text-xs font-black text-[#131b2e]">{tx("Net payout")}</span>
                      <span className="text-xs font-black text-[#4f46e5]">
                        ₹{Number(selectedOrder.storePayoutAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    {(selectedOrder.tcsGstAmount > 0 || selectedOrder.tcsItAmount > 0) && (
                      <p className="mt-1 text-[10px] leading-relaxed text-[#777587]">
                        TCS amounts are collected by BlipOut and remitted to the relevant tax authority. You may claim credit in your GST or IT returns.
                      </p>
                    )}
                  </div>
                </Card>
              </div>

              <div>
                <h3 className="font-medium mb-2 text-sm">
                  Customer Information
                </h3>
                <Card className="p-4">
                  <div className="space-y-2">
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Name
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.customer}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Phone
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.customerPhone || "N/A"}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Address
                      </span>
                      <p className="font-medium text-sm">
                        {formatAddress(selectedOrder.address, "N/A")}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Special Instructions
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.specialInstructions || "None"}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Location
                      </span>
                      <p className="font-medium text-xs">
                        {selectedOrder.location
                          ? `Lat: ${selectedOrder.location[0].toFixed(6)}, Long: ${selectedOrder.location[1].toFixed(6)}`
                          : "Coordinates not available"}
                      </p>
                    </div>
                  </div>
                </Card>

                {selectedOrder.location ? (
                <div className="mt-4 h-40">
                  <Suspense
                    fallback={
                      <div className="h-full flex items-center justify-center bg-gray-100 rounded-md">
                        <Loader2 className="h-8 w-8 animate-spin text-[#2b3939]" />
                      </div>
                    }
                  >
                    <MapContainer
                      center={selectedOrder.location}
                      zoom={15}
                      style={{ height: "100%", width: "100%" }}
                      zoomControl={false}
                      zoomAnimation={false}
                      markerZoomAnimation={false}
                      fadeAnimation={false}
                      scrollWheelZoom={false}
                      doubleClickZoom={false}
                      touchZoom={false}
                      boxZoom={false}
                      keyboard={false}
                      key={`order-map-${selectedOrder.id}`}
                    >
                      <Marker position={centerPosition}>
                        <Popup>{tx("Your Store")}</Popup>
                      </Marker>
                      <Marker
                        position={selectedOrder.location}
                      >
                        <Popup>
                          <div className="text-black text-sm">
                            <p className="font-bold">{tx("Delivery Destination")}</p>
                            <p>Customer: {selectedOrder.customer}</p>
                            <p>Address: {formatAddress(selectedOrder.address, "N/A")}</p>
                          </div>
                        </Popup>
                      </Marker>
                      <Polyline
                        positions={[centerPosition, selectedOrder.location]}
                        pathOptions={{
                          color:
                            selectedOrder.priority === "High"
                              ? "#f43f5e" // rose-500
                              : selectedOrder.priority === "Medium"
                                ? "#f97316" // orange-500
                                : "#16a34a", // green-600
                          weight:
                            selectedOrder.priority === "High"
                              ? 4
                              : selectedOrder.priority === "Medium"
                                ? 3
                                : 2,
                          dashArray:
                            selectedOrder.priority === "High" ? "" : "5,10",
                        }}
                      />
                    </MapContainer>
                  </Suspense>
                </div>
                ) : null}
              </div>

              <div className="md:col-span-2 grid grid-cols-1 gap-4 overflow-x-hidden lg:grid-cols-3">
                <Card className="min-w-0 p-4 lg:col-span-1">
                  <h3 className="font-medium text-sm text-[#2b3939]">{tx("Order conversation")}</h3>
                  <div className="mt-3 space-y-2 max-h-52 overflow-y-auto">
                    {isOrderDetailLoading ? (
                      <p className="text-sm text-muted-foreground">{tx("Loading messages…")}</p>
                    ) : orderDetailState.comments.length ? (
                      orderDetailState.comments.map((comment) => (
                        <div key={comment.id || comment.created_at} className="my-1 flex items-start gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#4f46e5] text-xs font-bold text-white">
                            {(comment.sender_name || comment.sender_role || "U").charAt(0).toUpperCase()}
                          </div>
                          <div className="max-w-[85%] rounded-2xl rounded-tl-none bg-[#e2e7ff] px-3 py-2">
                            <p className="text-sm text-[#131b2e]">{comment.message || comment.text}</p>
                            <p className="mt-0.5 text-[10px] text-[#777587]">
                              {comment.created_at
                                ? new Date(comment.created_at).toLocaleTimeString("en-IN", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : ""}
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="flex flex-col items-center justify-center py-6 text-center">
                        <MessageSquare className="h-7 w-7 text-[#4f46e5]/30" />
                        <p className="mt-2 text-sm font-medium text-[#131b2e]">{tx("No messages yet")}</p>
                        <p className="mt-1 text-xs text-[#464555]">{tx("Send a note to the customer below.")}</p>
                      </div>
                    )}
                  </div>
                  <Textarea
                    value={orderCommentDraft}
                    onChange={(event) => setOrderCommentDraft(event.target.value)}
                    placeholder="Reply to the customer or add a delivery note."
                    className="mt-3 min-h-24"
                  />
                  <Button
                    className="mt-3 w-full"
                    onClick={handleSubmitOwnerComment}
                    disabled={!orderCommentDraft.trim() || isSubmittingOrderComment}
                  >
                    {isSubmittingOrderComment ? "Sending..." : "Send message"}
                  </Button>
                </Card>

                <Card className="min-w-0 p-4 lg:col-span-1">
                  <h3 className="font-medium text-sm text-[#2b3939]">{tx("Delivery proofs")}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Upload pickup, package, and handover proof for internal delivery verification. Customers never see these photos.
                  </p>
                  <div className="mt-3 grid gap-2">
                    {[
                      ["pickup_photo", "Pickup"],
                      ["package_photo", "Package"],
                      ["handover_photo", "Handover"],
                    ].map(([value, label]) => (
                      <label
                        key={value}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[#d9c9bb] bg-[#fffaf4] px-3 py-3 text-sm text-[#2b3939] transition hover:bg-white"
                      >
                        <span>{label} proof</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) {
                              handleUploadProof(value, file);
                            }
                            event.target.value = "";
                          }}
                        />
                        <span className="text-xs text-[#7a665b]">{tx("Upload")}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
	                    {orderDetailState.proofs.length ? (
	                      orderDetailState.proofs.map((proof) => {
                          const proofUrl = resolveAssetUrl(proof.file_url);
                          return (
	                        <a
	                          key={proof.id}
	                          href={proofUrl || "#"}
	                          target="_blank"
	                          rel="noreferrer"
	                          className="flex items-center justify-between rounded-xl bg-[#f8f6f0] px-3 py-2 text-sm text-[#2b3939]"
                        >
	                          <span>{String(proof.proof_type || "proof").replaceAll("_", " ")}</span>
	                          <span className="text-xs text-[#7a665b]">{tx("View")}</span>
	                        </a>
	                      );
                        })
                    ) : (
                      <div className="flex flex-col items-center justify-center py-6 text-center">
                        <ImageOff className="h-7 w-7 text-[#4f46e5]/30" />
                        <p className="mt-2 text-sm font-medium text-[#131b2e]">{tx("No proofs yet")}</p>
                        <p className="mt-1 text-xs text-[#464555]">{tx("Upload pickup or handover photos below.")}</p>
                      </div>
                    )}
                  </div>
                  {isUploadingProof ? (
                    <p className="mt-2 text-xs text-[#7a665b]">{tx("Uploading proof…")}</p>
                  ) : null}
                </Card>

                <Card className="min-w-0 p-4 lg:col-span-1">
                  <h3 className="font-medium text-sm text-[#2b3939]">{tx("Dispute status")}</h3>
                  {orderDetailState.dispute ? (
                    <>
                      <div className="mt-3 rounded-xl bg-[#f8f6f0] px-3 py-3">
                        <p className="text-sm font-medium text-[#2b3939]">
                          {String(orderDetailState.dispute.status || "opened").replaceAll("_", " ")}
                        </p>
                        <p className="mt-1 break-words text-sm text-[#6c5b52]">
                          {orderDetailState.dispute.description || "A dispute is attached to this order."}
                        </p>
                      </div>
                      <div className="mt-3 space-y-2 max-h-32 overflow-y-auto">
                        {orderDetailState.disputeMessages.length ? (
                          orderDetailState.disputeMessages.map((message) => (
                            <div key={message.id || message.created_at} className="rounded-xl border border-[#eee1d6] bg-white px-3 py-2">
                              <p className="text-xs font-semibold uppercase tracking-wide text-[#7a665b]">
                                {message.sender_name || "Update"}
                              </p>
                              <p className="mt-1 break-words text-sm text-[#2b3939]">{message.message}</p>
                            </div>
                          ))
                        ) : (
                          <div className="flex flex-col items-center justify-center py-6 text-center">
                            <ShieldOff className="h-7 w-7 text-[#4f46e5]/30" />
                            <p className="mt-2 text-sm font-medium text-[#131b2e]">{tx("No replies yet")}</p>
                            <p className="mt-1 text-xs text-[#464555]">{tx("Add a clarification or resolution note below.")}</p>
                          </div>
                        )}
                      </div>
                      <Textarea
                        value={disputeReplyDraft}
                        onChange={(event) => setDisputeReplyDraft(event.target.value)}
                        placeholder="Add a clarification or resolution note."
                        className="mt-3 min-h-20 w-full"
                      />
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <Button
                          variant="outline"
                          onClick={handleSubmitDisputeReply}
                          disabled={!disputeReplyDraft.trim()}
                        >
                          Reply
                        </Button>
                        <Button
                          className="bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                          onClick={() => handleResolveSelectedDispute("resolved_for_store")}
                          disabled={isResolvingDispute}
                        >
                          Resolve
                        </Button>
                        <Button
                          variant="outline"
                          className="border-rose-200 text-rose-700 hover:bg-rose-50"
                          onClick={() => handleResolveSelectedDispute("rejected")}
                          disabled={isResolvingDispute}
                        >
                          Reject
                        </Button>
                      </div>
                    </>
                  ) : (
                    <p className="mt-3 text-sm text-muted-foreground">
                      No dispute is linked to this order right now.
                    </p>
                  )}
                </Card>
              </div>
            </div>
          )}
          <DialogFooter className="flex justify-end gap-2 flex-wrap">
            <Button
              variant="outline"
              onClick={() => handleDownloadInvoice(selectedOrder)}
              className="text-sm sm:text-base py-1 sm:py-2 px-2 sm:px-4"
            >
              <FileText size={15} className="mr-1.5" />
              Tax invoice
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowOrderDetails(false)}
              className="text-sm sm:text-base py-1 sm:py-2 px-2 sm:px-4"
            >
              Close
            </Button>

            {selectedOrder?.status === "Pending" && (
              <>
                <Button
                  className={`${theme.secondary} text-sm sm:text-base py-1 sm:py-2 px-2 sm:px-4`}
                  onClick={() => {
                    handleAccept(selectedOrder.id);
                    setShowOrderDetails(false);
                  }}
                  disabled={availableProducts <= 0}
                >
                  Accept Order
                </Button>
                <Button
                  variant="outline"
                  className={`${theme.accentText} text-sm sm:text-base py-1 sm:py-2 px-2 sm:px-4`}
                  onClick={() => {
                    handleReject(selectedOrder.id);
                    setShowOrderDetails(false);
                  }}
                >
                  Reject Order
                </Button>
              </>
            )}

            {selectedOrder?.status === "Accepted" && (
              <Button
                className="bg-amber-100 text-amber-900 hover:bg-amber-200 text-sm sm:text-base py-1 sm:py-2 px-2 sm:px-4"
                onClick={() => {
                  handleAdvanceOrderStage(selectedOrder.id, "Preparing");
                  setShowOrderDetails(false);
                }}
              >
                Mark Preparing
              </Button>
            )}

            {selectedOrder?.status === "Preparing" && (
              <Button
                className="bg-sky-100 text-sky-900 hover:bg-sky-200 text-sm sm:text-base py-1 sm:py-2 px-2 sm:px-4"
                onClick={() => {
                  handleAdvanceOrderStage(selectedOrder.id, "Ready for Pickup");
                  setShowOrderDetails(false);
                }}
              >
                Ready for Pickup
              </Button>
            )}

          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Location Details Dialog */}
      <Dialog open={showLocationDetails} onOpenChange={setShowLocationDetails}>
        <DialogContent className="sm:max-w-[600px] max-w-[95vw] bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              {selectedLocation?.type ? (
                <span className="mr-2 rounded-full bg-[#e2e7ff] px-2 py-0.5 text-xs font-semibold uppercase text-[#4f46e5]">
                  {selectedLocation.type}
                </span>
              ) : null}
              {selectedLocation?.name}
            </DialogTitle>
          </DialogHeader>
          {selectedLocation && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Card className="p-4">
                  <h3 className="font-medium mb-2 text-sm">
                    Basic Information
                  </h3>
                  <div className="space-y-2">
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Type
                      </span>
                      <p className="font-medium text-sm capitalize">
                        {selectedLocation.type}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Description
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.description}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Address
                      </span>
                      <p className="font-medium text-sm">
                        {formatAddress(selectedLocation.address)}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Contact Person
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.contactPerson}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Phone
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.phone}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Operating Hours
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.operatingHours}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Staff
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.staff} employees
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Established
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.establishedYear}
                      </p>
                    </div>
                  </div>

                  {/* Special Fields based on location type */}
                  {selectedLocation.type === "entrepreneur" && (
                    <div className="mt-4">
                      <h3
                        className={`font-medium mb-2 text-sm ${theme.accentText}`}
                      >
                        Business Partner Details
                      </h3>
                      <div className="space-y-2">
                        {selectedLocation.startups && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Startups Incubated
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.startups}
                            </p>
                          </div>
                        )}
                        {selectedLocation.fundingRaised && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Funding Raised
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.fundingRaised}
                            </p>
                          </div>
                        )}
                        {selectedLocation.successStories && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Success Stories
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.successStories.join(", ")}
                            </p>
                          </div>
                        )}
                        {selectedLocation.studentsEnrolled && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Trainees Enrolled
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.studentsEnrolled}
                            </p>
                          </div>
                        )}
                        {selectedLocation.specialization && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Specialization
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.specialization}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedLocation.type === "research" && (
                    <div className="mt-4">
                      <h3
                        className={`font-medium mb-2 text-sm ${theme.warningText}`}
                      >
                        Research Metrics
                      </h3>
                      <div className="space-y-2">
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Current Projects
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.currentProjects}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Publications
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.publications}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Patents
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.patents}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedLocation.type === "supplier" && (
                    <div className="mt-4">
                      <h3 className="font-medium mb-2 text-sm">
                        Supplier Details
                      </h3>
                      <div className="space-y-2">
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Production Capacity
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.productionCapacity}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Models
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.models}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Export Markets
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.exportMarkets.join(", ")}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              </div>

              <div className="space-y-4">
                <Card className="p-4">
                  <h3 className="font-medium mb-2 text-sm">{tx("Capabilities")}</h3>
                  <ul className="space-y-1">
                    {selectedLocation.capabilities.map((capability, index) => (
                      <li key={index} className="flex items-center text-sm">
                        <span className={`mr-2 ${theme.primaryText}`}>✓</span>
                        <span>{capability}</span>
                      </li>
                    ))}
                  </ul>
                </Card>

                <div className="h-40">
                  <Suspense
                    fallback={
                      <div className="h-full flex items-center justify-center bg-gray-100 rounded-md">
                        <Loader2 className="h-8 w-8 animate-spin text-[#2b3939]" />
                      </div>
                    }
                  >
                    <MapContainer
                      center={selectedLocation.location}
                      zoom={15}
                      style={{ height: "100%", width: "100%" }}
                      zoomControl={false}
                      zoomAnimation={false}
                      markerZoomAnimation={false}
                      fadeAnimation={false}
                      scrollWheelZoom={false}
                      doubleClickZoom={false}
                      touchZoom={false}
                      boxZoom={false}
                      keyboard={false}
                      key={`location-map-${selectedLocation.id}`}
                    >
                      <Marker position={centerPosition}>
                        <Popup>{tx("Your Store")}</Popup>
                      </Marker>
                      <Marker
                        position={selectedLocation.location}
                        icon={selectedLocation.icon}
                      >
                        <Popup>
                          <div className="text-black text-sm">
                            <p className="font-bold">{selectedLocation.name}</p>
                            <p>{selectedLocation.description}</p>
                            <p className="text-xs mt-1">
                              {formatAddress(selectedLocation.address)}
                            </p>
                          </div>
                        </Popup>
                      </Marker>
                      <Polyline
                        positions={[centerPosition, selectedLocation.location]}
                        pathOptions={{
                          color: "#f97316", // orange-500
                          weight: 3,
                          dashArray: "5,10",
                        }}
                      />
                    </MapContainer>
                  </Suspense>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    className="text-xs sm:text-sm py-1 sm:py-2 h-9 sm:h-10"
                  >
                    Schedule Meeting
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs sm:text-sm py-1 sm:py-2 h-9 sm:h-10"
                  >
                    Call {selectedLocation.contactPerson.split(" ")[0]}
                  </Button>
                  {selectedLocation.type === "entrepreneur" && (
                    <Button
                      size="sm"
                      className={`${theme.warning} text-xs sm:text-sm py-1 sm:py-2 h-9 sm:h-10`}
                    >
                      Partnership Opportunities
                    </Button>
                  )}
                  {selectedLocation.type === "service" && (
                    <Button
                      size="sm"
                      className={`${theme.accent} text-xs sm:text-sm py-1 sm:py-2 h-9 sm:h-10`}
                    >
                      Schedule Maintenance
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowLocationDetails(false)}
              className="text-sm sm:text-base py-1 sm:py-2 px-3 sm:px-4"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Business Partner Modal */}
      <Dialog open={showPartnerModal} onOpenChange={setShowPartnerModal}>
        <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto bg-white max-w-[95vw]">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <span className="mr-2 rounded-full bg-[#e2e7ff] px-2 py-0.5 text-xs font-semibold text-[#4f46e5]">BP</span>
              Retail Business Partners
            </DialogTitle>
            <DialogDescription>
              Connect with partners in your retail ecosystem
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <h3 className={`font-medium mb-2 text-sm ${theme.accentText}`}>
                Innovation Partners
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mb-4">
                Connect with these entrepreneurs to explore collaboration
                opportunities and grow your store business.
              </p>
              <ScrollArea className="h-96">
                <div className="space-y-2">
                  {entrepreneurs.map((entrepreneur) => (
                    <Card
                      key={entrepreneur.id}
                      className="p-3 cursor-pointer hover:bg-accent transition-colors"
                      onClick={() => {
                        setSelectedLocation(entrepreneur);
                        setShowPartnerModal(false);
                        setShowLocationDetails(true);
                      }}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-medium text-xs sm:text-sm">
                            {entrepreneur.name}
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            {entrepreneur.description}
                          </p>
                        </div>
                        <div className="rounded-full bg-rose-500 px-2 py-1 text-xs font-semibold text-white">
                          BP
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        <span>Staff: {entrepreneur.staff}</span>
                        <span className="mx-1">•</span>
                        <span>Est. {entrepreneur.establishedYear}</span>
                      </div>
                      <div className="mt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-7 w-full"
                        >
                          View Details
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            </div>

            <div className="md:col-span-2 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4">
                  <div className="flex items-center mb-2">
                    <div className="p-2 rounded-full bg-orange-500 text-white mr-2 text-xs">
                      💡
                    </div>
                    <h4 className="font-medium text-sm">{tx("Innovation Hubs")}</h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    These centers foster new retail technologies and
                    applications through research, incubation, and testing
                    facilities.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Badge variant="outline" className="text-xs">
                      LocalEats
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      FreshGoods
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      UrbanMarket
                    </Badge>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center mb-2">
                    <div className="p-2 rounded-full bg-green-500 text-white mr-2 text-xs">
                      🍃
                    </div>
                    <h4 className="font-medium text-sm">
                      Sustainable Solutions
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Partners developing eco-friendly retail solutions, including
                    organic products and recycled packaging.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Badge variant="outline" className="text-xs">
                      EcoStore
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      GreenPackage
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      LocalHarvest
                    </Badge>
                  </div>
                </Card>
              </div>

              <Card className="p-4">
                <h4 className="font-medium mb-2 text-sm">
                  Upcoming Retailer Events
                </h4>
                <Table>
                  <TableBody>
                    <TableRow>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            Marketplace Readiness Review
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Scheduled after approval
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          Register
                        </Button>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            Retail Business Pitch Competition
                          </p>
                          <p className="text-xs text-muted-foreground">
                            June 5, 2025 • RetailVision Innovations HQ
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          Register
                        </Button>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            Retail Technology Workshop
                          </p>
                          <p className="text-xs text-muted-foreground">
                            July 15, 2025 • Retail Academy
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          Register
                        </Button>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </Card>

              <Card className="p-4">
                <h4 className="font-medium mb-2 text-sm">
                  Partnership Opportunities
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <Card className="p-3 text-center bg-[#f8f6f0]">
                    <p className="font-medium text-sm">{tx("Product Collaboration")}</p>
                    <p className={`text-xs mt-1 ${theme.primaryText}`}>
                      Joint product development
                    </p>
                  </Card>
                  <Card className="p-3 text-center bg-purple-200">
                    <p className="font-medium text-sm">{tx("Staff Training")}</p>
                    <p className={`text-xs mt-1 ${theme.secondaryText}`}>
                      Skill development program
                    </p>
                  </Card>
                  <Card className="p-3 text-center bg-blue-200">
                    <p className="font-medium text-sm">
                      Technology Integration
                    </p>
                    <p className={`text-xs mt-1 ${theme.warningText}`}>
                      Access partner innovations
                    </p>
                  </Card>
                  <Card className="p-3 text-center bg-[#f8f6f0]">
                    <p className="font-medium text-sm">{tx("Business Investment")}</p>
                    <p className={`text-xs mt-1 ${theme.accentText}`}>
                      Fund promising ventures
                    </p>
                  </Card>
                </div>
              </Card>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowPartnerModal(false)}
              className="text-sm sm:text-base py-1 sm:py-2 px-3 sm:px-4"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Password Modal */}
      <Dialog open={showPasswordModal} onOpenChange={setShowPasswordModal}>
        <DialogContent className="sm:max-w-[400px] max-w-[95vw] bg-white">
          <DialogHeader className="border-b border-gray-200 pb-4">
            <DialogTitle className="text-[#2b3939]">
              Change Password
            </DialogTitle>
            <DialogDescription className="text-gray-600">
              Update your password to secure your account
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {passwordError && (
              <div className="bg-rose-50 text-rose-600 p-3 rounded-md text-xs sm:text-sm border border-rose-200 mb-4">
                {passwordError}
              </div>
            )}

            <div className="space-y-2">
              <Label
                htmlFor="currentPassword"
                className="text-[#2b3939] text-sm sm:text-base"
              >
                Current Password
              </Label>
              <Input
                id="currentPassword"
                name="currentPassword"
                type="password"
                value={passwordForm.currentPassword}
                onChange={handlePasswordChange}
                className="border-gray-200 h-9 sm:h-10 text-sm sm:text-base"
              />
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="newPassword"
                className="text-[#2b3939] text-sm sm:text-base"
              >
                New Password
              </Label>
              <Input
                id="newPassword"
                name="newPassword"
                type="password"
                value={passwordForm.newPassword}
                onChange={handlePasswordChange}
                className="border-gray-200 h-9 sm:h-10 text-sm sm:text-base"
              />
              <p className="text-xs text-gray-600">
                Password must be at least 8 characters long
              </p>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="confirmPassword"
                className="text-[#2b3939] text-sm sm:text-base"
              >
                Confirm New Password
              </Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                value={passwordForm.confirmPassword}
                onChange={handlePasswordChange}
                className="border-gray-200 h-9 sm:h-10 text-sm sm:text-base"
              />
            </div>
          </div>

          <DialogFooter className="pt-4 border-t border-gray-200 flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setShowPasswordModal(false)}
              className="border-gray-200 text-sm sm:text-base py-1 sm:py-2 px-3 sm:px-4"
            >
              Cancel
            </Button>
            <Button
              onClick={handlePasswordSubmit}
              className="bg-[#2b3939] hover:bg-[#1e2a2a] text-white px-4 sm:px-6 text-sm sm:text-base py-1 sm:py-2"
            >
              Update Password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* {tx("Add Product")} Modal */}
      <Dialog open={showAddProductModal} onOpenChange={setShowAddProductModal}>
        <DialogContent className="max-h-[90vh] max-w-[96vw] overflow-y-auto overflow-x-hidden border border-white/12 bg-[linear-gradient(180deg,#f7f8fc_0%,#eef0f9_100%)] sm:max-w-[860px] lg:max-w-[980px]">
          <DialogHeader className="border-b border-[#131b2e]/10 pb-4">
            <DialogTitle className="text-xl font-bold text-[#131b2e] sm:text-2xl">
              Add a Product
            </DialogTitle>
            <DialogDescription className="text-sm text-[#464555] sm:text-base">
              Start with a quick note, voice clip, or camera photo. We&apos;ll help shape it into a clean listing.
            </DialogDescription>
          </DialogHeader>

          <Tabs value={addProductTab} onValueChange={setAddProductTab} className="mt-2 min-w-0">
            <div className="mb-5 rounded-[28px] border border-[#131b2e]/10 bg-white/80 p-4 shadow-[0_16px_40px_rgba(30,22,51,0.08)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-xl">
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#4f46e5]/10 px-3 py-1 text-xs font-semibold text-[#4f46e5]">
                    <Sparkles className="size-3.5" />
                    Smart product draft
                  </div>
                  <h3 className="mt-3 text-lg font-semibold text-[#131b2e]">
                    Tell BlipOut what you&apos;re adding
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-[#464555]">
                    Type in English or your local language. You can also speak the product out loud or snap a quick photo for the preview.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleVoiceToProduct(newProduct.localLanguage)}
                    disabled={productVoiceLoading}
                    title="Speak product details — AI fills all fields"
                  >
                    {productVoiceLoading ? (
                      <Loader2 className="size-4 animate-spin text-[#e74c3c]" />
                    ) : (
                      <Mic className="size-4" />
                    )}
                    {productVoiceLoading ? "Listening…" : "Voice → Fill"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => productScanInputRef.current?.click()}
                    disabled={productImageScanLoading}
                    title="Snap or upload a photo — AI fills all fields"
                  >
                    {productImageScanLoading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Camera className="size-4" />
                    )}
                    {productImageScanLoading ? "Scanning…" : "Scan & Fill"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => startVoiceCapture("aiPrompt")}
                  >
                    <Mic className={`size-4 ${voiceCaptureTarget === "aiPrompt" ? "text-[#e74c3c]" : ""}`} />
                    {voiceCaptureTarget === "aiPrompt" ? "Listening..." : "Speak note"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => productCameraInputRef.current?.click()}
                  >
                    <Camera className="size-4" />
                    Photo only
                  </Button>
                  <Button
                    type="button"
                    onClick={handleProductAiAssist}
                    disabled={productAssistLoading}
                  >
                    {productAssistLoading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Wand2 className="size-4" />
                    )}
                    Assist me
                  </Button>
                </div>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(260px,0.65fr)]">
                <div className="space-y-3">
                  <Label htmlFor="aiPrompt" className="text-sm font-semibold text-[#131b2e]">
                    Quick product note
                  </Label>
                  <Textarea
                    id="aiPrompt"
                    name="aiPrompt"
                    value={newProduct.aiPrompt}
                    onChange={handleProductFormChange}
                    placeholder="Example: Fresh tomatoes, Telugu name too, ₹40 per kg, from local farm, bright red and good for curry."
                    className="min-h-[110px] border-[#131b2e]/10 bg-white/90 text-sm"
                  />
                  <div className="flex flex-wrap gap-2 text-xs text-[#464555]">
                    <span className="rounded-full bg-[#4f46e5]/10 px-2.5 py-1">{tx("English first")}</span>
                    <span className="rounded-full bg-[#06b6d4]/10 px-2.5 py-1">{tx("Local name optional")}</span>
                    <span className="rounded-full bg-[#2ecc71]/10 px-2.5 py-1">{tx("Price per unit")}</span>
                  </div>
                </div>

                <div className="rounded-[24px] border border-[#131b2e]/10 bg-[linear-gradient(180deg,#283044_0%,#131b2e_100%)] p-4 text-[#faf8ff]">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Languages className="size-4" />
                    Local language
                  </div>
                  <Select
                    value={newProduct.localLanguage}
                    onValueChange={(value) =>
                      setNewProduct((prev) => ({ ...prev, localLanguage: value }))
                    }
                  >
                    <SelectTrigger className="mt-3 border-white/10 bg-white/10 text-white">
                      <SelectValue placeholder="Choose language" />
                    </SelectTrigger>
                    <SelectContent>
                      {OWNER_LANGUAGE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-3 text-xs leading-5 text-white/72">
                    English stays primary for the listing. The local-language name is optional and helpful for your store team.
                  </p>
                </div>
              </div>

              <input
                ref={productCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleAddProductImage}
              />
              <input
                ref={productScanInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleProductImageScan}
              />
            </div>

            <TabsList className="mb-4 grid w-full grid-cols-3 bg-white/70">
              <TabsTrigger
                value="basic"
                className="py-2 text-xs sm:text-sm md:text-base"
              >
                Basic Info
              </TabsTrigger>
              <TabsTrigger
                value="details"
                className="py-2 text-xs sm:text-sm md:text-base"
              >
                Details
              </TabsTrigger>
              <TabsTrigger
                value="storage"
                className="py-2 text-xs sm:text-sm md:text-base"
              >
                Storage & Display
              </TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="p-1">
              <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="name" className="text-xs font-medium sm:text-sm md:text-base">
                      Product Name <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="name"
                      name="name"
                      value={newProduct.name}
                      onChange={handleProductFormChange}
                      placeholder="Fresh Apples"
                      className="h-10 border-[#131b2e]/10 bg-white"
                    />
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="localName" className="text-xs font-medium sm:text-sm md:text-base">
                        Local-language name
                      </Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => startVoiceCapture("localName")}
                      >
                        <Mic className={`size-3.5 ${voiceCaptureTarget === "localName" ? "text-[#e74c3c]" : ""}`} />
                        Speak
                      </Button>
                    </div>
                    <Input
                      id="localName"
                      name="localName"
                      value={newProduct.localName}
                      onChange={handleProductFormChange}
                      placeholder="Optional local-language name"
                      className="h-10 border-[#131b2e]/10 bg-white"
                    />
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="category" className="text-xs font-medium sm:text-sm md:text-base">
                      Category <span className="text-rose-500">*</span>
                    </Label>
                    <Select
                      value={newProduct.category}
                      onValueChange={(value) =>
                        setNewProduct((prev) => ({ ...prev, category: value }))
                      }
                    >
                      <SelectTrigger className="h-10 border-[#131b2e]/10 bg-white">
                        <SelectValue placeholder="Select a category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Produce">{tx("Produce")}</SelectItem>
                        <SelectItem value="Dairy">{tx("Dairy")}</SelectItem>
                        <SelectItem value="Bakery">{tx("Bakery")}</SelectItem>
                        <SelectItem value="Beverages">{tx("Beverages")}</SelectItem>
                        <SelectItem value="Confectionery">
                          Confectionery
                        </SelectItem>
                        <SelectItem value="Grains">{tx("Grains")}</SelectItem>
                        <SelectItem value="Oils">{tx("Oils")}</SelectItem>
                        <SelectItem value="Sweeteners">{tx("Sweeteners")}</SelectItem>
                        <SelectItem value="Other">{tx("Other")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="description" className="text-xs font-medium sm:text-sm md:text-base">
                      Description
                    </Label>
                    <Textarea
                      id="description"
                      name="description"
                      value={newProduct.description}
                      onChange={handleProductFormChange}
                      placeholder="Brief description of the product"
                      className="min-h-[82px] border-[#131b2e]/10 bg-white text-xs sm:text-sm md:text-base"
                    />
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="price" className="text-xs font-medium sm:text-sm md:text-base">
                      Price per unit (₹) <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="price"
                      name="price"
                      inputMode="decimal"
                      value={newProduct.price}
                      onChange={handleProductFormChange}
                      placeholder="120"
                      className="h-10 border-[#131b2e]/10 bg-white"
                    />
                    <p className="text-xs text-[#464555]">
                      Keep this as the base price for one kg, one litre, one piece, or your selected unit.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1 sm:space-y-2">
                      <Label htmlFor="gstMode" className="text-xs font-medium sm:text-sm md:text-base">
                        GST mode
                      </Label>
                      <Select
                        value={newProduct.gstMode}
                        onValueChange={(value) =>
                          setNewProduct((prev) => ({ ...prev, gstMode: value }))
                        }
                      >
                        <SelectTrigger className="h-10 border-[#131b2e]/10 bg-white">
                          <SelectValue placeholder="GST mode" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="no_gst">{tx("No GST")}</SelectItem>
                          <SelectItem value="gst_included">{tx("GST included")}</SelectItem>
                          <SelectItem value="gst_extra">{tx("GST extra")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1 sm:space-y-2">
                      <Label htmlFor="gstRate" className="text-xs font-medium sm:text-sm md:text-base">
                        GST rate %
                      </Label>
                      <Input
                        id="gstRate"
                        name="gstRate"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={newProduct.gstRate}
                        onChange={handleProductFormChange}
                        disabled={newProduct.gstMode === "no_gst"}
                        className="h-10 border-[#131b2e]/10 bg-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="supplier" className="text-xs font-medium sm:text-sm md:text-base">
                      Supplier
                    </Label>
                    <Select
                      value={newProduct.supplier}
                      onValueChange={(value) =>
                        setNewProduct((prev) => ({ ...prev, supplier: value }))
                      }
                    >
                      <SelectTrigger className="h-10 border-[#131b2e]/10 bg-white">
                        <SelectValue placeholder="Select a supplier" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Other">{tx("Other")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="barcode" className="text-xs font-medium sm:text-sm md:text-base">
                      Barcode
                    </Label>
                    <Input
                      id="barcode"
                      name="barcode"
                      value={newProduct.barcode}
                      onChange={handleProductFormChange}
                      placeholder="Enter barcode or leave empty"
                      className="h-10 border-[#131b2e]/10 bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[90px_1fr]">
                    <div className="space-y-1 sm:space-y-2">
                      <Label htmlFor="emoji" className="text-xs font-medium sm:text-sm md:text-base">
                        Emoji
                      </Label>
                      <Input
                        id="emoji"
                        name="emoji"
                        value={newProduct.emoji}
                        onChange={handleProductFormChange}
                        placeholder="🥫"
                        maxLength={2}
                        className="h-10 border-[#131b2e]/10 bg-white text-center text-lg"
                      />
                    </div>
                    <div className="space-y-1 sm:space-y-2">
                      <Label htmlFor="imageUrl" className="text-xs font-medium sm:text-sm md:text-base">
                        Product image
                      </Label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          id="imageUrl"
                          name="imageUrl"
                          value={newProduct.imageUrl}
                          onChange={handleProductFormChange}
                          placeholder="Paste image URL or use camera"
                          className="h-10 border-[#131b2e]/10 bg-white text-xs sm:text-sm md:text-base"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="shrink-0"
                          onClick={() => productCameraInputRef.current?.click()}
                        >
                          <Camera className="size-4" />
                          Capture
                        </Button>
                      </div>
                      {newProduct.photoFileName ? (
                        <p className="text-xs text-[#464555]">
                          Attached photo: {newProduct.photoFileName}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="details" className="p-1">
              <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="stockLevel" className="text-xs font-medium text-[#131b2e] sm:text-sm md:text-base">
                      Initial Stock Level (%)
                    </Label>
                    <div className="rounded-2xl border border-[#131b2e]/10 bg-white p-3 shadow-sm sm:p-4">
                      <div className="flex items-center justify-between mb-1 sm:mb-2 md:mb-3">
                        <span className="text-xs font-medium text-[#131b2e] sm:text-sm">
                          Current: {newProduct.stockLevel}%
                        </span>
                        <Badge
                          className={`text-xs py-0.5 px-1.5 sm:py-0.5 sm:px-2 md:py-1 md:px-3 ${
                            parseInt(newProduct.stockLevel) > 50
                              ? "bg-[#2ecc71] text-white"
                              : parseInt(newProduct.stockLevel) > 20
                                ? "bg-[#f39c12]/15 text-[#9a6400]"
                                : "bg-rose-500 text-white"
                          }`}
                        >
                          {parseInt(newProduct.stockLevel) > 50
                            ? "In Stock"
                            : parseInt(newProduct.stockLevel) > 20
                              ? "Low Stock"
                              : "Out of Stock"}
                        </Badge>
                      </div>
                      <div className="flex items-center">
                        <Input
                          id="stockLevel"
                          name="stockLevel"
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          value={newProduct.stockLevel}
                          onChange={handleProductFormChange}
                            className="w-full accent-[#4f46e5]"
                        />
                      </div>
                      <div className="h-1.5 sm:h-2 w-full bg-[#f8f6f0] rounded-full mt-1.5 sm:mt-2 md:mt-3 overflow-hidden">
                        <div
                          className={`h-1.5 sm:h-2 ${
                            parseInt(newProduct.stockLevel) > 50
                              ? "bg-[#2ecc71]"
                              : parseInt(newProduct.stockLevel) > 20
                                ? "bg-[#f39c12]"
                                : "bg-rose-500"
                          }`}
                          style={{ width: `${newProduct.stockLevel}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="weight" className="text-xs font-medium sm:text-sm md:text-base">
                      Quantity & unit
                    </Label>
                    <div className="flex space-x-2">
                      <Input
                        id="weight"
                        name="weight"
                        value={newProduct.weight}
                        onChange={handleProductFormChange}
                        placeholder="500"
                        className="h-10 flex-grow border-[#131b2e]/10 bg-white"
                      />
                      <Select
                        value={newProduct.weightUnit}
                        onValueChange={(value) =>
                          setNewProduct((prev) => ({
                            ...prev,
                            weightUnit: value,
                          }))
                        }
                      >
                        <SelectTrigger className="h-10 w-20 border-[#131b2e]/10 bg-white sm:w-24">
                          <SelectValue placeholder="Unit" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="g">g</SelectItem>
                          <SelectItem value="kg">kg</SelectItem>
                          <SelectItem value="ml">ml</SelectItem>
                          <SelectItem value="L">L</SelectItem>
                          <SelectItem value="pc">pc</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="shelfLife" className="text-xs font-medium sm:text-sm md:text-base">
                      Shelf Life
                    </Label>
                    <Input
                      id="shelfLife"
                      name="shelfLife"
                      value={newProduct.shelfLife}
                      onChange={handleProductFormChange}
                      placeholder="14 days"
                      className="h-10 border-[#131b2e]/10 bg-white"
                    />
                  </div>

                  <div className="pt-1 sm:pt-2 md:pt-4">
                    <Label className="mb-1 block text-xs font-medium sm:mb-2 md:mb-3 sm:text-sm md:text-base">
                      Status
                    </Label>
                    <div className="grid grid-cols-3 gap-1 sm:gap-2">
                      <Badge className="justify-center bg-[#2ecc71] py-1 text-xs sm:py-1.5 sm:text-sm md:py-2">
                        In Stock
                      </Badge>
                      <Badge className="justify-center bg-[#f39c12]/15 py-1 text-xs text-[#9a6400] sm:py-1.5 sm:text-sm md:py-2">
                        Low Stock
                      </Badge>
                      <Badge className="py-1 sm:py-1.5 md:py-2 justify-center bg-rose-100 text-rose-600 text-xs sm:text-sm">
                        Out of Stock
                      </Badge>
                    </div>
                    <p className="text-xs text-gray-600 mt-2">
                      Status is automatically set based on stock level
                    </p>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="storage" className="p-1">
              <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="storageInstructions" className="text-xs font-medium sm:text-sm md:text-base">
                      Storage Instructions
                    </Label>
                    <Textarea
                      id="storageInstructions"
                      name="storageInstructions"
                      value={newProduct.storageInstructions}
                      onChange={handleProductFormChange}
                      placeholder="Store in a cool, dry place"
                      className="min-h-[80px] border-[#131b2e]/10 bg-white text-xs sm:text-sm md:text-base"
                    />
                  </div>

                  <div className="flex items-center space-x-2 pt-1 sm:pt-2">
                    <Switch
                      id="featured"
                      checked={newProduct.featured}
                      onCheckedChange={(checked) =>
                        setNewProduct((prev) => ({
                          ...prev,
                          featured: checked,
                        }))
                      }
                      className="data-[state=checked]:bg-[#4f46e5]"
                    />
                    <Label
                      htmlFor="featured"
                      className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base"
                    >
                      Feature this product on dashboard
                    </Label>
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <div className="rounded-[24px] border border-[#131b2e]/10 bg-white p-3 shadow-sm sm:p-4">
                    <h3 className="mb-2 text-xs font-medium text-[#131b2e] sm:text-sm md:text-base">
                      Product Preview
                    </h3>
                    <div className="rounded-2xl border border-[#131b2e]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-3 text-[#131b2e] sm:p-4">
                      <div className="flex items-center space-x-2 sm:space-x-3">
                        {newProduct.imageUrl ? (
                          <img
                            src={newProduct.imageUrl}
                            alt={newProduct.name || "Preview"}
                            className="h-14 w-14 rounded-lg object-cover shadow-sm"
                          />
                        ) : (
                          <div className="text-xl sm:text-2xl md:text-3xl bg-white p-1.5 sm:p-2 md:p-3 rounded-lg shadow-sm">
                            {newProduct.emoji ||
                              (newProduct.category || "Product").slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h4 className="text-xs font-medium text-[#131b2e] sm:text-sm md:text-base">
                            {newProduct.name || "Product Name"}
                          </h4>
                          <p className="text-xs text-[#464555] sm:text-sm">
                            {newProduct.category || "Category"}
                          </p>
                          {newProduct.localName ? (
                            <p className="text-xs font-medium text-[#4f46e5] sm:text-sm">
                              {newProduct.localName}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-3 rounded-2xl border border-[#131b2e]/10 bg-white p-3">
                        <div className="flex justify-between items-center mb-1 sm:mb-2">
                          <p className="text-xs font-medium text-[#131b2e] sm:text-sm">
                            Price:
                          </p>
                          <p className="text-xs sm:text-sm font-bold">
                            {newProduct.price
                              ? `₹${newProduct.price}/${newProduct.weightUnit || "unit"}`
                              : "₹0.00"}
                          </p>
                        </div>
                        <div className="flex justify-between items-center">
                          <p className="text-xs font-medium text-[#131b2e] sm:text-sm">
                            Stock Level:
                          </p>
                          <p className="text-xs sm:text-sm font-bold">
                            {newProduct.stockLevel}%
                          </p>
                        </div>
                        {newProduct.featured && (
                          <Badge className="mt-1.5 bg-[#06b6d4]/12 text-[#2370a8] hover:bg-[#06b6d4]/18 sm:mt-2 md:mt-3 text-xs sm:text-sm">
                            Featured Product
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-3 flex-col gap-2 border-t border-[#131b2e]/10 pt-4 sm:mt-4 sm:flex-row sm:pt-6">
            <Button
              variant="outline"
              onClick={() => {
                resetNewProductDraft();
                setShowAddProductModal(false);
              }}
              className="w-full sm:w-auto text-xs sm:text-sm md:text-base"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddProduct}
              className="w-full sm:w-auto px-3 text-xs sm:px-4 sm:text-sm md:px-8 md:text-base"
            >
              <ScanSearch className="size-4" />
              Add product to store
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Product Modal */}
      <Dialog
        open={showEditProductModal}
        onOpenChange={setShowEditProductModal}
      >
        <DialogContent className="sm:max-w-[700px] md:max-w-[700px] max-w-[95vw] bg-white">
          <DialogHeader className="border-b border-gray-200 pb-4">
            <DialogTitle className="text-[#2b3939] font-['Satoshi',sans-serif] text-xl sm:text-2xl font-bold">
              Edit Product
            </DialogTitle>
            <DialogDescription className="text-gray-600 text-sm sm:text-base">
              Make changes to the product information
            </DialogDescription>
          </DialogHeader>

          {selectedProduct && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 py-4">
              <div className="space-y-3 sm:space-y-4">
                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-name"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Product Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="edit-name"
                    name="name"
                    value={selectedProduct.name}
                    onChange={handleEditProductChange}
                    className="border-gray-200 bg-white focus:border-blue-300 focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base"
                  />
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-category"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Category <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    value={selectedProduct.category}
                    onValueChange={(value) =>
                      setSelectedProduct((prev) => ({
                        ...prev,
                        category: value,
                      }))
                    }
                  >
                    <SelectTrigger
                      className="border-gray-200 bg-white focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base"
                      id="edit-category"
                    >
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Produce">{tx("Produce")}</SelectItem>
                      <SelectItem value="Dairy">{tx("Dairy")}</SelectItem>
                      <SelectItem value="Bakery">{tx("Bakery")}</SelectItem>
                      <SelectItem value="Beverages">{tx("Beverages")}</SelectItem>
                      <SelectItem value="Confectionery">
                        Confectionery
                      </SelectItem>
                      <SelectItem value="Grains">{tx("Grains")}</SelectItem>
                      <SelectItem value="Oils">{tx("Oils")}</SelectItem>
                      <SelectItem value="Sweeteners">{tx("Sweeteners")}</SelectItem>
                      <SelectItem value="Other">{tx("Other")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-price"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Price (units) <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="edit-price"
                    name="price"
                    inputMode="decimal"
                    value={selectedProduct.price?.replace(/\D+/g, "") || ""}
                    onChange={(e) => {
                      const numericValue = e.target.value;
                      setSelectedProduct((prev) => ({
                        ...prev,
                        price: `${numericValue} units${prev.price?.includes("/") ? prev.price.slice(prev.price.indexOf("/")) : ""}`,
                      }));
                    }}
                    className="border-gray-200 bg-white focus:border-blue-300 focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:space-y-2">
                    <Label className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium">
                      GST mode
                    </Label>
                    <Select
                      value={selectedProduct.gstMode || "no_gst"}
                      onValueChange={(value) =>
                        setSelectedProduct((prev) => ({ ...prev, gstMode: value }))
                      }
                    >
                      <SelectTrigger className="border-gray-200 bg-white focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base">
                        <SelectValue placeholder="GST mode" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="no_gst">{tx("No GST")}</SelectItem>
                        <SelectItem value="gst_included">{tx("GST included")}</SelectItem>
                        <SelectItem value="gst_extra">{tx("GST extra")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="edit-gstRate"
                      className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                    >
                      GST rate %
                    </Label>
                    <Input
                      id="edit-gstRate"
                      name="gstRate"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={selectedProduct.gstRate || 0}
                      onChange={handleEditProductChange}
                      disabled={(selectedProduct.gstMode || "no_gst") === "no_gst"}
                      className="border-gray-200 bg-white focus:border-blue-300 focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base"
                    />
                  </div>
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-supplier"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Supplier
                  </Label>
                  <Select
                    value={selectedProduct.supplier}
                    onValueChange={(value) =>
                      setSelectedProduct((prev) => ({
                        ...prev,
                        supplier: value,
                      }))
                    }
                  >
                    <SelectTrigger
                      className="border-gray-200 bg-white focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base"
                      id="edit-supplier"
                    >
                      <SelectValue placeholder="Select a supplier" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Other">{tx("Other")}</SelectItem>
                      </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-3 sm:space-y-4">
                <div className="space-y-2">
                  <Label
                    htmlFor="edit-stockLevel"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Stock Level (%)
                  </Label>
                  <div className="p-2 sm:p-3 md:p-4 bg-white border border-gray-200 rounded-lg shadow-sm">
                    <div className="flex items-center justify-between mb-1 sm:mb-2">
                      <span className="text-xs sm:text-sm font-medium text-[#2b3939]">
                        Current: {selectedProduct.stockLevel}%
                      </span>
                      <Badge
                        className={`text-xs py-0.5 px-1.5 sm:py-0.5 sm:px-2 md:py-1 md:px-3 ${
                          selectedProduct.stockLevel > 50
                            ? "bg-[#2b3939] text-white"
                            : selectedProduct.stockLevel > 20
                              ? "bg-[#fdd6fd] text-[#060808]"
                              : "bg-rose-500 text-white"
                        }`}
                      >
                        {selectedProduct.stockLevel > 50
                          ? "In Stock"
                          : selectedProduct.stockLevel > 20
                            ? "Low Stock"
                            : "Out of Stock"}
                      </Badge>
                    </div>
                    <div className="flex items-center">
                      <Input
                        id="edit-stockLevel"
                        name="stockLevel"
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={selectedProduct.stockLevel}
                        onChange={handleEditProductChange}
                        className="w-full accent-[#2b3939]"
                      />
                    </div>
                    <div className="h-1.5 sm:h-2 w-full bg-[#f8f6f0] rounded-full mt-1.5 sm:mt-2 overflow-hidden">
                      <div
                        className={`h-1.5 sm:h-2 ${
                          selectedProduct.stockLevel > 50
                            ? "bg-[#2b3939]"
                            : selectedProduct.stockLevel > 20
                              ? "bg-[#fdd6fd]"
                              : "bg-rose-500"
                        }`}
                        style={{ width: `${selectedProduct.stockLevel}%` }}
                      ></div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-shelfLife"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Shelf Life
                  </Label>
                  <Input
                    id="edit-shelfLife"
                    name="shelfLife"
                    value={selectedProduct.shelfLife}
                    onChange={handleEditProductChange}
                    className="border-gray-200 bg-white focus:border-blue-300 focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium">
                    Product Icon
                  </Label>
                  <div className="flex justify-center items-center h-16 sm:h-20 bg-gray-100 rounded-md border border-gray-200">
                    {selectedProduct.imageUrl ? (
                      <img
                        src={selectedProduct.imageUrl}
                        alt={selectedProduct.name}
                        className="h-14 w-14 rounded-lg object-cover"
                        loading="lazy"
                        decoding="async"
                        onError={(event) => {
                          event.currentTarget.src =
                            buildInventoryEmojiPlaceholder(selectedProduct.image);
                        }}
                      />
                    ) : (
                      <div className="text-4xl sm:text-5xl">
                        {selectedProduct.image}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 text-center">
                    Add an image URL or keep the emoji fallback for the customer view
                  </p>
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-imageUrl"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Product Image URL
                  </Label>
                  <Input
                    id="edit-imageUrl"
                    name="imageUrl"
                    value={selectedProduct.imageUrl || ""}
                    onChange={handleEditProductChange}
                    className="border-gray-200 bg-white focus:border-blue-300 focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-xs sm:text-sm md:text-base"
                  />
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-product-image-upload"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Upload Product Image
                  </Label>
                  <Input
                    id="edit-product-image-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={productImageUploadLoading || !selectedProduct.backendProductId}
                    onChange={handleEditProductImageUpload}
                    className="border-gray-200 bg-white focus:border-blue-300 focus:ring-blue-300 h-10 text-xs sm:text-sm md:text-base"
                  />
                  <p className="text-xs text-gray-600">
                    {productImageUploadLoading
                      ? "Uploading image..."
                      : selectedProduct.backendProductId
                        ? "JPEG, PNG, or WebP under 2MB."
                        : "Save this product to the backend before uploading images."}
                  </p>
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label
                    htmlFor="edit-emoji"
                    className="font-['Satoshi',sans-serif] text-xs sm:text-sm md:text-base font-medium"
                  >
                    Fallback Mark
                  </Label>
                  <Input
                    id="edit-emoji"
                    name="image"
                    value={selectedProduct.image || "PK"}
                    onChange={handleEditProductChange}
                    maxLength={2}
                    className="border-gray-200 bg-white focus:border-blue-300 focus:ring-blue-300 h-8 sm:h-9 md:h-10 text-center text-lg"
                  />
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="pt-4 border-t border-gray-200 flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setShowEditProductModal(false)}
              className="border-gray-200 text-xs sm:text-sm md:text-base py-1.5 sm:py-2 px-3 sm:px-4"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveEditedProduct}
              className="bg-[#2b3939] hover:bg-[#1e2a2a] text-white px-4 sm:px-6 text-xs sm:text-sm md:text-base py-1.5 sm:py-2"
            >
              {tx("Save Changes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={ownerChatOpen} onOpenChange={setOwnerChatOpen}>
        <SheetContent
          side="right"
          className="h-full w-full overflow-y-auto border-l border-[#171b1a]/8 bg-[linear-gradient(180deg,#fffdfa_0%,#f6ede1_100%)] p-0 sm:w-[26rem]"
        >
          <SheetHeader className="border-b border-[#171b1a]/8 px-5 py-4 pr-12">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1f2b27] text-white">
                <Sparkles size={18} />
              </div>
              <div>
                <SheetTitle className="text-left text-[#171b1a]">{tx("BlipOut Assistant")}</SheetTitle>
                <SheetDescription className="text-left">
                  Ask about orders, payouts, inventory, and store flow.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div
            ref={ownerChatScrollRef}
            className="flex h-[calc(100vh-176px)] flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-5"
          >
            {ownerChatMessages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                  message.type === "user"
                    ? "ml-auto bg-[#1f2b27] text-white"
                    : "mr-auto border border-[#171b1a]/8 bg-white text-[#171b1a]"
                }`}
              >
                <p className="whitespace-pre-line">{message.text}</p>
                <p
                  className={`mt-1 text-[11px] ${
                    message.type === "user" ? "text-white/70" : "text-[#7a665b]"
                  }`}
                >
                  {message.timestamp.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            ))}
            {ownerChatLoading ? (
              <div className="mr-auto flex max-w-[88%] items-center gap-2 rounded-2xl border border-[#171b1a]/8 bg-white px-4 py-3 text-sm text-[#171b1a] shadow-sm">
                <Loader2 size={14} className="animate-spin" />
                Thinking through your store workflow...
              </div>
            ) : null}
          </div>

          <SheetFooter className="border-t border-[#171b1a]/8 bg-[#fffaf4] px-4 py-4 sm:px-5">
            <form onSubmit={handleOwnerAssistantSend} className="flex w-full gap-2">
              <Textarea
                value={ownerChatInput}
                onChange={(event) => setOwnerChatInput(event.target.value)}
                placeholder="Ask about orders, payouts, products, or store operations..."
                className="min-h-[52px] flex-1 rounded-2xl border-[#d9c9bb] bg-white"
              />
              <Button
                type="submit"
                variant="default"
                className="h-auto min-w-12 rounded-2xl px-4"
                disabled={!ownerChatInput.trim() || ownerChatLoading}
              >
                <Send size={16} />
              </Button>
            </form>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Notification Toast */}
      {notification && (
        <div
          className={`fixed bottom-4 sm:bottom-6 right-4 sm:right-6 p-3 sm:p-5 rounded-lg shadow-xl z-50 animate-in fade-in slide-in-from-bottom-5 border-2 ${
            notification.type === "success"
              ? "bg-[#2b3939] border-[#2b3939]"
              : notification.type === "error"
                ? "bg-rose-600 border-rose-700"
                : notification.type === "warning"
                  ? "bg-[#fdd6fd] border-[#f9c0f9] text-[#060808]"
                  : "bg-[#bce5ff] border-[#a0d8ff] text-[#060808]"
          } ${notification.type === "success" || notification.type === "error" ? "text-white" : "text-[#060808]"} max-w-xs sm:max-w-md`}
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="text-lg sm:text-xl">
              {notification.type === "success" && <span>✅</span>}
              {notification.type === "error" && <span>❌</span>}
              {notification.type === "warning" && <span>⚠️</span>}
              {notification.type === "info" && <span>ℹ️</span>}
            </div>
            <span className="text-sm sm:text-base font-medium">
              {notification.message}
            </span>
          </div>
        </div>
      )}

      {/* Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#faf8ff]">
          <div className="max-w-sm rounded-[1.6rem] border border-[#4f46e5]/12 bg-white p-6 text-center shadow-[0_24px_60px_rgba(79,70,229,0.12)]">
            <Loader2 className="mx-auto mb-4 h-12 w-12 animate-spin text-[#4f46e5]" />
            <h3 className="mb-2 text-xl font-bold text-[#131b2e]">
              Loading {APP_NAME}
            </h3>
            <p className="text-[#464555]">
              Setting up your store dashboard, {ownerDisplayName}...
            </p>
          </div>
        </div>
      )}
      <BackToTop />
    </div>
  );
};

const StoreOwnerDashboard = () => {
  const { user } = useUser();
  const storedRole = typeof window === "undefined" ? null : localStorage.getItem(STORAGE_KEYS.USER_ROLE);
  const role = normalizeRole(user?.role || user?.publicMetadata?.role || storedRole);

  if (role === USER_ROLES.THELA_VENDOR) return <ThelaSellerPanel />;
  return <StoreOwnerDashboardContent />;
};

export default StoreOwnerDashboard;
