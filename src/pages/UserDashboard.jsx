import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useAutoTranslate } from "@/hooks/useAutoTranslate";
import { flushSync } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { DirectionsRenderer } from "@react-google-maps/api";
import { getDistance } from "geolib";
import { Circle, MapContainer, Marker, Polyline, Popup, SetViewOnChange } from "@/components/MapPrimitives";
import { useClerk, useUser } from "@/lib/auth-hooks";
import { updateLocalAuthSnapshot } from "@/lib/auth-storage";
import { useNavigate } from "react-router-dom";
import { APP_NAME, ROUTES, STORAGE_KEYS } from "@/lib/app-config";
import {
  apiRequest,
  addOrderComment,
  getBackendHealth,
  getDisputes,
  getDisputeDetails,
  getOrders as getBackendOrders,
  getFavorites,
  getOrderDetails,
  getPublicCategories,
  getPublicProducts,
  getPublicConfig,
  getPublicServiceAreas,
  getPublicStores,
  reserveProduct,
  getReviews,
  getSessionProfile,
  getSessionBootstrap,
  getWalletTransactions,
  getNotifications,
  markNotificationsRead,
  applyCoupon,
  previewOrder,
  reorderOrder,
  createFavorite,
  createDispute,
  createReturnRequest,
  getReturnRequest,
  createOrder as createBackendOrder,
  createReview,
  deleteFavorite,
  downloadProfileExport,
  downloadOrderInvoice,
  createRazorpayPaymentLink,
  createRazorpayOrder,
  verifyStoreOrderPayment,
  isLocalApiUrl,
  sendAssistantChat,
  topupWallet,
  updateSessionProfile,
  updateOrderStatus,
  searchGeocoding,
} from "@/lib/api";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import NotInArea from "@/components/NotInArea";
import { useToast } from "@/components/toast-context";
import BackToTop from "@/components/BackToTop";
import { AppShellTopBar, MobileBottomNav, LanguageSwitcher } from "@/components/AppShell";
import { useTranslation } from "react-i18next";
import { requestPushPermission } from "@/lib/push";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { formatAddress } from "@/lib/utils";
import { resolveAssetUrl } from "@/lib/asset-url";
import { getDashboardGreeting, getFirstName } from "@/lib/greeting";
import { triggerLightHaptic } from "@/lib/haptics";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

// Improved iconography and UI elements
import {
  Moon,
  Bell,
  User,
  Store,
  ShoppingBag,
  Clock,
  MapPin,
  RotateCcw,
  Star,
  Filter,
  ChevronRight,
  ChevronLeft,
  Send,
  Search,
  ShoppingCart,
  Eye,
  Settings,
  Heart,
  Package,
  X,
  Menu,
  Home,
  Calendar,
  Sparkles,
  FileText,
  ArrowRight,
  Zap,
  MessageSquare,
  Navigation,
  ChevronDown,
  Loader,
  Calendar as CalendarIcon,
  PlusCircle,
  Share,
  Truck,
  ShieldCheck,
  Bookmark,
  Check,
  CheckCircle,
  HelpCircle,
  Info,
  RefreshCw,
  HeartPulse,
  LogOut,
  Coffee,
  ShoppingBasket,
  Mail,
  Pencil,
  ThumbsUp,
  Trash2,
  Wallet,
  Loader2,
  Mic,
  ArrowLeft,
} from "lucide-react";
import { LANGUAGE_OPTIONS, getSpeechLanguage, t, tf } from "@/lib/strings";

function getRazorpayKeyFromOrder(order) {
  const key = String(
    order?.keyId ||
      order?.key_id ||
      import.meta.env.VITE_RAZORPAY_KEY_ID ||
      "",
  ).trim();
  return /^rzp_(test|live)_[A-Za-z0-9]+$/.test(key) ? key : "";
}

function withTimeout(promise, timeoutMs, message) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = window.setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => {
    window.clearTimeout(timeoutId);
  });
}

function releaseIfCheckoutStalls(release, timeoutMs = 18000) {
  return window.setTimeout(() => {
    release();
  }, timeoutMs);
}

function redirectToRazorpayPaymentLink(shortUrl) {
  const url = String(shortUrl || "").trim();
  if (!/^https:\/\/(rzp\.io|pages\.razorpay\.com)\//.test(url)) {
    throw new Error("Razorpay did not return a valid hosted checkout link.");
  }
  window.location.assign(url);
}

const WALLET_TRANSACTION_PAGE_SIZE = 20;

const BLIPOUT_CATEGORIES = [
  {
    name: "Grocery",
    type: "grocery",
    icon: <ShoppingCart size={24} />,
    color: "bg-[#bce5ff]",
    accentIcon: <ShoppingBasket size={16} />,
  },
  {
    name: "Produce",
    type: "produce",
    icon: <ShoppingBasket size={24} />,
    color: "bg-[#d1f5d3]",
    accentIcon: <Sparkles size={16} />,
  },
  {
    name: "Dairy",
    type: "dairy",
    icon: <ShoppingBag size={24} />,
    color: "bg-[#eef3ff]",
    accentIcon: <HeartPulse size={16} />,
  },
  {
    name: "Bakery",
    type: "bakery",
    icon: <Coffee size={24} />,
    color: "bg-[#fff4e8]",
    accentIcon: <ShoppingBag size={16} />,
  },
  {
    name: "Grains",
    type: "grains",
    icon: <Package size={24} />,
    color: "bg-[#f3efff]",
    accentIcon: <ShoppingBasket size={16} />,
  },
  {
    name: "Health",
    type: "health",
    icon: <HeartPulse size={24} />,
    color: "bg-[#c2f5e9]",
    accentIcon: <ShieldCheck size={16} />,
  },
  {
    name: "Household",
    type: "household",
    icon: <Home size={24} />,
    color: "bg-[#f5ecff]",
    accentIcon: <Sparkles size={16} />,
  },
  {
    name: "Snacks",
    type: "snacks",
    icon: <ShoppingBag size={24} />,
    color: "bg-[#fdecef]",
    accentIcon: <Star size={16} />,
  },
  {
    name: "Beverages",
    type: "beverages",
    icon: <Coffee size={24} />,
    color: "bg-[#edf5ff]",
    accentIcon: <ShoppingBasket size={16} />,
  },
  {
    name: "Street Food",
    type: "street food",
    icon: <ShoppingCart size={24} />,
    color: "bg-[#ffd6bc]",
    accentIcon: <Sparkles size={16} />,
  },
];

function StoreSkeleton() {
  return (
    <div className="rounded-2xl bg-white/5 h-48 w-full" />
  );
}

function ProductSkeleton() {
  return (
    <div className="rounded-xl bg-white/5 h-32 w-full" />
  );
}

function OrderSkeleton() {
  return (
    <div className="rounded-xl bg-white/5 h-16 w-full" />
  );
}

function RatingWidget({ orderId, storeId, onSubmit, onToast, languageCode = "en" }) {
  const [hovered, setHovered] = React.useState(0);
  const [selected, setSelected] = React.useState(0);
  const [comment, setComment] = React.useState("");
  const [photo, setPhoto] = React.useState(null);
  const [submitted, setSubmitted] = React.useState(false);

  if (submitted) {
    return (
      <p className="flex items-center gap-1 text-xs text-[#464555]">
        <CheckCircle size={14} className="text-[#1f8f4f]" />
        {t("THANK_FEEDBACK", languageCode)}
      </p>
    );
  }

  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#464555]">
        {t("RATE_THIS_ORDER", languageCode)}
      </p>
      <div className="mb-3 flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(0)}
            onClick={() => setSelected(star)}
            className="p-0.5 transition-transform hover:scale-110"
          >
            <Star
              size={20}
              fill={star <= (hovered || selected) ? "#f59e0b" : "none"}
              className={star <= (hovered || selected)
                ? "text-[#f59e0b]"
                : "text-[#d1d5db]"}
            />
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 250))}
        placeholder={t("LEAVE_COMMENT", languageCode)}
        rows={2}
        maxLength={250}
        className="w-full resize-none rounded-xl border border-[#131b2e]/10 px-3 py-2 text-[16px] focus:border-[#4f46e5] focus:outline-none"
      />
      <label className="mt-2 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[#4f46e5]/20 px-3 py-2 text-xs text-[#464555]">
        <span>{photo ? photo.name : t("ADD_PHOTO", languageCode)}</span>
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file && file.size <= 2 * 1024 * 1024) {
              setPhoto(file);
            } else if (file) {
              onToast?.(t("PHOTO_TOO_LARGE", languageCode), "error");
            }
          }}
        />
      </label>
      <button
        disabled={!selected}
        onClick={async () => {
          if (!storeId || !orderId) return;
          try {
            if (photo) {
              const formData = new FormData();
              formData.append("storeId", storeId);
              formData.append("orderId", orderId);
              formData.append("rating", String(selected));
              formData.append("comment", comment);
              formData.append("photo", photo);
              await onSubmit(formData);
            } else {
              await onSubmit({ storeId, orderId, rating: selected, comment });
            }
            setSubmitted(true);
            onToast?.(t("THANK_FEEDBACK", languageCode), "success");
          } catch {
            onToast?.(t("FEEDBACK_ERROR", languageCode), "error");
          }
        }}
        className="mt-2 w-full rounded-xl bg-[#4f46e5] py-2 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd] disabled:opacity-40"
      >
        {t("SUBMIT_FEEDBACK", languageCode)}
      </button>
    </div>
  );
}

const createStoreIcon = () => undefined;

const getSeededPlaceholderImage = (seed, width = 900, height = 700) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0%" x2="100%" y1="0%" y2="100%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef1ff"/></linearGradient></defs><rect width="${width}" height="${height}" rx="36" fill="url(#g)"/><text x="50%" y="48%" dominant-baseline="middle" text-anchor="middle" font-size="72" fill="#131b2e" font-family="Sora, Manrope, Arial, sans-serif">${String(seed || "BlipOut").slice(0, 18)}</text><text x="50%" y="62%" dominant-baseline="middle" text-anchor="middle" font-size="34" fill="#4f46e5" font-family="Manrope, Arial, sans-serif">{tx("BlipOut local")}</text></svg>`
  )}`;

const PRODUCT_IMAGE_OVERRIDES = {
  lemon:
    "https://images.unsplash.com/photo-1587496679742-bad502958fbf?auto=format&fit=crop&w=900&q=80",
  orange:
    "https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=900&q=80",
  banana:
    "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=900&q=80",
  apples:
    "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=80",
  apple:
    "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=80",
  tomato:
    "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80",
  tomatoes:
    "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80",
};

const BROKEN_PRODUCT_IMAGE_HINTS = [
  "data:image/svg+xml",
  "package",
  "%F0%9F%93%A6",
  "📦",
  "BlipOut%20local",
];

const KNOWN_BROKEN_UNSPLASH_IDS = [
  "photo-1515543904379-3d757afe72e1",
  "photo-1610725663727-08072dd87688",
  "photo-1630438994394-bb35174adb40",
  "photo-1567774809292-26808903ad0a",
];

const WALLET_ORDER_MAX_AMOUNT = 1000000;

const withUnsplashParams = (url, seed = "BlipOut") => {
  const { tx } = useAutoTranslate();

  if (!url) {
    return url;
  }

  const normalizedUrl = String(url);
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\//i.test(normalizedUrl)) {
    return getSeededPlaceholderImage(seed);
  }
  if (KNOWN_BROKEN_UNSPLASH_IDS.some((id) => normalizedUrl.includes(id))) {
    return getSeededPlaceholderImage(seed);
  }

  if (normalizedUrl.startsWith("data:image")) {
    return normalizedUrl;
  }

  if (normalizedUrl.includes("images.unsplash.com/") && !normalizedUrl.includes("?")) {
    return `${normalizedUrl}?auto=format&fit=crop&w=900&q=80`;
  }

  return normalizedUrl;
};

const resolveProductDisplayImage = (product) => {
  const name = String(product?.name || "").trim().toLowerCase();
  const singularName = name.endsWith("es") ? name.slice(0, -2) : name.endsWith("s") ? name.slice(0, -1) : name;
  const override = PRODUCT_IMAGE_OVERRIDES[name] || PRODUCT_IMAGE_OVERRIDES[singularName];
  const rawImage = resolveAssetUrl(product?.image || product?.image_url || "");

  if (
    override &&
    (!rawImage || BROKEN_PRODUCT_IMAGE_HINTS.some((hint) => rawImage.includes(hint)))
  ) {
    return override;
  }

  return rawImage || override || getSeededPlaceholderImage(product?.name || "Product");
};

const handleCardImageError = (event, seed) => {
  const fallbackUrl = getSeededPlaceholderImage(seed);
  if (event.currentTarget.src !== fallbackUrl) {
    event.currentTarget.src = fallbackUrl;
  }
};

const formatDisplayRupees = (value) => {
  const amount = Number(String(value ?? 0).replace(/[^0-9.]/g, ""));
  return `₹${Math.round(Number.isFinite(amount) ? amount : 0).toLocaleString("en-IN")}`;
};

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const isWithinAnyServiceArea = (lat, lng, areas) =>
  areas.some((a) => haversineKm(lat, lng, Number(a.center_lat), Number(a.center_lng)) <= Number(a.radius_km));

const normalizeGeolocationPosition = (position) => ({
  latitude: Number(position.coords.latitude),
  longitude: Number(position.coords.longitude),
  accuracy: Number.isFinite(Number(position.coords.accuracy))
    ? Number(position.coords.accuracy)
    : null,
  capturedAt: Date.now(),
});

const shouldReplaceLocation = (previous, next) => {
  if (!previous) return true;

  const movedMeters = getDistance(previous, next);
  const previousAccuracy = Number(previous.accuracy ?? Number.POSITIVE_INFINITY);
  const nextAccuracy = Number(next.accuracy ?? Number.POSITIVE_INFINITY);

  return (
    movedMeters >= 20 ||
    nextAccuracy + 10 < previousAccuracy ||
    Date.now() - Number(previous.capturedAt || 0) > 45000
  );
};

const buildCustomerAssistantFallbackReply = ({
  activeTab,
  walletBalance,
  nearbyStoreCount,
  cartItemCount,
  recentOrderStore,
}) => {
  if (activeTab === "orders") {
    return recentOrderStore
      ? `Your latest order activity is tied to ${recentOrderStore}. You can open the Orders tab cards to track status, delivery proofs, and notes.`
      : "You can use the Orders tab to track status, delivery proofs, and notes for each order.";
  }

  if (activeTab === "stores") {
    return `There are ${Number(nearbyStoreCount || 0)} nearby stores visible right now. You can browse stores, open product details, and add items directly to your cart.`;
  }

  if (activeTab === "saved") {
    return "Your saved area keeps favorite items and planned picks close by so you can come back to them quickly.";
  }

  return `You currently have ₹${Number(walletBalance || 0).toLocaleString("en-IN")} in your wallet, ${Number(cartItemCount || 0)} cart item${Number(cartItemCount || 0) === 1 ? "" : "s"}, and ${Number(nearbyStoreCount || 0)} nearby stores available.`;
};

// Open native maps app on iOS/Android; falls back to Google Maps web
function openNativeMaps(dest, origin = null, mode = "driving") {
  const destStr = dest && typeof dest === "object" ? `${dest.lat},${dest.lng}` : String(dest || "").trim();
  const originStr = origin && typeof origin === "object" ? `${origin.lat},${origin.lng}` : String(origin || "").trim();
  if (!destStr) return;

  const webUrl = `https://www.google.com/maps/dir/?api=1${originStr ? `&origin=${encodeURIComponent(originStr)}` : ""}&destination=${encodeURIComponent(destStr)}&travelmode=${mode}`;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const isAndroid = /Android/.test(navigator.userAgent);

  if (isIOS) {
    const appleUrl = `maps://?daddr=${encodeURIComponent(destStr)}${originStr ? `&saddr=${encodeURIComponent(originStr)}` : ""}`;
    const a = document.createElement("a");
    a.href = appleUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.open(webUrl, "_blank", "noopener,noreferrer"), 1000);
  } else if (isAndroid) {
    const intent = `intent://maps.google.com/maps?daddr=${encodeURIComponent(destStr)}${originStr ? `&saddr=${encodeURIComponent(originStr)}` : ""}&travelmode=${mode}#Intent;scheme=https;package=com.google.android.apps.maps;end`;
    try {
      window.location.href = intent;
      setTimeout(() => window.open(webUrl, "_blank", "noopener,noreferrer"), 1500);
    } catch {
      window.open(webUrl, "_blank", "noopener,noreferrer");
    }
  } else {
    window.open(webUrl, "_blank", "noopener,noreferrer");
  }
}

const readStoredJson = (key, fallback) => {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeStoredJson = (key, value) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(key, JSON.stringify(value));
  }
};

const normalizeSavedLocation = (location, index = 0) => {
  const coords =
    location?.coords &&
    Number.isFinite(Number(location.coords.lat)) &&
    Number.isFinite(Number(location.coords.lng))
      ? {
          lat: Number(location.coords.lat),
          lng: Number(location.coords.lng),
        }
      : undefined;

  return {
    name:
      (typeof location?.name === "string" && location.name.trim()) ||
      `Saved Place ${index + 1}`,
    address:
      formatAddress(location?.address || location?.coords || location, "") ||
      "Address not added",
    ...(coords ? { coords } : {}),
  };
};

const normalizeOrderAddress = (value, fallback = "Address not added") =>
  formatAddress(value, "") || fallback;

const formatRenderableValue = (value, fallback = "Not available") => {
  if (typeof value === "string") {
    return value.trim() || fallback;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : fallback;
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (value && typeof value === "object") {
    return formatAddress(value, "") || fallback;
  }

  return fallback;
};

const normalizeOrderRecord = (order) => {
  const safeOrder = order && typeof order === "object" ? order : {};
  return {
    ...safeOrder,
    status: formatRenderableValue(safeOrder.status, "Pending"),
    address: normalizeOrderAddress(safeOrder.address),
  };
};

const getOrderStatus = (order, fallback = "Pending") =>
  formatRenderableValue(order?.status, fallback);

const isOutForDeliveryStatus = (status) =>
  String(status || "").trim().toLowerCase().replaceAll(" ", "_") === "out_for_delivery";

const ORDER_ALERT_TONES = {
  error: {
    card: "border-rose-200 bg-rose-50",
    dot: "bg-rose-500",
    ping: "bg-rose-400",
    icon: "bg-rose-100 text-rose-600",
  },
  warning: {
    card: "border-amber-200 bg-amber-50",
    dot: "bg-amber-500",
    ping: "bg-amber-400",
    icon: "bg-amber-100 text-amber-600",
  },
  success: {
    card: "border-emerald-200 bg-emerald-50",
    dot: "bg-emerald-500",
    ping: "bg-emerald-400",
    icon: "bg-emerald-100 text-emerald-600",
  },
  info: {
    card: "border-[#d8dcf0] bg-white",
    dot: "bg-[#4f46e5]",
    ping: "bg-[#8b7cff]",
    icon: "bg-[#e2e7ff] text-[#4f46e5]",
  },
};

function getOrderAlertTone(status = "", title = "") {
  const text = `${status} ${title}`.toLowerCase();
  if (text.includes("failed") || text.includes("cancel") || text.includes("reject") || text.includes("refund")) {
    return ORDER_ALERT_TONES.error;
  }
  if (text.includes("pending") || text.includes("preparing") || text.includes("pickup")) {
    return ORDER_ALERT_TONES.warning;
  }
  if (text.includes("delivered") || text.includes("completed") || text.includes("confirmed")) {
    return ORDER_ALERT_TONES.success;
  }
  return ORDER_ALERT_TONES.info;
}

// Sample store listings with more details and types
const baseStoreListings = [];

const chatSuggestions = [
  "What's open near me right now?",
  "Track my last order",
  "What's in my cart?",
  "How's my wallet balance?",
  "Find fresh vegetables nearby",
  "Which store has the best prices?",
  "Recommend something for lunch",
  "Show me dairy products",
];

// User profile data with enhanced metadata
const userProfileData = {
  name: "Customer",
  email: "",
  phone: "",
  address: "",
  preferredPayment: "Credit Card",
  savedLocations: [],
  preferences: {
    preferredStoreType: "",
    notificationsEnabled: true,
    darkModePreferred: false,
    language: "English",
    currency: "INR",
    dietaryPreferences: [],
    searchRadius: 5,
  },
  statistics: {
    totalOrders: 0,
    totalSpent: "₹0",
    favoriteStore: "No store selected yet",
    averageRating: 0,
    topCategories: [],
    lastActive: "Not available",
  },
  joinedDate: "",
  upcomingOrders: [],
  recentSearches: [],
};

const notifications = [];

const scheduledOrders = [];
const pastOrders = [];

function getMeaningfulProfileValue(value, fallback = "") {
  const cleaned = String(value || "").trim();
  if (!cleaned || cleaned.toLowerCase() === "customer") {
    return fallback;
  }
  return cleaned;
}

// Enhanced UI Component with Performance Optimizations
function setAppLanguage(code) {
  if (!code) return;
  try { localStorage.setItem("blipout_language", code); } catch {}
  window.dispatchEvent(new CustomEvent("blipout:lang", { detail: code }));
}

const UserDashboard = () => {
  const { t, i18n } = useTranslation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const navigate = useNavigate();
  const { showToast: pushToast } = useToast();
  const assistantName = "BlipOut Assistant";
  const showToast = useCallback((message, tone = "success") => {
    pushToast({ message, type: tone === "success" || tone === "error" ? tone : "info" });
  }, [pushToast]);

  // Handle logout function with enhanced error handling and state management
  const handleLogout = useCallback(async () => {
    try {
      localStorage.removeItem(STORAGE_KEYS.USER_ROLE);
      sessionStorage.clear();
      await signOut();
      navigate(ROUTES.HOME);
    } catch (error) {
      showToast("Error signing out. Please try again.", "error");
    }
  }, [signOut, navigate, showToast]);

  // State variables with optimized organization
  const [username, setUsername] = useState(
    user?.firstName || user?.fullName || userProfileData.name
  );
  const [backendProfile, setBackendProfile] = useState(null);
  const [isWhatsAppPreferenceSaving, setIsWhatsAppPreferenceSaving] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [ageVerificationEnabled, setAgeVerificationEnabled] = useState(false);
  const [deliveryEtaEnabled, setDeliveryEtaEnabled] = useState(false);
  const [reorderEnabled, setReorderEnabled] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);
  const [locationPermBlocked, setLocationPermBlocked] = useState(false);
  const [outsideServiceArea, setOutsideServiceArea] = useState(false);
  const [showAddressPicker, setShowAddressPicker] = useState(false);
  const [locationLabel, setLocationLabel] = useState("Choose location");
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  const [backendSyncStamp, setBackendSyncStamp] = useState(null);
  const [backendCatalog, setBackendCatalog] = useState({
    addressId: null,
    storesByName: {},
    productsById: {},
    productsByKey: {},
    publicStores: [],
    publicProducts: [],
  });
  const [profileOverrides, setProfileOverrides] = useState(() =>
    readStoredJson(STORAGE_KEYS.USER_PROFILE_CACHE, {}) || {}
  );
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    preferredPayment: "",
    preferredLanguage: "en",
  });
  const [walletBalance, setWalletBalanceState] = useState(0);
  const [walletLoading, setWalletLoading] = useState(true);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [walletTransactionsTotal, setWalletTransactionsTotal] = useState(null);
  const [walletTransactionsLoading, setWalletTransactionsLoading] = useState(false);
  const [showWalletSheet, setShowWalletSheet] = useState(false);
  const [reservationLoadingProductId, setReservationLoadingProductId] = useState(null);
  const [scheduledOrdersState, setScheduledOrdersState] = useState([]);
  const [pastOrdersState, setPastOrdersState] = useState([]);
  const [favoriteStoreIds, setFavoriteStoreIds] = useState(() =>
    readStoredJson(STORAGE_KEYS.FAVORITE_STORES, [])
  );
  const [backendFavoriteStoreIds, setBackendFavoriteStoreIds] = useState([]);
  const [backendFavoriteRecords, setBackendFavoriteRecords] = useState([]);
  const [storeReviewsMap, setStoreReviewsMap] = useState(() =>
    readStoredJson(STORAGE_KEYS.STORE_REVIEWS, {})
  );
  const [backendStoreReviewsMap, setBackendStoreReviewsMap] = useState({});
  const isSyncingBackendRef = useRef(false);
  const isSyncingEngagementRef = useRef(false);
  const didRunInitialBackendSyncRef = useRef(false);
  const backendPublicStoresRef = useRef([]);
  const lastBackendSyncAtRef = useRef(0);
  const previousOrderStatusMapRef = useRef(new Map());
  const orderStatusAudioRef = useRef(null);
  const assistantPromptTimerRef = useRef(null);

  const currentUserProfile = useMemo(
    () => ({
      ...userProfileData,
      ...profileOverrides,
      name:
        getMeaningfulProfileValue(profileOverrides?.name) ||
        backendProfile?.full_name ||
        user?.fullName ||
        user?.firstName ||
        userProfileData.name,
      email:
        getMeaningfulProfileValue(profileOverrides?.email) ||
        backendProfile?.email ||
        user?.primaryEmailAddress?.emailAddress ||
        userProfileData.email,
      phone:
        profileOverrides?.phone ||
        backendProfile?.phone ||
        user?.phone ||
        user?.phone_number ||
        userProfileData.phone,
      address: formatAddress(profileOverrides?.address || userProfileData.address, "") || "Address not added",
      preferredPayment:
        profileOverrides?.preferredPayment ||
        backendProfile?.preferred_payment ||
        userProfileData.preferredPayment,
      preferredLanguage:
        profileOverrides?.preferredLanguage ||
        backendProfile?.preferred_language ||
        "en",
      savedLocations: (
        profileOverrides?.savedLocations ||
        userProfileData.savedLocations ||
        []
      ).map((location, index) => normalizeSavedLocation(location, index)),
    }),
    [backendProfile, profileOverrides, user]
  );
  const userProfileInitial = useMemo(
    () => currentUserProfile.name?.trim()?.charAt(0)?.toUpperCase() || "C",
    [currentUserProfile.name]
  );
  const whatsappNotificationsEnabled = backendProfile?.whatsapp_notifications_enabled !== false;
  useEffect(() => {
    writeStoredJson(STORAGE_KEYS.USER_PROFILE_CACHE, profileOverrides);
    if (profileOverrides?.name || profileOverrides?.email) {
      updateLocalAuthSnapshot({
        fullName: profileOverrides.name,
        name: profileOverrides.name,
        email: profileOverrides.email,
      });
    }
  }, [profileOverrides]);

  const buildEmojiPlaceholderImage = useCallback((label) => {
    const cleanLabel = String(label || "BlipOut").slice(0, 18);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0%" x2="100%" y1="0%" y2="100%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef1ff"/></linearGradient></defs><rect width="600" height="600" rx="60" fill="url(#g)"/><rect x="48" y="48" width="504" height="504" rx="48" fill="rgba(108,92,231,0.08)"/><text x="50%" y="46%" dominant-baseline="middle" text-anchor="middle" font-size="42" font-family="Outfit, Instrument Sans, Arial, sans-serif" fill="#131b2e">${cleanLabel}</text><text x="50%" y="58%" dominant-baseline="middle" text-anchor="middle" font-size="26" font-family="Instrument Sans, Arial, sans-serif" fill="#4f46e5">{tx("BlipOut local")}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, []);

  const resolvedStoreListings = useMemo(() => {
    if (!backendCatalog.publicStores.length) {
      return [];
    }

    return backendCatalog.publicStores.map((store, index) => {
      const fallback = {
        id: store.id || `store-${index + 1}`,
        description: t("setting_up_profile"),
        address: "Address will appear after store approval",
        phone: "",
        email: "",
        openHours: t("hours_not_set"),
        storeType: store.category_name || store.store_type || "local",
        specialization: store.category_name || t("local_commerce"),
        imageUrl: resolveAssetUrl(store.logo_url || store.banner_url) || buildEmojiPlaceholderImage(store.business_name || store.name || "Store"),
        location: {
          latitude: Number(store.latitude || 0),
          longitude: Number(store.longitude || 0),
        },
        products: [],
        popularFor: "",
        offers: "",
        reviews: [],
      };
      const products = backendCatalog.publicProducts
        .filter((product) => String(product.store_id) === String(store.id))
        .map((product) => ({
          id: `${product.id}`,
          backendProductId: product.id,
          name: product.name,
          price: `₹${Number(product.price || 0).toLocaleString("en-IN")}`,
          category: product.category_name || "General",
          image: resolveProductDisplayImage(product),
          description: product.description,
          stockQty: Number(product.stock_qty || 0),
          ageRestricted: product.age_restricted === true,
          storeId: store.id,
          backendStoreId: store.id,
        }));

      return {
        ...fallback,
        id: store.id,
        backendStoreId: store.id,
        ownerDashboardLinked: false,
        name: store.business_name,
        description: store.description || fallback.description,
        address: store.address_line_1 || fallback.address,
        phone: store.phone || fallback.phone,
        email: store.email || fallback.email,
        openHours: fallback.openHours,
        storeType: fallback.storeType,
        specialization: fallback.specialization,
        imageUrl: resolveAssetUrl(store.logo_url || store.banner_url) || fallback.imageUrl,
        location: {
          latitude: Number(store.latitude || fallback.location.latitude),
          longitude: Number(store.longitude || fallback.location.longitude),
        },
        products,
      };
    });
  }, [
    backendCatalog.publicProducts,
    backendCatalog.publicStores,
    buildEmojiPlaceholderImage,
    t,
    i18n.language,
  ]);

  const storeListings = resolvedStoreListings;

  const getFrontendStoreIdFromBackend = useCallback(
    (backendStoreId, backendStores = backendCatalog.publicStores) => {
      if (!backendStoreId) {
        return null;
      }

      const directStore = resolvedStoreListings.find(
        (store) => String(store.backendStoreId || "") === String(backendStoreId)
      );
      if (directStore) {
        return directStore.id;
      }

      const backendStore = backendStores.find(
        (store) => String(store.id) === String(backendStoreId)
      );
      if (!backendStore) {
        return null;
      }

      const nameMatch = resolvedStoreListings.find(
        (store) =>
          String(store.name || "").trim().toLowerCase() ===
          String(backendStore.business_name || "").trim().toLowerCase()
      );

      return nameMatch?.id ?? backendStoreId;
    },
    [backendCatalog.publicStores, resolvedStoreListings]
  );

  const mergedFavoriteStoreIds = useMemo(
    () => Array.from(new Set([...favoriteStoreIds, ...backendFavoriteStoreIds])),
    [backendFavoriteStoreIds, favoriteStoreIds]
  );

  const mergedStoreReviewsMap = useMemo(() => {
    const next = { ...backendStoreReviewsMap };
    Object.entries(storeReviewsMap).forEach(([storeId, reviews]) => {
      next[storeId] = [...(reviews || []), ...(next[storeId] || [])];
    });
    return next;
  }, [backendStoreReviewsMap, storeReviewsMap]);

  const toCatalogKey = useCallback(
    (storeName, productName) =>
      `${String(storeName || "")
        .trim()
        .toLowerCase()}::${String(productName || "")
        .trim()
        .toLowerCase()}`,
    []
  );

  const mapBackendOrdersToDashboard = useCallback(
    (orders, storesById, resolvedAddress) => {
      const scheduled = [];
      const past = [];
      const fallbackAddress = normalizeOrderAddress(resolvedAddress);

      orders.filter((order) => order && typeof order === "object").forEach((order) => {
        const rawStatus = String(order.status || "pending").trim() || "pending";
        const statusLabel = rawStatus.replaceAll("_", " ");
        const storeName =
          storesById[order.store_id]?.business_name ||
          storesById[order.store_id]?.name ||
          "Local store";
        const orderAddress = normalizeOrderAddress(
          order.delivery_address ||
          order.deliveryAddress ||
          order.address,
          fallbackAddress
        );
        const orderCard = {
          id: order.order_number || order.id,
          backendOrderId: order.id,
          date:
            order.placed_at?.slice(0, 10) ||
            order.created_at?.slice(0, 10) ||
            new Date().toISOString().slice(0, 10),
          time:
            rawStatus === "pending"
              ? "Within 30-45 mins"
              : rawStatus === "confirmed"
                ? "Confirmed"
                : statusLabel,
          item: "Store order",
          store: storeName,
          status:
            rawStatus === "pending"
              ? "Pending"
              : rawStatus === "confirmed"
                ? "Confirmed"
                : rawStatus === "delivered"
                  ? "Delivered"
                  : rawStatus === "cancelled"
                    ? "Cancelled"
                    : rawStatus === "delivery_failed"
                      ? "Delivery Failed"
                      : statusLabel,
          address: orderAddress,
          storeId: storesById[order.store_id]?.id || order.store_id,
          store_lat: order.store_lat || order.storeLat || storesById[order.store_id]?.latitude,
          store_lon: order.store_lon || order.storeLon || storesById[order.store_id]?.longitude,
          delivery_lat: order.delivery_lat || order.deliveryLat || order.address_lat || order.addressLat,
          delivery_lon: order.delivery_lon || order.deliveryLon || order.address_lon || order.addressLon,
          items: [],
          totalAmount: formatDisplayRupees(order.grand_total || 0),
          paymentMethod:
            order.payment_method === "wallet"
              ? "Wallet"
              : "Online payment",
          deliveryPerson: order.delivery_partner_name || null,
          deliveryPartnerPhone: order.delivery_partner_phone || null,
          instructions: order.special_instructions || "",
          ownerDashboardLinked: Boolean(storesById[order.store_id]),
        };

        if (["delivered", "cancelled", "delivery_failed", "failed", "returned"].includes(rawStatus)) {
          past.push(normalizeOrderRecord({
            ...orderCard,
            amount: orderCard.totalAmount,
          }));
        } else {
          scheduled.push(normalizeOrderRecord(orderCard));
        }
      });

      return { scheduled, past };
    },
    []
  );

  const syncBackendData = useCallback(async () => {
    if (isSyncingBackendRef.current) {
      return;
    }

    isSyncingBackendRef.current = true;
    setLoading(false);

    try {
    const [
      healthResult,
      profileResult,
      bootstrapResult,
      configResult,
      storesResult,
      productsResult,
      categoriesResult,
      ordersResult,
    ] =
      await Promise.allSettled([
        getBackendHealth(),
        getSessionProfile("customer"),
        getSessionBootstrap("customer"),
        getPublicConfig(),
        getPublicStores(userLocationRef.current ? {
          lat: userLocationRef.current.latitude,
          lon: userLocationRef.current.longitude,
        } : {}),
        getPublicProducts(),
        getPublicCategories(),
        getBackendOrders({}, "customer"),
      ]);

    const healthResponse = healthResult.status === "fulfilled" ? healthResult.value : null;
    const profileResponse = profileResult.status === "fulfilled" ? profileResult.value : null;
    const bootstrapResponse = bootstrapResult.status === "fulfilled" ? bootstrapResult.value : null;
    const configResponse = configResult.status === "fulfilled" ? configResult.value : null;
    const storesResponse = storesResult.status === "fulfilled" ? storesResult.value : null;
    const productsResponse = productsResult.status === "fulfilled" ? productsResult.value : null;
    const categoriesResponse = categoriesResult.status === "fulfilled" ? categoriesResult.value : null;
    const ordersResponse = ordersResult.status === "fulfilled" ? ordersResult.value : null;
    const bootstrapWallet = bootstrapResponse?.data?.wallet || null;

    const backendStores = Array.isArray(storesResponse?.data)
      ? storesResponse.data
      : storesResponse?.data?.data || [];
    const storesById = Object.fromEntries(
      backendStores.map((store) => [
        store.id,
        store,
      ])
    );

    const productsByKey = {};
    const productsById = {};
    const backendProducts = Array.isArray(productsResponse?.data)
      ? productsResponse.data
      : productsResponse?.data?.data || [];
    backendProducts.forEach((product) => {
      const normalizedProduct = {
        productId: product.id,
        storeId: product.store_id,
      };
      productsById[String(product.id)] = normalizedProduct;
      productsByKey[toCatalogKey(product.store_name, product.name)] = normalizedProduct;
    });

    const backendWalletBalance = Number(
      bootstrapWallet?.wallet?.current_balance ?? NaN
    );
    const nextWalletBalance = Number.isFinite(backendWalletBalance)
      ? backendWalletBalance
      : 0;

    setBackendOnline(Boolean(healthResponse?.success));
    setWalletEnabled(Boolean(configResponse?.data?.featureFlags?.wallet_enabled));
    setAgeVerificationEnabled(Boolean(configResponse?.data?.featureFlags?.age_verification_enabled));
    setProductCategoriesEnabled(Boolean(configResponse?.data?.featureFlags?.product_categories_enabled));
    setDeliveryEtaEnabled(Boolean(configResponse?.data?.featureFlags?.live_eta_enabled));
    setReorderEnabled(Boolean(configResponse?.data?.featureFlags?.one_tap_reorder_enabled));
    setBackendCategories(Array.isArray(categoriesResponse?.data) ? categoriesResponse.data : []);
    setBackendProfile(profileResponse?.data?.profile || null);
    setBackendCatalog({
      addressId: bootstrapResponse?.data?.addresses?.[0]?.id || null,
      storesByName: Object.fromEntries(
        backendStores.map((store) => [store.business_name, store.id])
      ),
      productsById,
      productsByKey,
      publicStores: backendStores,
      publicProducts: backendProducts,
    });

    setWalletBalanceState(nextWalletBalance);
    setWalletTransactions(bootstrapWallet?.transactions || []);
    setWalletTransactionsTotal(
      Number.isFinite(Number(bootstrapWallet?.total)) ? Number(bootstrapWallet.total) : null
    );
    setWalletLoading(false);

    const backendAddresses = bootstrapResponse?.data?.addresses || [];
    const primaryAddress =
      backendAddresses.find((address) => address.is_default) || backendAddresses[0] || null;
    const nextPreferredPayment = profileResponse?.data?.profile?.preferred_payment;
    const nextPreferredLanguage = profileResponse?.data?.profile?.preferred_language;

    if (primaryAddress || nextPreferredPayment || nextPreferredLanguage) {
      const nextSavedLocations = backendAddresses.map((address, index) => ({
        name: address.label || (index === 0 ? "Home" : `Saved Place ${index + 1}`),
        address: `${address.address_line_1}${address.address_line_2 ? `, ${address.address_line_2}` : ""}, ${address.locality}`,
        coords:
          Number.isFinite(Number(address.latitude)) && Number.isFinite(Number(address.longitude))
            ? {
                lat: Number(address.latitude),
                lng: Number(address.longitude),
              }
            : null,
      }));
      const nextAddress = primaryAddress
        ? `${primaryAddress.address_line_1}${primaryAddress.address_line_2 ? `, ${primaryAddress.address_line_2}` : ""}, ${primaryAddress.locality}`
        : undefined;

      setProfileOverrides((prev) => {
        const candidate = {
          ...prev,
          ...(nextAddress ? { address: nextAddress } : {}),
          ...(nextSavedLocations.length ? { savedLocations: nextSavedLocations } : {}),
          ...(nextPreferredPayment ? { preferredPayment: nextPreferredPayment } : {}),
          ...(nextPreferredLanguage ? { preferredLanguage: nextPreferredLanguage } : {}),
        };
        return JSON.stringify(candidate) === JSON.stringify(prev) ? prev : candidate;
      });
      if (nextPreferredLanguage) {
        const currentLang = localStorage.getItem("blipout_language") || "en";
        if (currentLang === "en" || currentLang === nextPreferredLanguage) {
          setAppLanguage(nextPreferredLanguage);
        }
        setUserPreferences((prev) => ({ ...prev, languageCode: nextPreferredLanguage }));
      }
    }

    const resolvedAddress = normalizeOrderAddress(
      primaryAddress
        ? `${primaryAddress.address_line_1}${primaryAddress.address_line_2 ? `, ${primaryAddress.address_line_2}` : ""}, ${primaryAddress.locality}`
        : profileResponse?.data?.profile?.address
    );

    const mappedOrders = mapBackendOrdersToDashboard(
      Array.isArray(ordersResponse?.data) ? ordersResponse.data : ordersResponse?.data?.data || [],
      storesById,
      resolvedAddress
    );

    setScheduledOrdersState(mappedOrders.scheduled);
    setPastOrdersState(mappedOrders.past);
    const syncedAt = Date.now();
    lastBackendSyncAtRef.current = syncedAt;
    setBackendSyncStamp(syncedAt);
    } finally {
      isSyncingBackendRef.current = false;
    }
  }, [mapBackendOrdersToDashboard, toCatalogKey]);

  useEffect(() => {
    backendPublicStoresRef.current = backendCatalog.publicStores;
  }, [backendCatalog.publicStores]);

  const syncEngagementData = useCallback(async () => {
    if (isSyncingEngagementRef.current) {
      return;
    }

    isSyncingEngagementRef.current = true;

    try {
      const [favoritesResult, reviewsResult] = await Promise.allSettled([
        getFavorites("customer"),
        getReviews({}, "customer"),
      ]);

      const backendFavorites = favoritesResult.status === "fulfilled" ? favoritesResult.value?.data || [] : [];
      const backendReviews = reviewsResult.status === "fulfilled" ? reviewsResult.value?.data || [] : [];

      const resolveFrontendStoreId = (backendStoreId) => {
        if (!backendStoreId) {
          return null;
        }

        const backendStore = backendPublicStoresRef.current.find(
          (store) => String(store.id) === String(backendStoreId)
        );
        if (!backendStore) {
          return null;
        }

        return backendStoreId;
      };

      setBackendFavoriteRecords(backendFavorites);
      setBackendFavoriteStoreIds(
        backendFavorites
          .map((favorite) => resolveFrontendStoreId(favorite.store_id))
          .filter(Boolean)
      );

      const nextBackendReviewMap = {};
      backendReviews.forEach((review) => {
        const frontendStoreId = resolveFrontendStoreId(review.store_id);
        if (!frontendStoreId) {
          return;
        }

        if (!nextBackendReviewMap[frontendStoreId]) {
          nextBackendReviewMap[frontendStoreId] = [];
        }

        nextBackendReviewMap[frontendStoreId].push({
          user: review.user_name || review.author_name || "BlipOut customer",
          display_name: review.display_name,
          verified_purchase: review.verified_purchase,
          photo_url: review.photo_url,
          rating: Number(review.rating || 0),
          comment: review.comment || "Shared after a completed order.",
          created_at: review.created_at,
        });
      });

      setBackendStoreReviewsMap(nextBackendReviewMap);
    } finally {
      isSyncingEngagementRef.current = false;
    }
  }, []);

  // Location and map states
  const [userLocation, setUserLocation] = useState(null);
  const userLocationRef = useRef(null);
  const lastLocationBackendSyncRef = useRef(0);
  const [nearbyStores, setNearbyStores] = useState([]);
  const visibleStores = nearbyStores.length > 0 ? nearbyStores : resolvedStoreListings;
  const [selectedStore, setSelectedStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const isLoadingProfile = loading && !backendProfile;
  const [mapCenter, setMapCenter] = useState(null);

  // UI states
  const [showUserProfile, setShowUserProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationItems, setNotificationItems] = useState(notifications);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("home");

  // Search and filtering states
  const [searchTerm, setSearchTerm] = useState("");
  const [voiceSearchState, setVoiceSearchState] = useState("idle");
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isStoresSearchLoading, setIsStoresSearchLoading] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [backendCategories, setBackendCategories] = useState([]);
  const [productCategoriesEnabled, setProductCategoriesEnabled] = useState(false);
  const [sortOption, setSortOption] = useState("relevance");
  const [showFilters, setShowFilters] = useState(false);
  const [orderViewFilter, setOrderViewFilter] = useState("all");
  const [walletCustomAmount, setWalletCustomAmount] = useState("");
  const [walletTopupLoadingAmount, setWalletTopupLoadingAmount] = useState(null);
  const [quickPayProductId, setQuickPayProductId] = useState(null);
  const [cartGatewayCheckoutLoading, setCartGatewayCheckoutLoading] = useState(false);
  const customerPaymentLockRef = useRef({ cart: false, product: false });
  const [isDataExportLoading, setIsDataExportLoading] = useState(false);
  const [cartCouponCode, setCartCouponCode] = useState("");
  const [cartCouponResult, setCartCouponResult] = useState(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  // Product and store viewing states
  const [showProductView, setShowProductView] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productModalQuantity, setProductModalQuantity] = useState(1);
  const [showStoreDetails, setShowStoreDetails] = useState(false);
  const [storeDetailsId, setStoreDetailsId] = useState(null);
  const [storeModalActiveTab, setStoreModalActiveTab] = useState("products");
  const [storeModalCategoryFilter, setStoreModalCategoryFilter] = useState("all");
  const [storeModalSortBy, setStoreModalSortBy] = useState("popularity");
  const [showCartSheet, setShowCartSheet] = useState(false);
  const [showCustomerOrderDetails, setShowCustomerOrderDetails] = useState(false);
  const [selectedCustomerOrder, setSelectedCustomerOrder] = useState(null);
  const [liveRiderProgress, setLiveRiderProgress] = useState(0);
  const [etaTick, setEtaTick] = useState(Date.now());
  const [routeResult, setRouteResult] = useState(null);
  const [storeNavStore, setStoreNavStore] = useState(null);
  const [storeNavRoute, setStoreNavRoute] = useState(null);
  const [storeNavLoading, setStoreNavLoading] = useState(false);
  const [customerOrderDetailState, setCustomerOrderDetailState] = useState({
    items: [],
    comments: [],
    proofs: [],
    dispute: null,
    disputeMessages: [],
  });
  const [orderCommentDraft, setOrderCommentDraft] = useState("");
  const [orderDisputeDraft, setOrderDisputeDraft] = useState("");
  const [returnRequest, setReturnRequest] = useState(null);
  const [returnReason, setReturnReason] = useState("");
  const [returnDetails, setReturnDetails] = useState("");
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [returnMsg, setReturnMsg] = useState(null);
  const [isOrderDetailLoading, setIsOrderDetailLoading] = useState(false);
  const [isSubmittingOrderComment, setIsSubmittingOrderComment] = useState(false);
  const [isSubmittingOrderDispute, setIsSubmittingOrderDispute] = useState(false);
  const cartStorageKey = useMemo(() => {
    const userId = backendProfile?.id || user?.id || user?.userId || currentUserProfile.email || "guest";
    return `blipout_cart_${userId}`;
  }, [backendProfile?.id, currentUserProfile.email, user?.id, user?.userId]);
  const [cartItems, setCartItems] = useState(() =>
    readStoredJson(STORAGE_KEYS.CART, [])
  );
  const selectedOrderRouteCoords = useMemo(() => {
    if (!selectedCustomerOrder || !isOutForDeliveryStatus(selectedCustomerOrder.status)) {
      return null;
    }

    const store = storeListings.find(
      (entry) => String(entry.id) === String(selectedCustomerOrder.storeId)
    );
    const storeLat =
      selectedCustomerOrder.store_lat ??
      selectedCustomerOrder.storeLat ??
      selectedCustomerOrder.storeLatitude ??
      store?.location?.latitude;
    const storeLon =
      selectedCustomerOrder.store_lon ??
      selectedCustomerOrder.storeLon ??
      selectedCustomerOrder.storeLongitude ??
      store?.location?.longitude;
    const customerLat =
      selectedCustomerOrder.delivery_lat ??
      selectedCustomerOrder.deliveryLat ??
      selectedCustomerOrder.addressLat ??
      selectedCustomerOrder.customerLat ??
      userLocation?.latitude;
    const customerLon =
      selectedCustomerOrder.delivery_lon ??
      selectedCustomerOrder.deliveryLon ??
      selectedCustomerOrder.addressLon ??
      selectedCustomerOrder.customerLon ??
      userLocation?.longitude;

    if (
      !Number.isFinite(Number(storeLat)) ||
      !Number.isFinite(Number(storeLon)) ||
      !Number.isFinite(Number(customerLat)) ||
      !Number.isFinite(Number(customerLon))
    ) {
      return null;
    }

    return {
      origin: { lat: Number(storeLat), lng: Number(storeLon) },
      destination: { lat: Number(customerLat), lng: Number(customerLon) },
    };
  }, [selectedCustomerOrder, storeListings, userLocation]);

  useEffect(() => {
    if (!showCustomerOrderDetails || !deliveryEtaEnabled) return undefined;
    const timer = window.setInterval(() => setEtaTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [deliveryEtaEnabled, showCustomerOrderDetails]);

  const liveEtaLabel = useMemo(() => {
    void etaTick;
    if (
      !deliveryEtaEnabled ||
      !selectedCustomerOrder ||
      !isOutForDeliveryStatus(selectedCustomerOrder.status) ||
      !selectedOrderRouteCoords
    ) {
      return selectedCustomerOrder?.time || "Tracking live";
    }

    const totalMeters = getDistance(
      { latitude: selectedOrderRouteCoords.origin.lat, longitude: selectedOrderRouteCoords.origin.lng },
      { latitude: selectedOrderRouteCoords.destination.lat, longitude: selectedOrderRouteCoords.destination.lng }
    );
    const remainingMeters = Math.max(0, totalMeters * (1 - liveRiderProgress));
    const seconds = Math.ceil((remainingMeters / 1000 / 18) * 3600);
    if (seconds <= 60) return "Arriving any moment";
    return `${Math.max(1, Math.ceil(seconds / 60))} min`;
  }, [deliveryEtaEnabled, etaTick, liveRiderProgress, selectedCustomerOrder, selectedOrderRouteCoords]);

  // Chat states
  const [chatOpen, setChatOpen] = useState(false);
  const initialChatMessageRef = useRef(null);
  if (!initialChatMessageRef.current) {
    initialChatMessageRef.current = {
      id: 1,
      type: "bot",
      text: `Hey ${user?.firstName || currentUserProfile.name || "there"}! 👋 I'm your BlipOut AI — I know your wallet balance, nearby stores, cart, and orders in real time. Ask me anything: find the best deal on groceries, track your last order, or just say "what's open now?"`,
      timestamp: new Date(),
    };
  }
  const [chatMessages, setChatMessages] = useState(() => [
    initialChatMessageRef.current,
  ]);
  const [currentMessage, setCurrentMessage] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatContainerRef = useRef(null);
  const chatInputRef = useRef(null);
  const chatMessageIdRef = useRef(2);

  // Advanced personalization states
  const [userPreferences, setUserPreferences] = useState({
    favoriteCategories: currentUserProfile.preferences.preferredStoreType ? [currentUserProfile.preferences.preferredStoreType] : [],
    recentSearches: [],
    viewedProducts: [],
    interactionHistory: [],
    timeOfDay: new Date().getHours() < 12 ? "morning" :
               new Date().getHours() < 17 ? "afternoon" : "evening",
    mood: "neutral", // neutral, happy, busy
    responseStyle: "friendly", // friendly, professional, concise
    aiSuggestions: true,
    languageCode: localStorage.getItem("blipout_language") || "en"
  });
  const currentLanguageCode = userPreferences.languageCode || "en";

  // Sync i18next language → userPreferences so strings.js t() re-renders immediately
  useEffect(() => {
    const lang = i18n.language?.startsWith("te") ? "te" : "en";
    setUserPreferences((prev) => prev.languageCode === lang ? prev : { ...prev, languageCode: lang });
  }, [i18n.language]);

  const speechRecognitionSupported =
    typeof window !== "undefined" &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  // Chat context tracking for improved AI responses
  const [chatContext, setChatContext] = useState({
    currentTopic: null, // current conversation topic
    lastMentionedStore: null,
    lastMentionedProduct: null,
    conversationStage: "greeting", // greeting, exploring, recommending, checkout
    consecutiveQueries: 0,
    intentConfidence: {
      searching: 0,
      buying: 0,
      exploring: 0,
      needsHelp: 0
    }
  });

  useEffect(() => {
    let isMounted = true;

    async function syncBackendSession() {
      try {
        await syncBackendData();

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

    if (!didRunInitialBackendSyncRef.current) {
      didRunInitialBackendSyncRef.current = true;
      syncBackendSession();
    }

    return () => {
      isMounted = false;
    };
  }, [syncBackendData]);

  useEffect(() => {
    if (!backendOnline) return;
    const pending = readStoredJson("blipout_pending_gateway_checkout", null);
    if (!pending?.paymentLinkId || !Array.isArray(pending.items) || !pending.items.length) {
      return;
    }
    if (pending.createdAt && Date.now() - Number(pending.createdAt) > 60 * 60 * 1000) {
      localStorage.removeItem("blipout_pending_gateway_checkout");
      return;
    }

    let cancelled = false;
    async function finalizePaymentLinkOrder() {
      try {
        await withTimeout(
          createBackendOrder(
            {
              storeId: pending.storeId,
              addressId: pending.addressId,
              paymentMethod: "gateway",
              walletAmount: 0,
              gatewayPaymentLinkId: pending.paymentLinkId,
              discountTotal: Number(pending.discountTotal || 0),
              couponId: pending.couponId || undefined,
              distanceKm: Number(pending.distanceKm || 1.4),
              items: pending.items,
            },
            "customer",
          ),
          15000,
          "Payment was captured, but order creation is taking too long.",
        );
        if (cancelled) return;
        localStorage.removeItem("blipout_pending_gateway_checkout");
        setCartItems([]);
        setCartCouponCode("");
        setCartCouponResult(null);
        setShowCartSheet(false);
        setShowProductModal(false);
        setSelectedProduct(null);
        customerPaymentLockRef.current.cart = false;
        customerPaymentLockRef.current.product = false;
        setCartGatewayCheckoutLoading(false);
        setQuickPayProductId(null);
        await syncBackendData();
        showToast("Payment confirmed. Your order is now live.", "success");
      } catch (error) {
        if (cancelled) return;
        if (error?.code === "GATEWAY_PAYMENT_ALREADY_USED" || error?.status === 409) {
          localStorage.removeItem("blipout_pending_gateway_checkout");
          customerPaymentLockRef.current.cart = false;
          customerPaymentLockRef.current.product = false;
          setCartGatewayCheckoutLoading(false);
          setQuickPayProductId(null);
          await syncBackendData();
          showToast("Payment already confirmed. Your orders are refreshed.", "success");
          return;
        }
        showToast(
          getFriendlyErrorMessage(error, "Payment is captured, but order creation needs one more refresh."),
          "error",
        );
      } finally {
        if (typeof window !== "undefined" && window.location.search.includes("razorpay_link_return")) {
          window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash || ""}`);
        }
      }
    }

    finalizePaymentLinkOrder();
    return () => {
      cancelled = true;
    };
  }, [backendOnline, createBackendOrder, showToast, syncBackendData]);

  useEffect(() => {
    if (!backendCatalog.publicStores.length) {
      return;
    }

    syncEngagementData().catch(() => {});
  }, [backendCatalog.publicStores.length, syncEngagementData]);

  useEffect(() => {
    if (showCustomerOrderDetails || showProductView) {
      return;
    }

    const refreshFromBackend = () => {
      if (Date.now() - lastBackendSyncAtRef.current < 10000) {
        return;
      }

      if (
        showProductModal ||
        showStoreDetails ||
        showCartSheet ||
        showUserProfile ||
        showNotifications ||
        showCustomerOrderDetails ||
        showProductView ||
        chatOpen
      ) {
        return;
      }

      syncBackendData().catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshFromBackend();
      }
    };

    window.addEventListener("focus", refreshFromBackend);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", refreshFromBackend);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [
    chatOpen,
    showCartSheet,
    showCustomerOrderDetails,
    showNotifications,
    showProductModal,
    showProductView,
    showStoreDetails,
    showUserProfile,
    syncBackendData,
  ]);

  useEffect(() => {
    if (
      !showCustomerOrderDetails ||
      !isOutForDeliveryStatus(selectedCustomerOrder?.status)
    ) {
      setLiveRiderProgress(0);
      return undefined;
    }

    setLiveRiderProgress(0);
    const intervalId = window.setInterval(() => {
      setLiveRiderProgress((prev) => {
        const next = prev + 0.08;
        return next >= 0.92 ? 0.92 : next;
      });
    }, 2200);

    return () => window.clearInterval(intervalId);
  }, [selectedCustomerOrder?.id, selectedCustomerOrder?.status, showCustomerOrderDetails]);

  useEffect(() => {
    if (
      !showCustomerOrderDetails ||
      !selectedCustomerOrder ||
      !isOutForDeliveryStatus(selectedCustomerOrder.status) ||
      !selectedOrderRouteCoords
    ) {
      setRouteResult(null);
      return;
    }

    let retryTimer = null;
    let attempts = 0;
    let cancelled = false;

    const loadRoute = () => {
      if (cancelled) return;
      if (!window.google?.maps) {
        attempts += 1;
        if (attempts <= 20) {
          retryTimer = window.setTimeout(loadRoute, 250);
        }
        return;
      }

      const directionsService = new window.google.maps.DirectionsService();
      directionsService.route(
        {
          origin: selectedOrderRouteCoords.origin,
          destination: selectedOrderRouteCoords.destination,
          travelMode: window.google.maps.TravelMode.DRIVING,
        },
        (result, status) => {
          if (!cancelled && status === "OK") {
            setRouteResult(result);
          }
        }
      );
    };

    loadRoute();

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [
    selectedCustomerOrder?.id,
    selectedCustomerOrder?.status,
    selectedOrderRouteCoords,
    showCustomerOrderDetails,
  ]);

  useEffect(() => {
    if (!storeNavStore) {
      setStoreNavRoute(null);
      return;
    }

    setStoreNavLoading(true);
    let cancelled = false;
    let retryTimer = null;
    let attempts = 0;

    const computeNavRoute = () => {
      if (cancelled) return;
      if (!window.google?.maps) {
        attempts += 1;
        if (attempts <= 30) retryTimer = window.setTimeout(computeNavRoute, 250);
        else setStoreNavLoading(false);
        return;
      }

      const origin = userLocation
        ? { lat: userLocation.latitude, lng: userLocation.longitude }
        : null;
      const destination = {
        lat: storeNavStore.location.latitude,
        lng: storeNavStore.location.longitude,
      };

      if (!origin) {
        setStoreNavLoading(false);
        return;
      }

      new window.google.maps.DirectionsService().route(
        { origin, destination, travelMode: window.google.maps.TravelMode.DRIVING },
        (result, status) => {
          if (cancelled) return;
          setStoreNavLoading(false);
          if (status === "OK") setStoreNavRoute(result);
        },
      );
    };

    computeNavRoute();

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [storeNavStore, userLocation]);

  useEffect(() => {
    if (showProductModal || showStoreDetails) {
      setShowUserProfile(false);
      setShowNotifications(false);
    }
  }, [showProductModal, showStoreDetails]);

  useEffect(() => {
    const scopedCart = readStoredJson(cartStorageKey, null);
    if (Array.isArray(scopedCart)) {
      setCartItems(scopedCart);
      return;
    }

    const legacyCart = readStoredJson(STORAGE_KEYS.CART, []);
    if (legacyCart.length) {
      setCartItems(legacyCart);
      writeStoredJson(cartStorageKey, legacyCart);
    }
  }, [cartStorageKey]);

  useEffect(() => {
    writeStoredJson(cartStorageKey, cartItems);
    writeStoredJson(STORAGE_KEYS.CART, cartItems);
  }, [cartItems, cartStorageKey]);

  const handleWalletTopup = useCallback(
    async (amount) => {
      if (!Number.isFinite(amount) || amount <= 0) {
        return;
      }

      if (!isLocalApiUrl()) {
        showToast(
          "Wallet top-ups run through Razorpay on this environment.",
          "info"
        );
        return;
      }

      if (!backendOnline) {
        showToast(
          "Wallet top-up needs the backend right now. Please try again in a moment.",
          "error"
        );
        return;
      }

      try {
        await topupWallet(
          {
            amount,
            gatewayProvider: "manual",
            note: "Wallet top-up",
          },
          "customer"
        );
        const expectedBalance = walletBalance + amount;
        setWalletBalanceState(expectedBalance);
        await syncBackendData();
        triggerLightHaptic();
        showToast(`₹${amount.toLocaleString("en-IN")} added to your wallet.`);
      } catch (error) {
        console.error("Could not top up wallet through backend.", error);
        showToast(
          "Wallet top-up needs the backend right now. Please try again in a moment.",
          "error"
        );
      }
    },
    [backendOnline, walletBalance, showToast, syncBackendData]
  );

  const markNotificationRead = useCallback((notificationId) => {
    setNotificationItems((prev) =>
      prev.map((item) =>
        item.id === notificationId ? { ...item, read: true } : item
      )
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotificationItems((prev) => prev.map((item) => ({ ...item, read: true })));
    markNotificationsRead("customer").catch(() => {});
    showToast("All notifications marked as read.");
  }, [showToast]);

  useEffect(() => {
    let alive = true;
    getNotifications("customer")
      .then((response) => {
        if (!alive) return;
        setNotificationItems(
          (response?.data || []).map((item) => ({
            id: item.id,
            type: item.type || item.data_json?.type || "system",
            title: item.title,
            message: item.body || "",
            time: item.created_at ? new Date(item.created_at).toLocaleString("en-IN") : "",
            read: Boolean(item.is_read),
            actionable: Boolean(item.data_json?.orderId || item.data_json?.thelaId),
            actionText: item.type?.includes("order") ? "View order" : "Open",
            orderId: item.data_json?.orderId,
            data: item.data_json || {},
          }))
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [backendSyncStamp]);

  const handleNotificationAction = useCallback((notification) => {
    markNotificationRead(notification.id);

    if (notification.orderId) {
      setActiveTab("orders");
      setShowNotifications(false);
      showToast("Opened your orders for tracking.");
      return;
    }

    if (notification.storeId) {
      setActiveTab("stores");
      setShowNotifications(false);
      setStoreDetailsId(notification.storeId);
      setShowStoreDetails(true);
      return;
    }

    setShowNotifications(false);
    showToast(notification.actionText || "Notification opened.");
  }, [markNotificationRead, showToast]);

  const openDirectionsToStore = useCallback((order) => {
    const store = storeListings.find((entry) => entry.id === order?.storeId);
    const dest = store?.location
      ? { lat: store.location.latitude, lng: store.location.longitude }
      : null;
    if (!dest) {
      showToast("Store location not available for this order.", "error");
      return;
    }
    const orig = userLocation
      ? { lat: userLocation.latitude, lng: userLocation.longitude }
      : null;
    openNativeMaps(dest, orig, "driving");
  }, [showToast, storeListings, userLocation]);

  const openOrdersTab = useCallback(() => {
    setShowProductModal(false);
    setSelectedProduct(null);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setActiveTab("orders");
  }, []);

  const buildLocalOrderDetailState = useCallback(
    (order) => ({
      items: order.items || [],
      comments: [
        {
          id: `local-order-comment-${order.id}`,
          message:
            order.instructions ||
            order.specialInstructions ||
            "No special instructions were added for this order.",
          created_at: order.createdAt || new Date().toISOString(),
          sender_name: currentUserProfile.name,
          sender_role: "customer",
        },
      ],
      proofs: [],
      dispute: null,
      disputeMessages: [],
    }),
    [currentUserProfile.name]
  );

  const handleOpenOrderDetails = useCallback(
    async (order) => {
      openOrdersTab();
      setSelectedCustomerOrder({
        ...order,
        address: normalizeOrderAddress(order.address),
      });
      setShowCustomerOrderDetails(true);
      setOrderCommentDraft("");
      setOrderDisputeDraft("");
      setReturnRequest(null);
      setReturnReason("");
      setReturnDetails("");
      setReturnMsg(null);
      setIsOrderDetailLoading(true);

      if (!order.backendOrderId) {
        setCustomerOrderDetailState(buildLocalOrderDetailState(order));
        setIsOrderDetailLoading(false);
        return;
      }

      try {
        const detailsResponse = await getOrderDetails(order.backendOrderId, "customer");
        const orderDetails = detailsResponse?.data || {};

        let disputeBundle = { dispute: null, messages: [] };
        try {
          const disputeListResponse = await getDisputes("customer");
          const linkedDispute = (disputeListResponse?.data || []).find(
            (dispute) => String(dispute.order_id) === String(order.backendOrderId)
          );

          if (linkedDispute?.id) {
            const disputeDetailResponse = await getDisputeDetails(
              linkedDispute.id,
              "customer"
            );
            disputeBundle = disputeDetailResponse?.data
              ? {
                  dispute: disputeDetailResponse.data.dispute || null,
                  messages: disputeDetailResponse.data.messages || [],
                }
              : disputeBundle;
          }
        } catch {
          // No dispute attached yet for this order.
        }

        try {
          const rrResponse = await getReturnRequest(order.backendOrderId, "customer");
          setReturnRequest(rrResponse?.data || null);
        } catch {
          setReturnRequest(null);
        }

        setCustomerOrderDetailState({
          items: orderDetails.items || order.items || [],
          comments: orderDetails.comments || [],
          proofs: orderDetails.proofs || [],
          dispute: disputeBundle.dispute,
          disputeMessages: disputeBundle.messages,
        });
      } catch (error) {
        console.error("Could not load live order details.", error);
        setCustomerOrderDetailState(buildLocalOrderDetailState(order));
        showToast(
          "Live order details could not be loaded, so we showed the local order view instead.",
          "info"
        );
      } finally {
        setIsOrderDetailLoading(false);
      }
    },
    [buildLocalOrderDetailState, openOrdersTab, showToast]
  );

  const toggleFavoriteStore = useCallback(async (storeId) => {
    const store = resolvedStoreListings.find((entry) => entry.id === storeId);
    const existingBackendFavorite = backendFavoriteRecords.find(
      (favorite) =>
        String(favorite.store_id || "") === String(store?.backendStoreId || "")
    );
    const isAlreadyFavorite = mergedFavoriteStoreIds.includes(storeId);

    setFavoriteStoreIds((prev) => {
      const next = prev.includes(storeId)
        ? prev.filter((id) => id !== storeId)
        : [...prev, storeId];
      writeStoredJson(STORAGE_KEYS.FAVORITE_STORES, next);
      return next;
    });

    showToast(
      isAlreadyFavorite
        ? "Store removed from favorites."
        : "Store saved to favorites."
    );

    if (!backendOnline || !store?.backendStoreId) {
      return;
    }

    try {
      if (isAlreadyFavorite && existingBackendFavorite?.id) {
        await deleteFavorite(existingBackendFavorite.id, "customer");
      } else if (!isAlreadyFavorite) {
        await createFavorite({ storeId: store.backendStoreId }, "customer");
      }
      await syncEngagementData();
    } catch (error) {
      console.error("Could not sync favorite with backend.", error);
      showToast(
        "Favorite was saved locally, but backend sync needs another try.",
        "info"
      );
    }
  }, [
    backendFavoriteRecords,
    backendOnline,
    mergedFavoriteStoreIds,
    resolvedStoreListings,
    showToast,
    syncEngagementData,
  ]);

  const submitStoreReview = useCallback(async (storeId, rating, comment) => {
    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      showToast("Add a short review before submitting.", "error");
      return false;
    }

    setStoreReviewsMap((prev) => {
      const next = {
        ...prev,
        [storeId]: [
          {
            user: currentUserProfile.name,
            rating,
            comment: trimmedComment,
          },
          ...(prev[storeId] || []),
        ],
      };
      writeStoredJson(STORAGE_KEYS.STORE_REVIEWS, next);
      return next;
    });

    const store = resolvedStoreListings.find((entry) => entry.id === storeId);
    if (backendOnline && store?.backendStoreId) {
      try {
        await createReview(
          {
            storeId: store.backendStoreId,
            rating,
            comment: trimmedComment,
          },
          "customer"
        );
        await syncEngagementData();
      } catch (error) {
        console.error("Could not sync review with backend.", error);
        showToast(
          "Review was saved locally, but backend sync needs another try.",
          "info"
        );
      }
    }

    showToast("Review submitted.");
    return true;
  }, [
    backendOnline,
    currentUserProfile.name,
    resolvedStoreListings,
    showToast,
    syncEngagementData,
  ]);

  const handleSubmitOrderComment = useCallback(async () => {
    const trimmedMessage = orderCommentDraft.trim();
    if (!trimmedMessage || !selectedCustomerOrder) {
      return;
    }

    setIsSubmittingOrderComment(true);
    try {
      if (selectedCustomerOrder.backendOrderId) {
        await addOrderComment(
          selectedCustomerOrder.backendOrderId,
          { message: trimmedMessage },
          "customer"
        );
      }

      setCustomerOrderDetailState((prev) => ({
        ...prev,
        comments: [
          ...prev.comments,
          {
            id: `customer-comment-${Date.now()}`,
            message: trimmedMessage,
            created_at: new Date().toISOString(),
            sender_name: currentUserProfile.name,
            sender_role: "customer",
          },
        ],
      }));
      setOrderCommentDraft("");
      showToast("Order note sent successfully.");
    } catch (error) {
      console.error("Could not send order comment.", error);
      showToast("We couldn't send that note right now.", "error");
    } finally {
      setIsSubmittingOrderComment(false);
    }
  }, [currentUserProfile.name, orderCommentDraft, selectedCustomerOrder, showToast]);

	  const handleSubmitReturnRequest = useCallback(async () => {
    if (!returnReason || !selectedCustomerOrder?.backendOrderId) return;
    setIsSubmittingReturn(true);
    setReturnMsg(null);
    try {
      const res = await createReturnRequest(
        selectedCustomerOrder.backendOrderId,
        { reason: returnReason, details: returnDetails },
        "customer"
      );
      setReturnRequest(res?.data || { status: "pending" });
      setReturnMsg({ type: "success", text: "Return request submitted. We'll review it within 1–2 business days." });
    } catch (err) {
      setReturnMsg({ type: "error", text: err.message || "Could not submit return request." });
    } finally {
      setIsSubmittingReturn(false);
    }
	  }, [returnReason, returnDetails, selectedCustomerOrder]);

  const handleCancelCustomerOrder = useCallback(async (order) => {
    const backendOrderId = order?.backendOrderId || order?.id;
    if (!backendOrderId) {
      showToast("This order is not connected to live cancellation yet.", "error");
      return;
    }

    try {
      await updateOrderStatus(
        backendOrderId,
        { status: "cancelled", note: "Customer requested cancellation before store acceptance." },
        "customer",
      );
      showToast("Order cancelled. Refund review has started where applicable.", "success");
      await syncBackendData();
      if (selectedCustomerOrder?.backendOrderId === backendOrderId || selectedCustomerOrder?.id === backendOrderId) {
        setSelectedCustomerOrder((prev) => prev ? { ...prev, status: "Cancelled" } : prev);
      }
    } catch (error) {
      showToast(getFriendlyErrorMessage(error, "Could not cancel this order right now."), "error");
    }
  }, [selectedCustomerOrder, showToast, syncBackendData]);

	  const handleSubmitOrderDispute = useCallback(async () => {
    const trimmedDescription = orderDisputeDraft.trim();
    if (!trimmedDescription || !selectedCustomerOrder) {
      return;
    }

    if (!selectedCustomerOrder.backendOrderId) {
      showToast(
        "Disputes are only available for live orders synced to the backend.",
        "error"
      );
      return;
    }

    setIsSubmittingOrderDispute(true);
    try {
      const disputeResponse = await createDispute(
        {
          orderId: selectedCustomerOrder.backendOrderId,
          disputeType: "delivery_issue",
          description: trimmedDescription,
        },
        "customer"
      );
      const dispute = disputeResponse?.data || null;
      let disputeMessages = [];

      if (dispute?.id) {
        const disputeDetailResponse = await getDisputeDetails(dispute.id, "customer");
        disputeMessages = disputeDetailResponse?.data?.messages || [];
      }

      setCustomerOrderDetailState((prev) => ({
        ...prev,
        dispute,
        disputeMessages,
      }));
      setOrderDisputeDraft("");
      await syncBackendData();
      showToast("Dispute raised successfully.");
    } catch (error) {
      console.error("Could not raise dispute.", error);
      showToast("We couldn't raise the dispute right now.", "error");
    } finally {
      setIsSubmittingOrderDispute(false);
    }
  }, [
    currentUserProfile.name,
    getDisputeDetails,
    orderDisputeDraft,
    selectedCustomerOrder,
    showToast,
    syncBackendData,
  ]);

  const openProfileEditor = useCallback(() => {
    setProfileDraft({
      name: currentUserProfile.name,
      email: currentUserProfile.email,
      phone: currentUserProfile.phone,
      address: currentUserProfile.address,
      preferredPayment: currentUserProfile.preferredPayment,
      preferredLanguage: currentLanguageCode,
    });
    setShowProfileEditor(true);
  }, [
    currentUserProfile.address,
    currentUserProfile.email,
    currentUserProfile.name,
    currentUserProfile.phone,
    currentUserProfile.preferredPayment,
    currentLanguageCode,
  ]);

  const persistProfileSettings = useCallback(
    async (nextProfile, successMessage) => {
      setProfileOverrides(nextProfile);

      try {
        await updateSessionProfile(
          {
            fullName: nextProfile.name,
            email: nextProfile.email,
            phone: nextProfile.phone,
            address: nextProfile.address,
            preferredPayment: nextProfile.preferredPayment,
            preferredLanguage: nextProfile.preferredLanguage || currentLanguageCode,
            savedLocations: (nextProfile.savedLocations || []).map((location) => ({
              name: location.name,
              address: location.address,
              coords:
                location.coords &&
                Number.isFinite(Number(location.coords.lat)) &&
                Number.isFinite(Number(location.coords.lng))
                  ? {
                      lat: Number(location.coords.lat),
                      lng: Number(location.coords.lng),
                    }
                  : undefined,
            })),
          },
          "customer"
        );
        await syncBackendData();
      } catch {
        // Keep the profile cache durable locally even when the backend is unavailable.
      }

      if (successMessage) {
        showToast(successMessage);
      }
    },
    [currentLanguageCode, showToast, syncBackendData]
  );

  const handleToggleWhatsAppNotifications = useCallback(async () => {
    const nextEnabled = !whatsappNotificationsEnabled;
    const previousProfile = backendProfile;

    setIsWhatsAppPreferenceSaving(true);
    setBackendProfile((prev) => ({
      ...(prev || {}),
      whatsapp_notifications_enabled: nextEnabled,
    }));

    try {
      const response = await updateSessionProfile(
        { whatsappNotificationsEnabled: nextEnabled },
        "customer"
      );
      if (response?.data?.profile) {
        setBackendProfile(response.data.profile);
      }
      showToast(
        nextEnabled
          ? "WhatsApp order updates are on."
          : "WhatsApp order updates are off. OTP messages still work.",
        "success"
      );
    } catch (error) {
      setBackendProfile(previousProfile);
      showToast("Could not update WhatsApp preference right now.", "error");
    } finally {
      setIsWhatsAppPreferenceSaving(false);
    }
  }, [backendProfile, showToast, whatsappNotificationsEnabled]);

  const saveProfileDetails = useCallback(async () => {
    const nextPrimaryAddress = profileDraft.address.trim() || currentUserProfile.address;
    const existingSavedLocations = [
      ...(profileOverrides.savedLocations || currentUserProfile.savedLocations || []),
    ];
    const nextSavedLocations = existingSavedLocations.length
      ? existingSavedLocations.map((location, index) =>
          index === 0
            ? {
                ...location,
                name: location.name || "Home",
                address: nextPrimaryAddress,
              }
            : location
        )
      : [
          {
            name: "Home",
            address: nextPrimaryAddress,
            coords: null,
          },
        ];
    const nextProfile = {
      ...profileOverrides,
      name: profileDraft.name.trim() || currentUserProfile.name,
      email: profileDraft.email.trim() || currentUserProfile.email,
      phone: profileDraft.phone.trim() || currentUserProfile.phone,
      address: nextPrimaryAddress,
      preferredPayment:
        profileDraft.preferredPayment.trim() || currentUserProfile.preferredPayment,
      preferredLanguage: profileDraft.preferredLanguage || currentLanguageCode,
      savedLocations: nextSavedLocations,
    };
    setAppLanguage(nextProfile.preferredLanguage);
    setUserPreferences((prev) => ({ ...prev, languageCode: nextProfile.preferredLanguage }));

    await persistProfileSettings(nextProfile, "Profile updated successfully.");
    setShowProfileEditor(false);
  }, [
    currentUserProfile.address,
    currentUserProfile.email,
    currentUserProfile.name,
    currentUserProfile.phone,
    currentUserProfile.preferredPayment,
    profileDraft.address,
    profileDraft.email,
    profileDraft.name,
    profileDraft.phone,
    profileDraft.preferredPayment,
    profileDraft.preferredLanguage,
    profileOverrides,
    persistProfileSettings,
    currentLanguageCode,
  ]);

  const handleAddSavedLocation = useCallback(() => {
    setShowAddressPicker(true);
  }, []);

  const handleSavePickedAddress = useCallback(async (pickedAddress) => {
    const existingLocations = [
      ...(profileOverrides.savedLocations || currentUserProfile.savedLocations || []),
    ];
    const nextLocation = {
      name: pickedAddress.label || `Saved Place ${existingLocations.length + 1}`,
      address: [pickedAddress.address_line_1, pickedAddress.locality, pickedAddress.city].filter(Boolean).join(", "),
      coords: pickedAddress.latitude && pickedAddress.longitude
        ? { latitude: pickedAddress.latitude, longitude: pickedAddress.longitude }
        : null,
      pincode: pickedAddress.pincode || "",
    };
    await persistProfileSettings(
      {
        ...profileOverrides,
        savedLocations: [...existingLocations, nextLocation],
      },
      "Saved a new delivery location."
    );
    showToast("Location saved!", "success");
  }, [
    currentUserProfile.savedLocations,
    persistProfileSettings,
    profileOverrides,
    showToast,
  ]);

  const handleEditSavedLocation = useCallback(async (index) => {
    const existingLocations = [
      ...(profileOverrides.savedLocations || currentUserProfile.savedLocations || []),
    ];
    if (!existingLocations[index]) {
      return;
    }

    const currentLocation = existingLocations[index];
    existingLocations[index] = {
      ...currentLocation,
      name: currentLocation.name.includes("Updated")
        ? currentLocation.name
        : `${currentLocation.name} Updated`,
    };

    await persistProfileSettings(
      {
        ...profileOverrides,
        savedLocations: existingLocations,
      },
      "Location label updated."
    );
  }, [currentUserProfile.savedLocations, persistProfileSettings, profileOverrides]);

  const handleDeleteSavedLocation = useCallback(async (index) => {
    const existingLocations = [
      ...(profileOverrides.savedLocations || currentUserProfile.savedLocations || []),
    ];
    if (existingLocations.length <= 1) {
      showToast("Keep at least one saved location for deliveries.", "error");
      return;
    }

    existingLocations.splice(index, 1);
    await persistProfileSettings(
      {
        ...profileOverrides,
        savedLocations: existingLocations,
        address:
          existingLocations[0]?.address ||
          profileOverrides.address ||
          currentUserProfile.address,
      },
      "Location removed."
    );
  }, [
    currentUserProfile.address,
    currentUserProfile.savedLocations,
    persistProfileSettings,
    profileOverrides,
    showToast,
  ]);

  const handleEmailSupport = useCallback(() => {
    window.location.href = "mailto:support@blipout.com?subject=BlipOut%20Support";
  }, []);

  const handleDownloadData = useCallback(async () => {
    setIsDataExportLoading(true);
    try {
      const blob = await downloadProfileExport("customer");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "blipout-data-export.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast("Your data export is downloading.");
    } catch (error) {
      showToast(error.message || "Could not download your data right now.", "error");
    } finally {
      setIsDataExportLoading(false);
    }
  }, [showToast]);

  const handleDownloadOrderInvoice = useCallback(async (order) => {
    const orderId = order?.backendOrderId || order?.id;
    if (!orderId) {
      showToast("Invoice is available after the backend order is created.", "error");
      return;
    }

    showToast("Preparing invoice…", "info");
    let url = null;
    try {
      const blob = await downloadOrderInvoice(orderId, "customer");
      url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `blipout-invoice-${String(orderId).slice(0, 8)}.html`;
      link.target = "_blank";
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();

      showToast("Invoice downloaded. Open in browser → Print → Save as PDF.", "success");
      setTimeout(() => URL.revokeObjectURL(url), 90000);
    } catch (error) {
      if (url) URL.revokeObjectURL(url);
      const msg = error?.message || "Could not download the invoice.";
      showToast(
        msg.includes("401") || msg.includes("403")
          ? "Session expired — please log in again to download your invoice."
          : msg,
        "error",
      );
    }
  }, [showToast]);

  const handleShareReview = useCallback(async (review) => {
    const shareText = `Check out this review for ${review.storeName || "this store"} on BlipOut: ${review.comment}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "BlipOut review",
          text: shareText,
        });
        return;
      } catch {
        // Fall through to clipboard copy.
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      showToast("Review copied to your clipboard.");
    } catch {
      showToast("We couldn't share that review right now.", "error");
    }
  }, [showToast]);

  const handleOpenStoreNav = useCallback((store) => {
    setStoreNavStore(store);
    setStoreNavRoute(null);
    setStoreNavLoading(true);
  }, []);

  const handleCloseStoreNav = useCallback(() => {
    setStoreNavStore(null);
    setStoreNavRoute(null);
    setStoreNavLoading(false);
  }, []);

  const handleShareOrder = useCallback(async (order) => {
    const orderLabel = order?.id || order?.orderNumber || "your BlipOut order";
    const shareText = `Track ${orderLabel} from ${order?.store || "BlipOut"} in the BlipOut app.`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "BlipOut order",
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fall through to clipboard copy.
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      showToast("Order share text copied.");
    } catch {
      showToast("We couldn't share that order right now.", "error");
    }
  }, [showToast]);

  const buildStoreWhatsAppShareUrl = useCallback((store) => {
    const shareUrl = typeof window !== "undefined"
      ? `${window.location.origin}${ROUTES.HOME || "/"}#store-${store.id}`
      : "https://blipout.com/";
    const text = `Check out ${store.name} on BlipOut! ${shareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, []);

  const handleReviewHelpful = useCallback(() => {
    showToast("Thanks — that review was marked as helpful.");
  }, [showToast]);

  const requestUserLocation = useCallback(() => {
    const locationOptions = {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 60000
    };

    const handleLocationSuccess = async (position) => {
      const userCoords = normalizeGeolocationPosition(position);

      userLocationRef.current = userCoords;

      setUserLocation((prev) => (shouldReplaceLocation(prev, userCoords) ? userCoords : prev));
      setLocationDenied(false);
      setLocationPermBlocked(false);
      setLocationLabel("Current location");
      setMapCenter([userCoords.latitude, userCoords.longitude]);

      try {
        const areasResponse = await getPublicServiceAreas();
        const areas = areasResponse?.data || [];
        if (areas.length > 0) {
          const within = isWithinAnyServiceArea(userCoords.latitude, userCoords.longitude, areas);
          setOutsideServiceArea(!within);
        } else {
          setOutsideServiceArea(false);
        }
      } catch {
        setOutsideServiceArea(false);
      }
    };

    const handleLocationError = (error) => {
      const denied = error?.code === error?.PERMISSION_DENIED || error?.code === 1;
      const timedOut = error?.code === error?.TIMEOUT || error?.code === 3;
      const unavailable = error?.code === error?.POSITION_UNAVAILABLE || error?.code === 2;
      if (denied) setLocationPermBlocked(true);
      const message = denied
        ? "Location is blocked in your browser. To fix: open browser Settings → Site Settings → Location → allow blipout.com."
        : timedOut
          ? "Location took too long. Move to a clearer signal area and try again."
          : unavailable
            ? "Your device could not provide a location right now. Please try again."
            : "Location is not available on this device right now.";
      setLocationDenied(true);
      setLocationLabel(denied ? "Location blocked" : "Location unavailable");
      userLocationRef.current = null;
      setUserLocation(null);
      setMapCenter(null);
      setNearbyStores([]);
      setLoading(false);
      showToast(message, "error");
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      // Pre-check permission state so UI can show browser settings hint immediately
      if (navigator.permissions) {
        navigator.permissions.query({ name: "geolocation" }).then((result) => {
          if (result.state === "denied") {
            setLocationPermBlocked(true);
            setLocationDenied(true);
            setLocationLabel("Location blocked");
            setLoading(false);
          }
        }).catch(() => {});
      }

      navigator.geolocation.getCurrentPosition(
        handleLocationSuccess,
        handleLocationError,
        locationOptions
      );

      const watchId = navigator.geolocation.watchPosition(
        handleLocationSuccess,
        () => {},
        locationOptions
      );

      return () => navigator.geolocation.clearWatch(watchId);
    } else {
      handleLocationError();
    }

    return undefined;
  }, [showToast]);

  // Performance-optimized fetch user location and initialize data
  useEffect(() => {
    setLoading(true);
    const stopLocationWatch = requestUserLocation();

    // Responsive design: Listen for screen size changes
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);

    // Apply any saved preferences from localStorage
    const savedPreferences = localStorage.getItem(STORAGE_KEYS.USER_PREFERENCES);
    if (savedPreferences) {
      try {
        const parsedPreferences = JSON.parse(savedPreferences);
        setUserPreferences(prevPrefs => ({
          ...prevPrefs,
          ...parsedPreferences
        }));
      } catch (e) {
        console.error("Error parsing saved preferences:", e);
      }
    }

    // Cleanup function
    return () => {
      if (typeof stopLocationWatch === "function") stopLocationWatch();
      window.removeEventListener("resize", handleResize);
    };
  }, [requestUserLocation]);

  useEffect(() => {
    if (!userLocation) {
      setNearbyStores((prev) => (prev.length === 0 ? prev : []));
      setLoading(false);
      return;
    }

    const filteredStores = resolvedStoreListings
      .filter(
        (store) =>
          Number.isFinite(Number(store?.location?.latitude)) &&
          Number.isFinite(Number(store?.location?.longitude))
      )
      .map((store) => ({
        ...store,
        distance: (getDistance(userLocation, store.location) / 1000).toFixed(1),
      }))
      .filter((store) => parseFloat(store.distance) <= 10)
      .sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

    const nextStores = filteredStores.length > 0 ? filteredStores : resolvedStoreListings;

    setNearbyStores((prev) => (
      JSON.stringify(prev.map((store) => [store.id, store.distance])) ===
      JSON.stringify(nextStores.map((store) => [store.id, store.distance]))
        ? prev
        : nextStores
    ));
    setLoading(false);
  }, [resolvedStoreListings, userLocation]);

  useEffect(() => {
    if (!userLocation) return;

    const previousSyncedAt = lastLocationBackendSyncRef.current;
    if (Date.now() - previousSyncedAt < 12000) return;

    lastLocationBackendSyncRef.current = Date.now();
    updateSessionProfile(
      {
        lastLatitude: Number(userLocation.latitude),
        lastLongitude: Number(userLocation.longitude),
      },
      "customer"
    ).catch(() => {});
    syncBackendData().catch(() => {});
  }, [syncBackendData, userLocation]);

  // Save user preferences to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.USER_PREFERENCES, JSON.stringify({
        favoriteCategories: userPreferences.favoriteCategories,
        aiSuggestions: userPreferences.aiSuggestions,
        responseStyle: userPreferences.responseStyle,
        languageCode: userPreferences.languageCode,
      }));
      if (userPreferences.languageCode) {
        setAppLanguage(userPreferences.languageCode);
      }
    } catch (e) {
      console.error("Error saving preferences:", e);
    }
  }, [
    userPreferences.favoriteCategories,
    userPreferences.aiSuggestions,
    userPreferences.responseStyle,
    userPreferences.languageCode,
  ]);

  // Custom useEffect for auto-scrolling chat with smooth animation
  useEffect(() => {
    if (!chatOpen) {
      return;
    }

    if (chatContainerRef.current) {
      const scrollOptions = {
        top: chatContainerRef.current.scrollHeight,
        behavior: 'smooth'
      };
      chatContainerRef.current.scrollTo(scrollOptions);
    }
  }, [chatMessages, chatOpen]);

  useEffect(() => {
    if (!chatOpen || !chatInputRef.current) {
      return;
    }

    const focusTimer = window.setTimeout(() => {
      chatInputRef.current?.focus();
    }, 120);

    return () => window.clearTimeout(focusTimer);
  }, [chatOpen]);

  // Enhanced search with shop grouping, categorization, and relevance scoring
  const handleSearch = useCallback((term) => {
    setSearchTerm(term);

    if (!term.trim()) {
      setFilteredProducts([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    setActiveTab("home");

    // Track search in user preferences
    if (term.trim().length > 2) {
      setUserPreferences(prev => {
        const newRecentSearches = [
          term.trim(),
          ...prev.recentSearches.filter(s => s !== term.trim())
        ].slice(0, 5);

        return {
          ...prev,
          recentSearches: newRecentSearches
        };
      });
    }

    // Comprehensive search across all store products with enhanced context
    const results = [];
    const storesWithMatchingProducts = new Map(); // Track stores with matching products

    // First pass: Find all matching products and calculate relevance scores
    resolvedStoreListings.forEach((store) => {
      if (store.products) {
        // Check store matches
        const storeNameMatches = String(store.name || "").toLowerCase().includes(term.toLowerCase());
        const storeTypeMatches = String(store.storeType || "").toLowerCase().includes(term.toLowerCase()) ||
                               String(store.specialization || "").toLowerCase().includes(term.toLowerCase());

        // Track matching products for this store
        const matchingProducts = [];

        store.products.forEach((product) => {
          // Multi-factor product matching with weighted relevance
          let relevanceScore = 0;

          // Exact product name match (highest relevance)
          if (String(product.name || "").toLowerCase() === term.toLowerCase()) {
            relevanceScore += 30;
          }
          // Product name contains search term
          else if (String(product.name || "").toLowerCase().includes(term.toLowerCase())) {
            relevanceScore += 20;
          }

          // Category match
          if (String(product.category || "").toLowerCase().includes(term.toLowerCase())) {
            relevanceScore += 15;
          }

          // Word-by-word matching for multi-word searches
          const searchWords = term.toLowerCase().split(/\s+/).filter(w => w.length > 2);
          searchWords.forEach(word => {
            if (String(product.name || "").toLowerCase().includes(word)) {
              relevanceScore += 5;
            }
            if (String(product.category || "").toLowerCase().includes(word)) {
              relevanceScore += 3;
            }
          });

          // Store matches also contribute to product relevance
          if (storeNameMatches) relevanceScore += 10;
          if (storeTypeMatches) relevanceScore += 8;

          // Consider products with relevance > 0 as matches
          if (relevanceScore > 0) {
            const enhancedProduct = {
              ...product,
              storeName: store.name,
              storeId: store.id,
              storeType: store.storeType,
              storeImage: store.imageUrl,
              storeDistance: store.distance,
              storeRating: store.rating,
              relevanceScore
            };

            results.push(enhancedProduct);
            matchingProducts.push(enhancedProduct);
          }
        });

        // If this store has matching products, add it to our Map
        if (matchingProducts.length > 0 || storeNameMatches || storeTypeMatches) {
          // Calculate store's overall relevance based on best product match
          const storeRelevanceScore = Math.max(
            storeNameMatches ? 25 : 0,
            storeTypeMatches ? 20 : 0,
            ...matchingProducts.map(p => p.relevanceScore)
          );

          storesWithMatchingProducts.set(store.id, {
            store,
            matchingProducts,
            relevanceScore: storeRelevanceScore
          });
        }
      }
    });

    // Sort results by relevance score (descending)
    results.sort((a, b) => b.relevanceScore - a.relevanceScore);

    // Add store grouping metadata to the results
    const groupedResults = {
      allProducts: results,
      storeGroups: Array.from(storesWithMatchingProducts.values())
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
    };

    setFilteredProducts(groupedResults);
  }, [resolvedStoreListings]);

  const handleVoiceSearch = useCallback(() => {
    const Recognition = typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
    if (!Recognition) {
      showToast("Voice search not available", "error");
      return;
    }
    try {
      setVoiceSearchState("listening");
      const recognition = new Recognition();
      recognition.lang = getSpeechLanguage(currentLanguageCode);
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        setVoiceSearchState("processing");
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) handleSearch(transcript);
        window.setTimeout(() => setVoiceSearchState("idle"), 350);
      };
      recognition.onerror = () => {
        setVoiceSearchState("idle");
        showToast("Voice search not available", "error");
      };
      recognition.onend = () => {
        setVoiceSearchState((state) => (state === "listening" ? "idle" : state));
      };
      recognition.start();
    } catch {
      setVoiceSearchState("idle");
      showToast("Voice search not available", "error");
    }
  }, [currentLanguageCode, handleSearch, showToast]);

  useEffect(() => {
    const trimmedSearch = searchTerm.trim();
    const timer = window.setTimeout(async () => {
      setIsStoresSearchLoading(true);
      try {
        const [storesResponse, productsResponse] = await Promise.all([
          getPublicStores({
            ...(userLocationRef.current
              ? {
                  lat: userLocationRef.current.latitude,
                  lon: userLocationRef.current.longitude,
                }
              : {}),
            search: trimmedSearch || undefined,
          }),
          getPublicProducts({
            search: trimmedSearch || undefined,
          }),
        ]);
        const publicStores = Array.isArray(storesResponse?.data)
          ? storesResponse.data
          : storesResponse?.data?.data || [];
        const publicProducts = Array.isArray(productsResponse?.data)
          ? productsResponse.data
          : productsResponse?.data?.data || [];
        setBackendCatalog((current) => ({
          ...current,
          storesByName: Object.fromEntries(
            publicStores.map((store) => [store.business_name, store.id])
          ),
          productsById: Object.fromEntries(
            publicProducts.map((product) => [
              String(product.id),
              { productId: product.id, storeId: product.store_id },
            ])
          ),
          productsByKey: Object.fromEntries(
            publicProducts.map((product) => [
              toCatalogKey(product.store_name, product.name),
              { productId: product.id, storeId: product.store_id },
            ])
          ),
          publicStores,
          publicProducts,
        }));
      } catch (error) {
        showToast(error.message || "Could not search nearby stores.", "error");
      } finally {
        setIsStoresSearchLoading(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchTerm, showToast, toCatalogKey]);

  // Filter search results by category
  const getFilteredResults = useCallback(() => {
    if (!filteredProducts.allProducts) return { allProducts: [], storeGroups: [] };

    // Apply category filter
    let filteredResults = filteredProducts.allProducts;
    if (categoryFilter) {
      filteredResults = filteredResults.filter(product =>
        product.category.toLowerCase().includes(categoryFilter.toLowerCase()) ||
        product.storeType === categoryFilter
      );
    }

    // Apply sorting
    switch(sortOption) {
      case 'price-low':
        filteredResults = [...filteredResults].sort((a, b) => {
          const priceA = parsePriceString(a.price);
          const priceB = parsePriceString(b.price);
          return priceA - priceB;
        });
        break;
      case 'price-high':
        filteredResults = [...filteredResults].sort((a, b) => {
          const priceA = parsePriceString(a.price);
          const priceB = parsePriceString(b.price);
          return priceB - priceA;
        });
        break;
      case 'rating':
        filteredResults = [...filteredResults].sort((a, b) =>
          b.storeRating - a.storeRating
        );
        break;
      case 'distance':
        filteredResults = [...filteredResults].sort((a, b) =>
          parseFloat(a.storeDistance) - parseFloat(b.storeDistance)
        );
        break;
      case 'relevance':
      default:
        // Already sorted by relevance
        break;
    }

    // Recalculate store groups based on filtered products
    const storeMap = new Map();
    filteredResults.forEach(product => {
      if (!storeMap.has(product.storeId)) {
        const store = resolvedStoreListings.find(s => s.id === product.storeId);
        storeMap.set(product.storeId, {
          store,
          matchingProducts: [],
          relevanceScore: product.relevanceScore
        });
      }
      storeMap.get(product.storeId).matchingProducts.push(product);
    });

    const updatedStoreGroups = Array.from(storeMap.values())
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    return {
      allProducts: filteredResults,
      storeGroups: updatedStoreGroups
    };
  }, [filteredProducts, categoryFilter, sortOption, resolvedStoreListings]);

  // Helper function to parse price strings into comparable numbers
  const parsePriceString = (priceStr) => {
    if (!priceStr) return 0;
    // Remove currency symbol, commas, and other non-numeric characters
    const numericStr = priceStr.replace(/[^0-9.]/g, '');
    return parseFloat(numericStr) || 0;
  };

  const cartItemCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [cartItems]
  );

  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + parsePriceString(item.price) * Number(item.quantity || 0),
        0
      ),
    [cartItems]
  );
  const cartDiscount = Number(cartCouponResult?.valid ? cartCouponResult.discountAmount : 0);
  const cartPayableTotal = Math.max(0, cartSubtotal - cartDiscount);

  const backendStatusLabel = useMemo(() => {
    if (!backendOnline) {
      return t("status_offline");
    }

    if (
      backendSyncStamp ||
      backendProfile ||
      backendCatalog.publicStores.length > 0 ||
      backendCatalog.publicProducts.length > 0 ||
      !walletLoading
    ) {
      return t("status_live");
    }

    if (!backendSyncStamp) {
      return t("status_connecting");
    }

    return t("status_live");
  }, [
    backendCatalog.publicProducts.length,
    backendCatalog.publicStores.length,
    backendOnline,
    backendProfile,
    t,
    i18n.language,
    backendSyncStamp,
    walletLoading,
  ]);

  const lastSyncedLabel = useMemo(() => {
    if (
      !backendSyncStamp &&
      backendOnline &&
      (backendProfile ||
        backendCatalog.publicStores.length > 0 ||
        backendCatalog.publicProducts.length > 0 ||
        !walletLoading)
    ) {
      return "Updated just now";
    }

    if (!backendSyncStamp) {
      return "Waiting for live data";
    }

    return `Updated ${new Date(backendSyncStamp).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }, [
    backendCatalog.publicProducts.length,
    backendCatalog.publicStores.length,
    backendOnline,
    backendProfile,
    backendSyncStamp,
    walletLoading,
  ]);

  const refreshCustomerDashboard = useCallback(() => {
    syncBackendData().catch(() => {});
    syncEngagementData().catch(() => {});
  }, [syncBackendData, syncEngagementData]);

  const cartGroups = useMemo(() => {
    const groups = new Map();

    cartItems.forEach((item) => {
      const storeId = item.storeId || "unknown-store";
      const existing = groups.get(storeId) || {
        storeId,
        storeName: item.storeName || "Local store",
        storeDistance: item.storeDistance || null,
        items: [],
        subtotal: 0,
        itemCount: 0,
      };

      existing.items.push(item);
      existing.subtotal += parsePriceString(item.price) * Number(item.quantity || 0);
      existing.itemCount += Number(item.quantity || 0);
      groups.set(storeId, existing);
    });

    return Array.from(groups.values());
  }, [cartItems]);

  const getBackendProductForUiProduct = useCallback(
    (product) =>
      backendCatalog.productsById[String(product?.backendProductId || product?.productId || product?.id || "")] ||
      backendCatalog.productsByKey[toCatalogKey(product?.storeName, product?.name)] ||
      null,
    [backendCatalog.productsById, backendCatalog.productsByKey, toCatalogKey]
  );

  const ensureCheckoutAddressId = useCallback(async () => {
    if (backendCatalog.addressId) {
      return backendCatalog.addressId;
    }

    const addressText =
      formatAddress(currentUserProfile?.address, "") ||
      formatAddress(currentUserProfile?.savedLocations?.[0], "") ||
      locationLabel ||
      "Current location";

    await updateSessionProfile(
      {
        address: addressText,
        savedLocations: [
          {
            name: locationLabel || "Current location",
            address: addressText,
          },
        ],
      },
      "customer"
    );

    const bootstrap = await getSessionBootstrap("customer");
    const nextAddressId = bootstrap?.data?.addresses?.find((address) => address.is_default)?.id ||
      bootstrap?.data?.addresses?.[0]?.id ||
      null;

    if (!nextAddressId) {
      throw new Error("Add a delivery address before checkout.");
    }

    setBackendCatalog((current) => ({ ...current, addressId: nextAddressId }));
    return nextAddressId;
  }, [backendCatalog.addressId, currentUserProfile, locationLabel]);

  const addToCart = useCallback((product, quantity = 1) => {
    if (!product?.storeId) {
      showToast("This product cannot be added to cart right now.", "error");
      return;
    }

    if (
      ageVerificationEnabled &&
      product.ageRestricted === true &&
      sessionStorage.getItem("blipout_age_verified") !== "true"
    ) {
      const confirmed = window.confirm("Please confirm you are 18 or older to add this item.");
      if (!confirmed) {
        showToast("Age confirmation is required for this item.", "error");
        return;
      }
      sessionStorage.setItem("blipout_age_verified", "true");
    }

    triggerLightHaptic();
    setCartItems((prev) => {
      const cartKey = `${product.storeId}:${product.id}`;
      const existingIndex = prev.findIndex(
        (item) => (item.cartKey || `${item.storeId}:${item.productId}`) === cartKey
      );
      if (existingIndex >= 0) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + quantity,
        };
        return next;
      }

      return [
        ...prev,
        {
          cartKey,
          productId: product.id,
          name: product.name,
          price: product.price,
          quantity,
          emoji: product.emoji || "🛍️",
          image: product.image,
          storeId: product.storeId,
          storeName: product.storeName,
          category: product.category,
          ageRestricted: product.ageRestricted === true,
          storeDistance: product.storeDistance,
        },
      ];
    });

    setShowProductModal(false);
    setSelectedProduct(null);
    showToast(`${product.name} added to cart. Tap the cart to review it.`);
  }, [ageVerificationEnabled, showToast]);

  const handleReorderOrder = useCallback(async (order) => {
    const orderId = order?.backendOrderId || order?.id;
    if (!orderId || !reorderEnabled) {
      showToast(reorderEnabled ? "This order can’t be reordered yet." : "Reorder is not enabled yet.", "info");
      return;
    }

    try {
      const response = await reorderOrder(orderId, "customer");
      const productsById = new Map(
        (backendCatalog.publicProducts || []).map((product) => [String(product.id), product])
      );
      let addedCount = 0;

      (response?.data?.items || []).forEach((item) => {
        const product = productsById.get(String(item.productId));
        if (!product) return;
        const store = backendCatalog.publicStores.find((entry) => String(entry.id) === String(product.store_id));
        addToCart({
          id: product.id,
          storeId: store?.id || product.store_id,
          storeName: store?.business_name || product.store_name || order.store,
          name: product.name,
          price: formatDisplayRupees(product.price),
          imageUrl: product.image_url,
          category: product.category_name,
          stock: product.stock_qty,
          backendProductId: product.id,
        }, Number(item.quantity || 1));
        addedCount += 1;
      });

      if (!addedCount) {
        setActiveTab("stores");
        showToast("Reorder preview is ready, but those items are not in the current catalog.", "info");
        return;
      }

      setActiveTab("cart");
      triggerLightHaptic();
      showToast(`${addedCount} reordered item${addedCount === 1 ? "" : "s"} added with current prices.`);
    } catch (error) {
      showToast(error.message || "Could not reorder this order right now.", "error");
    }
  }, [addToCart, backendCatalog.publicProducts, backendCatalog.publicStores, reorderEnabled, showToast]);

  const handleApplyCartCoupon = useCallback(async () => {
    if (!cartCouponCode.trim()) {
      showToast("Enter a coupon code.", "error");
      return;
    }
    if (!cartGroups.length) {
      showToast("Add items before applying a coupon.", "error");
      return;
    }
    setIsApplyingCoupon(true);
    try {
      const response = await applyCoupon(
        {
          code: cartCouponCode.trim(),
          cartTotal: cartSubtotal,
          storeId: cartGroups[0]?.storeId,
        },
        "customer"
      );
      setCartCouponResult(response?.data || null);
      showToast(response?.data?.valid ? "Coupon applied." : response?.data?.reason || "Coupon could not be applied.", response?.data?.valid ? "success" : "error");
    } catch (error) {
      showToast(error?.message || "Coupon could not be applied.", "error");
    } finally {
      setIsApplyingCoupon(false);
    }
  }, [cartCouponCode, cartGroups, cartSubtotal, showToast]);

  const updateCartItemQuantity = useCallback((productId, nextQuantity) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          (item.cartKey || `${item.storeId}:${item.productId}`) === productId
            ? { ...item, quantity: Math.max(0, nextQuantity) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const removeCartItem = useCallback((productId) => {
    setCartItems((prev) =>
      prev.filter((item) => (item.cartKey || `${item.storeId}:${item.productId}`) !== productId)
    );
  }, []);

  const placeWalletOrder = useCallback(async (product, quantity = 1, availableWalletBalance = walletBalance) => {
    const orderTotal = parsePriceString(product.price) * quantity;

    if (orderTotal <= 0) {
      showToast("This item cannot be paid from the wallet right now.", "error");
      return false;
    }

    if (availableWalletBalance < orderTotal) {
      showToast("Not enough wallet balance for this payment.", "error");
      return false;
    }

    const backendProduct = getBackendProductForUiProduct(product);

    if (backendOnline && backendProduct) {
      try {
        const addressId = await ensureCheckoutAddressId();
        const optimisticWalletBalance = Math.max(0, availableWalletBalance - orderTotal);
        setWalletBalanceState(optimisticWalletBalance);
        setShowProductModal(false);
        setSelectedProduct(null);
        await createBackendOrder(
          {
            storeId: backendProduct.storeId,
            addressId,
            paymentMethod: "wallet",
            walletAmount: WALLET_ORDER_MAX_AMOUNT,
            distanceKm: Number(product.storeDistance || 1.4),
            items: [{ productId: backendProduct.productId, quantity }],
          },
          "customer"
        );

        await syncBackendData();
        triggerLightHaptic();
        showToast(
          `${product.name} ordered successfully through the live local backend.`
        );
        return true;
      } catch (error) {
        setWalletBalanceState(availableWalletBalance);
        setShowProductModal(true);
        setSelectedProduct(product);
        console.error("Backend wallet order failed.", error);
      }
    }

    showToast(
      "Order placement depends on the backend right now. Please try again in a moment.",
      "error"
    );
    return false;
  }, [
    backendOnline,
    ensureCheckoutAddressId,
    getBackendProductForUiProduct,
    walletBalance,
    parsePriceString,
    showToast,
    syncBackendData,
  ]);

  const placeCartOrder = useCallback(async (availableWalletBalance = walletBalance) => {
    if (!cartItems.length) {
      showToast("Your cart is empty right now.", "error");
      return false;
    }

    if (cartSubtotal <= 0) {
      showToast("Your cart total is not valid yet.", "error");
      return false;
    }

    if (availableWalletBalance < cartPayableTotal) {
      showToast(
        `You need ₹${(cartPayableTotal - availableWalletBalance).toLocaleString("en-IN")} more to place this order.`,
        "error"
      );
      return false;
    }

    const backendCartGroups = cartGroups.map((group) => ({
      ...group,
      backendItems: group.items
        .map((item) => {
          const backendProduct = getBackendProductForUiProduct(item);

          return backendProduct
            ? {
                productId: backendProduct.productId,
                quantity: item.quantity,
                storeId: backendProduct.storeId,
              }
            : null;
        })
        .filter(Boolean),
    }));

    if (
      backendOnline &&
      backendCartGroups.every(
        (group) =>
          group.backendItems.length === group.items.length &&
          group.backendItems.every((item) => item.storeId === group.backendItems[0].storeId)
      )
    ) {
      try {
        const addressId = await ensureCheckoutAddressId();
        const optimisticWalletBalance = Math.max(0, availableWalletBalance - cartPayableTotal);
        setWalletBalanceState(optimisticWalletBalance);
        for (const group of backendCartGroups) {
          const groupDiscount = cartDiscount > 0 && cartSubtotal > 0
            ? Math.round((cartDiscount * (group.subtotal / cartSubtotal) + Number.EPSILON) * 100) / 100
            : 0;
          await createBackendOrder(
            {
              storeId: group.backendItems[0].storeId,
              addressId,
              paymentMethod: "wallet",
              walletAmount: WALLET_ORDER_MAX_AMOUNT,
              discountTotal: groupDiscount,
              couponId: cartCouponResult?.couponId || undefined,
              distanceKm: Number(group.storeDistance || 1.4),
              items: group.backendItems.map(({ productId, quantity }) => ({
                productId,
                quantity,
              })),
            },
            "customer"
          );
        }

        await syncBackendData();
        setCartItems([]);
        setCartCouponCode("");
        setCartCouponResult(null);
        setShowCartSheet(false);
        triggerLightHaptic();
        showToast(
          `Cart checkout placed ${backendCartGroups.length} ${backendCartGroups.length === 1 ? "order" : "orders"} through the live backend.`
        );
        return true;
      } catch (error) {
        setWalletBalanceState(availableWalletBalance);
        console.error("Backend cart order failed.", error);
      }
    }

    showToast("Cart checkout depends on the backend right now. Please try again in a moment.", "error");
    return false;
  }, [
    backendOnline,
    cartGroups,
    cartCouponResult,
    cartDiscount,
    cartItems,
    cartPayableTotal,
    cartSubtotal,
    walletBalance,
    showToast,
    syncBackendData,
    ensureCheckoutAddressId,
    getBackendProductForUiProduct,
  ]);

  // Razorpay Route cart checkout: pay the seller linked account, then place the backend order.
  const placeCartOrderWithRazorpay = useCallback(async () => {
    if (cartGatewayCheckoutLoading || customerPaymentLockRef.current.cart) return;

    if (!cartItems.length || cartPayableTotal <= 0) {
      showToast("Your cart is empty.", "error");
      return;
    }

    if (cartGroups.length !== 1) {
      showToast("Direct seller payments are one store at a time. Please checkout one store group first.", "error");
      return;
    }

    const group = cartGroups[0];
    const backendItems = group.items
      .map((item) => {
        const backendProduct = getBackendProductForUiProduct(item);
        return backendProduct
          ? { productId: backendProduct.productId, quantity: item.quantity, storeId: backendProduct.storeId }
          : null;
      })
      .filter(Boolean);

    if (
      !backendOnline ||
      backendItems.length !== group.items.length ||
      !backendItems.every((item) => item.storeId === backendItems[0].storeId)
    ) {
      showToast("Cart checkout depends on the backend right now. Please try again in a moment.", "error");
      return;
    }

    try {
      customerPaymentLockRef.current.cart = true;
      setCartGatewayCheckoutLoading(true);
      const addressId = await withTimeout(
        ensureCheckoutAddressId(),
        12000,
        "Delivery address setup is taking too long. Please refresh and try again.",
      );
      const previewPayload = {
        storeId: backendItems[0].storeId,
        addressId,
        paymentMethod: "gateway",
        walletAmount: 0,
        discountTotal: cartDiscount,
        couponId: cartCouponResult?.couponId || undefined,
        distanceKm: Number(group.storeDistance || 1.4),
        items: backendItems.map(({ productId, quantity }) => ({ productId, quantity })),
      };
      const orderPreview = await withTimeout(
        previewOrder(previewPayload, "customer"),
        12000,
        "Order preview is taking too long. Please try again.",
      );
      const previewTotals = orderPreview?.data || {};
      const paymentAmount = Math.max(1, Number(previewTotals.gatewayAmount || previewTotals.grandTotal || cartPayableTotal));
      const orderData = await withTimeout(
        createRazorpayPaymentLink(
          {
            amount: paymentAmount,
            storeId: backendItems[0].storeId,
            description: `BlipOut cart payment for ${group.storeName}`,
          },
          "customer",
        ),
        12000,
        "Razorpay payment link creation is taking too long. Please try again.",
      );
      if (!orderData.success || !orderData.data?.shortUrl) {
        throw new Error("Razorpay payment link creation failed");
      }

      localStorage.setItem("blipout_pending_gateway_checkout", JSON.stringify({
        type: "cart",
        createdAt: Date.now(),
        storeId: backendItems[0].storeId,
        addressId,
        discountTotal: cartDiscount,
        couponId: cartCouponResult?.couponId || null,
        distanceKm: Number(group.storeDistance || 1.4),
        items: backendItems.map(({ productId, quantity }) => ({ productId, quantity })),
        paymentLinkId: orderData.data.paymentLinkId,
        referenceId: orderData.data.referenceId,
      }));
      redirectToRazorpayPaymentLink(orderData.data.shortUrl);
      return;    } catch (error) {
      customerPaymentLockRef.current.cart = false;
      setCartGatewayCheckoutLoading(false);
      showToast(getFriendlyErrorMessage(error, "Could not open payment gateway. Please try wallet checkout."), "error");
    }
  }, [
    cartGatewayCheckoutLoading,
    cartGroups,
    cartItems,
    cartPayableTotal,
    backendOnline,
    cartCouponResult,
    cartDiscount,
    currentUserProfile,
    loadRazorpayCheckout,
    showToast,
    syncBackendData,
    ensureCheckoutAddressId,
    getBackendProductForUiProduct,
  ]);

  // Razorpay-powered quick-buy for single product
  const placeProductOrderWithRazorpay = useCallback(async (product, quantity = 1) => {
    if (!product) return;
    const productPayId = product.id || product.productId || product.name;
    if (quickPayProductId || customerPaymentLockRef.current.product) return;
    const amount = parsePriceString(product.price) * quantity;
    if (!amount) {
      showToast("Cannot determine price. Try wallet checkout.", "error");
      return;
    }

    try {
      customerPaymentLockRef.current.product = true;
      setQuickPayProductId(productPayId);
      const backendProduct = getBackendProductForUiProduct(product);
      if (!backendOnline || !backendProduct) {
        showToast("Order placement depends on the backend right now. Please try again in a moment.", "error");
        return;
      }
      const addressId = await withTimeout(
        ensureCheckoutAddressId(),
        12000,
        "Delivery address setup is taking too long. Please refresh and try again.",
      );
      const previewPayload = {
        storeId: backendProduct.storeId,
        addressId,
        paymentMethod: "gateway",
        walletAmount: 0,
        distanceKm: Number(product.storeDistance || 1.4),
        items: [{ productId: backendProduct.productId, quantity }],
      };
      const orderPreview = await withTimeout(
        previewOrder(previewPayload, "customer"),
        12000,
        "Order preview is taking too long. Please try again.",
      );
      const previewTotals = orderPreview?.data || {};
      const paymentAmount = Math.max(1, Number(previewTotals.gatewayAmount || previewTotals.grandTotal || amount));
      const orderData = await withTimeout(
        createRazorpayPaymentLink(
          {
            amount: paymentAmount,
            storeId: backendProduct.storeId,
            description: `BlipOut payment for ${product.name}`,
          },
          "customer",
        ),
        12000,
        "Razorpay payment link creation is taking too long. Please try again.",
      );
      if (!orderData.success || !orderData.data?.shortUrl) {
        throw new Error("Razorpay payment link failed");
      }

      localStorage.setItem("blipout_pending_gateway_checkout", JSON.stringify({
        type: "product",
        createdAt: Date.now(),
        storeId: backendProduct.storeId,
        addressId,
        distanceKm: Number(product.storeDistance || 1.4),
        items: [{ productId: backendProduct.productId, quantity }],
        paymentLinkId: orderData.data.paymentLinkId,
        referenceId: orderData.data.referenceId,
      }));
      redirectToRazorpayPaymentLink(orderData.data.shortUrl);
      return;    } catch (error) {
      customerPaymentLockRef.current.product = false;
      setQuickPayProductId(null);
      showToast(
        getFriendlyErrorMessage(error, "Payment gateway unavailable. Please try again or use wallet checkout."),
        "error"
      );
    }
  }, [
    backendOnline,
    createBackendOrder,
    currentUserProfile,
    loadRazorpayCheckout,
    parsePriceString,
    quickPayProductId,
    showToast,
    syncBackendData,
    ensureCheckoutAddressId,
    getBackendProductForUiProduct,
  ]);

  const handleReserveProduct = useCallback(async (product, quantity = 1) => {
    const backendProduct = getBackendProductForUiProduct(product);
    if (!backendProduct) {
      showToast("Reservation depends on the backend catalog. Please refresh and try again.", "error");
      return;
    }

    setReservationLoadingProductId(product.id);
    try {
      await reserveProduct(
        backendProduct.productId,
        {
          quantity,
          note: `${product.name} reservation from customer dashboard`,
        },
        "customer",
      );
      showToast("Reservation sent to the seller. They can keep this item aside when stock is tight.");
    } catch (error) {
      showToast(getFriendlyErrorMessage(error, "Could not reserve this item."), "error");
    } finally {
      setReservationLoadingProductId(null);
    }
  }, [getBackendProductForUiProduct, showToast]);

  // Product details view handler
  const viewProductDetails = useCallback((product) => {
    setShowUserProfile(false);
    setShowNotifications(false);
    setIsMobileMenuOpen(false);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setProductModalQuantity(1);
    setSelectedProduct(product);
    setShowProductModal(true);

    // Track for personalization
    setUserPreferences(prev => {
      const updatedViewedProducts = [
        {
          id: product.id,
          name: product.name,
          storeId: product.storeId,
          category: product.category,
          timestamp: new Date()
        },
        ...prev.viewedProducts.filter(p => p.id !== product.id)
      ].slice(0, 10);

      // Update favorite categories based on viewed products
      let updatedCategories = [...prev.favoriteCategories];
      const storeType = storeListings.find(s => s.id === product.storeId)?.storeType;

      if (storeType && !updatedCategories.includes(storeType)) {
        updatedCategories = [storeType, ...updatedCategories].slice(0, 3);
      }

      return {
        ...prev,
        viewedProducts: updatedViewedProducts,
        favoriteCategories: updatedCategories
      };
    });
  }, []);

  // Store details view handler
  const viewStoreDetails = useCallback((storeId) => {
    setShowUserProfile(false);
    setShowNotifications(false);
    setIsMobileMenuOpen(false);
    setShowProductModal(false);
    setSelectedProduct(null);
    setStoreModalActiveTab("products");
    setStoreModalCategoryFilter("all");
    setStoreModalSortBy("popularity");
    setStoreDetailsId(storeId);
    setShowStoreDetails(true);
    // Update map center to store location
    const store = storeListings.find(s => s.id === storeId);
    if (store) {
      setMapCenter([store.location.latitude, store.location.longitude]);
    }
  }, []);

  const openAssistantChat = useCallback((prefillMessage = "") => {
    setShowNotifications(false);
    setShowUserProfile(false);
    setIsMobileMenuOpen(false);
    if (typeof prefillMessage === "string") {
      setCurrentMessage(prefillMessage);
    }
    setChatOpen(true);
  }, []);

  const closeAssistantChat = useCallback(() => {
    setChatOpen(false);
  }, []);

  const openCartSheet = useCallback(() => {
    setShowNotifications(false);
    setShowUserProfile(false);
    setIsMobileMenuOpen(false);
    setChatOpen(false);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setShowProductModal(false);
    setSelectedProduct(null);
    setShowCartSheet(true);
  }, []);

  const openStoresHub = useCallback(() => {
    setShowNotifications(false);
    setShowUserProfile(false);
    setIsMobileMenuOpen(false);
    setShowProductModal(false);
    setSelectedProduct(null);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setActiveTab("stores");
  }, []);

  const openOrdersHub = useCallback(() => {
    setShowNotifications(false);
    setShowUserProfile(false);
    setIsMobileMenuOpen(false);
    setShowProductModal(false);
    setSelectedProduct(null);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setActiveTab("orders");
  }, []);

  const openSavedHub = useCallback(() => {
    setShowNotifications(false);
    setShowUserProfile(false);
    setIsMobileMenuOpen(false);
    setShowProductModal(false);
    setSelectedProduct(null);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setActiveTab("schedule");
  }, []);

  const openWalletHub = useCallback(() => {
    if (!walletEnabled) {
      setActiveTab("profile");
      return;
    }
    setShowNotifications(false);
    setShowUserProfile(false);
    setIsMobileMenuOpen(false);
    setShowProductModal(false);
    setSelectedProduct(null);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setActiveTab("wallet");
  }, [walletEnabled]);

  // Clean backend-driven chat flow
  const handleSendMessage = useCallback(async (e, overrideMessage) => {
    if (e) e.preventDefault();

    const message = String(
      typeof overrideMessage === "string" ? overrideMessage : currentMessage
    ).trim();
    if (!message || isTyping) return;

    const currentStoreName =
      storeListings.find((store) => store.id === storeDetailsId)?.name ||
      selectedProduct?.storeName ||
      null;

    const userMessageId = `user-${chatMessageIdRef.current++}`;
    const botMessageId = `bot-${chatMessageIdRef.current++}`;

    setChatMessages((prev) => [
      ...prev,
      {
        id: userMessageId,
        type: "user",
        text: message,
        timestamp: new Date(),
      },
    ].slice(-40));
    setCurrentMessage("");
    setIsTyping(true);

    const cartTotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
    const recentOrder = pastOrdersState[pastOrdersState.length - 1] ?? null;

    try {
      const response = await sendAssistantChat(
        {
          message,
          role: "customer",
          language: i18n.language,
          context: {
            activeTab,
            productName: selectedProduct?.name,
            storeName: currentStoreName,
            userName: currentUserProfile?.name,
            walletBalance,
            nearbyStoreCount: visibleStores.length,
            cartItemCount: cartItems.reduce((sum, i) => sum + i.qty, 0),
            cartTotal: cartTotal > 0 ? cartTotal : undefined,
            scheduledOrderCount: scheduledOrdersState.length,
            pastOrderCount: pastOrdersState.length,
            activeOrderCount: scheduledOrdersState.filter((o) =>
              !["Delivered", "Completed", "Cancelled", "delivered", "completed", "cancelled"].includes(getOrderStatus(o))
            ).length,
            nearbyStoreNames: visibleStores.slice(0, 5).map((s) => s.name).join(", "),
            recentOrderName: recentOrder?.storeName ?? recentOrder?.name ?? undefined,
            recentOrderTotal: recentOrder?.total ?? recentOrder?.orderTotal ?? undefined,
            recentOrderStatus: recentOrder?.status ?? undefined,
            recentOrderStore: pastOrdersState?.[0]?.store || "",
            currentPage: activeTab,
          },
        },
        "customer"
      );

      setChatMessages((prev) => [
        ...prev,
        {
          id: botMessageId,
          type: "bot",
          text:
            response?.data?.text ||
            "I can help with nearby stores, products, wallet payments, and order tracking.",
          timestamp: new Date(),
        },
      ].slice(-40));
    } catch (error) {
      console.error("Gemini chat failed", error);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `bot-error-${botMessageId}`,
          type: "bot",
          text: buildCustomerAssistantFallbackReply({
            activeTab,
            walletBalance,
            nearbyStoreCount: visibleStores.length,
            cartItemCount: cartItems.reduce((sum, i) => sum + i.qty, 0),
            recentOrderStore: recentOrder?.storeName ?? recentOrder?.store ?? "",
          }),
          timestamp: new Date(),
        },
      ].slice(-40));
    } finally {
      setIsTyping(false);
    }
  }, [activeTab, cartItems, currentMessage, currentUserProfile, walletBalance, isTyping, nearbyStores, pastOrdersState, scheduledOrdersState, selectedProduct, storeDetailsId, storeListings]);

  const triggerAssistantPrompt = useCallback((message) => {
    openAssistantChat(message);
    if (assistantPromptTimerRef.current) {
      window.clearTimeout(assistantPromptTimerRef.current);
    }
    assistantPromptTimerRef.current = window.setTimeout(() => {
      const syntheticEvent = { preventDefault: () => {} };
      handleSendMessage(syntheticEvent, message);
      assistantPromptTimerRef.current = null;
    }, 300);
  }, [handleSendMessage, openAssistantChat]);

  useEffect(() => {
    if (!chatOpen && assistantPromptTimerRef.current) {
      window.clearTimeout(assistantPromptTimerRef.current);
      assistantPromptTimerRef.current = null;
    }

    return () => {
      if (chatOpen && assistantPromptTimerRef.current) {
        window.clearTimeout(assistantPromptTimerRef.current);
        assistantPromptTimerRef.current = null;
      }
    };
  }, [chatOpen]);

  const handleSuggestionClick = useCallback((suggestion) => {
    setCurrentMessage(suggestion);
  }, []);

  // Enhanced UI Components with Accessibility and Performance Optimizations

  // Card component with enhanced variants
  const Card = useCallback(({ children, className = "", variant = "default", onClick }) => {
    const variantClasses = {
      default: "bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(241,237,255,0.92))] border border-[#131b2e]/8",
      elevated: "bg-[linear-gradient(180deg,rgba(255,255,255,1),rgba(241,237,255,0.94))] border border-[#131b2e]/8 shadow-[0_18px_42px_rgba(30,22,51,0.09)]",
      highlight: "bg-[linear-gradient(180deg,rgba(255,255,255,1),rgba(241,237,255,0.94))] border border-[#4f46e5]/26 shadow-[0_18px_42px_rgba(30,22,51,0.11)]",
      primary: "bg-[linear-gradient(180deg,#ffffff_0%,#f1edff_100%)] border border-[#c7c4d8]",
      secondary: "bg-[linear-gradient(180deg,#ffffff_0%,#eef3ff_100%)] border border-[#dbe8ff]",
      accent: "bg-[linear-gradient(180deg,#ffffff_0%,#f7f4ff_100%)] border border-[#e0d9ff]",
    };

    return (
      <div
        className={`rounded-2xl shadow-sm overflow-hidden transition-all duration-200 ${variantClasses[variant]} ${onClick ? "cursor-pointer hover:shadow-md" : ""} ${className}`}
        onClick={onClick}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      >
        {children}
      </div>
    );
  }, []);

  // Chat typing indicator component. Keep it steady so the assistant never feels like it is flickering.
  const TypingIndicator = useCallback(() => (
    <div className="flex items-center space-x-1 py-2 px-3 rounded-2xl bg-[#f2efff] w-fit">
      <span className="h-2 w-2 rounded-full bg-[#4f46e5]" />
      <span className="h-2 w-2 rounded-full bg-[#7c43ab]" />
      <span className="h-2 w-2 rounded-full bg-[#06b6d4]" />
    </div>
  ), []);

  // Enhanced Button component with variants and accessibility
  const Button = useCallback(({
    children,
    onClick,
    variant = "primary",
    className = "",
    icon,
    fullWidth = false,
    disabled = false,
    size = "md",
    type = "button",
    ariaLabel
  }) => {
    const baseClasses = "rounded-2xl transition-all duration-150 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-offset-2";

    const variantClasses = {
      primary: "bg-[#4f46e5] hover:bg-[#5847dc] text-white shadow-sm focus:ring-[#4f46e5]",
      secondary: "bg-[linear-gradient(180deg,#ffffff_0%,#f2efff_100%)] hover:bg-[#e2dfff] text-[#131b2e] border border-[#c7c4d8] focus:ring-[#4f46e5]",
      success: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm focus:ring-emerald-500",
      outlined: "bg-white/90 hover:bg-[#f2efff] text-[#131b2e] border border-[#131b2e]/14 focus:ring-[#4f46e5]",
      danger: "bg-red-500 hover:bg-red-600 text-white shadow-sm focus:ring-red-500",
      ghost: "bg-transparent hover:bg-[#f3efff] text-[#131b2e]",
      accent1: "bg-[#f3efff] hover:bg-[#e8e2ff] text-[#4f46e5] focus:ring-[#4f46e5]",
      accent2: "bg-[#eef3ff] hover:bg-[#e2ebff] text-[#06b6d4] focus:ring-[#06b6d4]",
    };

    const sizeClasses = {
      sm: "px-2 py-1 text-xs",
      md: "px-4 py-2 text-sm",
      lg: "px-5 py-2.5 text-base",
      xl: "px-6 py-3 text-lg"
    };

    const disabledClasses = disabled ? "opacity-50 cursor-not-allowed" : "hover:scale-[1.02] active:scale-[0.98]";

    return (
      <button
        type={type}
        onClick={disabled ? undefined : onClick}
        disabled={disabled}
        className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${disabledClasses} ${fullWidth ? "w-full" : ""} ${className}`}
        aria-label={ariaLabel || children}
      >
        {icon && <span className="mr-2">{icon}</span>}
        {children}
      </button>
    );
  }, []);

  // Badge component with enhanced variants
  const Badge = useCallback(({ text, variant = "primary", size = "small", icon, className = "" }) => {
    const variantColors = {
      primary: "bg-[#131b2e] text-white",
      secondary: "bg-[#f3efff] text-[#4f46e5]",
      success: "bg-emerald-600 text-white",
      warning: "bg-[#f39c12] text-white",
      danger: "bg-red-500 text-white",
      info: "bg-[#06b6d4] text-white",
      accent1: "bg-[#f3efff] text-[#4f46e5]",
      accent2: "bg-[#eef3ff] text-[#06b6d4]",
      grocery: "bg-[#e9fbf1] text-[#2ecc71]",
      produce: "bg-[#e9fbf1] text-[#2ecc71]",
      dairy: "bg-[#eef3ff] text-[#06b6d4]",
      bakery: "bg-[#fff4e8] text-[#f39c12]",
      grains: "bg-[#f3efff] text-[#4f46e5]",
      health: "bg-[#eef3ff] text-[#06b6d4]",
      household: "bg-[#f5ecff] text-[#7c43ab]",
      snacks: "bg-[#fdecef] text-[#e74c3c]",
      beverages: "bg-[#edf5ff] text-[#06b6d4]",
      "street food": "bg-[#fff4e8] text-[#f39c12]",
      outline: "bg-transparent border border-[#131b2e]/14 text-[#464555]",
    };

    const sizeClasses = {
      small: "text-xs px-2 py-0.5",
      medium: "text-sm px-2.5 py-1",
      large: "px-3 py-1.5",
    };

    return (
      <span
        className={`${variantColors[variant] || variantColors.primary} ${
          sizeClasses[size]
        } rounded-full flex items-center justify-center font-medium whitespace-nowrap ${className}`}
      >
        {icon && <span className="mr-1">{icon}</span>}
        {text}
      </span>
    );
  }, []);

  // Store Card Component with enhanced interactivity and loading states
  const StoreCard = useCallback(({ store, onViewDetails, isLoading }) => {
    if (isLoading) {
      return (
        <Card className="h-full">
          <div className="p-4">
            <div className="flex justify-between items-start">
              <div className="flex items-center">
                <div className="w-12 h-12 mr-3 rounded-xl bg-gray-200" />
                <div>
                  <div className="h-5 w-32 bg-gray-200 rounded mb-2" />
                  <div className="h-4 w-24 bg-gray-200 rounded" />
                </div>
              </div>
              <div className="h-6 w-16 bg-gray-200 rounded-full" />
            </div>
            <div className="mt-4 h-4 w-full bg-gray-200 rounded" />
            <div className="mt-2 h-4 w-5/6 bg-gray-200 rounded" />
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-24 w-full bg-gray-200 rounded-xl" />
              ))}
            </div>
            <div className="mt-4 flex justify-between gap-2">
              <div className="h-10 w-full bg-gray-200 rounded-xl" />
              <div className="h-10 w-full bg-gray-200 rounded-xl" />
            </div>
          </div>
        </Card>
      );
    }

    return (
      <motion.div
        layout={false}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        whileHover={{ y: -4 }}
      >
        <Card className="h-full">
          <div className="p-4">
            <div className="flex justify-between items-start">
              <div className="flex items-center">
                <div className="relative">
                  <img
                    src={store.imageUrl}
                    alt={store.name}
                    className="w-12 h-12 mr-3 rounded-xl p-1 bg-[#f5f3ff] shadow-sm object-contain"
                    loading="lazy"
                    decoding="async"
                    onError={(event) =>
                      handleCardImageError(event, store.name || `store-${store.id}`)
                    }
                  />
                  <div
                    className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                    style={{
                      backgroundColor: store.openStatus > 85 ? '#4ade80' :
                                      store.openStatus > 70 ? '#facc15' : '#ef4444',
                      border: '1px solid white'
                    }}
                    title={`${store.openStatus > 85 ? 'Open' :
                            store.openStatus > 70 ? 'Closing Soon' : 'Limited Hours'}`}
                  />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-[#131b2e] line-clamp-1">
                    {store.name}
                  </h3>
                  <div className="flex items-center mt-1">
                    <div className="flex items-center text-amber-500">
                      <Star size={14} fill="currentColor" />
                      <span className="ml-1 text-sm font-medium">
                        {store.rating}
                      </span>
                    </div>
                    <span className="mx-2 text-gray-300">•</span>
                    <span className="text-sm text-[#464555] flex items-center">
                      <MapPin size={12} className="mr-1" />
                      {store.distance} km
                    </span>
                    <span className="mx-2 text-gray-300">•</span>
                    <span className="text-xs font-semibold text-green-600 bg-green-50 px-1.5 py-0.5 rounded-full">
                      ~{Math.max(10, Math.round(parseFloat(store.distance || 1) * 8 + 8))} min
                    </span>
                  </div>
                </div>
              </div>
              <Badge
                text={store.storeType.charAt(0).toUpperCase() + store.storeType.slice(1)}
                variant={store.storeType}
                size="medium"
              />
            </div>

            <div className="mt-4 flex flex-col gap-2 text-sm text-[#464555] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center">
                <Clock size={14} className="mr-1" />
                <span>{store.openHours}</span>
              </div>
              <div className="flex items-center">
                <Truck size={14} className="mr-1" />
                <span>{store.delivery}</span>
              </div>
            </div>

            <p className="mt-3 text-sm text-[#464555] line-clamp-2">
              {store.description}
            </p>

            {store.products && (
              <div className="mt-4">
                <h4 className="text-sm font-medium text-[#131b2e] mb-2 flex items-center">
                  <ShoppingBasket size={14} className="mr-1" />
                  {t("popular_products")}
                </h4>
                <div className="flex space-x-2 overflow-x-auto pb-2 scrollbar-thin hide-scrollbar">
                  {store.products.slice(0, 3).map((product) => (
                    <motion.div
                      key={product.id}
                      className="flex-shrink-0 w-24 cursor-pointer"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() =>
                        viewProductDetails({
                          ...product,
                          storeName: store.name,
                          storeId: store.id,
                          storeImage: store.imageUrl,
                        })
                      }
                    >
                      <div className="h-24 w-24 rounded-xl bg-[#f5f3ff] flex items-center justify-center overflow-hidden">
                        <img
                          src={withUnsplashParams(resolveProductDisplayImage(product), product.name)}
                          alt={product.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                          decoding="async"
                          onError={(event) =>
                            handleCardImageError(event, product.name || `product-${product.id}`)
                          }
                        />
                      </div>
                      <p className="text-xs text-[#131b2e] mt-1 truncate">
                        {product.name}
                      </p>
                      <p className="text-xs font-medium text-[#131b2e]">
                        {product.price}
                      </p>
                    </motion.div>
                  ))}
                  <motion.div
                    className="flex-shrink-0 w-24 cursor-pointer"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => onViewDetails(store.id)}
                  >
                    <div className="h-24 w-24 rounded-xl bg-[#f5f3ff] flex items-center justify-center">
                      <p className="text-[#131b2e] text-xs font-medium">
                        {t("view_all")}
                      </p>
                    </div>
                  </motion.div>
                </div>
              </div>
            )}

            {store.discounts && store.discounts.length > 0 && (
              <div className="mt-3 bg-[#f5f3ff] rounded-xl p-2 text-xs">
                <div className="flex items-center font-medium text-[#131b2e] mb-1">
                  <Zap size={12} className="mr-1 text-amber-500" />
                  {t("current_offers")}
                </div>
                <p className="text-[#464555] truncate">{store.discounts[0]}</p>
              </div>
            )}

            <div className="mt-4 flex justify-between gap-2">
              <Button
                variant="outlined"
                className="flex-1 py-2 text-sm"
                onClick={() => onViewDetails(store.id)}
                icon={<Eye size={14} />}
              >
                {t("view_store")}
              </Button>
              <Button
                variant="outlined"
                className="py-2 px-3 text-sm border-[#4f46e5]/30 text-[#4f46e5] hover:bg-[#eef2ff]"
                icon={<Navigation size={14} />}
                title="Get directions"
                onClick={() => handleOpenStoreNav(store)}
              />
              <a
                href={buildStoreWhatsAppShareUrl(store)}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-2xl border border-[#25d366]/30 bg-[#ecfff4] px-3 py-2 text-sm font-bold text-[#128c4b] transition hover:bg-[#dbffe9]"
              >
                <MessageSquare size={14} className="mr-2" />
                WhatsApp
              </a>
              <Button
                variant="primary"
                className="flex-1 py-2 text-sm"
                icon={<MessageSquare size={14} />}
                onClick={() => triggerAssistantPrompt(`Tell me more about ${store.name}`)}
              >
                Chat
              </Button>
            </div>
          </div>
        </Card>
      </motion.div>
    );
  }, [buildStoreWhatsAppShareUrl, handleOpenStoreNav, triggerAssistantPrompt, viewProductDetails]);

  // Product Card Component with enhanced animation and loading state
  const ProductCard = useCallback(({ product, onClick, isLoading }) => {
    if (isLoading) {
      return <ProductSkeleton />;
    }

    return (
      <motion.div
        className="rounded-2xl bg-white shadow-md overflow-hidden border border-gray-100 cursor-pointer transition-all hover:shadow-lg product-card-compact-mobile"
        onClick={() => onClick(product)}
        whileHover={{ y: -4, boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)' }}
        whileTap={{ scale: 0.98 }}
        initial={false}
        transition={{ duration: 0.2 }}
        >
        <div className="group h-48 overflow-hidden relative product-card-media-mobile">
          <img
            src={withUnsplashParams(resolveProductDisplayImage(product), product.name)}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
            loading="lazy"
            decoding="async"
            onError={(event) =>
              handleCardImageError(event, product.name || `product-${product.id}`)
            }
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
          <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <button
              className="p-1.5 bg-white rounded-full shadow-md text-[#131b2e]"
              onClick={(event) => {
                event.stopPropagation();
                onClick(product);
              }}
            >
              <Eye size={16} />
            </button>
          </div>
        </div>
        <div className="p-3 product-card-body-mobile">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-medium text-[#131b2e] line-clamp-1">{product.name}</h3>
              <p className="text-sm text-[#464555]">{product.category}</p>
            </div>
            <p className="font-semibold text-[#131b2e]">{product.price}</p>
          </div>
          <div className="flex items-center mt-2">
            <img
              src={withUnsplashParams(product.storeImage)}
              alt={product.storeName}
              className="w-5 h-5 rounded-full mr-1"
              loading="lazy"
              decoding="async"
              onError={(event) =>
                handleCardImageError(event, product.storeName || `store-${product.storeId}`)
              }
            />
            <span className="text-xs text-[#777587] truncate">{product.storeName}</span>
          </div>
          <button
            className="mt-3 flex w-full items-center justify-center rounded-xl bg-[#243430] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#314641]"
            onClick={(event) => {
              event.stopPropagation();
              addToCart(product, 1);
            }}
          >
            <ShoppingCart size={15} className="mr-2" />
            Add to Cart
          </button>
        </div>
      </motion.div>
    );
  }, [addToCart]);

  // Product Modal Component with enhanced UX and animations
  const ProductModal = useCallback(({ product, onClose }) => {
    const quantity = productModalQuantity;
    const setQuantity = setProductModalQuantity;

    if (!product) return null;

    const store = storeListings.find((s) => s.id === product.storeId);

    // Find similar products (inline, no useMemo to avoid hooks-in-callback issues)
    const similarProducts = (!store || !store.products)
      ? []
      : store.products
          .filter(p =>
            p.id !== product.id &&
            (p.category === product.category ||
             p.name.toLowerCase().includes(product.name.toLowerCase().split(' ')[0])))
          .slice(0, 4);

    return (
      <motion.div
        className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-2 backdrop-blur-sm sm:items-center sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="relative max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-auto rounded-t-[1.5rem] bg-white shadow-xl sm:max-h-[90vh] sm:rounded-2xl"
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: "spring", damping: 25 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white text-gray-800 hover:bg-gray-200 shadow-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>

          <div className="h-64 md:h-80 overflow-hidden relative">
            <img
              src={withUnsplashParams(resolveProductDisplayImage(product), product.name)}
              alt={product.name}
              className="w-full h-full object-cover"
              decoding="async"
              onError={(event) =>
                handleCardImageError(event, product.name || `product-${product.id}`)
              }
            />
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent h-24 pointer-events-none">
              <div className="absolute bottom-4 left-4">
                <Badge
                  text={product.category}
                  variant="primary"
                  size="medium"
                  className="shadow-md"
                />
              </div>
            </div>
          </div>

          <div className="p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-2xl font-semibold text-[#131b2e]">
                  {product.name}
                </h2>
                <div className="flex items-center mt-1">
                  <span className="text-[#777587] text-sm flex items-center">
                    <Store size={14} className="mr-1" />
                    from {product.storeName}
                  </span>
                </div>
              </div>
              <div className="text-xl font-bold text-[#131b2e]">
                {product.price}
              </div>
            </div>

            <div className="mt-6 space-y-6">
              <div>
                <h3 className="text-lg font-medium text-[#131b2e] mb-2 flex items-center">
                  <FileText size={18} className="mr-2" />
                  Product Details
                </h3>
                <p className="text-[#464555]">
                  This premium quality {product.name.toLowerCase()} is available
                  at {product.storeName}, located just {store?.distance}km away.
                  {store?.offers && ` Special offer: ${store.offers}`}
                </p>

                <div className="mt-4 flex items-center">
                  <div className="flex items-center space-x-2 mr-4">
                    <button
                      className="w-8 h-8 rounded-full flex items-center justify-center border border-gray-300 text-[#464555] hover:bg-[#f2f1fa]"
                      onClick={() => setQuantity(q => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="w-8 text-center font-medium">{quantity}</span>
                    <button
                      className="w-8 h-8 rounded-full flex items-center justify-center border border-gray-300 text-[#464555] hover:bg-[#f2f1fa]"
                      onClick={() => setQuantity(q => q + 1)}
                      aria-label="Increase quantity"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                  <div className="font-medium">
                    Total: {product.price.includes('/') ?
                      product.price :
                      `₹${(parsePriceString(product.price) * quantity).toLocaleString('en-IN')}`
                    }
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-medium text-[#131b2e] mb-2 flex items-center">
                  <Store size={18} className="mr-2" />
                  Store Information
                </h3>
                <div className="flex items-center bg-[#f5f3ff] rounded-xl p-3">
                  <img
                    src={withUnsplashParams(product.storeImage)}
                    alt={product.storeName}
                    className="w-12 h-12 rounded-xl mr-4 p-1 bg-white shadow-sm"
                    loading="lazy"
                    decoding="async"
                    onError={(event) =>
                      handleCardImageError(event, product.storeName || `store-${product.storeId}`)
                    }
                  />
                  <div className="flex-1">
                    <div className="flex justify-between">
                      <p className="font-medium text-[#131b2e]">
                        {product.storeName}
                      </p>
                      <div className="flex items-center text-amber-500">
                        <Star size={14} fill="currentColor" />
                        <span className="ml-1">{store?.rating}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2 text-xs text-[#464555]">
                      <span className="flex items-center">
                        <MapPin size={12} className="mr-1" />
                        {store?.distance}km
                      </span>
                      <span className="flex items-center">
                        <Clock size={12} className="mr-1" />
                        {store?.openHours}
                      </span>
                      <span className="flex items-center">
                        <Truck size={12} className="mr-1" />
                        {store?.delivery}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {similarProducts.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium text-[#131b2e] mb-2 flex items-center">
                    <ShoppingBag size={18} className="mr-2" />
                    Similar Products
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {similarProducts.map(p => (
                      <motion.div
                        key={p.id}
                        className="rounded-xl overflow-hidden border border-gray-100 cursor-pointer"
                        whileHover={{ y: -2, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                        onClick={() => {
                          setSelectedProduct({
                            ...p,
                            storeName: store.name,
                            storeId: store.id,
                            storeImage: store.imageUrl,
                          });
                        }}
                      >
                        <div className="h-24 overflow-hidden">
                          <img
                            src={withUnsplashParams(resolveProductDisplayImage(p), p.name)}
                            alt={p.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            decoding="async"
                            onError={(event) =>
                              handleCardImageError(event, p.name || `product-${p.id}`)
                            }
                          />
                        </div>
                        <div className="p-2">
                          <p className="text-xs font-medium line-clamp-1">{p.name}</p>
                          <p className="text-xs text-[#464555]">{p.price}</p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {store?.offers && (
                <div className="bg-[#ffeefa] rounded-xl p-4">
                  <h3 className="text-sm font-medium text-[#131b2e] mb-1 flex items-center">
                    <Zap size={16} className="mr-1 text-pink-500" />
                    Special Offer
                  </h3>
                  <p className="text-sm text-[#464555]">{store.offers}</p>
                </div>
              )}

              <div className="rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8c796d]">
                      Wallet Balance
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[#221814]">
                      ₹{walletBalance.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <Badge
                    text="Wallet ready"
                    variant="accent1"
                    icon={<Sparkles size={12} />}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-4">
                {/* Primary: Razorpay */}
                <button
                  type="button"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4f46e5] px-4 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(108,92,231,0.28)] transition-all hover:-translate-y-0.5 hover:bg-[#3525cd] active:translate-y-0"
                  onClick={() => placeProductOrderWithRazorpay(product, quantity)}
                >
                  <Zap size={16} />
                  {`Buy Now · ₹${(parsePriceString(product.price) * quantity).toLocaleString("en-IN")} via Razorpay`}
                </button>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-[#4f46e5]/20 bg-[#f2f3ff] px-3 py-2.5 text-center text-sm font-semibold leading-tight text-[#4f46e5] transition-colors hover:bg-[#ece8ff]"
                    onClick={() => placeWalletOrder(product, quantity)}
                  >
                    <Wallet size={15} />
                    Wallet
                  </button>
                  <button
                    type="button"
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-[#4f46e5]/20 bg-white px-3 py-2.5 text-center text-sm font-semibold leading-tight text-[#4f46e5] transition-colors hover:bg-[#f2f3ff]"
                    onClick={() => addToCart(product, quantity)}
                  >
                    <ShoppingCart size={15} />
                    Add to Cart
                  </button>
                </div>

                {Number(product.stockQty || 0) <= 3 ? (
                  <button
                    type="button"
                    className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#0f766e]/20 bg-[#ecfdf5] px-3 py-2.5 text-sm font-semibold text-[#0f766e] transition-colors hover:bg-[#d1fae5] disabled:cursor-not-allowed disabled:opacity-70"
                    onClick={() => handleReserveProduct(product, quantity)}
                    disabled={reservationLoadingProductId === product.id}
                  >
                    <Bookmark size={15} />
                    {reservationLoadingProductId === product.id ? "Reserving..." : "Reserve with seller"}
                  </button>
                ) : null}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#131b2e]/10 bg-white px-3 py-2 text-center text-xs font-medium leading-tight text-[#464555] transition-colors hover:bg-[#f2f3ff]"
                    onClick={() => {
                      onClose();
                      viewStoreDetails(product.storeId);
                    }}
                  >
                    <Store size={13} />
                    {t("view_store")}
                  </button>
                  <button
                    type="button"
                    className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#131b2e]/10 bg-white px-3 py-2 text-center text-xs font-medium leading-tight text-[#464555] transition-colors hover:bg-[#f2f3ff]"
                    onClick={() => {
                      onClose();
                      triggerAssistantPrompt(
                        `I'm interested in ${product.name} from ${product.storeName}`
                      );
                    }}
                  >
                    <MessageSquare size={13} />
                    {t("ask_ai")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [
    addToCart,
    walletBalance,
    parsePriceString,
    placeProductOrderWithRazorpay,
    placeWalletOrder,
    productModalQuantity,
    handleReserveProduct,
    reservationLoadingProductId,
    storeListings,
    triggerAssistantPrompt,
    viewStoreDetails,
  ]);

  const CartSheet = useCallback(() => {
    const cartShortfall = Math.max(0, cartPayableTotal - walletBalance);

    return (
      <Sheet open={showCartSheet} onOpenChange={setShowCartSheet}>
        <SheetContent
          side="right"
          className="w-full border-l border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b border-[#4f46e5]/10">
            <SheetTitle className="text-xl text-[#221814]">{t("YOUR_CART", currentLanguageCode)}</SheetTitle>
            <SheetDescription className="text-[#464555]">
              {cartGroups.length
                ? tf("CART_READY", {
                    count: cartGroups.length,
                    stores: t(cartGroups.length === 1 ? "STORE_SINGULAR" : "STORE_PLURAL", currentLanguageCode),
                  }, currentLanguageCode)
                : t("CART_ADD_PRODUCTS", currentLanguageCode)}
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="flex-1 overscroll-none">
            <div className="space-y-3 px-4 py-4">
              {cartItems.length ? (
                cartGroups.map((group) => (
                  <div
                    key={group.storeId}
                    className="rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-4 shadow-sm"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#efe2d5] pb-3">
                      <div>
                        <p className="font-semibold text-[#221814]">{group.storeName}</p>
                        <p className="text-xs text-[#806d63]">
                          {group.itemCount} {t("ITEM_LABEL", currentLanguageCode)}{currentLanguageCode === "en" && group.itemCount > 1 ? "s" : ""} • ₹
                          {Number(group.subtotal).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#f5eadc] px-3 py-1 text-xs font-medium text-[#7b6558]">
                        {group.storeDistance ? `${group.storeDistance} km` : t("NEARBY", currentLanguageCode)}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {group.items.map((item) => {
                        const itemKey = item.cartKey || `${item.storeId}:${item.productId}`;

                        return (
                          <div
                            key={itemKey}
                            className="rounded-2xl border border-[#4f46e5]/10 bg-white/90 p-4 shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e2e7ff] ring-1 ring-[#4f46e5]/10">
                                  <span className="text-sm font-semibold tracking-[0.08em] text-[#4f46e5]">
                                    {String(item.name || "BL").slice(0, 2).toUpperCase()}
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-[#221814]">
                                    {item.name}
                                  </p>
                                  <p className="text-sm text-[#464555]">{item.price}</p>
                                </div>
                              </div>
                              <button
                                className="flex h-11 w-11 items-center justify-center rounded-full text-[#7b6558] transition-colors hover:bg-[#f3e7db]"
                                onClick={() => removeCartItem(itemKey)}
                                aria-label={`Remove ${item.name}`}
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                            <div className="mt-3 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <button
                                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d8c7b8] text-[#5b4a40]"
                                  onClick={() =>
                                    updateCartItemQuantity(itemKey, item.quantity - 1)
                                  }
                                >
                                  <ChevronLeft size={14} />
                                </button>
                                <span className="w-8 text-center font-medium text-[#221814]">
                                  {item.quantity}
                                </span>
                                <button
                                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d8c7b8] text-[#5b4a40]"
                                  onClick={() =>
                                    updateCartItemQuantity(itemKey, item.quantity + 1)
                                  }
                                >
                                  <ChevronRight size={14} />
                                </button>
                              </div>
                              <p className="font-semibold text-[#221814]">
                                ₹
                                {(
                                  parsePriceString(item.price) * item.quantity
                                ).toLocaleString("en-IN")}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-3xl border border-dashed border-[#d7c7b9] bg-white/70 px-5 py-10 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#e2e7ff] text-[#4f46e5] ring-1 ring-[#4f46e5]/10">
                    <ShoppingCart size={28} />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#221814]">
                    {t("CART_EMPTY_TITLE", currentLanguageCode)}
                  </h3>
                  <p className="mt-2 text-sm text-[#464555]">
                    {t("CART_EMPTY_BODY", currentLanguageCode)}
                  </p>
                  <Button
                    variant="secondary"
                    className="mt-4 w-full py-2"
                    onClick={() => {
                      setShowCartSheet(false);
                      setActiveTab("stores");
                    }}
                  >
                    {t("BROWSE_STORES", currentLanguageCode)}
                  </Button>
                </div>
              )}
              {cartItems.length > 0 && (
                <div className="mt-1 rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] p-4">
                  <div className="flex items-center justify-between text-sm text-[#464555]">
                    <span>{t("ITEMS_LABEL", currentLanguageCode)}</span>
                    <span>{cartItemCount}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-sm text-[#464555]">
                    <span>{t("STORES_LABEL", currentLanguageCode)}</span>
                    <span>{cartGroups.length}</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-sm font-semibold text-[#221814]">
                    <span>{t("SUBTOTAL", currentLanguageCode)}</span>
                    <span>₹{cartSubtotal.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      inputMode="text"
                      value={cartCouponCode}
                      onChange={(event) => setCartCouponCode(event.target.value.toUpperCase())}
                      placeholder={t("APPLY_COUPON", currentLanguageCode)}
                      className="h-10 min-w-0 flex-1 rounded-xl border border-[#4f46e5]/10 bg-white px-3 text-[16px] outline-none focus:border-[#4f46e5]"
                    />
                    <Button
                      variant="secondary"
                      className="h-10 px-4"
                      onClick={handleApplyCartCoupon}
                      disabled={isApplyingCoupon}
                    >
                      {isApplyingCoupon ? "..." : t("APPLY", currentLanguageCode)}
                    </Button>
                  </div>
                  {cartCouponResult ? (
                    <div className={`mt-2 text-xs ${cartCouponResult.valid ? "text-[#00a36c]" : "text-[#d63031]"}`}>
                      {cartCouponResult.valid
                        ? `Coupon ${cartCouponResult.code} saved ₹${Number(cartCouponResult.discountAmount || 0).toLocaleString("en-IN")}.`
                        : cartCouponResult.reason}
                    </div>
                  ) : null}
                  {cartDiscount > 0 ? (
                    <div className="mt-2 flex justify-between text-sm font-semibold text-[#00a36c]">
                      <span>{t("COUPON_DISCOUNT", currentLanguageCode)}</span>
                      <span>-₹{cartDiscount.toLocaleString("en-IN")}</span>
                    </div>
                  ) : null}
                  <div className="mt-2 flex justify-between text-sm text-[#464555]">
                    <span>{t("PLATFORM_FEE", currentLanguageCode)}</span>
                    <span>₹8</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-[#4f46e5]/10 pt-2.5 font-bold text-[#221814]">
                    <span>{t("PAYABLE", currentLanguageCode)}</span>
                    <span>₹{cartPayableTotal.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          <SheetFooter className="border-t border-[#4f46e5]/10 bg-white/95 px-4 pb-safe-or-4 pt-3">
            <div className="w-full space-y-2">
              {walletEnabled && cartShortfall > 0 ? (
                <div className="flex items-start gap-2 rounded-xl border border-[#d88d73] bg-[#fff0ea] px-3 py-2 text-xs text-[#8a4f3a]">
                  <Wallet size={13} className="mt-0.5 flex-shrink-0" />
                  <span>Wallet ₹{cartShortfall.toLocaleString("en-IN")} short — pay with Razorpay or top up first.</span>
                </div>
              ) : null}
              {walletEnabled && walletBalance < 100 && cartItems.length > 0 && cartShortfall === 0 ? (
                <div className="flex items-start gap-2 rounded-xl border border-[#fdcb6e]/60 bg-[#fff9e8] px-3 py-2 text-xs text-[#8a6d20]">
                  <Wallet size={13} className="mt-0.5 flex-shrink-0" />
                  <span>{t("LOW_WALLET", currentLanguageCode)}</span>
                </div>
              ) : null}
              {cartItems.length > 0 ? (
                <>
                  <button
                    type="button"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4f46e5] px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(108,92,231,0.28)] transition-all hover:bg-[#3525cd] active:scale-[0.98]"
                    onClick={placeCartOrderWithRazorpay}
                  >
                    <Zap size={16} />
                    {tf("PAY_WITH_RAZORPAY", { amount: cartPayableTotal.toLocaleString("en-IN") }, currentLanguageCode)}
                  </button>
                  {walletEnabled ? (
                    <button
                      type="button"
                      className={`flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition-colors ${
                        cartShortfall > 0
                          ? "cursor-not-allowed border-[#d8c7b8] bg-[#f9f6f3] text-[#a08070]"
                          : "border-[#4f46e5]/20 bg-[#f2f3ff] text-[#4f46e5] hover:bg-[#ece8ff]"
                      }`}
                      onClick={cartShortfall > 0 ? undefined : placeCartOrder}
                      disabled={cartShortfall > 0}
                    >
                      <Wallet size={16} />
                      {t("PAY_FROM_WALLET", currentLanguageCode)}{cartShortfall > 0 ? ` (${tf("SHORT", { amount: cartShortfall.toLocaleString("en-IN") }, currentLanguageCode)})` : ""}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#d8c7b8] px-4 py-2 text-xs font-medium text-[#8a7060] transition-colors hover:bg-[#f9f6f3]"
                    onClick={() => setCartItems([])}
                  >
                    <Trash2 size={13} />
                    {t("CLEAR_CART", currentLanguageCode)}
                  </button>
                </>
              ) : null}
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }, [
    cartGroups,
    cartItemCount,
    cartItems,
    cartCouponCode,
    cartCouponResult,
    cartDiscount,
    cartPayableTotal,
    cartSubtotal,
    currentLanguageCode,
    handleApplyCartCoupon,
    isApplyingCoupon,
    walletBalance,
    placeCartOrder,
    placeCartOrderWithRazorpay,
    removeCartItem,
    showCartSheet,
    updateCartItemQuantity,
  ]);

  const handleRazorpayTopup = useCallback(async (amount) => {
    const normalizedAmount = Math.round(Number(amount));
    if (!Number.isFinite(normalizedAmount) || normalizedAmount < 1) {
      showToast("Enter a valid wallet top-up amount.", "error");
      return;
    }
    if (walletTopupLoadingAmount) return;

    setWalletTopupLoadingAmount(normalizedAmount);
    try {
      const orderData = await apiRequest("/api/v1/payments/razorpay/create-order", {
        method: "POST",
        body: { amount: normalizedAmount },
        role: "customer",
      });
      if (!orderData.success) throw new Error("Order creation failed");
      const razorpayKey = getRazorpayKeyFromOrder(orderData.data);
      if (!razorpayKey) {
        showToast("Online payment is not configured right now.", "error");
        return;
      }
      setWalletTopupLoadingAmount(null);

      const options = {
        key: razorpayKey,
        amount: orderData.data.amount,
        currency: "INR",
        name: "BlipOut",
        description: "Wallet Top-up",
        order_id: orderData.data.id,
        handler: async (response) => {
          try {
            const verifyData = await apiRequest("/api/v1/payments/razorpay/verify", {
              method: "POST",
              body: { ...response, amount: normalizedAmount },
              role: "customer",
            });
            if (verifyData.success) {
              setShowWalletSheet(false);
              triggerLightHaptic();
              showToast(`₹${normalizedAmount} added to your wallet!`, "success");
              setWalletCustomAmount("");
              await syncBackendData();
            } else {
              showToast("Payment verification failed. Contact support.", "error");
            }
          } catch (error) {
            showToast(getFriendlyErrorMessage(error, "Could not verify payment."), "error");
          }
        },
        prefill: {
          name: currentUserProfile.name || "Customer",
          email: currentUserProfile.email || "",
        },
        theme: { color: "#4f46e5" },
        modal: {
          ondismiss: () => showToast("Payment cancelled.", "info"),
        },
      };

      const razorpayReady = await loadRazorpayCheckout();
      if (razorpayReady && window.Razorpay) {
        const rzp = new window.Razorpay(options);
        rzp.open();
      } else {
        showToast("Secure checkout is still loading. Please try again.", "info");
      }
    } catch (error) {
      showToast(getFriendlyErrorMessage(error, "Could not initiate payment. Please try again."), "error");
    } finally {
      setWalletTopupLoadingAmount(null);
    }
	  }, [currentUserProfile, loadRazorpayCheckout, showToast, syncBackendData, walletTopupLoadingAmount]);

	  const handleLoadMoreWalletTransactions = useCallback(async () => {
    if (walletTransactionsLoading) return;

    setWalletTransactionsLoading(true);
    try {
      const response = await getWalletTransactions(
        {
          limit: WALLET_TRANSACTION_PAGE_SIZE,
          offset: walletTransactions.length,
        },
        "customer",
      );
      const nextTransactions = response?.data?.transactions || [];
      setWalletTransactions((current) => [...current, ...nextTransactions]);
      setWalletTransactionsTotal(
        Number.isFinite(Number(response?.data?.total)) ? Number(response.data.total) : null
      );
    } catch (error) {
      showToast(getFriendlyErrorMessage(error, "Could not load more wallet activity."), "error");
    } finally {
      setWalletTransactionsLoading(false);
    }
  }, [showToast, walletTransactions.length, walletTransactionsLoading]);

  async function loadRazorpayCheckout() {
    if (typeof window === "undefined") {
      return false;
    }

    if (window.Razorpay) {
      return true;
    }

    const existingScript = document.querySelector(
      '#razorpay-script, script[data-razorpay-checkout="true"]',
    );
    if (existingScript) {
      if (existingScript.dataset.loaded === "true" && !window.Razorpay) {
        existingScript.remove();
        return loadRazorpayCheckout();
      }

      if (!window.Razorpay && existingScript.dataset.loadingStartedAt) {
        const loadingAge = Date.now() - Number(existingScript.dataset.loadingStartedAt || 0);
        if (loadingAge > 10000) {
          existingScript.remove();
          return loadRazorpayCheckout();
        }
      }

      await withTimeout(new Promise((resolve, reject) => {
        if (window.Razorpay) {
          resolve();
          return;
        }
        existingScript.addEventListener("load", () => {
          existingScript.dataset.loaded = "true";
          resolve();
        }, { once: true });
        existingScript.addEventListener(
          "error",
          () => reject(new Error("Razorpay checkout failed to load.")),
          { once: true }
        );
      }), 10000, "Razorpay checkout took too long to load.").catch((error) => {
        existingScript.remove();
        throw error;
      });
      return Boolean(window.Razorpay);
    }

    let script;
    await withTimeout(new Promise((resolve, reject) => {
      script = document.createElement("script");
      script.id = "razorpay-script";
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.dataset.razorpayCheckout = "true";
      script.dataset.loadingStartedAt = String(Date.now());
      script.onload = () => {
        script.dataset.loaded = "true";
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error("Razorpay checkout failed to load."));
      };
      document.body.appendChild(script);
    }), 10000, "Razorpay checkout took too long to load.").catch((error) => {
      script?.remove();
      throw error;
    });

    return Boolean(window.Razorpay);
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const link = document.createElement("link");
    link.rel = "preconnect";
    link.href = "https://checkout.razorpay.com";
    link.crossOrigin = "anonymous";
    document.head.appendChild(link);
    return () => {
      link.remove();
    };
  }, []);

  // Store Details Modal Component with enhanced UI and interactions
  const StoreDetailsModal = useCallback(({ onClose }) => {
    // Use parent-lifted state so it doesn't reset on every parent re-render
    const activeTab = storeModalActiveTab;
    const setActiveTab = setStoreModalActiveTab;
    const productCategoryFilter = storeModalCategoryFilter;
    const setProductCategoryFilter = setStoreModalCategoryFilter;
    const sortProductsBy = storeModalSortBy;
    const setSortProductsBy = setStoreModalSortBy;

    const store = storeListings.find((d) => d.id === storeDetailsId);

    if (!store) return null;

    const mergedReviews = [...(mergedStoreReviewsMap[store.id] || []), ...(store.reviews || [])];
    const averageRating = mergedReviews.length
      ? (
          mergedReviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) /
          mergedReviews.length
        ).toFixed(1)
      : Number(store.rating || 0).toFixed(1);
    const isFavorite = mergedFavoriteStoreIds.includes(store.id);

    // Inline computations (no useMemo inside useCallback to avoid hooks-in-callback issues)
    const uniqueCategories = store.products
      ? Array.from(new Set(store.products.map(p => p.category))).sort()
      : [];
    const categories = ['all', ...uniqueCategories];

    let filteredProducts = store.products ? [...store.products] : [];
    if (productCategoryFilter !== 'all') {
      filteredProducts = filteredProducts.filter(p => p.category === productCategoryFilter);
    }
    if (sortProductsBy === 'price-low') {
      filteredProducts.sort((a, b) => parsePriceString(a.price) - parsePriceString(b.price));
    } else if (sortProductsBy === 'price-high') {
      filteredProducts.sort((a, b) => parsePriceString(b.price) - parsePriceString(a.price));
    } else if (sortProductsBy === 'name') {
      filteredProducts.sort((a, b) => a.name.localeCompare(b.name));
    }

    return (
      <motion.div
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="relative w-full max-w-4xl max-h-[90vh] overflow-auto bg-white rounded-2xl shadow-xl"
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: "spring", damping: 25 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white text-gray-800 hover:bg-gray-200 shadow-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>

          <div className="h-64 bg-[#f5f3ff] relative overflow-hidden">
            {/* Decorative pattern */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-[#fdd6fd]"></div>
              <div className="absolute -bottom-16 -right-16 w-96 h-96 rounded-full bg-[#bce5ff]"></div>
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="bg-white rounded-2xl shadow-lg p-4 w-24 h-24 mb-3 flex items-center justify-center">
                <img
                  src={store.imageUrl}
                  alt={store.name}
                  className="w-16 h-16 object-contain"
                />
              </div>
              <h1 className="text-3xl font-bold text-[#131b2e] px-4">
                {store.name}
              </h1>
              <div className="flex items-center mt-2">
                <Badge
                  text={store.storeType.charAt(0).toUpperCase() + store.storeType.slice(1)}
                  variant={store.storeType}
                  size="medium"
                  className="mr-2"
                />
                  <div className="flex items-center text-amber-500 bg-white px-2 py-1 rounded-full shadow-sm">
                    <Star size={14} fill="currentColor" />
                    <span className="ml-1 font-medium text-sm">{averageRating}</span>
                  </div>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-b border-[#e8e6f0] flex items-center overflow-x-auto hide-scrollbar">
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'products' ? 'text-[#131b2e] font-medium border-b-2 border-[#4f46e5]' : 'text-[#464555] hover:text-[#131b2e]'}`}
              onClick={() => setActiveTab('products')}
            >
              <ShoppingBag size={18} className="inline mr-2" />
              Products
            </button>
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'info' ? 'text-[#131b2e] font-medium border-b-2 border-[#4f46e5]' : 'text-[#464555] hover:text-[#131b2e]'}`}
              onClick={() => setActiveTab('info')}
            >
              <Info size={18} className="inline mr-2" />
              Store Info
            </button>
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'reviews' ? 'text-[#131b2e] font-medium border-b-2 border-[#4f46e5]' : 'text-[#464555] hover:text-[#131b2e]'}`}
              onClick={() => setActiveTab('reviews')}
            >
              <Star size={18} className="inline mr-2" />
              Reviews
            </button>
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'location' ? 'text-[#131b2e] font-medium border-b-2 border-[#4f46e5]' : 'text-[#464555] hover:text-[#131b2e]'}`}
              onClick={() => setActiveTab('location')}
            >
              <MapPin size={18} className="inline mr-2" />
              Location
            </button>
          </div>

          <div className="p-6">
            {activeTab === 'products' && (
              <>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                  <div>
                    <h2 className="mb-1 text-xl font-semibold text-[#131b2e]">
                      Available Products
                    </h2>
                    <p className="text-sm text-[#464555]">
                      {store.products ? `${store.products.length} products available` : 'No products available'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <div className="relative">
                      <select
                        className="appearance-none rounded-xl border border-[#c7c4d8] bg-[#f8f7ff] py-2 pl-4 pr-10 text-sm text-[#131b2e] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:border-[#4f46e5]"
                        value={productCategoryFilter}
                        onChange={(e) => setProductCategoryFilter(e.target.value)}
                        aria-label="Filter by category"
                      >
                        {categories.map(category => (
                          <option key={category} value={category}>
                            {category === 'all' ? 'All Categories' : category}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 transform text-[#8b84b3]" />
                    </div>

                    <div className="relative">
                      <select
                        className="appearance-none rounded-xl border border-[#c7c4d8] bg-[#f8f7ff] py-2 pl-4 pr-10 text-sm text-[#131b2e] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:border-[#4f46e5]"
                        value={sortProductsBy}
                        onChange={(e) => setSortProductsBy(e.target.value)}
                        aria-label="Sort products"
                      >
                        <option value="popularity">{tx("Sort by: Popularity")}</option>
                        <option value="price-low">{tx("Sort by: Price (Low to High)")}</option>
                        <option value="price-high">{tx("Sort by: Price (High to Low)")}</option>
                        <option value="name">{tx("Sort by: Name")}</option>
                      </select>
                      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 transform text-[#8b84b3]" />
                    </div>
                  </div>
                </div>

                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {[1, 2, 3, 4].map((index) => (
                      <ProductSkeleton key={index} />
                    ))}
                  </div>
                ) : store.products && store.products.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {filteredProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={{
                          ...product,
                          storeName: store.name,
                          storeId: store.id,
                          storeImage: store.imageUrl,
                        }}
                        onClick={(p) => {
                          onClose();
                          viewProductDetails(p);
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <ShoppingBag size={48} className="mx-auto mb-4 text-[#a0a4b8]" />
                    <h3 className="mb-1 text-lg font-medium text-[#131b2e]">{tx("No products available")}</h3>
                    <p className="text-[#464555]">{tx("This store hasn't added any products yet.")}</p>
                  </div>
                )}
              </>
            )}

            {activeTab === 'info' && (
              <div className="space-y-6">
                <div>
                  <h2 className="mb-4 text-xl font-semibold text-[#131b2e]">
                    About {store.name}
                  </h2>
                  <p className="text-[#464555] mb-4">{store.description}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card className="p-4">
                      <h3 className="mb-3 flex items-center font-medium text-[#131b2e]">
                        <Info size={16} className="mr-2" />
                        Store Details
                      </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Store Type:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.model}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Specialization:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.specialization}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Years in Business:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.businessYears} years</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Owner:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.owner}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Popular For:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.popularFor}</span>
                        </div>
                      </div>
                    </Card>

                    <Card className="p-4">
                      <h3 className="mb-3 flex items-center font-medium text-[#131b2e]">
                        <Clock size={16} className="mr-2" />
                        Business Hours & Services
                      </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Opening Hours:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.openHours}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Delivery:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.delivery}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Payment Options:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.paymentOptions}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Price Range:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.priceRange}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Distance:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.distance} km</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("ETA:")}</span>
                          <span className="font-medium text-[#131b2e]">{store.eta}</span>
                        </div>
                      </div>
                    </Card>
                  </div>
                </div>

                {store.offers && (
                  <Card variant="secondary" className="p-4">
                    <h3 className="font-medium text-[#131b2e] mb-2 flex items-center">
                      <Zap size={16} className="mr-2 text-pink-500" />
                      Current offers
                    </h3>
                    <p className="text-[#131b2e]">{store.offers}</p>

                    {store.discounts && store.discounts.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {store.discounts.map((discount, index) => (
                          <div
                            key={index}
                            className="flex items-center bg-white rounded-lg p-2 border border-pink-100"
                          >
                            <div className="mr-2 text-pink-500">
                              <Sparkles size={16} />
                            </div>
                            <p className="text-sm">{discount}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                )}

              </div>
            )}

            {activeTab === 'reviews' && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-xl font-semibold text-[#131b2e]">
                    Customer Reviews
                  </h2>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<PlusCircle size={14} />}
                    onClick={() => {
                      showToast("Review writing will open from completed orders after purchase.", "info");
                    }}
                  >
                    Write a Review
                  </Button>
                </div>

                <div className="bg-[#f5f3ff] rounded-xl p-4 mb-6">
                  <div className="flex items-center">
                    <div className="mr-4 text-center">
                      <div className="text-3xl font-bold text-[#131b2e]">{averageRating}</div>
                      <div className="flex text-amber-500 justify-center mt-1">
                        {Array(5).fill(0).map((_, i) => (
                          <Star
                            key={i}
                            size={16}
                            fill={i < Math.floor(Number(averageRating)) ? "currentColor" : "none"}
                            className={i < Math.floor(Number(averageRating)) ? "text-amber-500" : "text-gray-300"}
                          />
                        ))}
                      </div>
                      <div className="text-sm text-[#777587] mt-1">
                        {mergedReviews.length || 0} reviews
                      </div>
                    </div>

                    <div className="flex-1">
                      <div className="space-y-1">
                        {[5, 4, 3, 2, 1].map(rating => {
                          const reviewsWithRating = mergedReviews.filter(r => Number(r.rating) === rating).length || 0;
                          const percentage = mergedReviews.length ?
                            (reviewsWithRating / mergedReviews.length) * 100 : 0;

                          return (
                            <div key={rating} className="flex items-center text-sm">
                              <div className="w-12 text-right mr-2">{rating} stars</div>
                              <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-amber-500 rounded-full"
                                  style={{ width: `${percentage}%` }}
                                ></div>
                              </div>
                              <div className="w-12 text-right ml-2 text-[#777587]">
                                {reviewsWithRating}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  {mergedReviews.length > 0 ? (
                    mergedReviews.map((review, index) => (
                      <Card key={index} className="p-4">
                        <div className="flex justify-between">
                          <div className="font-medium text-[#131b2e] flex items-center">
                            <User size={16} className="mr-2 text-[#777587]" />
                            {review.display_name || review.user}
                            {review.verified_purchase ? (
                              <span className="ml-2 rounded-full bg-[#e9fff5] px-2 py-0.5 text-[10px] font-semibold text-[#00a36c]">
                                Verified Purchase
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center text-amber-500">
                            {Array(5).fill(0).map((_, i) => (
                              <Star
                                key={i}
                                size={14}
                                fill={i < review.rating ? "currentColor" : "none"}
                                className={i < review.rating ? "text-amber-500" : "text-gray-300"}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-sm text-[#464555] mt-2">{review.comment}</p>
                        {review.photo_url ? (
                          <img
                            src={review.photo_url}
                            alt=""
                            className="mt-3 h-24 w-24 rounded-xl object-cover"
                            loading="lazy"
                            decoding="async"
                          />
                        ) : null}
                        <div className="flex justify-between items-center mt-3 pt-3 border-t border-gray-100 text-xs text-[#777587]">
                          <span>{review.created_at ? new Date(review.created_at).toLocaleDateString("en-IN") : "Recently"}</span>
                          <div className="flex space-x-2">
                            <button
                              className="flex items-center hover:text-[#131b2e]"
                              onClick={() => handleReviewHelpful(review)}
                            >
                              <ThumbsUp size={12} className="mr-1" />
                              Helpful
                            </button>
                            <button
                              className="flex items-center hover:text-[#131b2e]"
                              onClick={() => handleShareReview(review)}
                            >
                              <Share size={12} className="mr-1" />
                              Share
                            </button>
                          </div>
                        </div>
                      </Card>
                    ))
                  ) : (
                    <div className="text-center py-8">
                      <Star size={36} className="mx-auto mb-3 text-gray-300" />
                      <h3 className="text-lg font-medium text-[#131b2e] mb-1">{tx("No reviews yet")}</h3>
                      <p className="text-[#777587] mb-4">{tx("Be the first to share your experience!")}</p>
                      <Button
                        variant="primary"
                        icon={<PlusCircle size={16} />}
                        onClick={() => {
                          showToast("Review writing will open from completed orders after purchase.", "info");
                        }}
                      >
                        Write a Review
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'location' && (
              <div>
                <h2 className="text-xl font-semibold text-[#131b2e] mb-4">
                  Store Location
                </h2>

                <div className="rounded-2xl overflow-hidden mb-6 border border-[#e8e6f0] shadow-lg" style={{height: "420px"}}>
                  <MapContainer
                    center={[store.location.latitude, store.location.longitude]}
                    zoom={16}
                    className="w-full"
                    style={{height: "420px"}}
                    style={{ background: "#f9f9f9", height: "420px" }}
                    zoomAnimation={false}
                    markerZoomAnimation={false}
                    fadeAnimation={false}
                  >
                    <Marker
                      position={[store.location.latitude, store.location.longitude]}
                      icon={createStoreIcon(store.storeType)}
                    >
                      <Popup>
                        <div className="font-medium">{store.name}</div>
                        <div className="text-sm">{store.specialization}</div>
                        <div className="text-sm">{store.openHours}</div>
                      </Popup>
                    </Marker>
                    {userLocation && (
                      <>
                        <Marker
                          position={[userLocation.latitude, userLocation.longitude]}
                        >
                          <Popup>{t("your_location")}</Popup>
                        </Marker>
                        <Circle
                          center={[userLocation.latitude, userLocation.longitude]}
                          radius={Math.max(Number(userLocation.accuracy || 35), 25)}
                          pathOptions={{
                            fillColor: "#bce5ff",
                            fillOpacity: 0.16,
                            weight: 1,
                            color: "#0ea5e9",
                          }}
                        />
                      </>
                    )}
                  </MapContainer>
                </div>

                {/* Navigate button */}
                <div className="mb-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => openNativeMaps(
                      { lat: store.location.latitude, lng: store.location.longitude },
                      userLocation ? { lat: userLocation.latitude, lng: userLocation.longitude } : null,
                      "driving"
                    )}
                    className="flex-1 flex items-center justify-center gap-2 rounded-full bg-[#4f46e5] py-3 text-sm font-bold text-white shadow hover:bg-[#4338ca] active:scale-95 transition-all"
                  >
                    <Navigation size={16} />
                    Navigate to {store.name}
                  </button>
                  {userLocation && (
                    <button
                      type="button"
                      onClick={() => openNativeMaps(
                        { lat: store.location.latitude, lng: store.location.longitude },
                        { lat: userLocation.latitude, lng: userLocation.longitude },
                        "walking"
                      )}
                      className="flex items-center gap-2 rounded-full border border-[#4f46e5]/20 bg-white px-5 py-3 text-sm font-bold text-[#4f46e5] hover:bg-[#eef2ff] active:scale-95 transition-all"
                    >
                      Walk
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  <Card className="p-4">
                    <h3 className="font-medium text-[#131b2e] mb-2 flex items-center">
                      <MapPin size={16} className="mr-2 text-red-500" />
                      Distance & Travel
                    </h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-[#464555]">{tx("Distance from You:")}</span>
                        <span className="font-medium text-[#131b2e]">{store.distance} km</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#464555]">{tx("Estimated Time:")}</span>
                        <span className="font-medium text-[#131b2e]">{store.eta}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#464555]">{tx("Location:")}</span>
                        <span className="font-medium text-[#131b2e]">
                          {store.location.latitude.toFixed(4)}, {store.location.longitude.toFixed(4)}
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      className="w-full mt-3 py-2"
                      icon={<Navigation size={14} />}
                      onClick={() => handleOpenStoreNav(store)}
                    >
                      Get Directions
                    </Button>
                  </Card>

                  <Card className="p-4">
                    <h3 className="font-medium text-[#131b2e] mb-2 flex items-center">
                      <Share size={16} className="mr-2 text-blue-500" />
                      Share & Save
                    </h3>
                    <p className="text-sm text-[#464555] mb-3">
                      Share this store with friends or save it to your favorites for quick access.
                    </p>
                    <div className="flex space-x-2">
                      <Button
                        variant="secondary"
                        className="flex-1"
                        size="sm"
                        icon={<Share size={14} />}
                        onClick={() => {
                          navigator.clipboard.writeText(window.location.href);
                          showToast("Store link copied.", "success");
                        }}
                      >
                        Share
                      </Button>
                      <Button
                        variant="secondary"
                        className="flex-1"
                        size="sm"
                        icon={<Heart size={14} />}
                        onClick={() => toggleFavoriteStore(store.id)}
                      >
                        {isFavorite ? "Saved" : "Save"}
                      </Button>
                    </div>
                  </Card>
                </div>

              </div>
            )}

            <div className="flex gap-3 pt-6 mt-6 border-t border-gray-100">
              <Button
                variant="secondary"
                className="flex-1 py-3"
                onClick={onClose}
                icon={<ChevronLeft size={18} />}
              >
                Back
              </Button>
              <Button
                variant="primary"
                className="flex-1 py-3"
                icon={<MessageSquare size={18} />}
                onClick={() => {
                  onClose();
                  triggerAssistantPrompt(`Tell me more about ${store.name}`);
                }}
              >
                Chat About Store
              </Button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [
    mergedFavoriteStoreIds,
    mergedStoreReviewsMap,
    storeDetailsId,
    storeListings,
    storeModalActiveTab,
    storeModalCategoryFilter,
    storeModalSortBy,
    createStoreIcon,
    parsePriceString,
    submitStoreReview,
    toggleFavoriteStore,
    triggerAssistantPrompt,
    userLocation,
    viewProductDetails,
    ProductCard
  ]);

  // ChatWidget Component with enhanced UX and performance
  const ChatWidget = useCallback(() => {
    const isOverlayOpen =
      showNotifications ||
      showUserProfile ||
      showCartSheet ||
      showProductModal ||
      showStoreDetails ||
      showCustomerOrderDetails ||
      showProductView;

    if (!chatOpen && isOverlayOpen) {
      return null;
    }

    const wrapperPosition = chatOpen
      ? "bottom-3 left-3 right-3 sm:bottom-5 sm:left-auto sm:right-6 z-[100]"
      : cartItemCount > 0
        ? "bottom-40 right-4 sm:bottom-5 sm:right-6 z-[40]"
        : "bottom-24 right-4 sm:bottom-5 sm:right-6 z-[40]";

    // Get chat suggestions based on user preferences and context
    const getChatSuggestions = () => {
      // Base suggestions — use i18n translations when available
      const baseSuggestions = [t("chat_suggestion_1"), t("chat_suggestion_2")];

      // Personalized suggestions based on preferences
      const personalizedSuggestions = [];

      // Add category-based suggestions
      if (userPreferences.favoriteCategories.length > 0) {
        const category = userPreferences.favoriteCategories[0];
        personalizedSuggestions.push(`Find best ${category} items nearby`);
      }

      // Add time-based suggestions
      const currentHour = new Date().getHours();
      if (currentHour >= 7 && currentHour < 11) {
        personalizedSuggestions.push("Where can I get breakfast?");
      } else if (currentHour >= 11 && currentHour < 15) {
        personalizedSuggestions.push("Show lunch options nearby");
      } else if (currentHour >= 17 && currentHour < 22) {
        personalizedSuggestions.push("Find dinner places");
      }

      // Add recently viewed product suggestion
      if (userPreferences.viewedProducts.length > 0) {
        const recentProduct = userPreferences.viewedProducts[userPreferences.viewedProducts.length - 1];
        personalizedSuggestions.push(`Similar to ${recentProduct.name}`);
      }

      // Add previous search term suggestions
      if (userPreferences.recentSearches.length > 0) {
        personalizedSuggestions.push(`Search for ${userPreferences.recentSearches[0]}`);
      }

      // Combine suggestions, prioritizing personalized ones
      const combinedSuggestions = [...personalizedSuggestions, ...baseSuggestions];

      // Return unique suggestions
      return Array.from(new Set(combinedSuggestions)).slice(0, 3);
    };

    return (
      <div className={`fixed ${wrapperPosition}`}>
        {!chatOpen ? (
          <button
            onClick={() => openAssistantChat("")}
            className="mb-4 flex items-center justify-center gap-2.5 rounded-full bg-[#4f46e5] text-white shadow-[0_14px_34px_rgba(108,92,231,0.35)] transition-all hover:bg-[#3525cd] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#4f46e5] h-14 w-14 sm:h-auto sm:w-auto sm:px-4 sm:py-3"
            aria-label="Open BlipOut AI chat"
          >
            <div className="relative flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
              <Sparkles size={16} className="text-white" />
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-1 ring-[#4f46e5]/50" />
            </div>
            <span className="hidden text-sm font-semibold tracking-wide pr-0.5 sm:block">{t("ask_ai")}</span>
          </button>
        ) : (
          <motion.div
            className="flex h-[min(620px,78vh)] w-full max-w-[440px] flex-col overflow-hidden rounded-[1.5rem] border border-[#131b2e]/8 bg-white shadow-[0_26px_64px_rgba(30,22,51,0.18)] sm:h-[540px] sm:w-[420px] sm:rounded-[1.75rem]"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: "spring", damping: 25 }}
          >
            <div className="flex items-center justify-between bg-[linear-gradient(135deg,#131b2e_0%,#1e2840_52%,#4f46e5_100%)] px-4 py-3 text-white sm:px-5 sm:py-4">
              <div className="flex items-center gap-2.5">
                <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/20">
                  <Sparkles size={17} className="text-white" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#1e2840]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold leading-none sm:text-[15px]">{t("chat_with_assistant")}</h3>
                  <p className="mt-0.5 text-[10px] text-white/60 sm:text-xs">{tx("Powered by Gemini · Always online")}</p>
                </div>
              </div>
              <button
                onClick={closeAssistantChat}
                className="rounded-full p-1.5 transition-colors hover:bg-white/10"
                aria-label="Close chat"
              >
                <X size={18} />
              </button>
            </div>

            <div
              ref={chatContainerRef}
              className="flex-1 overflow-y-auto bg-[#f4f3fb] p-3 sm:p-4"
            >
              {chatMessages.map((msg) => (
                <motion.div
                  key={msg.id}
                  className={`mb-3 sm:mb-4 ${
                    msg.type === "user" ? "ml-auto max-w-[80%] sm:max-w-[85%]" :
                    msg.type === "product-suggestions" || msg.type === "store-suggestions" ? "w-full" :
                    "mr-auto max-w-[80%] sm:max-w-[85%]"
                  }`}
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2 }}
                >
                  {msg.type === "typing" ? (
                    <TypingIndicator />
                  ) : msg.type === "product-suggestions" ? (
                    <div className="bg-white rounded-xl sm:rounded-2xl p-2 sm:p-3 border border-[#e8e6f0] shadow-sm">
                      <div className="flex gap-2 overflow-x-auto py-1 pb-2 hide-scrollbar">
                        {msg.products.map(product => (
                          <motion.div
                            key={product.id}
                            className="flex-shrink-0 w-28 sm:w-32 cursor-pointer bg-[#f5f3ff] rounded-lg p-2"
                            whileHover={{ y: -4 }}
                            whileTap={{ scale: 0.98 }}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3 }}
                            onClick={() => viewProductDetails(product)}
                          >
                            <div className="h-20 sm:h-24 w-full rounded-lg overflow-hidden mb-2">
                              <img
                                src={withUnsplashParams(resolveProductDisplayImage(product), product.name)}
                                alt={product.name}
                                className="h-full w-full object-cover"
                                loading="lazy"
                                decoding="async"
                                onError={(event) =>
                                  handleCardImageError(event, product.name || `product-${product.id}`)
                                }
                              />
                            </div>
                            <div className="text-xs font-medium truncate">{product.name}</div>
                            <div className="text-xs">{product.price}</div>
                            <div className="mt-1 flex items-center">
                              <img
                                src={withUnsplashParams(product.storeImage)}
                                alt={product.storeName}
                                className="w-3 h-3 mr-1 rounded-full object-cover"
                                loading="lazy"
                                decoding="async"
                                onError={(event) =>
                                  handleCardImageError(event, product.storeName || `store-${product.storeId}`)
                                }
                              />
                              <span className="text-[10px] text-[#777587] truncate">{product.storeName}</span>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  ) : msg.type === "store-suggestions" ? (
                    <div className="bg-white rounded-xl sm:rounded-2xl p-2 sm:p-3 border border-[#e8e6f0] shadow-sm">
                      <div className="grid grid-cols-2 gap-2">
                        {msg.stores.map(store => (
                          <motion.div
                            key={store.id}
                            className="cursor-pointer bg-[#f5f3ff] rounded-lg p-2 flex items-center"
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.98 }}
                            initial={{ opacity: 0, y: 8, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.3 }}
                            onClick={() => viewStoreDetails(store.id)}
                          >
                            <img
                              src={withUnsplashParams(store.imageUrl)}
                              alt={store.name}
                              className="w-6 h-6 sm:w-8 sm:h-8 mr-1 sm:mr-2 rounded-full object-cover"
                              loading="lazy"
                              decoding="async"
                              onError={(event) =>
                                handleCardImageError(event, store.name || `store-${store.id}`)
                              }
                            />
                            <div>
                              <div className="text-[10px] sm:text-xs font-medium truncate">{store.name}</div>
                              <div className="text-[8px] sm:text-[10px] text-[#777587]">{store.distance}km • {store.rating}★</div>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <motion.div
                        initial={{ scale: 0.96, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.2 }}
                        className={`rounded-xl sm:rounded-2xl p-2 sm:p-3 ${
                          msg.type === "user"
                            ? "bg-[#4f46e5] text-white"
                            : "border border-[#131b2e]/8 bg-white text-[#131b2e]"
                        } ${msg.isProactive ? "border-l-4 border-l-[#fdd6fd] shadow-md" : ""}`}
                      >
                        <p className="whitespace-pre-line text-xs sm:text-sm">{msg.text}</p>

                        {/* Action buttons with improved layout */}
                        {(msg.actionable || msg.secondaryAction) && (
                          <div className={`mt-2 sm:mt-3 flex ${msg.secondaryAction ? "space-x-1 sm:space-x-2" : ""}`}>
                            {msg.actionable && (
                              <motion.button
                                whileHover={{ scale: 1.03 }}
                                whileTap={{ scale: 0.97 }}
                                className={`py-1 sm:py-1.5 px-2 sm:px-3 ${msg.secondaryAction ? "flex-1" : "w-full"} rounded-lg bg-[#4f46e5] text-center text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#3525cd] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#4f46e5] sm:rounded-xl sm:text-sm`}
                                onClick={msg.action}
                              >
                                {msg.actionText || t("view_details")}
                              </motion.button>
                            )}

                            {msg.secondaryAction && (
                              <motion.button
                                whileHover={{ scale: 1.03 }}
                                whileTap={{ scale: 0.97 }}
                                className="flex-1 rounded-lg border border-[#c7c4d8] bg-[#f5f3ff] px-2 py-1 text-center text-xs font-medium text-[#131b2e] transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#4f46e5]/20 sm:rounded-xl sm:px-3 sm:py-1.5 sm:text-sm"
                                onClick={msg.secondaryAction}
                              >
                                {msg.secondaryActionText || t("more_options")}
                              </motion.button>
                            )}
                          </div>
                        )}
                      </motion.div>
                      <div
                        className={`text-[10px] sm:text-xs mt-1 text-[#777587] ${
                          msg.type === "user" ? "text-right" : "text-left"
                        }`}
                      >
                        {msg.timestamp.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </>
                  )}
                </motion.div>
              ))}
              {isTyping && (
                <div className="max-w-[85%] mr-auto">
                  <TypingIndicator />
                </div>
              )}
            </div>

            <div className="p-2 sm:p-3 border-t border-[#e8e6f0] bg-white">
              <div className="mb-2 flex flex-wrap gap-1 sm:gap-2">
                {/* Dynamic personalized chat suggestions */}
                {getChatSuggestions().map((suggestion, index) => (
                  <motion.button
                    key={index}
                    onClick={() => handleSuggestionClick(suggestion)}
                    className="rounded-full bg-[#f5f3ff] px-2 py-1 text-[10px] text-xs text-[#131b2e] transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-1 sm:px-3 sm:text-xs"
                    whileHover={{ scale: 1.05, backgroundColor: '#ece8ff' }}
                    whileTap={{ scale: 0.95 }}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: index * 0.1 }}
                  >
                    {suggestion}
                  </motion.button>
                ))}
              </div>
              <form onSubmit={handleSendMessage} className="flex gap-1 sm:gap-2">
                <input
                  ref={chatInputRef}
                  type="text"
                  inputMode="text"
                  value={currentMessage}
                  onChange={(e) => setCurrentMessage(e.target.value)}
                  placeholder={t("chat_placeholder")}
                  className="flex-1 rounded-lg border border-[#c7c4d8] px-2 py-1.5 text-xs transition-colors focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5] sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                  aria-label="Chat message input"
                />
                <motion.button
                  whileHover={{ scale: 1.05, backgroundColor: '#3525cd' }}
                  whileTap={{ scale: 0.95 }}
                  type="submit"
                  className="flex items-center justify-center rounded-lg bg-[#4f46e5] p-1.5 text-white shadow-sm transition-colors hover:bg-[#3525cd] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#4f46e5] sm:rounded-xl sm:p-2"
                  aria-label="Send message"
                  disabled={!currentMessage.trim()}
                >
                  <Send size={16} className="sm:w-[18px] sm:h-[18px]" />
                </motion.button>
              </form>
            </div>
          </motion.div>
        )}
      </div>
    );
  }, [
    chatOpen,
    cartItemCount,
    chatMessages,
    currentMessage,
    isTyping,
    showCartSheet,
    showCustomerOrderDetails,
    showNotifications,
    showProductModal,
    showProductView,
    showStoreDetails,
    showUserProfile,
    openAssistantChat,
    closeAssistantChat,
    userPreferences,
    handleSendMessage,
    handleSuggestionClick,
    viewProductDetails,
    viewStoreDetails,
    TypingIndicator
  ]);

  // Mobile Navigation Component with enhanced animations
  const MobileNavigation = useCallback(() => {
    const tabs = [
      { id: "home", label: t("home"), icon: <Home size={20} /> },
      { id: "stores", label: t("search"), icon: <Search size={20} /> },
      { id: "orders", label: t("orders"), icon: <Package size={20} /> },
      { id: "wallet", label: t("wallet"), icon: <Wallet size={20} /> },
      { id: "profile", label: t("profile"), icon: <User size={20} /> },
    ];

    return (
      <MobileBottomNav
        label="Customer mobile navigation"
        items={tabs}
        activeId={activeTab}
        onSelect={(tabId) => {
          triggerLightHaptic();
          setActiveTab(tabId);
        }}
      />
    );
  }, [activeTab]);

  // User Profile Menu Component with enhanced animation and content
  const UserProfileMenu = useCallback(() => {
    if (!showUserProfile) return null;

    return (
      <motion.div
        className="fixed inset-0 z-[70] flex items-start justify-end bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setShowUserProfile(false)}
      >
        <motion.div
          initial={{ x: 300, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 300, opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="h-full w-full overflow-y-auto bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-5 shadow-[0_18px_80px_rgba(23,19,16,0.18)] sm:w-[26rem] sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold text-[#131b2e]">{t("PROFILE", currentLanguageCode)}</h2>
            <button
              onClick={() => setShowUserProfile(false)}
              className="p-2 rounded-full transition-colors hover:bg-[#f2f1fa] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
              aria-label="Close profile menu"
            >
              <X size={20} />
            </button>
          </div>

          <div className="mb-5 rounded-[28px] border border-[#4f46e5]/10 bg-[linear-gradient(135deg,rgba(255,255,255,0.95),rgba(245,234,223,0.92))] p-5 shadow-[0_18px_55px_rgba(33,24,18,0.08)]">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <div className="flex h-20 w-20 items-center justify-center rounded-[26px] bg-[linear-gradient(135deg,#1f2b27,#3c5049)] text-3xl font-semibold text-white shadow-[0_14px_30px_rgba(31,43,39,0.2)]">
                  {userProfileInitial}
                </div>
                <div className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full border-4 border-white bg-[#ba6a4c] text-white shadow-sm" title="Upload photo">
                  <PlusCircle size={14} />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge
                    text={t("ACTIVE_PROFILE", currentLanguageCode)}
                    variant="accent1"
                    icon={<CheckCircle size={12} />}
                  />
                  <span className="rounded-full bg-[#e2e7ff] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#4f46e5]">
                    {t("LOCAL_ACCOUNT", currentLanguageCode)}
                  </span>
                </div>
                <h3 className="truncate text-xl font-semibold text-[#221814]">
                  {currentUserProfile.name}
                </h3>
                <p className="truncate text-sm text-[#69574e]">
                  {currentUserProfile.email}
                </p>
                <p className="mt-3 text-sm leading-6 text-[#564840]">
                  {t("PROFILE_SUMMARY", currentLanguageCode)}
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { label: t("ORDERS", currentLanguageCode), value: currentUserProfile.statistics.totalOrders },
                { label: t("SPENT", currentLanguageCode), value: currentUserProfile.statistics.totalSpent },
                { label: t("STATUS", currentLanguageCode), value: currentUserProfile.statistics.lastActive },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/70 bg-white/75 px-3 py-3 text-center shadow-sm"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c796d]">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#221814]">
                    {formatRenderableValue(item.value)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <Card className="mb-4 rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-4 shadow-[0_14px_35px_rgba(27,20,15,0.05)]">
            <h4 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
              <FileText size={16} className="mr-2 text-[#ba6a4c]" />
              {t("ACCOUNT_INFO", currentLanguageCode)}
            </h4>
            <div className="space-y-3 text-sm">
              {[
                [t("PHONE", currentLanguageCode), currentUserProfile.phone],
                [t("JOINED", currentLanguageCode), currentUserProfile.joinedDate],
                [t("TOTAL_ORDERS", currentLanguageCode), currentUserProfile.statistics.totalOrders],
                [t("TOTAL_SPENT", currentLanguageCode), currentUserProfile.statistics.totalSpent],
                [t("PREFERRED_STORE", currentLanguageCode), currentUserProfile.statistics.favoriteStore],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-col gap-1 rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-[#464555]">{label}</span>
                  <span className="max-w-full text-left font-medium text-[#221814] sm:max-w-[58%] sm:text-right">
                    {formatRenderableValue(value)}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="mb-4 rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-4 shadow-[0_14px_35px_rgba(27,20,15,0.05)]">
            <h4 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
              <Heart size={16} className="mr-2 text-[#ba6a4c]" />
              {t("SAVED_LOCATIONS", currentLanguageCode)}
            </h4>
            <div className="space-y-3 text-[#131b2e]">
              {currentUserProfile.savedLocations.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#d7c4b8] bg-[#faf9ff] py-6 text-center">
                  <MapPin size={28} className="text-[#4f46e5]/30" />
                  <p className="text-sm font-medium text-[#464555]">{tx("No saved locations yet")}</p>
                  <p className="max-w-[220px] text-xs text-[#777587]">{tx("Add your home, work, or favourite spots to get there faster.")}</p>
                </div>
              )}
              {currentUserProfile.savedLocations.map((location, index) => (
                <motion.div
                  key={index}
                  className="flex items-center rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] p-3 transition-colors hover:bg-white"
                  whileHover={{ x: 5 }}
                >
                  <div className="mr-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-sm">
                    <MapPin size={16} className="text-[#ba6a4c]" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-[#221814]">{location.name}</div>
                    <div className="max-w-full truncate text-xs text-[#806d63]">
                      {formatRenderableValue(location.address)}
                    </div>
                  </div>
                </motion.div>
              ))}
              <button
                className="mt-2 flex w-full items-center justify-center rounded-2xl border border-dashed border-[#d7c4b8] bg-white/60 p-3 text-sm font-medium text-[#464555] transition-colors hover:bg-white hover:text-[#221814]"
                onClick={handleAddSavedLocation}
              >
                <PlusCircle size={14} className="mr-2" />
                {t("ADD_NEW_LOCATION", currentLanguageCode)}
              </button>
            </div>
          </Card>

          <Card className="mb-4 rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-4 shadow-[0_14px_35px_rgba(27,20,15,0.05)]">
            <h4 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
              <Bell size={16} className="mr-2 text-[#ba6a4c]" />
              {t("PREFERENCES", currentLanguageCode)}
            </h4>
            <div className="space-y-2">
              <label className="flex flex-col gap-2 rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] px-3 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium text-[#131b2e]">{t("LANGUAGE", currentLanguageCode)}</span>
                <select
                  value={currentLanguageCode}
                  onChange={(event) => {
                    const languageCode = event.target.value;
                    setAppLanguage(languageCode);
                    setUserPreferences((prev) => ({ ...prev, languageCode }));
                    updateSessionProfile({ preferredLanguage: languageCode }, "customer").catch(() => {});
                    syncBackendData().catch(() => {});
                  }}
                  className="h-11 rounded-xl border border-[#4f46e5]/10 bg-white px-3 text-[16px] text-[#221814] outline-none"
                >
                  {LANGUAGE_OPTIONS.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#131b2e]">{t("ORDER_UPDATES", currentLanguageCode)}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" defaultChecked />
                  <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#131b2e]"></div>
                </label>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#131b2e]">{t("PROMOTIONS_DEALS", currentLanguageCode)}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" defaultChecked />
                  <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#131b2e]"></div>
                </label>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#131b2e]">{t("STORE_RECOMMENDATIONS", currentLanguageCode)}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" />
                  <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#131b2e]"></div>
                </label>
              </div>
            </div>
          </Card>

          <div className="mt-6 flex justify-between gap-3">
            <Button
              variant="secondary"
              icon={<Settings size={16} />}
              fullWidth
              className="py-3"
              onClick={openProfileEditor}
            >
              Settings
            </Button>
            <Button
              variant="secondary"
              icon={isDataExportLoading ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
              fullWidth
              className="py-3"
              onClick={handleDownloadData}
              disabled={isDataExportLoading}
            >
              Download My Data
            </Button>
            <Button
              variant="primary"
              icon={<X size={16} />}
              fullWidth
              className="py-3"
              onClick={handleLogout}
            >
              Log Out
            </Button>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [
    showUserProfile,
    currentLanguageCode,
    currentUserProfile,
    userProfileInitial,
    handleLogout,
    handleAddSavedLocation,
    handleDownloadData,
    isDataExportLoading,
    openProfileEditor,
    Card,
    Button,
    Badge,
  ]);

  const ProfileEditorModal = useCallback(() => {
    if (!showProfileEditor) return null;

    return (
      <motion.div
        className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setShowProfileEditor(false)}
      >
        <motion.div
          className="w-full max-w-xl rounded-[28px] border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-6 shadow-[0_24px_80px_rgba(23,19,16,0.2)]"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.98 }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8c796d]">
                Edit profile
              </p>
              <h3 className="mt-2 text-2xl font-semibold text-[#221814]">
                Update your details
              </h3>
            </div>
            <button
              className="rounded-full p-2 text-[#464555] transition hover:bg-white"
              onClick={() => setShowProfileEditor(false)}
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {[
              ["name", "Full Name", "Your full name"],
              ["email", "Email", "you@blipout.com"],
              ["phone", "Phone", "Phone number"],
              ["preferredPayment", "Preferred Payment", "Wallet / UPI / Card"],
            ].map(([key, label, placeholder]) => (
              <label key={key} className="block">
                <span className="mb-2 block text-sm font-medium text-[#564840]">
                  {label}
                </span>
                <input
                  type={key === "phone" ? "tel" : "text"}
                  inputMode={key === "phone" ? "numeric" : "text"}
                  value={profileDraft[key]}
                  onChange={(event) =>
                    setProfileDraft((prev) => ({
                      ...prev,
                      [key]: event.target.value,
                    }))
                  }
                  placeholder={placeholder}
                  className="h-12 w-full rounded-2xl border border-[#4f46e5]/10 bg-white px-4 text-sm text-[#221814] outline-none transition focus:border-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]/20"
                />
              </label>
            ))}
            <label className="block sm:col-span-2">
              <span className="mb-2 block text-sm font-medium text-[#564840]">
                Address
              </span>
              <textarea
                value={profileDraft.address}
                onChange={(event) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    address: event.target.value,
                  }))
                }
                className="min-h-[110px] w-full rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-3 text-sm text-[#221814] outline-none transition focus:border-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]/20"
              />
            </label>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              className="py-3"
              onClick={() => setShowProfileEditor(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" className="py-3" onClick={saveProfileDetails}>
              Save Details
            </Button>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [profileDraft, saveProfileDetails, showProfileEditor]);

  // Notifications Panel Component with enhanced UI and animations
  const NotificationsPanel = useCallback(() => {
    if (!showNotifications) return null;

    return (
      <motion.div
        className="fixed inset-0 z-[70] flex items-start justify-end bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setShowNotifications(false)}
      >
        <motion.div
          initial={{ x: 300, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 300, opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="w-full sm:w-80 h-full bg-white p-6 overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold text-[#131b2e] flex items-center">
              <Bell size={20} className="mr-2" />
              Notifications
            </h2>
            <button
              onClick={() => setShowNotifications(false)}
              className="p-2 rounded-full transition-colors hover:bg-[#f2f1fa] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
              aria-label="Close notifications"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-[#464555]">
              {notificationItems.filter((n) => !n.read).length} unread
            </div>
            <button
              className="text-sm text-[#131b2e] hover:underline flex items-center"
              onClick={markAllNotificationsRead}
            >
              <Check size={14} className="mr-1" />
              Mark all as read
            </button>
          </div>

          <div className="space-y-3">
            {notificationItems.length === 0 ? (
              <div className="rounded-2xl border border-[#4f46e5]/10 bg-[#f7f6ff] p-5 text-sm text-[#464555]">
                You do not have any notifications right now.
              </div>
            ) : notificationItems.map((notification) => {
              const tone = getOrderAlertTone(notification.status || notification.title, notification.message);
              return (
              <motion.div
                key={notification.id}
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                className={`rounded-2xl border p-3 ${
                  notification.read
                    ? "border-[#d8dcf0] bg-[#f5f3ff] hover:bg-[#eeece6]"
                    : `${tone.card} shadow-md`
                } transition-colors`}
              >
	                <div className="flex">
	                  <div className="mr-3 mt-1">
	                    {notification.type === "order" ? (
	                      <div className={`w-8 h-8 ${tone.icon} rounded-full flex items-center justify-center`}>
	                        <ShoppingBag size={16} />
                      </div>
                    ) : notification.type === "promotion" ? (
                      <div className="w-8 h-8 bg-[#f0f9ff] rounded-full flex items-center justify-center">
                        <Zap size={16} className="text-blue-500" />
                      </div>
                    ) : notification.type === "system" ? (
                      <div className="w-8 h-8 bg-[#fff7ed] rounded-full flex items-center justify-center">
                        <Settings size={16} className="text-amber-500" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 bg-[#f0fdf4] rounded-full flex items-center justify-center">
                        <User size={16} className="text-emerald-500" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between">
                      <h4 className="font-medium text-[#131b2e]">
                        {notification.title}
                      </h4>
                      <span className="text-xs text-[#777587]">
                        {notification.time}
                      </span>
                    </div>
                    <p className="text-sm text-[#464555] mt-1">
                      {notification.message}
                    </p>
                    {notification.actionable && (
                      <button
                        className="mt-2 text-xs font-medium text-[#131b2e] hover:underline flex items-center"
                        onClick={() => handleNotificationAction(notification)}
                      >
                        {notification.actionText}
                        <ChevronRight size={12} className="ml-1" />
                      </button>
                    )}
                  </div>
	                </div>
	              </motion.div>
            );
            })}
          </div>

          {notificationItems.length > 0 ? (
          <div className="mt-6 flex justify-center">
            <Button
              variant="secondary"
              size="sm"
              className="px-4 py-2"
              icon={<Check size={14} />}
              onClick={markAllNotificationsRead}
            >
              Mark all as read
            </Button>
          </div>
          ) : null}
        </motion.div>
      </motion.div>
    );
  }, [showNotifications, notificationItems, markAllNotificationsRead, handleNotificationAction, Button]);

  // Stepped order status bar
  const ORDER_STEPS = ["Pending", "Confirmed", "Preparing", "Out for Delivery", "Delivered"];
  const OrderStatusBar = ({ status }) => {
    const normalized = (status || "").toLowerCase().replace(/_/g, " ");
    const stepIndex = ORDER_STEPS.findIndex(
      (s) => s.toLowerCase() === normalized
    );
    const activeIdx = stepIndex >= 0 ? stepIndex : (normalized === "cancelled" ? -1 : 0);
    if (normalized === "cancelled") {
      return (
        <div className="flex items-center gap-1.5 mt-3">
          <span className="text-xs font-semibold text-red-500">{tx("✕ Order Cancelled")}</span>
        </div>
      );
    }
    return (
      <div className="mt-3 flex items-center gap-0.5">
        {ORDER_STEPS.map((step, i) => {
          const done = i <= activeIdx;
          const active = i === activeIdx;
          return (
            <div key={step} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center">
                <div
                  className={`w-2 h-2 rounded-full flex-shrink-0 transition-colors ${
                    done ? "bg-[#131b2e]" : "bg-gray-200"
                  } ${active ? "ring-2 ring-[#131b2e]/30 ring-offset-1" : ""}`}
                />
                <span className={`text-[9px] mt-0.5 whitespace-nowrap ${done ? "text-[#131b2e] font-semibold" : "text-gray-300"}`}>
                  {step.split(" ")[0]}
                </span>
              </div>
              {i < ORDER_STEPS.length - 1 && (
                <div className={`h-px flex-1 mx-0.5 mb-3 ${i < activeIdx ? "bg-[#131b2e]" : "bg-gray-200"}`} />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // Main Content Component with sub-components for each tab
  const MainContent = useCallback(() => {
    if (loading && !storeListings.length) {
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading nearby stores">
          {Array.from({ length: 6 }).map((_, index) => (
            <StoreSkeleton key={index} />
          ))}
        </div>
      );
    }

    // Show enhanced search results grouped by shops
    if (isSearching && searchTerm) {
      const filteredResults = getFilteredResults();

      return (
        <div>
          <div className="mb-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold text-[#131b2e] mb-2">
                Search Results for "{searchTerm}"
              </h2>
              <Button
                variant="ghost"
                size="sm"
                className="flex items-center"
                onClick={() => {
                  setSearchTerm("");
                  setIsSearching(false);
                  setCategoryFilter(null);
                  setSortOption("relevance");
                }}
                icon={<X size={16} />}
              >
                Clear
              </Button>
            </div>

            {filteredResults.allProducts && (
              <p className="text-[#464555]">
                {filteredResults.allProducts.length} products found across{" "}
                {filteredResults.storeGroups?.length || 0} stores
              </p>
            )}

            {/* Enhanced search filters */}
            <div className="flex items-center mt-4 space-x-2 overflow-x-auto pb-2 hide-scrollbar">
              <button
                className={`text-sm px-3 py-1.5 rounded-full border flex items-center ${showFilters ? 'bg-[#131b2e] text-white border-[#131b2e]' : 'bg-white text-[#131b2e] border-[#e8e6f0] hover:border-[#131b2e]'}`}
                onClick={() => setShowFilters(!showFilters)}
              >
                <Filter size={14} className="mr-1.5" />
                Filters
              </button>

              <div className="flex items-center text-sm px-3 py-1.5 rounded-full bg-white border border-[#e8e6f0]">
                <Star size={14} className="mr-1.5 text-amber-500" />
                <select
                  className="appearance-none bg-transparent pr-6 focus:outline-none"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value)}
                  aria-label="Sort by"
                >
                  <option value="relevance">{tx("Relevance")}</option>
                  <option value="rating">{tx("Highest Rated")}</option>
                  <option value="distance">{tx("Nearest First")}</option>
                  <option value="price-low">{tx("Price: Low to High")}</option>
                  <option value="price-high">{tx("Price: High to Low")}</option>
                </select>
                <ChevronDown size={14} className="ml-1 text-[#777587]" />
              </div>

              {categoryFilter && (
                <div className="flex items-center text-sm px-3 py-1.5 rounded-full bg-[#f5f3ff] border border-[#e0ddcf]">
                  <ShoppingBag size={14} className="mr-1.5" />
                  {categoryFilter}
                  <button
                    onClick={() => setCategoryFilter(null)}
                    className="ml-1.5 text-[#777587] hover:text-[#131b2e]"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* Search tabs */}
            <div className="mt-4 flex border-b border-[#e8e6f0]">
              <button
                className={`px-4 py-2 border-b-2 ${
                  !showProductView
                    ? "border-[#131b2e] text-[#131b2e] font-medium"
                    : "border-transparent text-[#777587] hover:text-[#131b2e]"
                } transition-colors`}
                onClick={() => setShowProductView(false)}
              >
                <Store size={18} className="inline-block mr-1 mb-0.5" />
                Shops
              </button>
              <button
                className={`px-4 py-2 border-b-2 ${
                  showProductView
                    ? "border-[#131b2e] text-[#131b2e] font-medium"
                    : "border-transparent text-[#777587] hover:text-[#131b2e]"
                } transition-colors`}
                onClick={() => setShowProductView(true)}
              >
                <ShoppingBag size={18} className="inline-block mr-1 mb-0.5" />
                Products
              </button>
            </div>

            {/* Advanced filters panel */}
            {showFilters && (
              <motion.div
                className="mt-4 p-4 bg-[#f5f3ff] rounded-xl border border-[#e8e6f0]"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
              >
                <h3 className="font-medium text-[#131b2e] mb-3">{tx("Filter Results")}</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#131b2e] mb-1">
                      Category
                    </label>
                    <select
                      className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#131b2e] focus:border-[#131b2e]"
                      value={categoryFilter || ""}
                      onChange={(e) => setCategoryFilter(e.target.value || null)}
                    >
                      <option value="">{tx("All Categories")}</option>
                      {Array.from(new Set(filteredResults.allProducts.map(p => p.category))).map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#131b2e] mb-1">
                      Store Type
                    </label>
                    <select
                      className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#131b2e] focus:border-[#131b2e]"
                      value={categoryFilter || ""}
                      onChange={(e) => setCategoryFilter(e.target.value || null)}
                    >
                      <option value="">{tx("All Types")}</option>
                      {Array.from(new Set(filteredResults.allProducts.map(p => p.storeType))).map(type => (
                        <option key={type} value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#131b2e] mb-1">
                      Distance
                    </label>
                    <select
                      className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#131b2e] focus:border-[#131b2e]"
                    >
                      <option value="any">{tx("Any Distance")}</option>
                      <option value="1">{tx("Within 1 km")}</option>
                      <option value="2">{tx("Within 2 km")}</option>
                      <option value="5">{tx("Within 5 km")}</option>
                      <option value="10">{tx("Within 10 km")}</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end mt-4 space-x-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCategoryFilter(null);
                      setSortOption("relevance");
                      setShowFilters(false);
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setShowFilters(false)}
                  >
                    Apply Filters
                  </Button>
                </div>
              </motion.div>
            )}
          </div>

          {filteredResults.allProducts?.length > 0 ? (
            <AnimatePresence mode="wait">
              {showProductView ? (
                // Product view
                <motion.div
                  key="products-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {filteredResults.allProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onClick={viewProductDetails}
                      />
                    ))}
                  </div>
                </motion.div>
              ) : (
                // Shop view
                <motion.div
                  key="shops-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="space-y-8">
                    {filteredResults.storeGroups?.map(({ store, matchingProducts }) => (
                      <div key={store.id}>
                        <div className="flex justify-between items-start mb-4">
                          <div className="flex items-center">
                            <div className="relative">
                              <img
                                src={store.imageUrl}
                                alt={store.name}
                                className="w-12 h-12 mr-3 rounded-xl p-1 bg-[#f5f3ff] shadow-sm"
                              />
                              <div
                                className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                                style={{
                                  backgroundColor: store.openStatus > 85 ? '#4ade80' :
                                                  store.openStatus > 70 ? '#facc15' : '#ef4444',
                                  border: '1px solid white'
                                }}
                                title={`${store.openStatus > 85 ? 'Open' :
                                        store.openStatus > 70 ? 'Closing Soon' : 'Limited Hours'}`}
                              />
                            </div>
                            <div>
                              <h3 className="text-lg font-semibold text-[#131b2e]">
                                {store.name}
                              </h3>
                              <div className="flex items-center mt-1 flex-wrap">
                                <div className="flex items-center text-amber-500">
                                  <Star size={14} fill="currentColor" />
                                  <span className="ml-1 text-sm font-medium">
                                    {store.rating}
                                  </span>
                                </div>
                                <span className="mx-2 text-gray-300">•</span>
                                <span className="text-sm text-[#464555]">
                                  {store.distance} km
                                </span>
                                <span className="mx-2 text-gray-300">•</span>
                                <Badge
                                  text={store.storeType.charAt(0).toUpperCase() + store.storeType.slice(1)}
                                  variant={store.storeType}
                                  size="small"
                                />
                              </div>
                            </div>
                          </div>
                          <Button
                            variant="secondary"
                            className="px-3 py-1.5 text-sm"
                            onClick={() => viewStoreDetails(store.id)}
                          >
                            {t("view_store")}
                          </Button>
                        </div>

                        <div className="pl-2 border-l-2 border-gray-100">
                          <h4 className="text-sm font-medium text-[#131b2e] mb-2 flex items-center">
                            <ShoppingBag size={14} className="mr-1" />
                            {matchingProducts.length} {t("matching_products")}
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                            {matchingProducts.slice(0, 5).map((product) => (
                              <motion.div
                                key={product.id}
                                className="cursor-pointer transition-transform hover:scale-105"
                                onClick={() => viewProductDetails(product)}
                                whileHover={{ y: -4 }}
                                whileTap={{ scale: 0.95 }}
                              >
                                <div className="h-24 w-full rounded-lg bg-[#f5f3ff] flex items-center justify-center overflow-hidden">
                                  <img
                                    src={withUnsplashParams(resolveProductDisplayImage(product), product.name)}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                    loading="lazy"
                                    decoding="async"
                                    onError={(event) =>
                                      handleCardImageError(event, product.name || `product-${product.id}`)
                                    }
                                  />
                                </div>
                                <p className="text-xs text-[#131b2e] mt-1 truncate">
                                  {product.name}
                                </p>
                                <p className="text-xs font-medium text-[#131b2e]">
                                  {product.price}
                                </p>
                              </motion.div>
                            ))}
                            {matchingProducts.length > 5 && (
                              <motion.div
                                className="cursor-pointer h-24 w-full rounded-lg bg-[#f5f3ff] flex items-center justify-center"
                                onClick={() => viewStoreDetails(store.id)}
                                whileHover={{ y: -4 }}
                                whileTap={{ scale: 0.95 }}
                              >
                                <p className="text-[#131b2e] text-xs font-medium text-center px-2">
                                  +{matchingProducts.length - 5} more products
                                </p>
                              </motion.div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          ) : (
            <motion.div
              className="rounded-2xl bg-[#f5f3ff] p-6 text-center sm:p-8"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <Search size={40} className="mx-auto mb-4 text-gray-400" />
              <h3 className="text-xl font-medium text-[#131b2e] mb-2">
                No products found
              </h3>
              <p className="text-[#464555] mb-4">
                We couldn't find any products matching "{searchTerm}". Try a
                different search term or browse our stores.
              </p>
              <Button
                variant="primary"
                className="px-6 py-2"
                onClick={() => {
                  setSearchTerm("");
                  setIsSearching(false);
                  setCategoryFilter(null);
                }}
              >
                Browse All Stores
              </Button>
            </motion.div>
          )}
        </div>
      );
    }

    // Default home view
    return (
      <div>
        <div className="hidden">
        {userLocation && (
          <Card className="mb-6 rounded-2xl overflow-hidden h-48 sm:h-56 md:h-64 shadow-lg">
            <div className="relative w-full h-full">
              <MapContainer
                center={[userLocation.latitude, userLocation.longitude]}
                zoom={13}
                className="h-48 sm:h-56 md:h-64 w-full"
                style={{ background: "#f9f9f9" }}
                zoomControl={false}
                zoomAnimation={false}
                markerZoomAnimation={false}
                fadeAnimation={false}
              >
                <Marker
                  position={[userLocation.latitude, userLocation.longitude]}
                >
                  <Popup>{tx("Your location")}</Popup>
                </Marker>
                <Circle
                  center={[userLocation.latitude, userLocation.longitude]}
                  radius={10000}
                  pathOptions={{
                    fillColor: "#d8c2ae",
                    fillOpacity: 0.1,
                    weight: 1,
                    color: "#5b4a40",
                  }}
                />
                <Circle
                  center={[userLocation.latitude, userLocation.longitude]}
                  radius={Math.max(Number(userLocation.accuracy || 35), 25)}
                  pathOptions={{
                    fillColor: "#0ea5e9",
                    fillOpacity: 0.16,
                    weight: 1,
                    color: "#0284c7",
                  }}
                />
                {visibleStores.map((store) => (
                  <Marker
                    key={store.id}
                    position={[store.location.latitude, store.location.longitude]}
                    icon={createStoreIcon(store.storeType)}
                    eventHandlers={{
                      click: () => {
                        setSelectedStore(store);
                      },
                    }}
                  >
                    <Popup>
                      <div className="font-medium text-sm sm:text-base">{store.name}</div>
                      <div className="text-xs sm:text-sm">{store.distance} km away</div>
                      <div className="text-xs sm:text-sm">Type: {store.storeType}</div>
                      <div className="text-xs sm:text-sm">Rating: {store.rating}⭐</div>
                      <button
                        onClick={() => {
                          openNativeMaps(
                            { lat: store.location.latitude, lng: store.location.longitude },
                            userLocation ? { lat: userLocation.latitude, lng: userLocation.longitude } : null,
                            "driving"
                          );
                        }}
                        className="mt-2 w-full py-1.5 px-2 bg-[#4f46e5] hover:bg-[#4338ca] text-white text-xs sm:text-sm rounded-md flex items-center justify-center gap-1.5 transition-colors active:scale-95"
                      >
                        <Navigation size={14} />
                        Navigate
                      </button>
                    </Popup>
                  </Marker>
                ))}
                {mapCenter && <SetViewOnChange center={mapCenter} />}
              </MapContainer>
            </div>
          </Card>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card variant="secondary" className="p-5 col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 h-20 w-20 rounded-full bg-[#fdd6fd] -mr-10 -mt-10"></div>
            <h3 className="relative mb-2 text-lg font-semibold text-[#131b2e]">
              Nearby stores
            </h3>
            <p className="relative mb-1 text-3xl font-bold text-[#131b2e]">
              {visibleStores.length}
            </p>
            <p className="relative mb-3 text-[#464555]">
              Stores currently visible within your local shopping radius.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => setActiveTab("stores")}
            >
{t("browse_stores")}
            </Button>
          </Card>

          <Card variant="accent" className="p-5 col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 h-20 w-20 rounded-full bg-[#bce5ff] -mr-10 -mt-10"></div>
            <h3 className="relative mb-2 text-lg font-semibold text-[#131b2e]">
              Order activity
            </h3>
            <p className="relative mb-1 text-3xl font-bold text-[#131b2e]">
              {activeScheduledCount}
            </p>
            <p className="relative mb-3 text-[#464555]">
              Scheduled or active deliveries that still need your attention.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => setActiveTab("orders")}
            >
              View orders
            </Button>
          </Card>

          <Card variant="primary" className="p-5 col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 h-20 w-20 rounded-full bg-[#ddd4ca] -mr-10 -mt-10"></div>
            <h3 className="relative mb-2 text-lg font-semibold text-[#131b2e]">
              Quick help
            </h3>
            <p className="relative mb-1 text-3xl font-bold text-[#131b2e]">
              {unreadNotificationsCount}
            </p>
            <p className="relative mb-3 text-[#464555]">
              Unread updates plus fast access to your orders, stores, and account details.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => openAssistantChat("Help me with my account, orders, or nearby stores")}
            >
              Open chat
            </Button>
          </Card>
        </div>

        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-semibold text-[#131b2e]">
              Nearby Stores
            </h2>
            <div className="flex space-x-2">
              <Button
                variant="secondary"
                className="px-3 py-2 text-sm hidden md:flex"
                icon={<Filter size={16} />}
                onClick={() => setShowFilters(!showFilters)}
              >
                Filter
              </Button>
              <Button
                variant="primary"
                className="px-3 py-2 text-sm hidden md:flex"
                icon={<MapPin size={16} />}
                onClick={() => {
                  if (mapCenter) {
                    setMapCenter([userLocation.latitude, userLocation.longitude]);
                  }
                }}
              >
                Map View
              </Button>
            </div>
          </div>

          <div className="mb-8 flex flex-col space-y-4 md:hidden">
            {visibleStores.slice(0, 3).map((store) => (
              <StoreCard
                key={store.id}
                store={store}
                onViewDetails={viewStoreDetails}
              />
            ))}
            {visibleStores.length > 3 && (
              <Button
                variant="secondary"
                className="py-3"
                icon={<ArrowRight size={18} />}
                onClick={() => setActiveTab("stores")}
              >
                See All {visibleStores.length} Stores
              </Button>
            )}
          </div>

          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleStores.map((store) => (
              <StoreCard
                key={store.id}
                store={store}
                onViewDetails={viewStoreDetails}
              />
            ))}
          </div>
        </div>

        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-semibold text-[#131b2e]">
              Popular Categories
            </h2>
            <Button
              variant="secondary"
              className="px-3 py-2 text-sm hidden md:flex"
              icon={<ChevronRight size={16} />}
              onClick={() => setActiveTab("stores")}
            >
              View All
            </Button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {BLIPOUT_CATEGORIES.map((category) => (
              <motion.div
                key={category.type}
                className="group relative flex flex-col items-center justify-center rounded-[1.7rem] border border-[#171b1a]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.92))] p-5 shadow-[0_18px_42px_rgba(24,25,24,0.06)] transition-all hover:shadow-[0_24px_54px_rgba(24,25,24,0.08)] cursor-pointer"
                onClick={() => {
                  setCategoryFilter(category.type);
                  triggerAssistantPrompt(`Show me ${category.name.toLowerCase()} stores`);
                }}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="absolute right-3 top-3 h-12 w-12 rounded-full opacity-20 group-hover:opacity-40 transition-opacity" style={{ backgroundColor: category.color.replace('bg-', '').replace('[', '').replace(']', '') }}></div>
                <div
                  className={`relative mb-3 flex h-14 w-14 items-center justify-center rounded-full ${category.color} shadow-sm transition-transform group-hover:scale-110`}
                >
                  {category.icon}
                  <motion.div
                    className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full border border-[#171b1a]/8 bg-white shadow-sm"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.1 }}
                  >
                    {category.accentIcon}
                  </motion.div>
                </div>
                <span className="text-sm font-medium text-[#131b2e] group-hover:font-semibold transition-all">
                  {category.name}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-semibold text-[#131b2e]">
              Recent Orders
            </h2>
            <Button
              variant="secondary"
              className="px-3 py-2 text-sm hidden md:flex"
              icon={<ChevronRight size={16} />}
              onClick={() => setActiveTab("orders")}
            >
              View All
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pastOrdersState.slice(0, 3).map((order) => (
              <Card key={order.id} className="p-4 hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-medium text-[#131b2e] flex items-center">
                      {order.item}
                      <span className="ml-2 text-xs text-[#777587]">{order.id}</span>
                    </h3>
                    <p className="text-sm text-[#777587]">{order.store}</p>
                  </div>
                  <Badge
                    text={order.status}
                    variant={
                      order.status === "Delivered" ? "accent2" : "accent1"
                    }
                  />
                </div>
                <OrderStatusBar status={order.status} />
                <div className="flex justify-between items-center text-sm">
                  <div className="text-[#464555]">{order.date}</div>
                  <div className="font-medium text-[#131b2e]">
                    {order.amount}
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-center">
                  <div className="text-xs text-[#777587]">{formatRenderableValue(order.address)}</div>
                  <Button
                    variant="secondary"
                    className="py-1 px-3 text-xs"
                    icon={<Eye size={12} />}
                    onClick={() => handleOpenOrderDetails(order)}
                  >
                    Details
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          <div className="mt-4 md:hidden">
            <Button
              variant="secondary"
              className="w-full py-3"
              icon={<ChevronRight size={18} />}
              onClick={() => setActiveTab("orders")}
            >
              View All Orders
            </Button>
          </div>
        </div>
        </div>
      </div>
    );
  }, [
    loading,
    isSearching,
    searchTerm,
    userLocation,
    nearbyStores,
    pastOrdersState,
    getFilteredResults,
    showFilters,
    categoryFilter,
    sortOption,
    showProductView,
    openAssistantChat,
    triggerAssistantPrompt,
    viewStoreDetails,
    viewProductDetails,
    setCategoryFilter,
    setSortOption,
    setShowFilters,
    setActiveTab,
    mapCenter,
    createStoreIcon,
    ProductCard,
    StoreCard,
    Card,
    Button,
    Badge
  ]);

  useEffect(() => {
    if (currentUserProfile.name) {
      setUsername(currentUserProfile.name);
    } else if (user?.firstName || user?.fullName) {
      setUsername(user.firstName || user.fullName);
    }
  }, [currentUserProfile.name, user]);

  useEffect(() => {
    if (nearbyStores.length > 0) {
      return;
    }

    if (resolvedStoreListings.length === 0) {
      setNearbyStores([]);
    }
  }, [nearbyStores.length, resolvedStoreListings.length]);

  const unreadNotificationsCount = notificationItems.filter(
    (notification) => !notification.read
  ).length;
  const formatWalletTransactionTime = useCallback((value) => {
    if (!value) {
      return "Just now";
    }

    const timestamp = new Date(value);
    const diffMs = Date.now() - timestamp.getTime();
    const diffMinutes = Math.max(1, Math.round(diffMs / 60000));

    if (diffMinutes < 60) {
      return `${diffMinutes} min ago`;
    }

    const diffHours = Math.round(diffMinutes / 60);
    if (diffHours < 24) {
      return `${diffHours} hr ago`;
    }

    return timestamp.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });
  }, []);
  const activeScheduledCount = scheduledOrdersState.filter(
    (order) => getOrderStatus(order) === "Confirmed" || getOrderStatus(order) === "Pending"
  ).length;
  const deliveredOrdersCount = pastOrdersState.filter(
    (order) => getOrderStatus(order) === "Delivered"
  ).length;
  const savedLocationCount = currentUserProfile.savedLocations?.length || 0;
  const customerSetupChecklist = useMemo(
    () => [
      {
        label: t("checklist_share_location"),
        detail: userLocation ? t("checklist_location_detail_set", {count: visibleStores.length}) : t("checklist_location_detail_unset"),
        done: Boolean(userLocation),
        icon: MapPin,
        cta: userLocation ? t("checklist_location_cta_refresh") : t("share_location"),
        action: requestUserLocation,
      },
      {
        label: t("checklist_find_store"),
        detail: visibleStores.length ? t("checklist_store_detail_set") : t("checklist_store_detail_unset"),
        done: visibleStores.length > 0,
        icon: Store,
        cta: t("browse_stores"),
        action: openStoresHub,
      },
      {
        label: t("checklist_secure_payment"),
        detail: walletEnabled ? t("checklist_payment_detail_ready", {balance: walletBalance.toLocaleString("en-IN")}) : t("checklist_payment_detail_razorpay"),
        done: walletEnabled ? walletBalance > 0 : true,
        icon: Wallet,
        cta: walletEnabled ? t("checklist_payment_cta_open") : t("checklist_payment_cta_ready"),
        action: openWalletHub,
      },
      {
        label: t("checklist_cart"),
        detail: cartItemCount ? t("checklist_cart_detail_items", {count: cartItemCount}) : t("checklist_cart_detail_empty"),
        done: cartItemCount > 0,
        icon: ShoppingCart,
        cta: cartItemCount ? t("checklist_cart_cta_open") : t("checklist_cart_cta_shop"),
        action: cartItemCount ? openCartSheet : openStoresHub,
      },
      {
        label: t("checklist_delivery"),
        detail: activeScheduledCount ? t("checklist_delivery_detail_active", {count: activeScheduledCount}) : t("checklist_delivery_detail_idle"),
        done: activeScheduledCount > 0 || deliveredOrdersCount > 0,
        icon: Truck,
        cta: t("checklist_delivery_cta"),
        action: openOrdersHub,
      },
    ],
    [
      activeScheduledCount,
      cartItemCount,
      deliveredOrdersCount,
      openCartSheet,
      openOrdersHub,
      openStoresHub,
      openWalletHub,
      requestUserLocation,
      userLocation,
      visibleStores.length,
      walletBalance,
      walletEnabled,
      t,
      i18n.language,
    ],
  );

  useEffect(() => {
    const allOrders = [...scheduledOrdersState, ...pastOrdersState];
    if (!allOrders.length) {
      previousOrderStatusMapRef.current = new Map();
      return;
    }

    const previousMap = previousOrderStatusMapRef.current;
    const nextMap = new Map();
    let latestChange = null;

    allOrders.forEach((order) => {
      const orderId = String(order.backendOrderId || order.id);
      const status = String(order.status || "");
      nextMap.set(orderId, status);

      const previousStatus = previousMap.get(orderId);
      if (previousStatus && previousStatus !== status) {
        latestChange = { order, status };
      }
    });

    previousOrderStatusMapRef.current = nextMap;

    if (!latestChange || typeof window === "undefined") {
      return;
    }

    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate([90, 50, 120]);
      }
    } catch {}

    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) {
        return;
      }

      if (!orderStatusAudioRef.current) {
        orderStatusAudioRef.current = new AudioContextCtor();
      }

      const context = orderStatusAudioRef.current;
      const oscillator = context.createOscillator();
      const gainNode = context.createGain();
      const now = context.currentTime;

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(784, now);
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.exponentialRampToValueAtTime(0.035, now + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

      oscillator.connect(gainNode);
      gainNode.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.34);
    } catch {}

    showToast(
      `${latestChange.order.store || "Your store"} updated order ${latestChange.order.id} to ${latestChange.status}.`,
      "success"
    );
  }, [pastOrdersState, scheduledOrdersState, showToast]);

  useEffect(() => {
    if (
      localStorage.getItem(STORAGE_KEYS.PUSH_PROMPT_SHOWN) === "true" ||
      showPushPrompt ||
      !pastOrdersState.length
    ) {
      return;
    }

    setShowPushPrompt(true);
  }, [pastOrdersState.length, showPushPrompt]);

  // Mobile, Orders, and Schedule tabs
  const renderActiveTabContent = useCallback(() => {
    if (activeTab === "wallet" && !walletEnabled) {
      return null;
    }

    switch (activeTab) {
      case "home":
        return <MainContent />;
      case "stores":
        {
        if (loading || isStoresSearchLoading) {
          return (
            <div className="mt-4 space-y-3 px-4">
              {[1, 2, 3, 4].map((i) => (
                <StoreSkeleton key={i} />
              ))}
            </div>
          );
        }
        const storesForBrowse = categoryFilter
          ? visibleStores.filter(
              (store) =>
                String(store.storeType || "").toLowerCase() ===
                String(categoryFilter).toLowerCase()
            )
          : visibleStores;
        const sortedVisibleStores = [...storesForBrowse].sort((a, b) => {
          if (sortOption === "rating") {
            return Number(b.rating || 0) - Number(a.rating || 0);
          }

          return Number(a.distance || 0) - Number(b.distance || 0);
        });
        const nearYouStores = sortedVisibleStores.filter(
          (store) => Number(store.distance || 0) <= 1
        );

        return (
          <div>
            {outsideServiceArea && !locationDenied ? (
              <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin size={18} className="mt-0.5 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold text-amber-900">{tx("BlipOut isn't in your area yet")}</p>
                    <p className="mt-1 text-amber-700">
                      We&apos;re expanding fast. You can still browse stores, but ordering is only available in our approved service areas.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
            {locationDenied ? (
              <div className="mb-4 rounded-2xl border border-[#f6c6c6] bg-[#fff5f5] px-4 py-3 text-sm text-[#c24141]">
                {locationPermBlocked ? (
                  <>
                    <p className="font-semibold">{tx("Location is blocked by your browser.")}</p>
                    <p className="mt-1 font-normal text-[#c24141]/80">
                      {tx("To fix: open your browser Settings → Site Settings → Location → allow blipout.com, then return here.")}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">{tx("Enable location to see stores near you.")}</p>
                    <button
                      type="button"
                      className="mt-3 min-h-12 rounded-full bg-[#4f46e5] px-5 font-semibold text-white"
                      onClick={requestUserLocation}
                    >
                      {tx("Share Location")}
                    </button>
                  </>
                )}
              </div>
            ) : null}
            <h2 className="text-2xl font-semibold text-[#131b2e] mb-6">
              Search Nearby Stores
            </h2>
            <div className="relative mb-5">
              <label htmlFor="stores-search" className="sr-only">
                Search nearby stores
              </label>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#464555]" />
              <input
                id="stores-search"
                type="search"
                inputMode="search"
                value={searchTerm}
                onChange={(event) => handleSearch(event.target.value)}
                placeholder="Search stores by name or description"
                className="input-shell w-full rounded-2xl border border-[#131b2e]/10 bg-white py-3 pl-11 pr-4 text-sm text-[#131b2e] shadow-sm focus:border-[#4f46e5] focus:outline-none focus:ring-4 focus:ring-[#4f46e5]/15"
              />
            </div>
            {nearYouStores.length ? (
              <div className="mb-6 rounded-[28px] border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-4 shadow-[0_16px_36px_rgba(31,24,20,0.05)]">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
                      Near You
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#131b2e]">
                      Stores within 1 km
                    </h3>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#464555] shadow-sm">
                    {nearYouStores.length} nearby
                  </span>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 hide-scrollbar">
                  {nearYouStores.map((store) => (
                    <button
                      key={`near-you-${store.id}`}
                      type="button"
                      onClick={() => viewStoreDetails(store.id)}
                      className="min-w-[220px] rounded-[22px] border border-[#4f46e5]/10 bg-white/90 p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e2e7ff] text-2xl">
                            {store.emoji || "🏪"}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#131b2e]">{store.name}</p>
                            <p className="text-xs text-[#464555]">
                              {store.distance} km away
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full bg-[#eef5f1] px-2.5 py-1 text-[11px] font-medium text-[#3f6b52]">
                          Fast
                        </span>
                      </div>
                      <p className="mt-3 line-clamp-2 text-sm text-[#464555]">
                        {store.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="category-chip-rail mb-6 flex items-center space-x-2 overflow-x-auto pb-2 hide-scrollbar">
              <button
                className={`px-3 py-1.5 rounded-full text-sm flex items-center ${
                  !categoryFilter
                    ? "bg-[#131b2e] text-white"
                    : "bg-white border border-[#e8e6f0] text-[#131b2e]"
                }`}
                onClick={() => setCategoryFilter(null)}
              >
                <MapPin size={14} className="mr-1" />
                Near Me
              </button>
              <button
                className={`px-3 py-1.5 rounded-full border text-sm flex items-center ${
                  sortOption === "rating"
                    ? "bg-[#131b2e] text-white border-[#131b2e]"
                    : "bg-white border-[#e8e6f0] text-[#131b2e]"
                }`}
                onClick={() =>
                  setSortOption((prev) => (prev === "rating" ? "relevance" : "rating"))
                }
              >
                <Star size={14} className="mr-1" />
                Top Rated
              </button>
              <button
                className={`px-3 py-1.5 rounded-full border text-sm flex items-center ${
                  showFilters
                    ? "bg-[#131b2e] text-white border-[#131b2e]"
                    : "bg-white border-[#e8e6f0] text-[#131b2e]"
                }`}
                onClick={() => setShowFilters((prev) => !prev)}
              >
                <Filter size={14} className="mr-1" />
                Filter
              </button>
              {(productCategoriesEnabled && backendCategories.length
                ? backendCategories.map((category) => ({
                    name: `${category.icon_emoji ? `${category.icon_emoji} ` : ""}${category.name}`,
                    type: category.name,
                  }))
                : BLIPOUT_CATEGORIES
              ).map(({ name, type }) => (
                <button
                  key={type}
                  className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap ${
                    categoryFilter === type
                      ? "bg-[#131b2e] text-white"
                      : "bg-white border border-[#e8e6f0] text-[#131b2e]"
                  }`}
                  onClick={() =>
                    setCategoryFilter((prev) => (prev === type ? null : type))
                  }
                >
                  {name}
                </button>
              ))}
            </div>
            {sortedVisibleStores.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {sortedVisibleStores.map((store) => (
                  <StoreCard
                    key={store.id}
                    store={store}
                    onViewDetails={viewStoreDetails}
                  />
                ))}
              </div>
            ) : (
              searchTerm.trim() ? (
                <div className="rounded-[28px] border border-[#131b2e]/8 bg-white px-6 py-12 text-center shadow-sm">
                  <Store className="mx-auto size-10 text-[#4f46e5]" />
                  <h3 className="mt-4 text-xl font-semibold text-[#131b2e]">{tx("No stores found")}</h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#464555]">
                    Try a different search term or clear the search to browse nearby stores.
                  </p>
                </div>
              ) : (
                <NotInArea
                  location={
                    userLocation
                      ? {
                          lat: userLocation.latitude,
                          lon: userLocation.longitude,
                          display_name: locationLabel,
                        }
                      : null
                  }
                  onChangeLocation={() => {
                    setActiveTab("profile");
                    showToast("Open saved locations and update your delivery area.", "info");
                  }}
                  title="No stores nearby right now. Check back soon!"
                  body="Check your selected location or try a nearby area. New stores appear here as soon as they are approved."
                />
              )
            )}
          </div>
        );
        }
      case "orders":
        {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const recentCompletedOrders = (pastOrdersState || []).filter((o) =>
          new Date(o.createdAt || o.created_at || 0) >= sevenDaysAgo
        );
        const olderCompletedOrders = (pastOrdersState || []).filter((o) =>
          new Date(o.createdAt || o.created_at || 0) < sevenDaysAgo
        );
        const orderCards = orderViewFilter === "all"
          ? [...scheduledOrdersState, ...pastOrdersState]
          : orderViewFilter === "active"
            ? [...scheduledOrdersState, ...pastOrdersState].filter(
                (order) =>
                  !["Delivered", "Completed", "Cancelled", "Rejected"].includes(
                    getOrderStatus(order)
                  )
              )
            : [...scheduledOrdersState, ...pastOrdersState].filter((order) =>
                ["Delivered", "Completed"].includes(getOrderStatus(order))
              );
	        const activePendingOrders = orderCards.filter(
	          (order) =>
	            !["Delivered", "Completed", "Cancelled", "Rejected"].includes(getOrderStatus(order))
	        );
	        const renderOrderCard = (order) => {
            const statusLabel = getOrderStatus(order);
            const canCancelOrder = ["Pending"].includes(statusLabel) && Boolean(order.backendOrderId || order.id);
            return (
	          <div key={order.id} className="relative overflow-hidden rounded-2xl">
	            <div className="absolute inset-y-0 right-0 flex items-center gap-2 bg-[#e2e7ff] px-4 text-xs font-bold text-[#4f46e5] sm:hidden">
	              <button
	                type="button"
	                onClick={() => (canCancelOrder ? handleCancelCustomerOrder(order) : showToast("Open order details for support and refund options.", "info"))}
	                className="rounded-full bg-white px-3"
	              >
	                Cancel
              </button>
              <button type="button" onClick={() => handleOpenOrderDetails(order)} className="rounded-full bg-white px-3">
                Track
              </button>
              <button
                type="button"
                onClick={() => handleReorderOrder(order)}
                disabled={!reorderEnabled}
                className="rounded-full bg-white px-3"
              >
                Reorder
              </button>
            </div>
          <Card
            className="relative p-4 transition-transform hover:shadow-md motion-safe:duration-200 sm:transition-shadow mobile-swipe-order-card"
            draggable={false}
            onTouchStart={(event) => {
              event.currentTarget.dataset.touchStartX = String(event.touches[0]?.clientX || 0);
            }}
            onTouchMove={(event) => {
              const startX = Number(event.currentTarget.dataset.touchStartX || 0);
              const deltaX = Math.min(0, Math.max(-112, (event.touches[0]?.clientX || 0) - startX));
              event.currentTarget.style.transform = `translateX(${deltaX}px)`;
            }}
            onTouchEnd={(event) => {
              const transform = event.currentTarget.style.transform;
              const value = Number(String(transform).match(/-?\d+/)?.[0] || 0);
              event.currentTarget.style.transform = value < -56 ? "translateX(-112px)" : "";
            }}
          >
            <div className="flex justify-between items-start">
              <div>
                <div className="flex items-center">
                  <h3 className="font-medium text-[#131b2e]">
                    {order.item}
                  </h3>
                  <span className="mx-2 text-gray-300">•</span>
                  <span className="text-sm text-[#464555]">
                    {order.id}
                  </span>
                </div>
                <p className="text-sm text-[#777587] mt-1">
                  {order.store}
                </p>
              </div>
	              <Badge
	                text={order.status}
	                variant={
	                  order.status === "Delivered" ? "accent2" :
                  order.status === "In Transit" ? "accent1" :
                  order.status === "Delivery Failed" ? "error" : "warning"
                }
              />
            </div>
            <div className="flex justify-between items-center mt-3 text-sm">
              <div className="text-[#464555]">{order.date}</div>
              <div className="font-medium text-[#131b2e]">
                {order.amount}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-center">
              <p className="text-sm text-[#777587] flex items-center">
                <MapPin size={14} className="mr-1" />
                {formatRenderableValue(order.address)}
              </p>
	              <div className="flex gap-2">
                {canCancelOrder && (
                  <Button
                    variant="secondary"
                    className="px-3 py-1 text-sm border-rose-200 text-rose-700 hover:bg-rose-50"
                    icon={<X size={14} />}
                    onClick={() => handleCancelCustomerOrder(order)}
                  >
                    Cancel
                  </Button>
                )}
	                {["In Transit", "Out for Delivery", "Confirmed", "Preparing"].includes(order.status) && (
                  <Button
                    variant="accent1"
                    className="px-3 py-1 text-sm"
                    icon={<MapPin size={14} />}
                    onClick={() => handleOpenOrderDetails(order)}
                  >
                    Track
                  </Button>
                )}
                <Button
                  variant="secondary"
                  className="px-3 py-1 text-sm"
                  icon={<Eye size={14} />}
                  onClick={() => handleOpenOrderDetails(order)}
                >
                  Details
                </Button>
              </div>
            </div>
            {(order.status === "Delivered" || order.status === "delivered" ||
              order.status === "Completed" || order.status === "completed") &&
              order.backendOrderId &&
              order.backendStoreId && (
              <div className="mt-3 pt-3 border-t border-[#4f46e5]/10">
                <RatingWidget
                  orderId={order.backendOrderId || order.id}
                  storeId={order.backendStoreId || order.storeId}
                  onSubmit={createReview}
                  onToast={showToast}
                  languageCode={currentLanguageCode}
                />
              </div>
            )}
            {(order.status === "Delivered" || order.status === "Completed" || String(order.status).toLowerCase() === "delivered") && (
              <div className="mt-3 border-t border-[#4f46e5]/10 pt-3">
                <Button
                  variant="accent1"
                  className="w-full py-2 text-sm"
                  icon={<RefreshCw size={14} />}
                  disabled={!reorderEnabled}
                  onClick={() => handleReorderOrder(order)}
                >
                  Order again
                </Button>
              </div>
            )}
	          </Card>
	        </div>
	        );
          };

        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#131b2e] mb-6">
              Your Orders
            </h2>
            <div className="flex items-center mb-6 border-b border-[#e8e6f0]">
              <button
                className={`px-4 py-2 border-b-2 ${
                  orderViewFilter === "all"
                    ? "border-[#131b2e] text-[#131b2e] font-medium"
                    : "border-transparent text-[#777587] hover:text-[#131b2e]"
                }`}
                onClick={() => setOrderViewFilter("all")}
              >
                All Orders
              </button>
              <button
                className={`px-4 py-2 border-b-2 ${
                  orderViewFilter === "active"
                    ? "border-[#131b2e] text-[#131b2e] font-medium"
                    : "border-transparent text-[#777587] hover:text-[#131b2e]"
                }`}
                onClick={() => setOrderViewFilter("active")}
              >
                Active
              </button>
              <button
                className={`px-4 py-2 border-b-2 ${
                  orderViewFilter === "completed"
                    ? "border-[#131b2e] text-[#131b2e] font-medium"
                    : "border-transparent text-[#777587] hover:text-[#131b2e]"
                }`}
                onClick={() => setOrderViewFilter("completed")}
              >
                Completed
              </button>
            </div>
            <div className="space-y-4">
              {loading ? (
                <>
                  {[1, 2, 3].map((index) => (
                    <OrderSkeleton key={index} />
                  ))}
                </>
              ) : orderCards.length ? (
                <>
                  {(orderViewFilter === "all" || orderViewFilter === "active") && activePendingOrders.length ? (
                    <>
                      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
                        Active Orders
                      </p>
                      {activePendingOrders.map((order) => renderOrderCard(order))}
                    </>
                  ) : null}
                  {(orderViewFilter === "all" || orderViewFilter === "completed") && recentCompletedOrders.length ? (
                    <>
                      <p className="mb-3 mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
                        Completed · Last 7 days
                      </p>
                      {recentCompletedOrders.map((order) => renderOrderCard(order))}
                    </>
                  ) : null}
                  {(orderViewFilter === "all" || orderViewFilter === "completed") && olderCompletedOrders.length ? (
                    <>
                      <p className="mb-3 mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
                        Older
                      </p>
                      {olderCompletedOrders.map((order) => renderOrderCard(order))}
                    </>
                  ) : null}
                </>
              ) : (
                <Card className="rounded-[28px] border border-dashed border-[#1d1714]/15 bg-white/80 p-8 text-center">
                  <Package size={34} className="mx-auto mb-3 text-[#ba6a4c]" />
                  <h3 className="text-lg font-semibold text-[#131b2e]">{t("NO_ORDERS_TITLE", currentLanguageCode)}</h3>
                  <p className="mt-2 text-sm text-[#464555]">
                    {t("NO_ORDERS_BODY", currentLanguageCode)}
                  </p>
                  <Button
                    variant="secondary"
                    className="mt-4"
                    onClick={() => setActiveTab("stores")}
                  >
                    {t("SHOP_NOW", currentLanguageCode)}
                  </Button>
                </Card>
              )}
            </div>
          </div>
        );
        }
      case "schedule":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#131b2e] mb-6">
              Scheduled Deliveries
            </h2>
            <div className="space-y-4">
              {scheduledOrdersState.length ? scheduledOrdersState.map((order) => (
                <Card key={order.id} className="p-4 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-[#131b2e]">
                        {order.item}
                      </h3>
                      <p className="text-sm text-[#777587] mt-1">
                        {order.store}
                      </p>
                    </div>
                    <Badge
                      text={order.status}
                      variant={
                        order.status === "Confirmed" ? "accent2" : "accent1"
                      }
                    />
                  </div>
                  <OrderStatusBar status={order.status} />
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center text-sm text-[#464555]">
                      <CalendarIcon size={14} className="mr-2" />
                      <span>{order.date}</span>
                      <span className="mx-2">•</span>
                      <Clock size={14} className="mr-2" />
                      <span>{order.time}</span>
                    </div>
                    <div className="flex items-center text-sm text-[#464555]">
                      <MapPin size={14} className="mr-2" />
                      <span>{formatRenderableValue(order.address)}</span>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#f5f3ff] rounded-xl p-3">
                    <div>
                      <h4 className="text-xs font-medium text-[#131b2e] mb-1 flex items-center">
                        <Package size={12} className="mr-1" />
                        Order Items
                      </h4>
                      <ul className="text-xs space-y-1">
                        {order.items.map((item, idx) => (
                          <li key={idx} className="flex justify-between">
                            <span>{item.name} x{item.quantity}</span>
                            <span>{item.price}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-xs font-medium text-[#131b2e] mb-1 flex items-center">
                        <FileText size={12} className="mr-1" />
                        Order Details
                      </h4>
                      <div className="text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Total:")}</span>
                          <span className="font-medium">{order.totalAmount}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#464555]">{tx("Payment:")}</span>
                          <span>{order.paymentMethod}</span>
                        </div>
                        {order.instructions && (
                          <div className="text-[#464555] italic">{order.instructions}</div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Button
                      variant="secondary"
                      className="flex-1 py-2 text-sm"
                      icon={<Eye size={14} />}
                      onClick={() => viewStoreDetails(order.storeId)}
                    >
                      {t("view_store")}
                    </Button>
                    {order.status === "Pending" ? (
                      <Button
                        variant="accent1"
                        className="flex-1 py-2 text-sm"
                        icon={<Check size={14} />}
                        onClick={() => handleOpenOrderDetails(order)}
                      >
                        {t("track_order")}
                      </Button>
                    ) : (
                      <Button
                        variant="outlined"
                        className="flex-1 py-2 text-sm"
                        icon={<X size={14} />}
                        onClick={() => handleOpenOrderDetails(order)}
                      >
                        Order Details
                      </Button>
                    )}
                  </div>
                </Card>
              )) : (
                <Card className="rounded-[28px] border border-dashed border-[#1d1714]/15 bg-white/80 p-8 text-center">
                  <CalendarIcon size={34} className="mx-auto mb-3 text-[#ba6a4c]" />
                  <h3 className="text-lg font-semibold text-[#131b2e]">{tx("No scheduled deliveries yet")}</h3>
                  <p className="mt-2 text-sm text-[#464555]">
                    Once you place a wallet order, you can track its scheduled progress here.
                  </p>
                  <Button
                    variant="secondary"
                    className="mt-4"
                    onClick={() => setActiveTab("stores")}
                  >
      {t("browse_stores")}
                  </Button>
                </Card>
              )}
            </div>
            <div className="mt-6">
              <Button
                variant="primary"
                className="w-full py-3"
                icon={<Calendar size={18} />}
                onClick={() => setActiveTab("stores")}
              >
                Browse More Stores
              </Button>
            </div>
          </div>
        );
      case "profile":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#131b2e] mb-6">
              Your Profile
            </h2>
            <Card className="mb-6 overflow-hidden rounded-[28px] border border-[#4f46e5]/10 bg-[linear-gradient(135deg,#ffffff_0%,#faf8ff_58%,#e2e7ff_100%)] p-6 shadow-[0_20px_55px_rgba(31,24,20,0.07)]">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="relative">
                    <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[linear-gradient(135deg,#1f2b27,#3f534b)] text-2xl font-semibold text-white shadow-[0_12px_26px_rgba(31,43,39,0.2)]">
                      {userProfileInitial}
                    </div>
                    <div className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-4 border-white bg-[#ba6a4c] text-white shadow-sm">
                      <PlusCircle size={14} />
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-2xl font-semibold text-[#221814]">
                          {currentUserProfile.name}
                        </h3>
                        <p className="text-[#69574e]">{currentUserProfile.email}</p>
                      </div>
                      <Badge
                        text="Active profile"
                        variant="accent1"
                        icon={<CheckCircle size={12} />}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center text-sm text-[#69574e]">
                      <span>Member since {currentUserProfile.joinedDate}</span>
                      <span className="mx-2">•</span>
                      <span>{currentUserProfile.statistics.totalOrders} orders</span>
                    </div>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-[#564840]">
                      Keep your saved places, order habits, and local preferences in one place so reorders stay fast.
                    </p>
                  </div>
                </div>
                <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 lg:min-w-[320px]">
                  {[
                    { label: "Orders", value: currentUserProfile.statistics.totalOrders },
                    { label: "Spent", value: currentUserProfile.statistics.totalSpent },
                    { label: "Top store", value: "Nearby" },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-white/70 bg-white/78 px-3 py-3 text-center shadow-sm"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c796d]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#221814]">
                        {formatRenderableValue(item.value)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <Card className="rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
                <h3 className="mb-4 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
                  <FileText size={16} className="mr-2 text-[#ba6a4c]" />
                  Account Information
                </h3>
                <div className="space-y-3">
                  {[
                    ["Phone", currentUserProfile.phone],
                    ["Address", currentUserProfile.address],
                    ["Payment Method", currentUserProfile.preferredPayment],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex flex-col gap-1 rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="text-[#464555]">{label}</span>
                      <span className="max-w-full text-left font-medium text-[#221814] sm:max-w-[55%] sm:text-right">
                        {formatRenderableValue(value)}
                      </span>
                    </div>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  className="w-full py-2 mt-4 text-sm"
                  icon={<Settings size={14} />}
                  onClick={openProfileEditor}
                >
                  Edit Details
                </Button>
              </Card>

              <Card className="rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
                <h3 className="mb-4 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
                  <Heart size={16} className="mr-2 text-[#ba6a4c]" />
                  Local Preferences
                </h3>
                <div className="space-y-3">
                  {[
                    ["Preferred store type", currentUserProfile.preferences.preferredStoreType || "Any nearby store"],
                    ["Search radius", `${currentUserProfile.preferences.searchRadius || 5} km`],
                    ["Language", currentUserProfile.preferences.language || "English"],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex flex-col gap-1 rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="text-[#464555]">{label}</span>
                      <span className="max-w-full text-left font-medium text-[#221814] sm:max-w-[55%] sm:text-right">
                        {formatRenderableValue(value)}
                      </span>
                    </div>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  className="w-full py-2 mt-4 text-sm"
                  icon={<Settings size={14} />}
                  onClick={openProfileEditor}
                >
                  Update Preferences
                </Button>
              </Card>
            </div>

            <Card className="mb-6 rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
              <h3 className="mb-4 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
                <MapPin size={16} className="mr-2 text-[#ba6a4c]" />
                Saved Locations
              </h3>
              <div className="space-y-3">
                {currentUserProfile.savedLocations.length === 0 && (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#d7c4b8] bg-[#faf9ff] py-5 text-center">
                    <MapPin size={22} className="text-[#4f46e5]/30" />
                    <p className="text-sm font-medium text-[#464555]">{tx("No saved locations")}</p>
                    <p className="text-xs text-[#777587]">{tx("Tap below to add your first location")}</p>
                  </div>
                )}
                {currentUserProfile.savedLocations.map((location, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between rounded-2xl border border-[#4f46e5]/10 bg-[#f2f3ff] p-3 transition-colors hover:bg-white"
                  >
                    <div className="flex items-center">
                      <div className="mr-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-white">
                        <MapPin size={14} className="text-[#ba6a4c]" />
                      </div>
                      <div>
                        <p className="font-medium text-[#221814]">
                          {location.name}
                        </p>
                        <p className="text-xs text-[#806d63]">
                          {formatRenderableValue(location.address)}
                        </p>
                      </div>
                    </div>
                    <div className="flex space-x-1">
                      <button
                        className="p-2 rounded-lg hover:bg-white text-[#777587]"
                        onClick={() => handleEditSavedLocation(index)}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="p-2 rounded-lg hover:bg-white text-[#777587]"
                        onClick={() => handleDeleteSavedLocation(index)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                variant="outlined"
                className="w-full py-2 mt-4 text-sm"
                icon={<PlusCircle size={14} />}
                onClick={handleAddSavedLocation}
              >
                Add New Location
              </Button>
            </Card>

            <Card className="mb-6 rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
                    <Bell size={16} className="mr-2 text-[#ba6a4c]" />
                    WhatsApp updates
                  </h3>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-[#564840]">
                    {whatsappNotificationsEnabled
                      ? "Order, delivery, and support WhatsApp notifications are enabled."
                      : "Order, delivery, and support WhatsApp notifications are paused. OTP messages still work for account security."}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={whatsappNotificationsEnabled}
                  onClick={handleToggleWhatsAppNotifications}
                  disabled={isWhatsAppPreferenceSaving}
                  className={`flex h-12 min-w-[92px] items-center rounded-full border px-1.5 transition disabled:cursor-not-allowed disabled:opacity-70 ${
                    whatsappNotificationsEnabled
                      ? "justify-end border-[#4f46e5]/20 bg-[#4f46e5]"
                      : "justify-start border-[#4f46e5]/10 bg-[#ebe8ff]"
                  }`}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#4f46e5] shadow-sm">
                    {isWhatsAppPreferenceSaving ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : whatsappNotificationsEnabled ? (
                      <Check size={16} />
                    ) : (
                      <X size={16} />
                    )}
                  </span>
                  <span className="sr-only">
                    {whatsappNotificationsEnabled ? "Turn off WhatsApp updates" : "Turn on WhatsApp updates"}
                  </span>
                </button>
              </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <Button
                variant="secondary"
                className="py-3"
                icon={<Bell size={18} />}
                onClick={() => setShowNotifications(true)}
              >
                Notification Settings
              </Button>
              <Button
                variant="primary"
                className="py-3"
                icon={<Settings size={18} />}
                onClick={openProfileEditor}
              >
                Account Settings
              </Button>
            </div>

            <Card className="mb-6 rounded-[24px] border border-[#4f46e5]/10 bg-[linear-gradient(135deg,#faf4ed_0%,#f4e7da_100%)] p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
              <h3 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#464555]">
                <HelpCircle size={16} className="mr-2 text-[#ba6a4c]" />
                Need Help?
              </h3>
              <p className="mb-3 text-sm text-[#564840]">
                Our support team is available 24/7 to assist you with any questions or issues.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outlined"
                  size="sm"
                  className="py-2"
                  icon={<MessageSquare size={14} />}
                  onClick={() => {
                    setShowNotifications(true);
                  }}
                >
                  View Updates
                </Button>
                <Button
                  variant="outlined"
                  size="sm"
                  className="py-2"
                  icon={<Mail size={14} />}
                  onClick={handleEmailSupport}
                >
                  Email Support
                </Button>
              </div>
            </Card>

            <Button
              variant="danger"
              className="py-3 mb-6 w-full"
              icon={<LogOut size={18} />}
              onClick={handleLogout}
            >
              Log Out
            </Button>
          </div>
        );
      case "wallet":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#131b2e] mb-2">{t("YOUR_WALLET", currentLanguageCode)}</h2>
            <p className="text-sm text-[#464555] mb-6">{t("WALLET_BODY", currentLanguageCode)}</p>

            {/* Balance Card */}
            <div className="mb-6 rounded-[28px] bg-[linear-gradient(135deg,#4f46e5_0%,#4936c4_100%)] p-6 shadow-[0_20px_55px_rgba(108,92,231,0.32)] text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70 mb-1">{t("AVAILABLE_BALANCE", currentLanguageCode)}</p>
              <p className="text-5xl font-bold tracking-tight mb-1">
                ₹{walletBalance.toLocaleString("en-IN")}
              </p>
              <p className="text-sm text-white/70">{t("BLIPOUT_WALLET", currentLanguageCode)}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {[100, 250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleRazorpayTopup(amt)}
                    disabled={Boolean(walletTopupLoadingAmount)}
                    className="rounded-full bg-white/18 border border-white/30 px-4 py-1.5 text-sm font-semibold text-white hover:bg-white/28 transition-colors disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {walletTopupLoadingAmount === amt ? "Opening..." : `+₹${amt}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom top-up */}
            <div className="mb-6 rounded-[24px] border border-[#4f46e5]/10 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-[#131b2e]">{t("ADD_CUSTOM_AMOUNT", currentLanguageCode)}</h3>
              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder={t("ENTER_AMOUNT", currentLanguageCode)}
                  value={walletCustomAmount}
                  onChange={(e) => setWalletCustomAmount(e.target.value)}
                  className="flex-1 rounded-2xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                  min="1"
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = Number(walletCustomAmount);
                    if (v > 0) handleRazorpayTopup(v);
                  }}
                  disabled={Boolean(walletTopupLoadingAmount)}
                  className="rounded-2xl bg-[#4f46e5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3525cd] transition-colors disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {walletTopupLoadingAmount ? "Opening..." : t("ADD", currentLanguageCode)}
                </button>
              </div>
	            </div>

	            {/* Transaction History */}
	            <div className="rounded-[28px] border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-5 shadow-[0_18px_45px_rgba(30,22,51,0.08)]">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">{t("TRANSACTION_HISTORY", currentLanguageCode)}</p>
                  <h3 className="mt-1 text-lg font-semibold text-[#131b2e]">{t("ALL_ACTIVITY", currentLanguageCode)}</h3>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-[#e2e7ff] px-3 py-1 text-xs font-medium text-[#4f46e5]">
                  <Wallet size={12} />
                  {walletTransactions.length} {t("TRANSACTIONS", currentLanguageCode)}
                </div>
              </div>
              <div className="flex flex-col gap-3">
                {(walletTransactions.length ? walletTransactions : [
                  {
                    id: "wallet-empty-tab",
                    transaction_type: "empty",
                    direction: "info",
                    amount: 0,
                    note: "Your wallet history will appear here after top-ups and orders.",
                    created_at: new Date().toISOString(),
                  },
                ]).map((transaction) => {
                  const label = (() => {
                    const note = transaction.note || "";
                    const type = transaction.transaction_type || "";
                    if (type === "topup") return "Wallet top-up";
                    if (type === "refund") return "Refund received";
                    if (note.match(/BO-/i) || note.match(/order/i)) {
                      const matchedOrder = [...(scheduledOrdersState || []), ...(pastOrdersState || [])]
                        .filter(Boolean)
                        .find((o) => note.includes(o.id));
                      return matchedOrder
                        ? `Payment · ${matchedOrder.store || matchedOrder.storeName || "Store"}`
                        : "Order payment";
                    }
                    return note || "Wallet update";
                  })();
                  const isCredit =
                    transaction.direction === "credit" ||
                    transaction.transaction_type === "topup" ||
                    transaction.transaction_type === "refund";
                  const iconBg = isCredit ? "bg-[#edf9f1] text-[#2ECC71]" : "bg-[#fff2f1] text-[#E74C3C]";
                  const sign = isCredit ? "+" : transaction.amount > 0 ? "-" : "";

                  return (
                    <div
                      key={transaction.id}
                      className="flex items-center justify-between rounded-[22px] border border-[#4f46e5]/10 bg-white/90 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl ${iconBg}`}>
                          {isCredit ? <ArrowRight size={16} className="rotate-[-45deg]" /> : <ShoppingBag size={16} />}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#131b2e]">{label}</p>
                          <p className="text-xs text-[#777587]">
                            {formatWalletTransactionTime(transaction.created_at)}
                          </p>
                        </div>
                      </div>
                      <p className={`ml-3 flex-shrink-0 text-sm font-semibold ${isCredit ? "text-emerald-700" : "text-rose-700"}`}>
                        {transaction.amount
                          ? `${sign}₹${Number(transaction.amount).toLocaleString("en-IN")}`
                          : "Live soon"}
                      </p>
                    </div>
                  );
                })}
              </div>
              {walletTransactions.length === 0 && (
                <div className="mt-4 text-center">
                  <Button
                    variant="primary"
                    className="mt-2"
                    icon={<Wallet size={16} />}
                    onClick={() => handleRazorpayTopup(500)}
                  >
                    Top up ₹500 to get started
                  </Button>
                </div>
              )}
              {walletTransactions.length >= WALLET_TRANSACTION_PAGE_SIZE &&
                (walletTransactionsTotal === null || walletTransactions.length < walletTransactionsTotal) ? (
                <div className="mt-4 text-center">
                  <Button
                    variant="secondary"
                    className="mt-2"
                    icon={walletTransactionsLoading ? <Loader2 size={16} className="animate-spin" /> : <ChevronDown size={16} />}
                    onClick={handleLoadMoreWalletTransactions}
                    disabled={walletTransactionsLoading}
                  >
                    {walletTransactionsLoading ? "Loading..." : "Load more"}
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        );
      case "saved":
        return (
          <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
            <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#f0eefd]">
              <Bookmark size={36} className="text-[#4f46e5]/40" />
            </div>
            <h2 className="mb-2 text-lg font-bold text-[#131b2e]">{tx("Nothing saved yet")}</h2>
            <p className="mb-6 max-w-[260px] text-sm leading-relaxed text-[#777587]">
              Tap the bookmark on any product or store to save it here for quick access later.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("stores")}
              className="flex items-center gap-2 rounded-full bg-[#4f46e5] px-6 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[#3525cd]"
            >
              <Search size={16} />
{t("browse_stores")}
            </button>
          </div>
        );
      default:
        return <MainContent />;
    }
  }, [
    activeTab,
    MainContent,
    nearbyStores,
    pastOrders,
    scheduledOrders,
    userProfileData,
    pastOrdersState,
    scheduledOrdersState,
    backendCategories,
    categoryFilter,
    sortOption,
    showFilters,
    isStoresSearchLoading,
    productCategoriesEnabled,
    searchTerm,
    handleSearch,
    orderViewFilter,
    currentLanguageCode,
    currentUserProfile,
    walletBalance,
    walletTransactions,
    walletTransactionsTotal,
	    walletTransactionsLoading,
	    showWalletSheet,
	    viewStoreDetails,
	    handleLogout,
    handleCancelCustomerOrder,
	    handleOpenOrderDetails,
    handleShareOrder,
	    handleRazorpayTopup,
	    handleLoadMoreWalletTransactions,
	    walletCustomAmount,
	  walletTopupLoadingAmount,
    setCategoryFilter,
    setSortOption,
    setShowFilters,
    setOrderViewFilter,
    setChatOpen,
    setCurrentMessage,
    handleSendMessage,
    setShowNotifications,
    setShowWalletSheet,
    handleToggleWhatsAppNotifications,
    handleAddSavedLocation,
    handleEditSavedLocation,
    handleDeleteSavedLocation,
    handleEmailSupport,
    isWhatsAppPreferenceSaving,
    openProfileEditor,
    whatsappNotificationsEnabled,
    Card,
    Button,
    Badge
  ]);

  // Use an effect to update the document title based on the active tab
  useEffect(() => {
    const tabNames = {
      home: "Home",
      stores: "Stores",
      orders: "Orders",
      schedule: "Scheduled Deliveries",
      profile: "Profile",
      wallet: "Wallet",
    };

    document.title = `${APP_NAME} - ${tabNames[activeTab] || "Home"} | ${username}`;
  }, [activeTab, username]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      // Skip if user is typing in an input/textarea
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.isContentEditable) return;

      switch (e.key) {
        case "/":
        case "c":
          e.preventDefault();
          setChatOpen((prev) => !prev);
          break;
        case "h":
          setActiveTab("home");
          setShowProductModal(false);
          setSelectedProduct(null);
          setShowStoreDetails(false);
          setStoreDetailsId(null);
          break;
        case "s":
          setActiveTab("stores");
          break;
        case "o":
          setActiveTab("orders");
          break;
        case "w":
          setActiveTab("wallet");
          break;
        case "p":
          setActiveTab("profile");
          break;
        case "Escape":
          setChatOpen(false);
          setShowProductModal(false);
          setSelectedProduct(null);
          setShowStoreDetails(false);
          setStoreDetailsId(null);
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
  }, [activeTab, isSearching]);

  return (
    <div className="user-dashboard min-h-screen overflow-x-hidden bg-[linear-gradient(180deg,#f2f3ff_0%,#eef1ff_100%)] font-['Instrument_Sans',sans-serif] text-[#171b1a]">
      <AppShellTopBar
        rightContent={(
          <>
            <button
              type="button"
              onClick={() => setShowNotifications(true)}
              className="relative flex size-11 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white text-[#131b2e]"
              aria-label="Notifications"
            >
              <Bell size={18} />
              {notificationItems.filter((n) => !n.read).length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10px] font-bold text-white">
                  {notificationItems.filter((n) => !n.read).length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowUserProfile(true)}
              className="flex size-11 items-center justify-center rounded-full bg-[#e2e7ff] text-[#4f46e5]"
              aria-label="Account"
            >
              <User size={20} />
            </button>
          </>
        )}
      />
      {/* Header with enhanced accessibility and mobile responsiveness */}
      <header className="sticky top-0 z-30 hidden border-b border-[#131b2e]/8 bg-[rgba(245,246,250,0.94)] px-4 py-3 backdrop-blur-xl sm:block sm:px-6">
        <div className="container mx-auto flex max-w-[1680px] flex-wrap items-center gap-3">
          <div className="order-1 flex min-w-0 flex-shrink-0 items-center">
            <button
              className="mr-3 rounded-2xl p-2 transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2 md:hidden"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle mobile menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-menu"
            >
              <Menu size={24} className="text-[#131b2e]" />
            </button>
            <button
              className="flex items-center rounded-2xl px-1 py-1 transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
              onClick={() => {
                setActiveTab("home");
                setShowProductModal(false);
                setSelectedProduct(null);
                setShowStoreDetails(false);
                setStoreDetailsId(null);
                setIsMobileMenuOpen(false);
              }}
              aria-label="Go to BlipOut home"
            >
              <BlipOutWordmark className="scale-[0.92] origin-left" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("stores")}
              className="ml-2 hidden items-center gap-1 rounded-full border border-white/70 bg-white/80 px-3 py-1.5 text-xs font-medium text-[#464555] shadow-sm sm:inline-flex"
            >
              <MapPin size={13} className="text-[#4f46e5]" />
              {locationLabel}
            </button>
          </div>

          <div className="order-3 hidden w-full min-w-0 justify-center md:flex">
            <div className="flex max-w-full min-w-0 items-center gap-1 overflow-x-auto rounded-[26px] border border-white/60 bg-white/68 px-2 py-1.5 shadow-[0_12px_28px_rgba(30,22,51,0.05)] backdrop-blur-sm">
            {["home", "stores", "saved", "orders", "wallet", "profile"].map((tab) => (
              <div key={tab} className="relative">
                <button
                  className={`whitespace-nowrap px-3 py-2 rounded-2xl text-sm leading-none transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2 lg:px-4 ${
                    activeTab === tab
                      ? "text-[#131b2e] font-medium"
                      : "text-[#464555] hover:text-[#131b2e]"
                  }`}
                  onClick={() => {
                    setActiveTab(tab);
                  }}
                  aria-current={activeTab === tab ? "page" : undefined}
                >
                  {tab === "home" ? t("home") : tab === "stores" ? t("stores") : tab === "saved" ? t("saved") : tab === "orders" ? t("orders") : tab === "wallet" ? t("wallet") : t("account")}
                  {activeTab === tab && (
                    <motion.div
                      layoutId="tab-indicator"
                      className="absolute bottom-0 left-0 right-0 mx-1 h-1 rounded-full bg-[#4f46e5]"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3 }}
                    />
                  )}
                </button>
                {activeTab === tab && (
                  <motion.div
                    layoutId="tab-background"
                    className="absolute inset-0 -z-10 rounded-2xl bg-[#ece8ff]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2 }}
                  />
                )}
              </div>
            ))}
            </div>
          </div>

          <div className="order-2 ml-auto flex min-w-0 items-center gap-2 md:flex-shrink-0">
            <div className="hidden md:flex md:items-center md:gap-2">
              <div className="relative md:w-[min(42vw,520px)] lg:w-[min(46vw,620px)]">
                <input
                  type="search"
                  inputMode="search"
                  placeholder="Search products or stores"
                  value={searchTerm}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="h-12 w-full rounded-[24px] border border-[#131b2e]/8 bg-white/98 py-3 pl-11 pr-20 text-[15px] shadow-[0_12px_28px_rgba(30,22,51,0.06)] transition-colors placeholder:text-[#9a9fbc] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/18"
                  aria-label="Search"
                />
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#777587]"
                />
                {speechRecognitionSupported ? (
                  <button
                    type="button"
                    className={`absolute ${searchTerm ? "right-12" : "right-3"} top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full transition-colors ${
                      voiceSearchState === "listening"
                        ? "bg-red-50 text-red-500 ring-4 ring-red-100"
                        : "text-[#777587] hover:bg-[#f3f0ff] hover:text-[#131b2e]"
                    }`}
                    onClick={handleVoiceSearch}
                    title={voiceSearchState === "listening" ? t("LISTENING", currentLanguageCode) : t("VOICE_SEARCH", currentLanguageCode)}
                    aria-label={t("VOICE_SEARCH", currentLanguageCode)}
                  >
                    {voiceSearchState === "processing" ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Mic size={16} className={voiceSearchState === "listening" ? "animate-pulse" : ""} />
                    )}
                  </button>
                ) : null}
                {searchTerm ? (
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#777587] transition-colors hover:bg-[#f3f0ff] hover:text-[#131b2e]"
                    onClick={() => {
                      setSearchTerm("");
                      setIsSearching(false);
                    }}
                    aria-label="Clear search"
                  >
                    <X size={16} />
                  </button>
                ) : null}
              </div>
              <LanguageSwitcher />
              <div className="flex items-center gap-1 rounded-full border border-white/60 bg-white/74 p-1 shadow-[0_10px_24px_rgba(30,22,51,0.04)] backdrop-blur-sm">
                <button
                  className="relative rounded-full p-2.5 transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
                  onClick={openCartSheet}
                  aria-label="Open cart"
                >
                  <ShoppingCart size={20} className="text-[#131b2e]" />
                  {cartItemCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#4f46e5] px-1 text-[10px] text-white">
                      {cartItemCount}
                    </span>
                  )}
                </button>
                <button
                  className="relative rounded-full p-2.5 transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
                  onClick={() => setShowNotifications((prev) => !prev)}
                  aria-label="Notifications"
                  aria-expanded={showNotifications}
                  aria-haspopup="true"
                  aria-controls="notifications-menu"
                >
                  <Bell size={20} className="text-[#131b2e]" />
                  {notificationItems.filter((n) => !n.read).length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#ece8ff] text-xs text-[#3525cd]">
                      {notificationItems.filter((n) => !n.read).length}
                    </span>
                  )}
                </button>
                <button
                  className="rounded-full p-2.5 transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
                  onClick={() => setShowUserProfile((prev) => !prev)}
                  aria-label="User profile"
                  aria-expanded={showUserProfile}
                  aria-haspopup="true"
                  aria-controls="user-menu"
                >
                  <User size={20} className="text-[#131b2e]" />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1 md:hidden">
              <button
                className="relative rounded-full border border-white/70 bg-white/75 p-2 shadow-sm transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
                onClick={openCartSheet}
                aria-label="Open cart"
              >
                <ShoppingCart size={20} className="text-[#131b2e]" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#4f46e5] px-1 text-[10px] text-white">
                    {cartItemCount}
                  </span>
                )}
              </button>
              <button
                className="relative rounded-full border border-white/70 bg-white/75 p-2 shadow-sm transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
                onClick={() => setShowNotifications((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={showNotifications}
                aria-haspopup="true"
                aria-controls="notifications-menu"
              >
                <Bell size={20} className="text-[#131b2e]" />
                {notificationItems.filter((n) => !n.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#ece8ff] text-xs text-[#3525cd]">
                    {notificationItems.filter((n) => !n.read).length}
                  </span>
                )}
              </button>
              <button
                className="rounded-full border border-white/70 bg-white/75 p-2 shadow-sm transition-colors hover:bg-[#ece8ff] focus:outline-none focus:ring-2 focus:ring-[#4f46e5] focus:ring-offset-2"
                onClick={() => setShowUserProfile((prev) => !prev)}
                aria-label="User profile"
                aria-expanded={showUserProfile}
                aria-haspopup="true"
                aria-controls="user-menu"
              >
                <User size={20} className="text-[#131b2e]" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {showPushPrompt ? (
        <div className="border-b border-[#4f46e5]/10 bg-white/90 px-4 py-3 text-sm text-[#131b2e]">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p>{t("PUSH_UPDATES", currentLanguageCode)}</p>
          <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const granted = await requestPushPermission(apiRequest);
                  localStorage.setItem(STORAGE_KEYS.PUSH_PROMPT_SHOWN, "true");
                  setShowPushPrompt(false);
                  showToast(
                    granted ? "Notifications turned on." : "Notifications are still off.",
                    granted ? "success" : "info"
                  );
                }}
                className="rounded-full bg-[#4f46e5] px-3 py-1.5 text-xs font-semibold text-white"
              >
                {t("TURN_ON_NOTIFICATIONS", currentLanguageCode)}
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem(STORAGE_KEYS.PUSH_PROMPT_SHOWN, "true");
                  setShowPushPrompt(false);
                }}
                className="rounded-full border border-[#131b2e]/10 px-3 py-1.5 text-xs font-semibold text-[#464555]"
              >
                {t("DISMISS", currentLanguageCode)}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Enhanced Mobile Search Bar (shown on small screens) */}
      <div className="border-b border-[#131b2e]/8 bg-[rgba(245,246,250,0.92)] px-4 py-3 md:hidden">
        <div className="mb-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("stores")}
            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-white/80 bg-white px-3 py-2 text-xs font-medium text-[#464555] shadow-sm"
          >
            <MapPin size={13} className="text-[#4f46e5]" />
            {locationLabel}
          </button>
          <button
            type="button"
            onClick={refreshCustomerDashboard}
            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-transparent bg-[#ece8ff] px-3 py-2 text-xs font-semibold text-[#3525cd]"
          >
            <RefreshCw size={13} />
            {t("REFRESH", currentLanguageCode)}
          </button>
        </div>
        <div className="relative">
          <input
            type="search"
            inputMode="search"
            placeholder={t("SEARCH_PLACEHOLDER", currentLanguageCode)}
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="h-12 w-full rounded-[22px] border border-[#131b2e]/10 bg-white/96 py-2 pl-10 pr-20 text-[16px] shadow-[0_10px_22px_rgba(30,22,51,0.05)] transition-colors focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5]"
            aria-label="Search mobile"
          />
          <Search
            size={18}
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
          />
          {speechRecognitionSupported ? (
            <button
              className={`absolute ${searchTerm ? "right-10" : "right-3"} top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full ${
                voiceSearchState === "listening" ? "bg-red-50 text-red-500 ring-4 ring-red-100" : "text-gray-400 hover:bg-[#f3f0ff] hover:text-[#131b2e]"
              }`}
              onClick={handleVoiceSearch}
              title={voiceSearchState === "listening" ? t("LISTENING", currentLanguageCode) : t("VOICE_SEARCH", currentLanguageCode)}
              aria-label={t("VOICE_SEARCH", currentLanguageCode)}
            >
              {voiceSearchState === "processing" ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Mic size={16} className={voiceSearchState === "listening" ? "animate-pulse" : ""} />
              )}
            </button>
          ) : null}
          {searchTerm && (
            <button
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-[#131b2e]"
              onClick={() => {
                setSearchTerm("");
                setIsSearching(false);
              }}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Menu Drawer with improved animation and accessibility */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile menu"
          >
            <motion.div
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", damping: 25 }}
              className="fixed left-0 top-0 z-50 h-full w-3/4 max-w-xs overflow-y-auto bg-[linear-gradient(180deg,#ffffff_0%,#f2f3ff_100%)] p-5 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center mb-6">
                <button
                  className="flex items-center rounded-2xl px-1 py-1 transition-colors hover:bg-[#f5f3ff] focus:outline-none focus:ring-2 focus:ring-[#131b2e] focus:ring-offset-2"
                  onClick={() => {
                    setActiveTab("home");
                    setShowProductModal(false);
                    setSelectedProduct(null);
                    setShowStoreDetails(false);
                    setStoreDetailsId(null);
                    setIsMobileMenuOpen(false);
                  }}
                  aria-label="Go to BlipOut home"
                >
                  <BlipOutWordmark className="scale-[0.82] origin-left" />
                </button>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 rounded-full hover:bg-[#f2f1fa] focus:outline-none focus:ring-2 focus:ring-[#131b2e] focus:ring-offset-2"
                  aria-label="Close menu"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="mb-5 rounded-3xl border border-[#4f46e5]/10 bg-white/90 p-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#777587]">
                  Local area
                </p>
                <div className="mt-2 flex items-center gap-2 text-sm font-medium text-[#131b2e]">
                  <MapPin size={16} className="text-[#4f46e5]" />
                  <span>{locationLabel}</span>
                </div>
              </div>

              <div className="space-y-1">
                {[
                  { id: "home", label: t("home"), icon: <Home size={20} /> },
                  { id: "stores", label: t("search"), icon: <Store size={20} /> },
                  { id: "orders", label: t("orders"), icon: <Package size={20} /> },
                  { id: "schedule", label: t("saved"), icon: <CalendarIcon size={20} /> },
                  { id: "profile", label: t("profile"), icon: <User size={20} /> }
                ].map((item) => (
                  <button
                    key={item.id}
                    className={`w-full text-left p-3 rounded-2xl flex items-center focus:outline-none focus:ring-2 focus:ring-[#131b2e] ${
                      activeTab === item.id
                        ? "bg-[#f5f3ff] text-[#131b2e]"
                        : "text-[#464555] hover:bg-[#f5f3ff]"
                    }`}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsMobileMenuOpen(false);
                    }}
                    aria-current={activeTab === item.id ? "page" : undefined}
                  >
                    <span className="mr-3">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="pt-4 mt-4 border-t border-gray-100">
                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-[#464555] hover:bg-[#f5f3ff] focus:outline-none focus:ring-2 focus:ring-[#131b2e]"
                  onClick={() => {
                    openAssistantChat("Help me with my order, cart, or nearby stores");
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <MessageSquare size={20} className="mr-3" />
                  Quick Help
                </button>

                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-[#464555] hover:bg-[#f5f3ff] focus:outline-none focus:ring-2 focus:ring-[#131b2e]"
                  onClick={() => {
                    setShowNotifications(true);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <Bell size={20} className="mr-3" />
                  Notifications
                  {notificationItems.filter((n) => !n.read).length > 0 && (
                    <span className="ml-2 bg-[#fdd6fd] text-[#131b2e] text-xs rounded-full w-5 h-5 flex items-center justify-center">
                      {notificationItems.filter((n) => !n.read).length}
                    </span>
                  )}
                </button>

                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-[#464555] hover:bg-[#f5f3ff] focus:outline-none focus:ring-2 focus:ring-[#131b2e]"
                  onClick={() => {
                    setActiveTab("profile");
                    setIsMobileMenuOpen(false);
                    openProfileEditor();
                  }}
                >
                  <Settings size={20} className="mr-3" />
                  Settings
                </button>

                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-red-500 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 mt-4"
                  onClick={handleLogout}
                >
                  <LogOut size={20} className="mr-3" />
                  Log Out
                </button>
              </div>

              <div className="mt-6">
                <Button
                  variant="secondary"
                  icon={<Bell size={16} />}
                  fullWidth
                  className="py-3"
                  onClick={() => {
                    setShowNotifications(true);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  Open Notifications
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content with improved layout */}
      <main className="container mx-auto max-w-[1600px] px-3 py-4 pb-28 sm:px-6 md:py-6 md:pb-8 xl:px-8">
        {/* Welcome Section with personalized greeting — home tab only */}
        {activeTab === "home" && <div className="mb-6 flex flex-col gap-4">
          <div className="dashboard-hero-card overflow-hidden px-3 py-4 sm:px-6 sm:py-5">
            <div className="relative z-[1] grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(340px,0.95fr)] xl:items-stretch">
              <div className="flex min-h-0 flex-col justify-between sm:min-h-[260px]">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#464555]">
                    {t("customer_dashboard")}
                  </p>
                  <h1 className="mt-2 text-[clamp(2rem,12vw,2.75rem)] font-bold leading-[1.08] text-[#131b2e] sm:text-[2.5rem] lg:text-[2.9rem]">
                    {isLoadingProfile ? (
                      <span className="inline-block h-8 w-40 rounded-full bg-white/50 align-middle" />
                    ) : (
                      <>{t(new Date().getHours() < 12 ? "good_morning" : new Date().getHours() < 17 ? "good_afternoon" : "good_evening")}, {getFirstName(username)}. {t("what_do_you_need_nearby")}</>
                    )}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-[#464555] sm:text-base">
                    {t("hero_subtitle")}
                  </p>
                </div>

                <form
                  className="mt-5 flex flex-col gap-2 rounded-[22px] border border-[#4f46e5]/10 bg-white/88 p-2 shadow-[0_14px_34px_rgba(30,22,51,0.08)] sm:flex-row sm:rounded-[24px]"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (searchTerm.trim()) {
                      setActiveTab("home");
                      setShowProductView(false);
                    } else {
                      openStoresHub();
                    }
                  }}
                >
                  <label className="relative flex min-h-12 flex-1 items-center">
                    <Search size={18} className="absolute left-3 text-[#777587]" />
                    <span className="sr-only">{tx("Search nearby stores and products")}</span>
                    <input
                      type="search"
                      inputMode="search"
                      value={searchTerm}
                      onChange={(event) => handleSearch(event.target.value)}
                      placeholder={t("search_placeholder_hero")}
                      className="h-12 w-full rounded-[18px] border-0 bg-transparent pl-10 pr-3 text-base font-medium text-[#131b2e] outline-none placeholder:text-[#9a9db5]"
                    />
                  </label>
                  <button
                    type="submit"
                    className="min-h-12 rounded-[18px] bg-[#4f46e5] px-5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(108,92,231,0.24)] transition-colors hover:bg-[#3525cd]"
                  >
                    {searchTerm.trim() ? t("search") : t("browse_stores")}
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <span
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm ${
                      backendOnline
                        ? "bg-[#ece8ff] text-[#3525cd]"
                        : "bg-[#fff1ef] text-[#c04b3e]"
                    }`}
                  >
                    {backendStatusLabel}
                  </span>
                  <span className="text-xs font-medium text-[#777587]">
                    {lastSyncedLabel}
                  </span>
                  <button
                    type="button"
                    onClick={refreshCustomerDashboard}
                    className="min-h-10 rounded-full px-3 py-2 text-xs font-semibold text-[#464555] transition-colors hover:bg-white/70 hover:text-[#131b2e]"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              <div className="rounded-[28px] border border-white/60 bg-white/72 p-3 shadow-[0_18px_40px_rgba(30,22,51,0.08)] backdrop-blur-sm">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">
                      {t("nearby_map")}
                    </p>
                    <p className="mt-1 text-sm font-medium text-[#131b2e]">
                      {userLocation
                        ? t(visibleStores.length === 1 ? "one_store_around_location" : "stores_around_location", {count: visibleStores.length, location: locationLabel.toLowerCase()})
                        : t("enable_location_prompt")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={requestUserLocation}
                    className="min-h-10 rounded-full border border-[#4f46e5]/15 bg-white px-3 text-xs font-semibold text-[#3525cd] transition-colors hover:bg-[#e2e7ff]"
                  >
                    {tx("Share Location")}
                  </button>
                </div>

                {userLocation ? (
                  <div className="h-48 overflow-hidden rounded-[22px] border border-[#4f46e5]/10 bg-[#f2f3ff] sm:h-64">
                    <MapContainer
                      center={[userLocation.latitude, userLocation.longitude]}
                      zoom={13}
                      className="h-full w-full"
                      style={{ background: "#f2f3ff" }}
                      zoomControl={false}
                      zoomAnimation={false}
                      markerZoomAnimation={false}
                      fadeAnimation={false}
                      scrollWheelZoom={false}
                    >
                      <Marker position={[userLocation.latitude, userLocation.longitude]}>
                        <Popup>{t("your_location")}</Popup>
                      </Marker>
                      <Circle
                        center={[userLocation.latitude, userLocation.longitude]}
                        radius={3000}
                        pathOptions={{
                          fillColor: "#4f46e5",
                          fillOpacity: 0.08,
                          weight: 1,
                          color: "#4f46e5",
                        }}
                      />
                      <Circle
                        center={[userLocation.latitude, userLocation.longitude]}
                        radius={Math.max(Number(userLocation.accuracy || 35), 25)}
                        pathOptions={{
                          fillColor: "#0ea5e9",
                          fillOpacity: 0.16,
                          weight: 1,
                          color: "#0284c7",
                        }}
                      />
                      {visibleStores.slice(0, 8).map((store) => (
                        <Marker
                          key={`home-map-${store.id}`}
                          position={[store.location.latitude, store.location.longitude]}
                          icon={createStoreIcon(store.storeType)}
                          eventHandlers={{ click: () => viewStoreDetails(store.id) }}
                        >
                          <Popup>
                            <div className="font-medium text-sm">{store.name}</div>
                            <div className="text-xs">{store.distance} km away</div>
                          </Popup>
                        </Marker>
                      ))}
                      {mapCenter && <SetViewOnChange center={mapCenter} />}
                    </MapContainer>
                  </div>
                ) : (
                  <div className="grid h-56 place-items-center rounded-[22px] border border-dashed border-[#4f46e5]/20 bg-[#f2f3ff] px-5 text-center sm:h-64">
                    <div>
                      <MapPin size={28} className="mx-auto text-[#4f46e5]" />
                      <p className="mt-3 text-sm font-semibold text-[#131b2e]">
                        {tx("Enable location to see stores near you")}
                      </p>
                      <button
                        type="button"
                        onClick={requestUserLocation}
                        className="mt-3 min-h-11 rounded-full bg-[#4f46e5] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd]"
                      >
                        {tx("Share Location")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
	            </div>
	          </div>
	          <div className="mb-4 rounded-[28px] border border-[#4f46e5]/10 bg-white/92 p-4 shadow-[0_14px_30px_rgba(30,22,51,0.06)]">
	            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
	              <div>
	                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">
	                  {t("setup_checklist")}
	                </p>
	                <h2 className="mt-1 text-xl font-semibold text-[#131b2e]">
	                  {t("checklist_header")}
	                </h2>
	              </div>
	              <p className="text-sm font-semibold text-[#464555]">
	                {t("checklist_complete", {done: customerSetupChecklist.filter((item) => item.done).length, total: customerSetupChecklist.length})}
	              </p>
	            </div>
	            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
	              {customerSetupChecklist.map((item) => {
	                const Icon = item.icon;
	                return (
	                  <button
	                    key={item.label}
	                    type="button"
	                    onClick={item.action}
	                    className="min-h-[132px] rounded-[22px] border border-[#4f46e5]/10 bg-[#faf9ff] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#4f46e5]/25 hover:shadow-[0_14px_30px_rgba(30,22,51,0.08)] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/25"
	                  >
	                    <span
	                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${
	                        item.done ? "bg-[#e9f8ef] text-[#1f8f4f]" : "bg-[#fff7e8] text-[#b66b07]"
	                      }`}
	                    >
	                      {item.done ? <CheckCircle size={17} /> : <Icon size={17} />}
	                    </span>
	                    <span className="mt-3 block text-sm font-semibold text-[#131b2e]">
	                      {item.label}
	                    </span>
	                    <span className="mt-1 block text-xs leading-5 text-[#464555]">
	                      {item.detail}
	                    </span>
	                    <span className="mt-2 inline-flex text-xs font-bold text-[#4f46e5]">
	                      {item.cta}
	                    </span>
	                  </button>
	                );
	              })}
	            </div>
	          </div>
	          {(() => {
		            const activeOrder = [...(scheduledOrdersState || []), ...(pastOrdersState || [])]
	              .find((o) => !["Delivered", "Completed", "Cancelled", "delivered", "completed", "cancelled"].includes(getOrderStatus(o)));
	            if (!activeOrder) return null;
            const tone = getOrderAlertTone(activeOrder.status);
	            return (
	              <div
	                className={`mb-4 flex cursor-pointer items-center justify-between rounded-2xl border px-4 py-3 shadow-sm transition-all hover:shadow-md ${tone.card}`}
                onClick={() => {
                  setSelectedCustomerOrder(activeOrder);
                  setShowCustomerOrderDetails(true);
                }}
              >
	                <div className="flex items-center gap-3">
	                  <span className="relative flex h-3 w-3">
	                    <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${tone.ping} opacity-75`} />
	                    <span className={`relative inline-flex h-3 w-3 rounded-full ${tone.dot}`} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#131b2e]">
                      Order from {activeOrder.store || activeOrder.storeName} is {activeOrder.status}
                    </p>
                    <p className="text-xs text-[#464555]">{tx("Tap to track your order")}</p>
                  </div>
                </div>
                <ChevronRight size={16} className="text-[#464555]" />
              </div>
            );
          })()}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Stores", visibleStores.length, openStoresHub],
              ["Orders", activeScheduledCount, openOrdersHub],
              ["Cart", cartItemCount, openCartSheet],
              walletEnabled
                ? ["Wallet", walletLoading ? "..." : `₹${walletBalance.toLocaleString("en-IN")}`, openWalletHub]
                : ["Saved", savedLocationCount, openSavedHub],
            ].map(([label, value, action]) => (
              <button
                key={label}
                type="button"
                onClick={action}
                className="rounded-[22px] border border-[#4f46e5]/10 bg-white/92 px-4 py-4 text-left shadow-[0_12px_28px_rgba(30,22,51,0.05)] transition-all hover:-translate-y-0.5 hover:border-[#4f46e5]/20"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#777587]">
                  {label}
                </p>
                <p className="mt-1 text-xl font-semibold text-[#131b2e] sm:text-2xl">
                  {value}
                </p>
              </button>
            ))}
          </div>
        </div>}

        {activeTab === "home" ? (
          <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.55fr)]">
            <div className="rounded-[28px] border border-[#4f46e5]/10 bg-white/92 p-4 shadow-[0_14px_30px_rgba(30,22,51,0.06)]">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">
                    {t("stores_near_you")}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-[#131b2e]">
                    {t("browse_local_stores")}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={openStoresHub}
                  className="min-h-11 rounded-full bg-[#131b2e] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#283044]"
                >
                  {t("view_all_stores")}
                </button>
              </div>
              {visibleStores.length ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {visibleStores.slice(0, 3).map((store) => (
                    <StoreCard
                      key={`home-store-${store.id}`}
                      store={store}
                      onViewDetails={viewStoreDetails}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-[22px] border border-dashed border-[#4f46e5]/20 bg-[#f2f3ff] px-5 py-8 text-center">
                  <p className="text-sm font-semibold text-[#131b2e]">
                    {t("enable_location_prompt")}
                  </p>
                  <button
                    type="button"
                    onClick={requestUserLocation}
                    className="mt-3 min-h-11 rounded-full bg-[#4f46e5] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd]"
                  >
                    {t("share_location")}
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-[28px] border border-[#4f46e5]/10 bg-white/92 p-4 shadow-[0_14px_30px_rgba(30,22,51,0.06)]">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">
                {t("essentials")}
              </p>
              <div className="mt-3 grid gap-2">
                {[
                  { label: `${t("cart")}${cartItemCount ? ` (${cartItemCount})` : ""}`, icon: <ShoppingCart size={17} />, onClick: openCartSheet },
                  { label: activeScheduledCount ? t("track_orders_label" + (activeScheduledCount === 1 ? "" : "_plural"), {count: activeScheduledCount}) : t("customer_order_history"), icon: <Truck size={17} />, onClick: openOrdersHub },
                  ...(walletEnabled
                    ? [{ label: `${t("wallet")} ₹${walletBalance.toLocaleString("en-IN")}`, icon: <Wallet size={17} />, onClick: openWalletHub }]
                    : []),
                  { label: savedLocationCount ? t("saved_places_count" + (savedLocationCount === 1 ? "" : "_plural"), {count: savedLocationCount}) : t("saved_places"), icon: <Bookmark size={17} />, onClick: openSavedHub },
                  { label: unreadNotificationsCount ? t("notification_updates" + (unreadNotificationsCount === 1 ? "" : "_plural"), {count: unreadNotificationsCount}) : t("notifications"), icon: <Bell size={17} />, onClick: () => setShowNotifications(true) },
                  { label: t("ask_blipout"), icon: <Sparkles size={17} />, onClick: () => openAssistantChat("Help me find what I need nearby") },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="flex min-h-12 items-center justify-between rounded-[18px] border border-[#4f46e5]/10 bg-[#fcfbff] px-3.5 text-left text-sm font-semibold text-[#131b2e] transition-colors hover:bg-[#e2e7ff]"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#4f46e5] shadow-sm">
                        {item.icon}
                      </span>
                      {item.label}
                    </span>
                    <ChevronRight size={15} className="text-[#777587]" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* ChatWidget renders its own floating button + full panel — no duplicate button needed */}

        {activeTab === "home" ? (
          <>
            {walletEnabled ? (
              <div className="mb-8 rounded-[30px] border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] p-4 shadow-[0_18px_45px_rgba(30,22,51,0.08)] sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
                    {t("wallet_activity")}
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-[#131b2e]">
                    {t("recent_transactions")}
                  </h2>
                </div>
                <button
                  className="soft-chip px-4 py-2 text-sm font-medium transition-colors hover:bg-[#4f46e5] hover:text-white"
                  onClick={() => setShowWalletSheet(true)}
                >
                  {t("add_money")}
                </button>
              </div>
              <div className="flex flex-col gap-3">
                {(walletTransactions.length ? walletTransactions : [
                  {
                    id: "wallet-empty",
                    transaction_type: "empty",
                    direction: "info",
                    amount: 0,
                    note: "Your wallet history will appear here after top-ups and orders.",
                    created_at: new Date().toISOString(),
                  },
                ])
                  .slice(0, 6)
                  .map((transaction) => {
                    const label = (() => {
                      const note = transaction.note || "";
                      const type = transaction.transaction_type || "";
                      if (type === "topup") return t("wallet_topup");
                      if (type === "refund") return t("refund_received");
                      if (note.match(/BO-/i) || note.match(/order/i)) {
                        const matchedOrder = [...(scheduledOrdersState || []), ...(pastOrdersState || [])]
                          .filter(Boolean)
                          .find((o) => note.includes(o.id));
                        return matchedOrder
                          ? `Payment · ${matchedOrder.store || matchedOrder.storeName || "Store"}`
                          : t("order_payment");
                      }
                      return note || t("wallet_update");
                    })();
                    const isCredit =
                      transaction.direction === "credit" ||
                      transaction.transaction_type === "topup" ||
                      transaction.transaction_type === "refund";
                    const iconBg = isCredit ? "bg-[#edf9f1] text-[#2ECC71]" : "bg-[#fff2f1] text-[#E74C3C]";
                    const sign = isCredit ? "+" : transaction.amount > 0 ? "-" : "";

                    return (
                      <div
                        key={transaction.id}
                        className="flex items-center justify-between rounded-[22px] border border-[#4f46e5]/10 bg-white/90 px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className={`flex h-10 w-10 items-center justify-center rounded-2xl ${iconBg}`}>
                            {isCredit ? <ArrowRight size={16} className="rotate-[-45deg]" /> : <ShoppingBag size={16} />}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#131b2e]">
                              {label}
                            </p>
                            <p className="text-xs text-[#777587]">
                              {formatWalletTransactionTime(transaction.created_at)}
                            </p>
                          </div>
                        </div>
                        <p className={`text-sm font-semibold ${isCredit ? "text-emerald-700" : "text-rose-700"}`}>
                          {transaction.amount
                            ? `${sign}₹${Number(transaction.amount).toLocaleString("en-IN")}`
                            : "Live soon"}
                        </p>
                      </div>
                    );
                  })}
              </div>
            </div>
            ) : null}
            {walletEnabled ? (
            <Sheet open={showWalletSheet} onOpenChange={setShowWalletSheet}>
              <SheetContent side="bottom" className="rounded-t-[28px] px-4 pb-10 pt-5 sm:px-6 sm:pt-6">
                <SheetHeader className="mb-6">
                  <SheetTitle className="text-lg font-semibold text-[#131b2e]">
                    Add Money to Wallet
                  </SheetTitle>
                  <p className="text-3xl font-bold text-[#131b2e]">
                    ₹{walletBalance.toLocaleString("en-IN")}
                  </p>
                  <p className="text-sm text-[#464555]">{tx("Current balance")}</p>
                </SheetHeader>
                <div className="flex flex-wrap gap-3">
                  {[100, 250, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      onClick={() => {
                        handleRazorpayTopup(amt);
                      }}
                      disabled={Boolean(walletTopupLoadingAmount)}
                    className="rounded-full border border-[#4f46e5]/20 bg-[#e2e7ff] px-5 py-2 text-sm font-semibold text-[#3525cd] hover:bg-[#4f46e5] hover:text-white transition-colors disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {walletTopupLoadingAmount === amt ? "Opening..." : `+₹${amt}`}
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    placeholder="Custom amount"
                    value={walletCustomAmount}
                    onChange={(e) => setWalletCustomAmount(e.target.value)}
                    className="flex-1 rounded-2xl border border-[#131b2e]/10 px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
                  />
                  <button
                    onClick={() => {
                      const v = Number(walletCustomAmount);
                      if (v > 0) {
                        handleRazorpayTopup(v);
                      }
                    }}
                    disabled={Boolean(walletTopupLoadingAmount)}
                    className="rounded-2xl bg-[#4f46e5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3525cd] transition-colors disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {walletTopupLoadingAmount ? "Opening..." : "Add"}
                  </button>
                </div>
              </SheetContent>
            </Sheet>
            ) : null}
          </>
        ) : null}

        {/* Main Content based on active tab with AnimatePresence for smooth transitions */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
          >
            {renderActiveTabContent()}
          </motion.div>
        </AnimatePresence>
      </main>

      {cartItemCount > 0 &&
      !chatOpen &&
      !showCartSheet &&
      !showProductModal &&
      !showStoreDetails &&
      !showProductView ? (
        <button
          type="button"
          onClick={openCartSheet}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.85rem)] right-4 z-40 flex size-14 items-center justify-center rounded-full bg-[#4f46e5] text-white shadow-[0_18px_42px_rgba(108,92,231,0.34)] ring-4 ring-white/80 transition active:scale-95 sm:hidden"
          aria-label={`Open cart with ${cartItemCount} item${cartItemCount === 1 ? "" : "s"}`}
        >
          <ShoppingCart size={22} />
          <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#131b2e] px-1.5 text-[11px] font-black text-white">
            {cartItemCount}
          </span>
        </button>
      ) : null}

      {/* Mobile Navigation */}
      <MobileNavigation />

      {/* Modals and Panels */}
      <AnimatePresence>
        {showUserProfile && <UserProfileMenu />}
      </AnimatePresence>

      <AnimatePresence>
        {showNotifications && <NotificationsPanel />}
      </AnimatePresence>

      <AnimatePresence>
        {showProfileEditor && <ProfileEditorModal />}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {showProductModal && (
          ProductModal({
            product: selectedProduct,
            onClose: () => {
              setShowProductModal(false);
              setSelectedProduct(null);
            },
          })
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {showStoreDetails && (
          StoreDetailsModal({
            onClose: () => {
              setShowStoreDetails(false);
              setStoreDetailsId(null);
            },
          })
        )}
      </AnimatePresence>

      <Dialog open={showCustomerOrderDetails} onOpenChange={setShowCustomerOrderDetails}>
        <DialogContent className="mobile-order-detail-dialog max-h-[90vh] w-[calc(100vw-1rem)] overflow-hidden rounded-[28px] border border-[#4f46e5]/10 bg-white p-0 sm:max-w-3xl">
          <DialogHeader className="border-b border-[#4f46e5]/10 px-4 py-4 sm:px-6 sm:py-5">
            <DialogTitle className="text-2xl font-semibold text-[#131b2e]">
              {selectedCustomerOrder?.item || "Order details"}
            </DialogTitle>
            <DialogDescription className="text-[#464555]">
              {selectedCustomerOrder?.id
                ? `Track order ${selectedCustomerOrder.id}, view proofs, and coordinate with the store.`
                : "Track your order and view the latest updates."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid max-h-[72vh] grid-cols-1 gap-0 overflow-hidden lg:grid-cols-[1.15fr_0.85fr]">
            <ScrollArea className="max-h-[72vh] px-4 py-4 sm:px-6 sm:py-5">
              {selectedCustomerOrder ? (
                <div className="space-y-5">
	                  <div className="rounded-[24px] border border-[#4f46e5]/10 bg-white/80 p-4">
	                    <div className="flex items-start justify-between gap-3">
	                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#87756b]">
                          Order status
                        </p>
                        <h3 className="mt-2 text-lg font-semibold text-[#221814]">
                          {selectedCustomerOrder.store}
                        </h3>
                      </div>
                      <Badge
                        text={selectedCustomerOrder.status}
                        variant={
                          selectedCustomerOrder.status === "Delivered"
                            ? "accent2"
                            : selectedCustomerOrder.status === "Cancelled"
                              ? "warning"
                              : "accent1"
                        }
	                      />
	                    </div>
	                    <Button
	                      type="button"
	                      variant="secondary"
	                      className="mt-4 w-full rounded-2xl py-3"
	                      icon={<FileText size={15} />}
	                      onClick={() => handleDownloadOrderInvoice(selectedCustomerOrder)}
	                    >
	                      Download tax invoice
	                    </Button>
	                    <Button
	                      type="button"
	                      variant="outlined"
	                      className="mt-2 w-full rounded-2xl py-3"
	                      icon={<Share size={15} />}
	                      onClick={() => handleShareOrder(selectedCustomerOrder)}
	                    >
	                      Share order
	                    </Button>
	                    <OrderStatusBar status={selectedCustomerOrder.status} />
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-2xl bg-[#f2f3ff] px-3 py-2">
                        <div className="text-[#464555]">{tx("Payment")}</div>
                        <div className="font-medium text-[#221814]">
                          {selectedCustomerOrder.paymentMethod || "Wallet"}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#f2f3ff] px-3 py-2">
                        <div className="text-[#464555]">{tx("Total")}</div>
                        <div className="font-medium text-[#221814]">
                          {formatDisplayRupees(
                            selectedCustomerOrder.totalAmount ||
                              selectedCustomerOrder.amount ||
                              0
                          )}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#f2f3ff] px-3 py-2">
                        <div className="text-[#464555]">{tx("ETA")}</div>
                        <div className="font-medium text-[#221814]">
                          {liveEtaLabel}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#f2f3ff] px-3 py-2">
                        <div className="text-[#464555]">{tx("Address")}</div>
                        <div className="font-medium text-[#221814]">
                          {formatRenderableValue(selectedCustomerOrder.address)}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#f2f3ff] px-3 py-2">
                        <div className="text-[#464555]">{tx("Rider")}</div>
                        <div className="font-medium text-[#221814]">
                          {selectedCustomerOrder.deliveryPerson || "Assigned when pickup is ready"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-[#4f46e5]/10 bg-white/80 p-4">
                    <h3 className="text-lg font-semibold text-[#221814]">{tx("Items in this order")}</h3>
                    <div className="mt-3 space-y-2">
                      {(customerOrderDetailState.items.length
                        ? customerOrderDetailState.items
                        : selectedCustomerOrder.items || []
                      ).map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="flex items-center justify-between rounded-2xl bg-[#f2f3ff] px-4 py-3 text-sm"
                        >
                          <div>
                            <p className="font-medium text-[#221814]">{item.name}</p>
                            <p className="text-[#806d63]">Qty {item.quantity}</p>
                          </div>
                          <p className="font-medium text-[#221814]">{item.price || "Included"}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isOutForDeliveryStatus(selectedCustomerOrder.status) ? (
                    <div className="rounded-[24px] border border-[#4f46e5]/10 bg-white/80 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="text-lg font-semibold text-[#221814]">{tx("Track Delivery")}</h3>
                          <p className="mt-1 text-sm text-[#464555]">
                            {selectedCustomerOrder.deliveryPerson
                              ? `${selectedCustomerOrder.deliveryPerson} is currently moving from the store to your delivery point.`
                              : "Your assigned rider is currently moving from the store to your delivery point."}
                          </p>
                        </div>
                        <Button
                          variant="secondary"
                          className="py-2"
                          icon={<MapPin size={14} />}
                          onClick={() => openDirectionsToStore(selectedCustomerOrder)}
                        >
                          Navigate to Store
                        </Button>
                      </div>
                      {selectedOrderRouteCoords ? (
                        <div className="mt-4">
                          <h4 className="text-sm font-semibold text-[#221814]">{tx("View Route")}</h4>
                          <div className="mobile-order-route-map mt-3 h-48 overflow-hidden rounded-xl border border-[#4f46e5]/10">
                            <MapContainer
                              center={selectedOrderRouteCoords.origin}
                              zoom={14}
                              className="h-full w-full"
                            >
                              {routeResult ? (
                                <DirectionsRenderer
                                  directions={routeResult}
                                  options={{
                                    suppressMarkers: false,
                                    polylineOptions: {
                                      strokeColor: "#4f46e5",
                                      strokeWeight: 4,
                                    },
                                  }}
                                />
                              ) : (
                                <>
                                  <Marker position={selectedOrderRouteCoords.origin}>
                                    <Popup>{tx("Store")}</Popup>
                                  </Marker>
                                  <Marker position={selectedOrderRouteCoords.destination}>
                                    <Popup>{tx("Delivery point")}</Popup>
                                  </Marker>
                                  <Polyline
                                    positions={[
                                      selectedOrderRouteCoords.origin,
                                      selectedOrderRouteCoords.destination,
                                    ]}
                                    color="#4f46e5"
                                  />
                                </>
                              )}
                            </MapContainer>
                          </div>
                        </div>
                      ) : null}
                      <div className="mt-3 rounded-2xl bg-[#f2f3ff] px-4 py-3 text-sm text-[#464555]">
                        Live ETA: {liveEtaLabel}. Rider progress: {Math.round(liveRiderProgress * 100)}% of the route completed.
                      </div>
                    </div>
                  ) : null}

                  {customerOrderDetailState.proofs.length ? (
                    <div className="rounded-[24px] border border-[#4f46e5]/10 bg-white/80 p-4">
                      <h3 className="text-lg font-semibold text-[#221814]">{tx("Proof photos")}</h3>
                      <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
	                        {customerOrderDetailState.proofs.map((proof) => {
                            const proofUrl = resolveAssetUrl(proof.file_url || proof.url);
                            return (
	                          <a
	                            key={proof.id || proof.created_at}
	                            href={proofUrl || "#"}
	                            target="_blank"
	                            rel="noreferrer"
	                            className="min-w-28"
	                          >
	                            {proofUrl ? (
                              <img
                                src={proofUrl}
                                alt=""
                                className="h-24 w-28 rounded-xl object-cover"
                                loading="lazy"
                                decoding="async"
                              />
                            ) : (
                              <div className="flex h-24 w-28 items-center justify-center rounded-xl border border-[#4f46e5]/10 bg-[#f2f3ff] text-xs font-semibold text-[#777587]">
                                Proof
                              </div>
                            )}
	                            <p className="mt-1 text-[11px] font-medium text-[#464555]">
	                              {proof.proof_type?.includes("pickup")
                                ? "Picked up"
                                : proof.proof_type?.includes("handover")
                                  ? "Delivered"
                                  : "Proof"}{" "}
	                              {proof.created_at ? new Date(proof.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : ""}
	                            </p>
	                          </a>
	                        );
                          })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </ScrollArea>

            <div className="border-t border-[#4f46e5]/10 bg-[#f2f3ff] lg:border-t-0 lg:border-l">
              <ScrollArea className="max-h-[72vh] px-4 py-4 sm:px-6 sm:py-5">
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-4">
                    <h3 className="text-base font-semibold text-[#221814]">{tx("Order conversation")}</h3>
                    <div className="mt-3 space-y-2">
                      {isOrderDetailLoading ? (
                        <p className="text-sm text-[#464555]">{tx("Loading comments…")}</p>
                      ) : customerOrderDetailState.comments.length ? (
                        customerOrderDetailState.comments.map((comment) => (
                          <div key={comment.id || comment.created_at} className="flex items-start gap-2">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#4f46e5] text-xs font-semibold text-white">
                              {(comment.author || comment.sender_name || comment.sender_role || "U").charAt(0).toUpperCase()}
                            </div>
                            <div className="rounded-2xl rounded-tl-none bg-[#e2e7ff] px-3 py-2">
                              <p className="text-sm text-[#131b2e]">{comment.message}</p>
                              <p className="mt-0.5 text-[10px] text-[#777587]">
                                {formatWalletTransactionTime(comment.created_at)}
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-[#464555]">{tx("No messages yet. Add an instruction for the store.")}</p>
                      )}
                    </div>
                    <div className="mt-3 space-y-2">
                      <Textarea
                        value={orderCommentDraft}
                        onChange={(event) => setOrderCommentDraft(event.target.value)}
                        placeholder="Please leave at the door, call on arrival, or add any note here."
                        className="min-h-24 rounded-2xl border-[#d9c9bb] bg-white"
                      />
                      <Button
                        variant="primary"
                        className="w-full py-2"
                        icon={<Send size={14} />}
                        onClick={handleSubmitOrderComment}
                        disabled={!orderCommentDraft.trim() || isSubmittingOrderComment}
                      >
                        {isSubmittingOrderComment ? "Sending..." : "Send note"}
                      </Button>
                    </div>
                  </div>

                  {["Delivered", "delivered"].includes(getOrderStatus(selectedCustomerOrder, "")) && (
                    <div className="rounded-[24px] border border-[#f59e0b]/20 bg-[#fffbeb]/80 p-4">
                      <h3 className="text-base font-semibold text-[#221814]">{tx("Return item")}</h3>
                      {returnRequest ? (
                        <div className="mt-3 space-y-2">
                          <div className={`rounded-2xl px-4 py-3 text-sm font-medium ${returnRequest.status === "approved" ? "bg-[#edf9f1] text-[#1f8f4f]" : returnRequest.status === "rejected" ? "bg-[#fff5f5] text-[#dc2626]" : "bg-[#fff8e6] text-[#92600a]"}`}>
                            {returnRequest.status === "approved"
                              ? `Return approved — ₹${Number(returnRequest.refund_amount || 0).toLocaleString("en-IN")} refunded to your wallet.`
                              : returnRequest.status === "rejected"
                                ? `Return rejected${returnRequest.admin_note ? `: ${returnRequest.admin_note}` : "."}`
                                : "Return request submitted — under review (1–2 business days)."}
                          </div>
                        </div>
                      ) : (
                        <>
	                          <p className="mt-2 text-sm text-[#464555]">
	                            Not satisfied with a non-perishable item? Request a return within 7 working days of delivery.
	                          </p>
                          <p className="mt-2 rounded-xl border border-[#f59e0b]/20 bg-white px-3 py-2 text-xs font-medium leading-5 text-[#7a5b12]">
                            Approved refunds return eligible product value, applicable GST, delivery charges, and other refundable order charges. The platform convenience fee is non-refundable unless required by law.
                          </p>
	                          <select
                            value={returnReason}
                            onChange={(e) => setReturnReason(e.target.value)}
                            className="mt-3 w-full rounded-xl border border-[#f59e0b]/30 bg-white px-4 py-2.5 text-sm focus:border-[#f59e0b] focus:outline-none"
                          >
                            <option value="">{tx("Select reason")}</option>
                            <option value="wrong_item">{tx("Wrong item delivered")}</option>
                            <option value="damaged">{tx("Item damaged or defective")}</option>
                            <option value="not_as_described">{tx("Not as described")}</option>
                            <option value="missing_parts">{tx("Missing parts or accessories")}</option>
                            <option value="quality_issue">{tx("Quality not satisfactory")}</option>
                            <option value="other">{tx("Other")}</option>
                          </select>
                          <textarea
                            value={returnDetails}
                            onChange={(e) => setReturnDetails(e.target.value)}
                            placeholder="Additional details (optional)"
                            rows={2}
                            className="mt-2 w-full rounded-xl border border-[#f59e0b]/30 bg-white px-4 py-2.5 text-sm focus:border-[#f59e0b] focus:outline-none resize-none"
                          />
                          {returnMsg && (
                            <div className={`mt-2 rounded-xl px-4 py-2 text-sm font-medium ${returnMsg.type === "success" ? "bg-[#edf9f1] text-[#1f8f4f]" : "bg-[#fff5f5] text-[#dc2626]"}`}>
                              {returnMsg.text}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={handleSubmitReturnRequest}
                            disabled={!returnReason || isSubmittingReturn}
                            className="mt-3 w-full rounded-2xl border border-[#f59e0b]/40 bg-[#fffbeb] px-4 py-2.5 text-sm font-semibold text-[#92600a] transition-colors hover:bg-[#fef3c7] disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isSubmittingReturn ? "Submitting…" : "Submit return request"}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  <div className="rounded-[24px] border border-[#4f46e5]/10 bg-white/85 p-4">
                    <h3 className="text-base font-semibold text-[#221814]">{tx("Disputes")}</h3>
                    {customerOrderDetailState.dispute ? (
                      <div className="mt-3 rounded-2xl bg-[#f2f3ff] px-4 py-3">
                        <p className="text-sm font-medium text-[#221814]">
                          Status: {String(customerOrderDetailState.dispute.status || "opened").replaceAll("_", " ")}
                        </p>
                        <p className="mt-2 text-sm text-[#564840]">
                          {customerOrderDetailState.dispute.description || "This dispute is under review."}
                        </p>
                      </div>
                    ) : (
                      <>
                        <p className="mt-2 text-sm text-[#464555]">
                          Something went wrong with the delivery? Raise a dispute and keep the conversation attached to this order.
                        </p>
                        <Textarea
                          value={orderDisputeDraft}
                          onChange={(event) => setOrderDisputeDraft(event.target.value)}
                          placeholder="Describe the issue clearly so the team can review it."
                          className="mt-3 min-h-24 rounded-2xl border-[#d9c9bb] bg-white"
                        />
                        <Button
                          variant="outlined"
                          className="mt-3 w-full py-2"
                          icon={<ShieldCheck size={14} />}
                          onClick={handleSubmitOrderDispute}
                          disabled={!orderDisputeDraft.trim() || isSubmittingOrderDispute}
                        >
                          {isSubmittingOrderDispute ? "Submitting..." : "Raise dispute"}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </ScrollArea>
            </div>
          </div>

          <DialogFooter className="border-t border-[#4f46e5]/10 px-6 py-4">
            <Button
              variant="secondary"
              className="px-4 py-2"
              onClick={() => setShowCustomerOrderDetails(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CartSheet />
      {ChatWidget()}

      {/* Enhanced Footer */}
      <footer className="mt-auto border-t border-[#4f46e5]/10 bg-white/88 px-4 py-6 text-[#464555]">
        <div className="container mx-auto max-w-[1600px]">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="flex items-center mb-4 md:mb-0">
              <Store size={20} className="mr-2 text-[#a8573f]" />
              <span className="font-medium text-[#131b2e]">{APP_NAME}</span>
            </div>
            <p className="text-sm text-center mb-4 md:mb-0">
              © 2026 BlipOut. Local commerce, coordinated better.
            </p>
            <div className="flex gap-4 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => navigate(ROUTES.HOME)}
                className="text-[#464555] hover:text-[#131b2e] transition-colors focus:outline-none focus:underline"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => navigate(ROUTES.HOME)}
                className="text-[#464555] hover:text-[#131b2e] transition-colors focus:outline-none focus:underline"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => navigate(ROUTES.COMMUNITY)}
                className="text-[#464555] hover:text-[#131b2e] transition-colors focus:outline-none focus:underline"
              >
                Community
              </button>
              <button
                type="button"
                onClick={handleEmailSupport}
                className="text-[#464555] hover:text-[#131b2e] transition-colors focus:outline-none focus:underline"
              >
                Support
              </button>
            </div>
          </div>
        </div>
      </footer>
      <BackToTop />

      {showAddressPicker && (
        <AddressPickerModal
          onSave={handleSavePickedAddress}
          onClose={() => setShowAddressPicker(false)}
        />
      )}

      {storeNavStore && (
        <StoreNavigationDrawer
          store={storeNavStore}
          userLocation={userLocation}
          route={storeNavRoute}
          loading={storeNavLoading}
          onClose={handleCloseStoreNav}
        />
      )}
    </div>
  );
};

// ─── Store Navigation Drawer ─────────────────────────────────────────────────
function stripNavHtml(html) {
  return String(html ?? "").replace(/<[^>]*>/g, "");
}

function StoreNavigationDrawer({ store, userLocation, route, loading, onClose }) {
  const leg = route?.routes?.[0]?.legs?.[0] ?? null;
  const steps = leg?.steps ?? [];
  const totalDistance = leg?.distance?.text ?? null;
  const totalDuration = leg?.duration?.text ?? null;

  const mapCenter = userLocation
    ? { lat: userLocation.latitude, lng: userLocation.longitude }
    : { lat: store.location.latitude, lng: store.location.longitude };

  React.useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  React.useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  return (
    <div className="fixed inset-0 z-[400] flex flex-col bg-white">
      {/* Header */}
      <div className="flex shrink-0 items-center gap-3 bg-[#4f46e5] px-4 py-3 text-white">
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25 active:scale-95"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold leading-tight">{store.name}</p>
          {totalDuration && totalDistance ? (
            <p className="mt-0.5 text-xs font-medium text-indigo-200">
              {totalDuration}&nbsp;·&nbsp;{totalDistance}
            </p>
          ) : loading ? (
            <p className="mt-0.5 text-xs text-indigo-300">{tx("Calculating route…")}</p>
          ) : !userLocation ? (
            <p className="mt-0.5 text-xs text-indigo-300">{tx("Enable location for turn-by-turn directions")}</p>
          ) : (
            <p className="mt-0.5 text-xs text-indigo-300">{tx("Showing store location")}</p>
          )}
        </div>
        {totalDuration && (
          <span className="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
            {totalDuration}
          </span>
        )}
      </div>

      {/* Map */}
      <div className="relative shrink-0" style={{ height: "45dvh", minHeight: 220 }}>
        <MapContainer center={mapCenter} zoom={route ? 13 : 15} className="h-full w-full">
          {route ? (
            <DirectionsRenderer
              directions={route}
              options={{
                suppressMarkers: false,
                polylineOptions: {
                  strokeColor: "#4f46e5",
                  strokeWeight: 5,
                  strokeOpacity: 0.95,
                },
              }}
            />
          ) : (
            <>
              <Marker position={[store.location.latitude, store.location.longitude]}>
                <Popup>{store.name}</Popup>
              </Marker>
              {userLocation && (
                <Marker position={[userLocation.latitude, userLocation.longitude]}>
                  <Popup>{tx("You are here")}</Popup>
                </Marker>
              )}
            </>
          )}
        </MapContainer>

        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-2">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#4f46e5] border-t-transparent" />
              <span className="text-xs font-semibold text-[#4f46e5]">{tx("Finding best route…")}</span>
            </div>
          </div>
        )}
      </div>

      {/* Steps panel */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center gap-3 border-b border-[#e8e6f0] bg-[#f8f7ff] px-4 py-2.5">
          <MapPin size={15} className="shrink-0 text-[#4f46e5]" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#131b2e]">{store.name}</p>
            {store.distance && (
              <p className="text-xs text-[#464555]">{store.distance} km away · {store.storeType}</p>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {steps.length > 0 ? (
            <ol className="divide-y divide-[#f0eeff]">
              {steps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3 px-4 py-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-[10px] font-bold text-[#4f46e5]">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug text-[#131b2e]">
                      {stripNavHtml(step.instructions)}
                    </p>
                    <p className="mt-0.5 text-xs text-[#464555]">
                      {step.distance?.text}
                      {step.duration?.text ? ` · ${step.duration.text}` : ""}
                    </p>
                  </div>
                </li>
              ))}
              <li className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#4f46e5] text-white">
                  <MapPin size={12} />
                </span>
                <p className="text-sm font-semibold text-[#131b2e]">Arrive at {store.name}</p>
              </li>
            </ol>
          ) : !loading && userLocation ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-sm text-[#464555]">
              <Navigation size={28} className="text-[#4f46e5]/40" />
              <p>{tx("Route could not be computed.")}</p>
              <p className="text-xs">{tx("Check your connection and try again.")}</p>
            </div>
          ) : !userLocation ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-sm text-[#464555]">
              <MapPin size={28} className="text-[#4f46e5]/40" />
              <p className="font-medium text-[#131b2e]">{tx("Location not shared")}</p>
              <p className="text-xs">{tx("Allow location access to get turn-by-turn directions.")}</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ─── Address Picker Modal ────────────────────────────────────────────────────
export function AddressPickerModal({ onSave, onClose }) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState([]);
  const [searching, setSearching] = React.useState(false);
  const [selected, setSelected] = React.useState(null);
  const [label, setLabel] = React.useState("Home");
  const [saving, setSaving] = React.useState(false);
  const searchTimer = React.useRef(null);

  const handleQueryChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(searchTimer.current);
    if (val.trim().length < 3) { setResults([]); return; }
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchGeocoding(val.trim(), 6);
        setResults(Array.isArray(res?.data) ? res.data : []);
      } catch { setResults([]); }
      finally { setSearching(false); }
    }, 500);
  };

  const handleSelect = (place) => {
    setSelected(place);
    setQuery(place.display_name);
    setResults([]);
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords;
      try {
        const res = await geocodingSearch(`${latitude},${longitude}`, 1);
        const place = Array.isArray(res?.data) && res.data[0];
        if (place) { handleSelect(place); }
        else {
          setSelected({ lat: latitude, lon: longitude, display_name: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`, address: {} });
          setQuery("Current GPS location");
        }
      } catch {
        setSelected({ lat: latitude, lon: longitude, display_name: "Current GPS location", address: {} });
        setQuery("Current GPS location");
      }
    }, () => {});
  };

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const addr = selected.address || {};
      await onSave({
        label: label.trim() || "Saved location",
        address_line_1: (addr.road || addr.suburb || selected.display_name.split(",")[0] || "").trim(),
        locality: (addr.suburb || addr.neighbourhood || addr.village || addr.town || "").trim() || "Unknown",
        city: (addr.city || addr.town || addr.village || addr.county || "").trim() || "Unknown",
        state: (addr.state || "").trim() || "Unknown",
        pincode: (addr.postcode || "").trim() || "000000",
        latitude: selected.lat,
        longitude: selected.lon,
      });
      onClose();
    } catch { /* parent handles error */ }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#e8e6f0] px-5 py-4">
          <h2 className="text-lg font-bold text-[#131b2e]">{tx("Add delivery location")}</h2>
          <button onClick={onClose} className="rounded-full p-2 text-[#777587] hover:bg-[#f2f1fa]"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777587]" />
                <input
                  type="text"
                  value={query}
                  onChange={handleQueryChange}
                  placeholder="Search area, street or landmark…"
                  className="w-full rounded-xl border border-[#e8e6f0] bg-[#faf9ff] py-3 pl-9 pr-3 text-sm text-[#131b2e] outline-none focus:border-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]/20"
                />
              </div>
              <button
                type="button"
                onClick={handleUseGPS}
                className="flex items-center gap-1.5 rounded-xl border border-[#4f46e5]/20 bg-[#eef2ff] px-3 py-2 text-xs font-bold text-[#4f46e5] whitespace-nowrap"
              >
                <MapPin size={14} />
                Use GPS
              </button>
            </div>
            {(results.length > 0 || searching) && (
              <div className="absolute left-0 right-0 top-full z-10 mt-1 rounded-xl border border-[#e8e6f0] bg-white shadow-lg overflow-hidden">
                {searching ? (
                  <div className="px-4 py-3 text-sm text-[#777587]">{tx("Searching…")}</div>
                ) : (
                  results.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSelect(r)}
                      className="block w-full px-4 py-3 text-left text-sm text-[#131b2e] hover:bg-[#f2f1fa] border-b border-[#e8e6f0] last:border-0"
                    >
                      <div className="font-medium line-clamp-1">{r.display_name.split(",")[0]}</div>
                      <div className="text-xs text-[#777587] line-clamp-1 mt-0.5">{r.display_name.split(",").slice(1, 3).join(",").trim()}</div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {selected && (
            <div className="rounded-xl overflow-hidden border border-[#e8e6f0]" style={{height: "240px"}}>
              <MapContainer
                center={[selected.lat, selected.lon]}
                zoom={15}
                style={{height: "240px", width: "100%"}}
                zoomAnimation={false}
              >
                <Marker position={[selected.lat, selected.lon]}>
                  <Popup>{query || "Selected location"}</Popup>
                </Marker>
              </MapContainer>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#777587]">{tx("Location label")}</label>
            <div className="flex gap-2 flex-wrap">
              {["Home", "Work", "Other"].map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLabel(l)}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${label === l ? "bg-[#4f46e5] text-white" : "border border-[#e8e6f0] text-[#464555] hover:border-[#4f46e5]/40"}`}
                >
                  {l}
                </button>
              ))}
              <input
                type="text"
                maxLength={40}
                placeholder="Custom label"
                value={["Home","Work","Other"].includes(label) ? "" : label}
                onChange={(e) => setLabel(e.target.value)}
                onFocus={() => { if (["Home","Work","Other"].includes(label)) setLabel(""); }}
                className="flex-1 min-w-[100px] rounded-full border border-[#e8e6f0] px-4 py-2 text-xs font-medium text-[#131b2e] outline-none focus:border-[#4f46e5]"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 rounded-full border border-[#e8e6f0] py-3 text-sm font-semibold text-[#464555]">{tx("Cancel")}</button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!selected || saving}
              className="flex-1 rounded-full bg-[#4f46e5] py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save location"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default UserDashboard;
