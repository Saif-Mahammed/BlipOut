import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  RefreshCcw,
  Route,
  Send,
  ShieldCheck,
  Truck,
  Wallet,
} from "lucide-react";
import { MapContainer, Marker, Polyline, Popup } from "@/components/MapPrimitives";
import BackToTop from "@/components/BackToTop";
import { AppShellTopBar, MobileBottomNav } from "@/components/AppShell";
import {
	  addOrderComment,
	  downloadOrderInvoice,
	  getOrderDetails,
  getOrders,
  getPublicStores,
  sendAssistantChat,
  sendPartnerLocationPing,
  updateOrderStatus,
  updatePartnerAvailability,
  uploadDropoffPhoto,
  uploadOrderProof,
  uploadPickupPhoto,
} from "@/lib/api";
import { useClerk, useUser } from "@/lib/auth-hooks";
import { ROUTES } from "@/lib/app-config";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { resolveAssetUrl } from "@/lib/asset-url";
import { formatAddress } from "@/lib/utils";
import { getDashboardGreeting } from "@/lib/greeting";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

const PARTNER_ROLE = "local_mobility_provider";
const TAB_OPTIONS = [
  { id: "available", label: "Ready pickups" },
  { id: "active", label: "On route" },
  { id: "completed", label: "Completed" },
];
const PROOF_TYPES = {
  ready_for_pickup: "pickup_photo",
  out_for_delivery: "handover_photo",
};

function DeliveryCardSkeleton() {
  return <div className="rounded-2xl bg-white/5 h-40 w-full" />;
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatTime(value) {
  if (!value) return "Just now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function compressProofImage(file) {
  if (!file || typeof document === "undefined" || !file.type?.startsWith("image/")) {
    return file;
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.7));
  bitmap.close?.();
  return blob ? new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }) : file;
}

function normalizeStatus(value = "") {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function statusMeta(status) {
  switch (status) {
    case "ready_for_pickup":
      return {
        label: "Pickup ready",
        chip: "border-[#efe1c6] bg-[#fff4de] text-[#b06b00]",
        accent: "bg-[#F39C12]",
        help: "Store has packed the order and it is waiting for a rider.",
      };
    case "out_for_delivery":
      return {
        label: "On route",
        chip: "border-[#d7d3fb] bg-[#e2e7ff] text-[#5d4ad8]",
        accent: "bg-[#4f46e5]",
        help: "Package is with the rider and moving to the customer.",
      };
    case "delivered":
      return {
        label: "Delivered",
        chip: "border-[#cfe9d9] bg-[#edf9f1] text-[#1f8f4f]",
        accent: "bg-[#2ECC71]",
        help: "Delivery is closed and payout can be settled.",
      };
    case "delivery_failed":
      return {
        label: "Failed delivery",
        chip: "border-[#fecdd3] bg-[#fff1f2] text-[#be123c]",
        accent: "bg-[#e11d48]",
        help: "Delivery attempt was unsuccessful. Store and customer have been notified.",
      };
    default:
      return {
        label: normalizeStatus(status),
        chip: "border-[#d8dcf0] bg-[#faf8ff] text-[#464555]",
        accent: "bg-[#A0A4B8]",
        help: "Follow the next step shown on the order card.",
      };
  }
}

function getStoreTypeLabel(store) {
  const t = String(store?.vendor_type || "").toUpperCase();
  if (t === "KIRANA") return "Kirana Store";
  if (t === "BIG_STORE") return "Big Store";
  if (t === "THELA" || store?.default_role === "thela_vendor") return "Thela";
  return "Store";
}

function getStoreDisplayName(store) {
  const name = store?.business_name || store?.name || "Local store";
  const type = getStoreTypeLabel(store);
  return `${name} · ${type}`;
}

function buildPickupAddress(order, store) {
  const parts = [
    store?.business_name || store?.name,
    store?.specialization,
    formatAddress(order?.pickup_address, ""),
  ].filter(Boolean);
  return parts.join(" • ") || "Pickup point shared by the store";
}

function buildDropAddress(order) {
  return formatAddress(
    order?.delivery_address || order?.customer_address || order?.address_label,
    "Customer drop point available after pickup"
  );
}

function openMapsNavigation(destination, origin = null) {
  // destination / origin: { lat, lng } OR a plain address string
  const destStr =
    destination && typeof destination === "object"
      ? `${destination.lat},${destination.lng}`
      : String(destination || "").trim();

  const originStr =
    origin && typeof origin === "object"
      ? `${origin.lat},${origin.lng}`
      : String(origin || "").trim();

  if (!destStr) return;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const isAndroid = /Android/.test(navigator.userAgent);

  if (isIOS) {
    // Try Google Maps app first, fall back to Apple Maps
    const gmaps = `comgooglemaps://?daddr=${encodeURIComponent(destStr)}&directionsmode=driving${originStr ? `&saddr=${encodeURIComponent(originStr)}` : ""}`;
    const apple = `maps://?daddr=${encodeURIComponent(destStr)}${originStr ? `&saddr=${encodeURIComponent(originStr)}` : ""}`;
    const web = `https://www.google.com/maps/dir/?api=1${originStr ? `&origin=${encodeURIComponent(originStr)}` : ""}&destination=${encodeURIComponent(destStr)}&travelmode=driving`;
    // Try Google Maps app; if not installed, Apple Maps; then web
    const a = document.createElement("a");
    a.href = gmaps;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Fallback to Apple Maps after 800ms if Google Maps didn't open
    setTimeout(() => {
      const b = document.createElement("a");
      b.href = apple;
      b.target = "_blank";
      document.body.appendChild(b);
      b.click();
      document.body.removeChild(b);
      // Final fallback to web
      setTimeout(() => window.open(web, "_blank", "noopener,noreferrer"), 600);
    }, 800);
  } else if (isAndroid) {
    // Android: use geo: intent or Google Maps intent
    const intent = `intent://maps.google.com/maps?daddr=${encodeURIComponent(destStr)}${originStr ? `&saddr=${encodeURIComponent(originStr)}` : ""}&travelmode=driving#Intent;scheme=https;package=com.google.android.apps.maps;end`;
    const web = `https://www.google.com/maps/dir/?api=1${originStr ? `&origin=${encodeURIComponent(originStr)}` : ""}&destination=${encodeURIComponent(destStr)}&travelmode=driving`;
    try {
      window.location.href = intent;
      setTimeout(() => window.open(web, "_blank", "noopener,noreferrer"), 1200);
    } catch {
      window.open(web, "_blank", "noopener,noreferrer");
    }
  } else {
    // Desktop: just open Google Maps in new tab
    const web = `https://www.google.com/maps/dir/?api=1${originStr ? `&origin=${encodeURIComponent(originStr)}` : ""}&destination=${encodeURIComponent(destStr)}&travelmode=driving`;
    window.open(web, "_blank", "noopener,noreferrer");
  }
}

function buildNavigationUrl(origin, destination, destinationLabel, waypoint = null) {
  if (!origin || !destination) {
    return "";
  }

  const originValue = `${origin.lat},${origin.lng}`;
  const destinationValue = `${destination.lat},${destination.lng}`;
  const waypointValue = waypoint ? `&waypoints=${encodeURIComponent(`${waypoint.lat},${waypoint.lng}`)}` : "";
  void destinationLabel;

  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originValue)}${waypointValue}&destination=${encodeURIComponent(destinationValue)}&travelmode=driving`;
}

function buildAddressNavigationUrl(pickupAddress, dropAddress) {
  const origin = String(pickupAddress || "").trim();
  const destination = String(dropAddress || "").trim();

  if (!origin || !destination) {
    return "";
  }

  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=driving`;
}

function buildActionConfig(tabId, order) {
  if (tabId === "available") {
    return {
      label: "Claim pickup",
      nextStatus: "out_for_delivery",
      note: "Delivery partner accepted and picked up the order.",
      success: "Pickup claimed and moved to the route board.",
    };
  }

  if (tabId === "active") {
    if (order.status === "ready_for_pickup") {
      return {
        label: "Start trip",
        nextStatus: "out_for_delivery",
        note: "Delivery partner picked up the order from the store.",
        success: "Trip started and customer tracking is now live.",
      };
    }

    return {
      label: "Complete delivery",
      nextStatus: "delivered",
      note: "Delivery partner confirmed customer handover.",
      success: "Delivery marked as completed.",
    };
  }

  return null;
}

function hasProofType(proofs = [], proofType) {
  return proofs.some((proof) => proof?.proof_type === proofType);
}

// ─── Active Navigation Panel ──────────────────────────────────────────────────
function ActiveNavigationPanel({ activeOrder, store, partnerLocation, storesById }) {
  if (!activeOrder) return null;

  const isPickupStage = ["ready_for_pickup", "confirmed", "accepted"].includes(
    String(activeOrder.status || "").toLowerCase()
  );

  const storeLocation =
    activeOrder?.storeLocation ||
    (store?.latitude != null && store?.longitude != null
      ? { lat: Number(store.latitude), lng: Number(store.longitude) }
      : activeOrder?.store?.latitude != null
        ? { lat: Number(activeOrder.store.latitude), lng: Number(activeOrder.store.longitude) }
        : null);

  const customerLocation =
    activeOrder?.deliveryLocation ||
    (activeOrder?.delivery_address?.latitude != null &&
     activeOrder?.delivery_address?.longitude != null
      ? { lat: Number(activeOrder.delivery_address.latitude), lng: Number(activeOrder.delivery_address.longitude) }
      : null);

  // Target pin: pickup store during pickup stage, customer during delivery stage
  const targetLocation = isPickupStage ? storeLocation : customerLocation;

  // Navigation destination and origin for native maps
  const navDest = (() => {
    const dest = isPickupStage ? storeLocation : customerLocation;
    if (dest) return dest;
    // Fall back to address strings
    const pickupAddr = buildPickupAddress(activeOrder, store);
    const dropAddr = buildDropAddress(activeOrder);
    return isPickupStage ? pickupAddr : dropAddr;
  })();
  const navOrigin = partnerLocation || (isPickupStage ? null : storeLocation) || null;
  const navAvailable = Boolean(navDest);

  // Also keep URL for non-native fallback
  const navUrl = (() => {
    const origin = partnerLocation || storeLocation;
    const dest = isPickupStage ? storeLocation : customerLocation;
    if (origin && dest) {
      return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(`${origin.lat},${origin.lng}`)}&destination=${encodeURIComponent(`${dest.lat},${dest.lng}`)}&travelmode=driving`;
    }
    const pickupAddr = buildPickupAddress(activeOrder, store);
    const dropAddr = buildDropAddress(activeOrder);
    if (pickupAddr && dropAddr) {
      const from = encodeURIComponent(isPickupStage ? (partnerLocation ? `${partnerLocation.lat},${partnerLocation.lng}` : pickupAddr) : pickupAddr);
      const to = encodeURIComponent(isPickupStage ? pickupAddr : dropAddr);
      return `https://www.google.com/maps/dir/?api=1&origin=${from}&destination=${to}&travelmode=driving`;
    }
    return "";
  })();

  // Map center: midpoint between all available points
  const mapCenter = (() => {
    const points = [storeLocation, customerLocation, partnerLocation].filter(Boolean);
    if (!points.length) return null;
    const lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
    const lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
    return [lat, lng];
  })();

  const hasCoords = storeLocation && customerLocation;
  const pickupAddr = buildPickupAddress(activeOrder, store);
  const dropAddr = buildDropAddress(activeOrder);
  const storeName = store?.business_name || store?.name || "Store";
  const storeType = getStoreTypeLabel(store);

  return (
    <section className="mt-4 overflow-hidden rounded-[28px] border border-[#4f46e5]/20 bg-white shadow-[0_20px_50px_rgba(79,70,229,0.12)]">
      {/* Header */}
      <div className="flex items-center justify-between bg-[linear-gradient(135deg,#4f46e5_0%,#6366f1_100%)] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-xl bg-white/20">
            <Route size={16} className="text-white" />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-white/70">Live navigation</p>
            <p className="text-sm font-black text-white">
              {isPickupStage ? `Heading to pickup · ${storeType}` : "En route to customer"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1">
          <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" />
          <span className="text-xs font-bold text-white">
            {isPickupStage ? "Pickup" : "Drop-off"}
          </span>
        </div>
      </div>

      {/* Map */}
      <div style={{ height: 300 }} className="relative w-full bg-[#f0eeff]">
        {hasCoords && mapCenter ? (
          <MapContainer
            center={mapCenter}
            zoom={13}
            style={{ height: "100%", width: "100%" }}
            zoomAnimation={false}
            markerZoomAnimation={false}
          >
            {/* Store / pickup pin */}
            <Marker position={[storeLocation.lat, storeLocation.lng]} label="P" title="Pickup store">
              <Popup>📦 {storeName} ({storeType})</Popup>
            </Marker>
            {/* Customer / drop pin */}
            <Marker position={[customerLocation.lat, customerLocation.lng]} label="D" title="Customer drop">
              <Popup>🏠 {dropAddr}</Popup>
            </Marker>
            {/* Rider pin */}
            {partnerLocation && (
              <Marker position={[partnerLocation.lat, partnerLocation.lng]} label="You" animation="bounce" title="Your location">
                <Popup>🛵 You are here</Popup>
              </Marker>
            )}
            {/* Route line */}
            <Polyline
              positions={[
                ...(partnerLocation ? [[partnerLocation.lat, partnerLocation.lng]] : []),
                [storeLocation.lat, storeLocation.lng],
                [customerLocation.lat, customerLocation.lng],
              ]}
              color="#4f46e5"
              weight={4}
              dashArray="8 5"
            />
          </MapContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-[#777587]">
            <MapPin size={28} className="text-[#4f46e5]/40" />
            <p className="text-sm font-semibold">Map unavailable — use Navigate button below</p>
          </div>
        )}
      </div>

      {/* Info + actions */}
      <div className="space-y-3 p-4">
        {/* Addresses */}
        <div className="grid grid-cols-2 gap-2">
          <div className={`rounded-2xl p-3 ${isPickupStage ? "bg-amber-50 ring-2 ring-amber-400/30" : "bg-[#faf9ff]"}`}>
            <p className="text-[10px] font-black uppercase tracking-widest text-[#777587]">
              {isPickupStage ? "▶ Pickup now" : "✓ Pickup"}
            </p>
            <p className="mt-1 text-xs font-bold text-[#131b2e]">{storeName}</p>
            <p className="text-[11px] text-[#464555]">{storeType}</p>
            <p className="mt-1 text-[11px] text-[#777587] line-clamp-2">{pickupAddr}</p>
          </div>
          <div className={`rounded-2xl p-3 ${!isPickupStage ? "bg-green-50 ring-2 ring-green-400/30" : "bg-[#faf9ff]"}`}>
            <p className="text-[10px] font-black uppercase tracking-widest text-[#777587]">
              {!isPickupStage ? "▶ Drop now" : "Next · Drop"}
            </p>
            <p className="mt-1 text-xs font-bold text-[#131b2e]">Customer</p>
            <p className="mt-1 text-[11px] text-[#777587] line-clamp-2">{dropAddr}</p>
          </div>
        </div>

        {/* Navigate button */}
        <button
          type="button"
          disabled={!navAvailable}
          onClick={() => navAvailable && openMapsNavigation(navDest, navOrigin)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4f46e5] py-3.5 text-sm font-black text-white shadow-[0_8px_20px_rgba(79,70,229,0.35)] transition hover:bg-[#3d35c7] active:scale-95 disabled:opacity-40"
        >
          <Route size={16} />
          {isPickupStage ? `Navigate to ${storeName}` : "Navigate to customer"}
        </button>
        {/* Secondary: open in browser maps as backup */}
        {navUrl && (
          <a
            href={navUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#777587] underline-offset-2 hover:text-[#4f46e5] hover:underline"
          >
            Open in browser maps ↗
          </a>
        )}

        {/* Order number */}
        <p className="text-center text-xs text-[#777587]">
          Order {activeOrder.order_number || String(activeOrder.id).slice(0, 8).toUpperCase()} ·{" "}
          ₹{Math.round(activeOrder.delivery_partner_payout_amount || 0)} payout
        </p>
      </div>
    </section>
  );
}

export default function DeliveryPartnerDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [activeTab, setActiveTab] = useState("available");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUpdatingOrderId, setIsUpdatingOrderId] = useState(null);
  const [notification, setNotification] = useState("");
  const [availableOrders, setAvailableOrders] = useState([]);
  const [assignedOrders, setAssignedOrders] = useState([]);
  const [completedOrders, setCompletedOrders] = useState([]);
  const [storesById, setStoresById] = useState({});
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderDetails, setOrderDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [proofUploading, setProofUploading] = useState(false);
  const [statusLoading, setStatusLoading] = useState({});
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeOrderId, setDisputeOrderId] = useState(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeLoading, setDisputeLoading] = useState(false);
  const [commentMessage, setCommentMessage] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [partnerChatOpen, setPartnerChatOpen] = useState(false);
  const [partnerChatInput, setPartnerChatInput] = useState("");
  const [partnerChatLoading, setPartnerChatLoading] = useState(false);
  const [partnerLocation, setPartnerLocation] = useState(null);
  const [partnerLocationStatus, setPartnerLocationStatus] = useState("Location not shared yet.");
  const partnerLocationRef = useRef(null);
	  const [photoModal, setPhotoModal] = useState(null);
	  const [photoFile, setPhotoFile] = useState(null);
	  const [photoUploading, setPhotoUploading] = useState(false);
  const notificationTone = useMemo(() => {
    const text = String(notification || "").toLowerCase();
    if (text.includes("failed") || text.includes("could not") || text.includes("error") || text.includes("required")) {
      return "border-rose-200 bg-rose-50 text-rose-700";
    }
    if (text.includes("uploaded") || text.includes("completed") || text.includes("captured") || text.includes("marked")) {
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    }
    return "border-[#4f46e5]/14 bg-[#f3f0ff] text-[#4b4484]";
  }, [notification]);
  const [partnerChatMessages, setPartnerChatMessages] = useState([
    {
      id: "partner-chat-1",
      role: "assistant",
      text: "I can help with pickup steps, proof guidance, and route-side delivery notes.",
    },
  ]);

  const dashboardName = user?.fullName || "BlipOut Rider";

  const loadDashboardData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const [availableResult, assignedResult, completedResult, storesResult] =
        await Promise.allSettled([
          getOrders({ scope: "available" }, PARTNER_ROLE),
          getOrders({ scope: "assigned" }, PARTNER_ROLE),
          getOrders({ scope: "completed" }, PARTNER_ROLE),
          getPublicStores(),
        ]);

      const unwrapList = (response) =>
        Array.isArray(response?.data) ? response.data : response?.data?.data || [];
      const backendAvailable =
        availableResult.status === "fulfilled" ? unwrapList(availableResult.value) : [];
      const backendAssigned =
        assignedResult.status === "fulfilled" ? unwrapList(assignedResult.value) : [];
      const backendCompleted =
        completedResult.status === "fulfilled" ? unwrapList(completedResult.value) : [];
      const storesResponse =
        storesResult.status === "fulfilled" ? unwrapList(storesResult.value) : [];

      setAvailableOrders(backendAvailable);
      setAssignedOrders(backendAssigned);
      setCompletedOrders(backendCompleted);
      if (storesResponse.length) {
        setStoresById(
          Object.fromEntries(storesResponse.map((store) => [store.id, store]))
        );
      }
      setNotification((current) =>
        current && current.startsWith("We couldn't") ? "" : current
      );
    } catch (error) {
      console.error("Could not load delivery dashboard.", error);
      setAvailableOrders([]);
      setAssignedOrders([]);
      setCompletedOrders([]);
      setNotification("Live backend unavailable. Delivery data could not be loaded.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const loadOrderDetails = useCallback(async (order) => {
    setSelectedOrder(order);
    setDetailsLoading(true);
    setCommentMessage("");

    try {
      const response = await getOrderDetails(order.id, PARTNER_ROLE);
      setOrderDetails(response?.data || null);
    } catch (error) {
      console.error("Could not load delivery order details.", error);
      setNotification("Live order details are unavailable. Showing the local delivery card.");
      setOrderDetails({
        order,
        items: [],
        proofs: [],
        comments: [],
      });
    } finally {
      setDetailsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadDashboardData({ silent: true });
      }
    }, 20000);

    return () => window.clearInterval(intervalId);
  }, [loadDashboardData]);

  useEffect(() => {
    const hasActiveDelivery = assignedOrders.some((order) =>
      ["ready_for_pickup", "out_for_delivery"].includes(order.status)
    );

    if (!hasActiveDelivery) {
      setPartnerLocationStatus("Ready for assignments. Location shares while a delivery is active.");
      updatePartnerAvailability({ isAvailable: true }, PARTNER_ROLE).catch(() => {});
      return undefined;
    }

    updatePartnerAvailability({ isAvailable: false }, PARTNER_ROLE).catch(() => {});

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setPartnerLocationStatus("Location sharing is unavailable on this device.");
      return undefined;
    }

    let cancelled = false;
    const publishLocation = (position) => {
      if (cancelled) return;
      const lat = Number(position.coords.latitude);
      const lng = Number(position.coords.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const accuracy = Number.isFinite(Number(position.coords.accuracy))
        ? Number(position.coords.accuracy)
        : null;
      const nextLocation = { lat, lng, accuracy, capturedAt: Date.now() };
      partnerLocationRef.current = nextLocation;
      setPartnerLocation(nextLocation);
      setPartnerLocationStatus(
        accuracy
          ? `Live location sharing. Accuracy about ${Math.round(accuracy)}m.`
          : "Live location sharing."
      );
      sendPartnerLocationPing({ lat, lng }, PARTNER_ROLE).catch(() => {
        if (!cancelled) {
          setPartnerLocationStatus("Location captured, but the server ping failed. Retrying automatically.");
        }
      });
    };
    const handleLocationError = () => {
      if (!cancelled) {
        setPartnerLocationStatus("Allow location access so customers can see live delivery tracking.");
      }
    };
    const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };
    navigator.geolocation.getCurrentPosition(publishLocation, handleLocationError, options);
    const watchId = navigator.geolocation.watchPosition(publishLocation, handleLocationError, options);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const current = partnerLocationRef.current;
      if (!current) return;
      sendPartnerLocationPing({ lat: current.lat, lng: current.lng }, PARTNER_ROLE).catch(() => {});
    }, 15000);

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(intervalId);
    };
  }, [assignedOrders]);

  useEffect(() => {
    const onKey = (event) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "1") setActiveTab("available");
      if (event.key === "2") setActiveTab("active");
      if (event.key === "3") setActiveTab("completed");
      if (event.key.toLowerCase() === "r") loadDashboardData({ silent: true });
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loadDashboardData]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab, selectedOrder]);

  const handleOrderUpdate = useCallback(
    async (orderId, config) => {
      if (config?.nextStatus === "out_for_delivery" || config?.nextStatus === "delivered") {
        const order =
          [...availableOrders, ...assignedOrders].find((entry) => entry.id === orderId) ||
          selectedOrder;
        setPhotoModal({
          order,
          config,
          type: config.nextStatus === "delivered" ? "dropoff" : "pickup",
        });
        setPhotoFile(null);
        return;
      }
      setIsUpdatingOrderId(orderId);
      setStatusLoading((prev) => ({ ...prev, [orderId]: true }));
      setNotification("");

      try {
        await updateOrderStatus(
          orderId,
          {
            status: config.nextStatus,
            note: config.note,
          },
          PARTNER_ROLE
        );
        setNotification(config.success);
        await loadDashboardData({ silent: true });

        if (selectedOrder?.id === orderId) {
          await loadOrderDetails({ ...selectedOrder, status: config.nextStatus });
        }
      } catch (error) {
        console.error("Could not update delivery order.", error);
        setNotification("We couldn't update that delivery right now.");
      } finally {
        setIsUpdatingOrderId(null);
        setStatusLoading((prev) => ({ ...prev, [orderId]: false }));
      }
    },
    [assignedOrders, availableOrders, loadDashboardData, loadOrderDetails, selectedOrder]
  );

  const submitPhotoProof = useCallback(async () => {
    if (!photoModal?.order || !photoFile) return;
    setPhotoUploading(true);
    try {
      const compressedPhoto = await compressProofImage(photoFile);
      const formData = new FormData();
      formData.append("photo", compressedPhoto);
      if (photoModal.type === "dropoff") {
        await uploadDropoffPhoto(photoModal.order.id, formData, PARTNER_ROLE);
      } else {
        await uploadPickupPhoto(photoModal.order.id, formData, PARTNER_ROLE);
      }
      setNotification(
        photoModal.type === "dropoff"
          ? "Drop-off photo uploaded and delivery marked completed."
          : "Pickup photo uploaded and trip started.",
      );
      setPhotoModal(null);
      setPhotoFile(null);
      await loadDashboardData({ silent: true });
    } catch (error) {
      console.error("Could not upload delivery photo.", error);
      setNotification(getFriendlyErrorMessage(error, "We couldn't upload that photo right now."));
    } finally {
      setPhotoUploading(false);
    }
  }, [loadDashboardData, photoFile, photoModal]);

  const handleProofUpload = useCallback(
    async (event, order) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      const proofType =
        PROOF_TYPES[order.status] || PROOF_TYPES.out_for_delivery;

      setProofUploading(true);
      setNotification("");

      try {
        const compressedFile = await compressProofImage(file);
        const formData = new FormData();
        const needsPackageBackfill =
          proofType === "handover_photo" &&
          !hasProofType(orderDetails?.proofs || [], "package_photo");
        const needsPickupBackfill =
          proofType === "handover_photo" &&
          !hasProofType(orderDetails?.proofs || [], "pickup_photo");

        if (needsPickupBackfill) {
          const pickupFormData = new FormData();
          pickupFormData.append("file", compressedFile);
          pickupFormData.append("proofType", "pickup_photo");
          pickupFormData.append(
            "note",
            "Pickup proof backfilled from rider upload so the delivery can close cleanly."
          );
          await uploadOrderProof(order.id, pickupFormData, PARTNER_ROLE);
        }

        if (needsPackageBackfill) {
          const packageFormData = new FormData();
          packageFormData.append("file", compressedFile);
          packageFormData.append("proofType", "package_photo");
          packageFormData.append(
            "note",
            "Package proof backfilled from rider upload so the delivery can close cleanly."
          );
          await uploadOrderProof(order.id, packageFormData, PARTNER_ROLE);
        }

        formData.append("file", compressedFile);
        formData.append("proofType", proofType);
        formData.append(
          "note",
          proofType === "pickup_photo"
            ? "Pickup proof captured by delivery partner."
            : "Handover proof captured by delivery partner."
        );
        await uploadOrderProof(order.id, formData, PARTNER_ROLE);
        setNotification(
          needsPickupBackfill || needsPackageBackfill
            ? "Required proofs uploaded for this order."
            : "Proof uploaded and attached to the order."
        );
        await loadOrderDetails(order);
      } catch (error) {
        console.error("Could not upload proof.", error);
        setNotification("We couldn't upload that proof right now.");
      } finally {
        setProofUploading(false);
      }
    },
    [loadOrderDetails, orderDetails?.proofs]
  );

  const handleCommentSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      if (!selectedOrder || !commentMessage.trim()) return;

      setSendingComment(true);
      try {
        await addOrderComment(
          selectedOrder.id,
          { message: commentMessage.trim() },
          PARTNER_ROLE
        );
        setCommentMessage("");
        await loadOrderDetails(selectedOrder);
      } catch (error) {
        console.error("Could not post rider note.", error);
        setNotification("We couldn't send that note right now.");
      } finally {
        setSendingComment(false);
      }
    },
    [commentMessage, loadOrderDetails, selectedOrder]
  );

  const handleDownloadInvoice = useCallback(async (order) => {
    if (!order?.id) {
      setNotification("Invoice is available once the order is assigned.");
      return;
    }

    try {
      const blob = await downloadOrderInvoice(order.id, PARTNER_ROLE);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `blipout-delivery-invoice-${String(order.id).slice(0, 8)}.html`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotification("Invoice downloaded for printing or PDF save.");
    } catch (error) {
      setNotification(error.message || "Could not download the invoice right now.");
    }
  }, []);

  const handlePartnerChatSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      const message = partnerChatInput.trim();
      if (!message || partnerChatLoading) return;
      const currentDetailOrder = orderDetails?.order || selectedOrder;

      setPartnerChatMessages((prev) => [
        ...prev,
        { id: `partner-chat-user-${Date.now()}`, role: "user", text: message },
      ]);
      setPartnerChatInput("");
      setPartnerChatLoading(true);

      try {
        const response = await sendAssistantChat(
          {
            message,
            role: PARTNER_ROLE,
            context: {
              activeTab,
              selectedOrderNumber: currentDetailOrder?.order_number || "",
              selectedOrderStatus: currentDetailOrder?.status || "",
            },
          },
          PARTNER_ROLE
        );

        setPartnerChatMessages((prev) => [
          ...prev,
          {
            id: `partner-chat-assistant-${Date.now()}`,
            role: "assistant",
            text: response?.data?.text || "I could not help with that route step right now.",
          },
        ]);
      } catch (error) {
        console.error("Delivery assistant failed.", error);
        setPartnerChatMessages((prev) => [
          ...prev,
          {
            id: `partner-chat-error-${Date.now()}`,
            role: "assistant",
            text: "The rider assistant is unavailable right now. Please try again in a moment.",
          },
        ]);
      } finally {
        setPartnerChatLoading(false);
      }
    },
    [activeTab, orderDetails, partnerChatInput, partnerChatLoading, selectedOrder]
  );

  const summary = useMemo(() => {
    const activePayout = assignedOrders.reduce(
      (sum, order) => sum + Number(order.delivery_partner_payout_amount || 0),
      0
    );
    const completedPayout = completedOrders.reduce(
      (sum, order) => sum + Number(order.delivery_partner_payout_amount || 0),
      0
    );

    return {
      available: availableOrders.length,
      active: assignedOrders.length,
      completed: completedOrders.length,
      activePayout,
      completedPayout,
    };
  }, [assignedOrders, availableOrders.length, completedOrders]);

  const openDeliveryFallback = useMemo(() => {
    const orderMap = new Map();
    [...assignedOrders, ...availableOrders].forEach((order) => {
      orderMap.set(String(order.id), order);
    });
    return Array.from(orderMap.values());
  }, [assignedOrders, availableOrders]);

  const visibleOrders =
    activeTab === "available"
      ? availableOrders.length
        ? availableOrders
        : openDeliveryFallback
      : activeTab === "active"
        ? assignedOrders.length
          ? assignedOrders
          : openDeliveryFallback
        : completedOrders;

  const detailOrder = orderDetails?.order || selectedOrder;
  const detailProofs = orderDetails?.proofs || [];
  const detailHasPickupProof = hasProofType(detailProofs, "pickup_photo");
  const detailHasPackageProof = hasProofType(detailProofs, "package_photo");
  const detailHasHandoverProof =
    hasProofType(detailProofs, "handover_photo") || hasProofType(detailProofs, "delivery_photo");
  const detailStore = detailOrder ? storesById[detailOrder.store_id] : null;
  const detailPickupAddress = buildPickupAddress(detailOrder, detailStore);
  const detailDropAddress = buildDropAddress(detailOrder);
  const detailStoreLocation =
    detailOrder?.storeLocation ||
    (detailStore?.latitude != null && detailStore?.longitude != null
      ? { lat: Number(detailStore.latitude), lng: Number(detailStore.longitude) }
      : detailOrder?.store?.latitude != null && detailOrder?.store?.longitude != null
        ? { lat: Number(detailOrder.store.latitude), lng: Number(detailOrder.store.longitude) }
        : null);
  const detailDeliveryLocation =
    detailOrder?.deliveryLocation ||
    (detailOrder?.delivery_address?.latitude != null &&
    detailOrder?.delivery_address?.longitude != null
      ? {
          lat: Number(detailOrder.delivery_address.latitude),
          lng: Number(detailOrder.delivery_address.longitude),
        }
      : null);
  const detailNavigationUrl =
    detailStoreLocation && detailDeliveryLocation
      ? buildNavigationUrl(
          partnerLocation || detailStoreLocation,
          detailDeliveryLocation,
          detailDropAddress,
          partnerLocation ? detailStoreLocation : null,
        )
      : "";
  const detailAddressNavigationUrl =
    !detailNavigationUrl && detailPickupAddress && detailDropAddress
      ? buildAddressNavigationUrl(detailPickupAddress, detailDropAddress)
      : "";
  const detailResolvedNavigationUrl = detailNavigationUrl || detailAddressNavigationUrl;
  const profileEmail = user?.email || user?.primaryEmailAddress?.emailAddress || "No email saved";
  const profilePhone = user?.phone || "No phone saved";
  const profileRole = user?.role || user?.publicMetadata?.role || PARTNER_ROLE;
  const handleLogout = async () => {
    await signOut();
  };

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fafbff_0%,#f4f5fb_40%,#eeedff_100%)] text-[#131b2e]">
      <AppShellTopBar />
      <header className="sticky top-0 z-20 hidden border-b border-[#4f46e5]/10 bg-[rgba(255,255,255,0.94)] px-4 py-3 backdrop-blur-lg sm:block sm:px-6">
        <div className="mx-auto flex max-w-[1680px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => navigate(ROUTES.HOME)}
            className="flex items-center rounded-2xl px-2 py-1 transition-colors hover:bg-[#e2dfff]"
          >
            <div className="flex items-center gap-3">
              <BlipOutWordmark className="scale-[0.78] origin-left" />
              <div className="text-left">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#464555]">
                  Delivery Partner
                </p>
                <h1 className="text-xl font-semibold tracking-[-0.04em] text-[#131b2e]">
                  {getDashboardGreeting(dashboardName, "rider")}
                </h1>
              </div>
            </div>
          </button>

          <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button variant="outline" className="min-h-11 rounded-2xl border-[#dcd7ff]" onClick={() => setPartnerChatOpen(true)}>
              <Bot size={16} className="mr-2" />
              Chat
            </Button>
            <Button variant="outline" className="min-h-11 rounded-2xl border-[#dcd7ff]" onClick={() => loadDashboardData({ silent: true })}>
              {isRefreshing ? (
                <Loader2 size={16} className="mr-2 animate-spin" />
              ) : (
                <RefreshCcw size={16} className="mr-2" />
              )}
              Refresh
            </Button>
            <Button
              variant="ghost"
              className="min-h-11 rounded-2xl"
              onClick={handleLogout}
            >
              <LogOut size={16} className="mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-5 pb-24 sm:px-6 xl:px-8">
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Ready pickups",
              value: summary.available,
              note: "Orders waiting at the store",
              renderIcon: () => <Package size={20} />,
              iconTone: "bg-[#fff4de] text-[#F39C12]",
            },
            {
              label: "Active runs",
              value: summary.active,
              note: "Trips currently on your route",
              renderIcon: () => <Truck size={20} />,
              iconTone: "bg-[#e2e7ff] text-[#4f46e5]",
            },
            {
              label: "Route payout",
              value: formatCurrency(summary.activePayout),
              note: "Pending from active deliveries",
              renderIcon: () => <Wallet size={20} />,
              iconTone: "bg-[#edf9f1] text-[#2ECC71]",
            },
            {
              label: "Settled payout",
              value: formatCurrency(summary.completedPayout),
              note: "Completed delivery earnings",
              renderIcon: () => <CheckCircle2 size={20} />,
              iconTone: "bg-[#eef3ff] text-[#06b6d4]",
            },
          ].map(({ label, value, note, renderIcon, iconTone }) => (
            <Card key={label} className="border border-[#4f46e5]/10 bg-white shadow-sm">
              <CardContent className="flex items-center gap-4 p-5">
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${iconTone}`}>
                  {renderIcon()}
                </div>
                <div>
                  <p className="text-sm text-[#464555]">{label}</p>
                  <p className="text-2xl font-semibold text-[#131b2e]">{value}</p>
                  <p className="mt-1 text-xs text-[#777587]">{note}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>

        {/* Active Navigation Panel — shown whenever there's a live delivery */}
        {(() => {
          const activeOrder =
            assignedOrders.find((o) => o.status === "out_for_delivery") ||
            assignedOrders.find((o) => o.status === "ready_for_pickup") ||
            assignedOrders[0] ||
            null;
          const activeStore = activeOrder ? storesById[activeOrder.store_id] : null;
          return (
            <ActiveNavigationPanel
              activeOrder={activeOrder}
              store={activeStore}
              partnerLocation={partnerLocation}
              storesById={storesById}
            />
          );
        })()}

        <section className="mt-4 rounded-[24px] border border-[#4f46e5]/10 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#edf9f1] text-[#1f8f4f]">
                <MapPin size={18} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#131b2e]">Live rider location</p>
                <p className="mt-1 text-sm text-[#464555]">{partnerLocationStatus}</p>
              </div>
            </div>
            {partnerLocation ? (
              <Badge className="w-fit rounded-full border border-[#cfe9d9] bg-[#edf9f1] px-3 py-1 text-[#1f8f4f]">
                Updated {new Date(partnerLocation.capturedAt).toLocaleTimeString("en-IN", {
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </Badge>
            ) : null}
          </div>
        </section>

        <section className="mt-4 grid gap-3 rounded-[24px] border border-[#4f46e5]/10 bg-white p-4 shadow-sm sm:grid-cols-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">Rider profile</p>
            <p className="mt-1 text-base font-semibold text-[#131b2e]">{dashboardName}</p>
            <p className="mt-0.5 text-sm text-[#464555]">{profileEmail}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">Phone</p>
            <p className="mt-1 text-base font-semibold text-[#131b2e]">{profilePhone}</p>
            <p className="mt-0.5 text-sm text-[#464555]">{profileRole}</p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            <Button variant="outline" className="w-full rounded-2xl border-[#dcd7ff] sm:w-auto" onClick={() => setActiveTab("active")}>
              <Route size={16} className="mr-2" />
              Active route
            </Button>
            <Button variant="ghost" className="w-full rounded-2xl sm:w-auto" onClick={handleLogout}>
              <LogOut size={16} className="mr-2" />
              Logout
            </Button>
          </div>
        </section>

        <section className="mt-6 rounded-[28px] border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#f8f7ff_100%)] p-4 shadow-[0_18px_42px_rgba(30,22,51,0.08)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
                Work faster
              </p>
              <h2 className="mt-2 text-xl font-semibold text-[#131b2e]">
                Jump into the next delivery step
              </h2>
              <p className="mt-1 text-sm text-[#464555]">
                Designed for one-handed mobile use: claim, navigate, prove, and close without hunting for the next action.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <button
                type="button"
                onClick={() => setActiveTab("available")}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fff4de] text-[#F39C12]">
                  <Package size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">Review ready pickups</p>
                <p className="mt-1 text-sm text-[#464555]">{summary.available} waiting to be claimed</p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("active")}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#e2e7ff] text-[#4f46e5]">
                  <Truck size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">Continue active runs</p>
                <p className="mt-1 text-sm text-[#464555]">{summary.active} deliveries currently on route</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  const focusOrder = assignedOrders[0] || availableOrders[0] || null;
                  if (!focusOrder) {
                    setNotification("No delivery route is ready yet. Check back in a moment.");
                    return;
                  }
                  setActiveTab(focusOrder.delivery_partner_id ? "active" : "available");
                  loadOrderDetails(focusOrder);
                }}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef3ff] text-[#06b6d4]">
                  <Route size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">Open navigation</p>
                <p className="mt-1 text-sm text-[#464555]">Jump straight into the next route details</p>
              </button>

              <button
                type="button"
                onClick={() => setPartnerChatOpen(true)}
                className="rounded-2xl border border-[#4f46e5]/10 bg-white px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#edf9f1] text-[#2ECC71]">
                  <Bot size={18} />
                </div>
                <p className="mt-3 font-semibold text-[#131b2e]">Ask rider assistant</p>
                <p className="mt-1 text-sm text-[#464555]">Get quick help for proofs, notes, and handovers</p>
              </button>
            </div>
          </div>
        </section>

        <section className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Card className="border border-[#4f46e5]/10 bg-[linear-gradient(180deg,#ffffff_0%,#faf8ff_100%)] shadow-[0_18px_42px_rgba(30,22,51,0.08)]">
            <CardHeader className="pb-3">
              <CardTitle className="text-2xl font-semibold text-[#131b2e]">
                Delivery Board
              </CardTitle>
              <CardDescription className="text-[#464555]">
                Claim ready pickups, move them to the route, upload proof, and close each handover cleanly.
              </CardDescription>
            </CardHeader>
	            <CardContent className="space-y-5">
	              {notification ? (
	                <div className={`rounded-2xl border px-4 py-3 text-sm ${notificationTone}`}>
	                  {notification}
	                </div>
	              ) : null}

              <div className="flex flex-wrap gap-2">
                {TAB_OPTIONS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? "bg-[#4f46e5] text-white"
                        : "border border-[#4f46e5]/10 bg-white text-[#464555]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === "completed" && !isLoading && completedOrders.length > 0 && (() => {
                const totalEarned = completedOrders.reduce((s, o) => s + Number(o.delivery_partner_payout_amount || 0), 0);
                const deliveredCount = completedOrders.filter((o) => o.status === "delivered").length;
                const failedCount = completedOrders.filter((o) => o.status === "delivery_failed").length;
                const downloadCSV = () => {
                  const header = ["Order Number", "Store", "Status", "Payout (₹)", "Date"].join(",");
                  const rows = completedOrders.map((o) => {
                    const store = storesById[o.store_id];
                    return [
                      o.order_number || String(o.id).slice(0, 8),
                      (store?.business_name || store?.name || "Store").replace(/,/g, " "),
                      o.status,
                      Math.round(o.delivery_partner_payout_amount || 0),
                      o.delivered_at || o.delivery_failed_at || o.created_at
                        ? new Date(o.delivered_at || o.delivery_failed_at || o.created_at).toLocaleDateString("en-IN")
                        : "",
                    ].join(",");
                  });
                  const csv = [header, ...rows].join("\n");
                  const blob = new Blob([csv], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `blipout-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                };
                return (
                  <div className="rounded-2xl border border-[#4f46e5]/10 bg-[#fafbff] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#777587]">Earnings ledger</p>
                        <p className="mt-1 text-2xl font-semibold text-[#131b2e]">₹{Math.round(totalEarned).toLocaleString("en-IN")}</p>
                        <p className="mt-0.5 text-sm text-[#464555]">
                          {deliveredCount} delivered · {failedCount} failed · {completedOrders.length} total
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={downloadCSV}
                        className="inline-flex items-center gap-2 rounded-2xl border border-[#4f46e5]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#4f46e5] transition-colors hover:bg-[#f2f3ff]"
                      >
                        <Download size={15} />
                        Export CSV
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        { label: "Total runs", value: completedOrders.length },
                        { label: "Delivered", value: deliveredCount },
                        { label: "Failed", value: failedCount },
                        { label: "Avg payout", value: "₹" + (completedOrders.length ? Math.round(totalEarned / completedOrders.length) : 0) },
                      ].map(({ label, value }) => (
                        <div key={label} className="rounded-xl bg-white px-3 py-2.5 text-center">
                          <p className="text-xs text-[#777587]">{label}</p>
                          <p className="mt-0.5 text-lg font-semibold text-[#131b2e]">{value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="grid gap-4 lg:grid-cols-2">
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, index) => (
                    <DeliveryCardSkeleton key={index} />
                  ))
                ) : visibleOrders.length ? (
                  visibleOrders.map((order) => {
                    const store = storesById[order.store_id];
                    const action = buildActionConfig(activeTab, order);
                    const meta = statusMeta(order.status);

                    return (
                      <Card
                        key={order.id}
                        className="border border-[#4f46e5]/10 bg-white shadow-sm transition-transform hover:-translate-y-0.5"
                      >
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777587]">
                                {order.order_number}
                              </p>
                              <h3 className="mt-2 text-lg font-semibold text-[#131b2e]">
                                {store?.business_name || store?.name || "Local store pickup"}
                              </h3>
                              {store && (
                                <span className="inline-block rounded-full bg-[#eeeaff] px-2 py-0.5 text-[10px] font-bold text-[#4f46e5]">
                                  {getStoreTypeLabel(store)}
                                </span>
                              )}
                              <p className="mt-1 text-sm text-[#464555]">
                                {meta.help}
                              </p>
                            </div>
                            <Badge className={`rounded-full px-3 py-1 text-xs ${meta.chip}`}>
                              {meta.label}
                            </Badge>
                          </div>

                          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                            <div className="rounded-2xl bg-[#faf8ff] px-3 py-3">
                              <p className="text-xs uppercase tracking-[0.14em] text-[#777587]">
                                Your payout
                              </p>
                              <p className="mt-1 font-semibold text-[#131b2e]">
                                ₹{Math.round(order.delivery_partner_payout_amount || 0)}
                              </p>
                            </div>
                            <div className="rounded-2xl bg-[#faf8ff] px-3 py-3">
                              <p className="text-xs uppercase tracking-[0.14em] text-[#777587]">
                                Status
                              </p>
                              <p className="mt-1 font-semibold text-[#131b2e]">
                                {meta.label}
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 space-y-2 text-sm text-[#464555]">
                            <div className="flex items-center gap-2">
                              <Clock3 size={15} className="text-[#4f46e5]" />
                              <span>Created {formatTime(order.created_at)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MapPin size={15} className="text-[#F39C12]" />
                              <span>{buildPickupAddress(order, store)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Route size={15} className="text-[#06b6d4]" />
                              <span>{buildDropAddress(order)}</span>
                            </div>
                          </div>

                          <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Button
                              variant="outline"
                              onClick={() => loadOrderDetails(order)}
                            >
                              <MessageSquare size={16} className="mr-2" />
                              Open details
                            </Button>

                            <Button variant="outline" onClick={() => handleDownloadInvoice(order)}>
                              <FileText size={16} className="mr-2" />
                              Bill
                            </Button>

                            {action ? (
                              <Button
                                onClick={() => handleOrderUpdate(order.id, action)}
                                disabled={isUpdatingOrderId === order.id}
                              >
                                {statusLoading[order.id] ? (
                                  <Loader2 size={16} className="mr-2 animate-spin" />
                                ) : null}
                                {statusLoading[order.id] ? "Updating..." : action.label}
                                <ArrowRight size={16} className="ml-2" />
                              </Button>
                            ) : (
                              <Button variant="outline" onClick={() => loadOrderDetails(order)}>
                                <ShieldCheck size={16} className="mr-2" />
                                View summary
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })
                ) : (
                  <Card className="border border-dashed border-[#d8dcf0] bg-white lg:col-span-2">
                    <CardContent className="p-10 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#e2e7ff] text-[#4f46e5]">
                        <Truck size={24} />
                      </div>
                      <h3 className="mt-4 text-lg font-semibold text-[#131b2e]">
                        No deliveries available right now
                      </h3>
                      <p className="mt-2 text-sm text-[#464555]">
                        Check back soon. New pickup-ready orders will appear here automatically.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border border-[#4f46e5]/10 bg-white shadow-sm">
            <CardHeader>
              <CardTitle className="text-xl font-semibold text-[#131b2e]">
                Rider playbook
              </CardTitle>
              <CardDescription className="text-[#464555]">
                Keep every order simple: claim, open details, upload proof, add a note, and complete the handover.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                {
                  title: "1. Claim pickup",
                  body: "Available orders already come from the ready-for-pickup backend scope, so riders only see work that can actually be claimed.",
                  tone: "bg-[#fff4de] text-[#b06b00]",
                },
                {
                  title: "2. Open details",
                  body: "Use the detail view to review order items, pickup address, payout, comments, and proof history before moving.",
                  tone: "bg-[#eef3ff] text-[#236aa0]",
                },
                {
                  title: "3. Upload proof",
                  body: "Pickup and handover proof can be captured directly from the device camera so the order closes more cleanly.",
                  tone: "bg-[#edf9f1] text-[#1f8f4f]",
                },
                {
                  title: "4. Add note",
                  body: "If anything changes on the route, drop a short rider note so the store and customer have one shared thread.",
                  tone: "bg-[#f3f0ff] text-[#5d4ad8]",
                },
                {
                  title: "5. Complete delivery",
                  body: "Once handover is done, close the delivery from the same screen so payout and history stay in sync.",
                  tone: "bg-[#fff2f1] text-[#b94b3f]",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#4f46e5]/10 bg-[#f8f9ff] p-4"
                >
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${item.tone}`}>
                    Step
                  </span>
                  <h3 className="mt-3 font-semibold text-[#131b2e]">{item.title}</h3>
                  <p className="mt-2 text-sm text-[#464555]">{item.body}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      </main>

      <Dialog open={Boolean(selectedOrder)} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <DialogContent className="max-h-[88vh] w-[calc(100vw-1rem)] overflow-y-auto rounded-[28px] border border-[#4f46e5]/10 bg-white p-0 shadow-2xl sm:max-w-3xl">
          <DialogHeader className="border-b border-[#4f46e5]/10 px-4 py-4 sm:px-6 sm:py-5">
            <DialogTitle>
              {detailOrder ? `Order #${String(detailOrder.id || "").slice(-6).toUpperCase()}` : "Delivery order"}
            </DialogTitle>
            <DialogDescription>
              Keep the delivery updated, add a rider note, and attach proof from one clean workspace.
            </DialogDescription>
          </DialogHeader>

          {detailsLoading || !detailOrder ? (
            <div className="space-y-3 py-6">
              <div className="h-20 rounded-2xl bg-[#faf8ff]" />
              <div className="h-36 rounded-2xl bg-[#faf8ff]" />
              <div className="h-24 rounded-2xl bg-[#faf8ff]" />
            </div>
          ) : (
            <div className="grid gap-5 px-4 py-4 sm:px-6 sm:py-5 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="space-y-4">
                <div className="rounded-3xl border border-[#4f46e5]/10 bg-[#f8f9ff] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#777587]">
                        Pickup store
                      </p>
                      <h3 className="mt-2 text-lg font-semibold text-[#131b2e]">
                        {detailStore?.business_name || detailStore?.name || "Local store"}
                      </h3>
                      <p className="mt-1 text-sm text-[#464555]">
                        {buildPickupAddress(detailOrder, detailStore)}
                      </p>
                    </div>
                    <Badge className={statusMeta(detailOrder.status).chip}>
                      {statusMeta(detailOrder.status).label}
                    </Badge>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-[#4f46e5]/10">
                      <p className="text-xs uppercase tracking-[0.14em] text-[#777587]">
                        Customer drop
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#131b2e]">
                        {buildDropAddress(detailOrder)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-[#4f46e5]/10">
                      <p className="text-xs uppercase tracking-[0.14em] text-[#777587]">
                        Your payout
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#131b2e]">
                        ₹{Math.round(detailOrder.delivery_partner_payout_amount || 0)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#4f46e5]/10 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-[#131b2e]">Order items</h3>
                      <p className="text-sm text-[#464555]">
                        Quick glance before pickup or handover.
                      </p>
                    </div>
                    <Badge variant="outline">{orderDetails?.items?.length || 0} items</Badge>
                  </div>
                  <div className="mt-4 space-y-3">
                    {(orderDetails?.items || []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-2xl bg-[#faf8ff] px-3 py-3"
                      >
                        <div>
                          <p className="font-medium text-[#131b2e]">
                            {item.product_name_snapshot}
                          </p>
                          <p className="text-sm text-[#464555]">
                            Qty {item.quantity}
                          </p>
                        </div>
                        <p className="font-semibold text-[#283044]">
                          {formatCurrency(item.total_amount)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {detailStoreLocation && detailDeliveryLocation ? (
                  <div className="mt-4 space-y-3">
                    <div className="overflow-hidden rounded-2xl border border-[#4f46e5]/10 bg-white" style={{ height: 220 }}>
                      <MapContainer
                        center={
                          partnerLocation
                            ? [partnerLocation.lat, partnerLocation.lng]
                            : [
                                (detailStoreLocation.lat + detailDeliveryLocation.lat) / 2,
                                (detailStoreLocation.lng + detailDeliveryLocation.lng) / 2,
                              ]
                        }
                        zoom={13}
                        style={{ height: "100%", width: "100%" }}
                        zoomAnimation={false}
                        markerZoomAnimation={false}
                      >
                        <Marker
                          position={[detailStoreLocation.lat, detailStoreLocation.lng]}
                          label="P"
                          title="Pickup"
                        >
                          <Popup>📦 {detailStore?.business_name || detailStore?.name || "Store"} · {getStoreTypeLabel(detailStore)}</Popup>
                        </Marker>
                        <Marker
                          position={[detailDeliveryLocation.lat, detailDeliveryLocation.lng]}
                          label="D"
                          title="Drop"
                        >
                          <Popup>Drop: {buildDropAddress(detailOrder)}</Popup>
                        </Marker>
                        {partnerLocation && (
                          <Marker
                            position={[partnerLocation.lat, partnerLocation.lng]}
                            label="You"
                            animation="bounce"
                            title="Your current location"
                          >
                            <Popup>You are here</Popup>
                          </Marker>
                        )}
                        <Polyline
                          positions={[
                            [detailStoreLocation.lat, detailStoreLocation.lng],
                            ...(partnerLocation ? [[partnerLocation.lat, partnerLocation.lng]] : []),
                            [detailDeliveryLocation.lat, detailDeliveryLocation.lng],
                          ]}
                          color="#4f46e5"
                          weight={3}
                          dashArray="6 4"
                        />
                      </MapContainer>
                    </div>
                    <div className="rounded-2xl border border-[#4f46e5]/10 bg-[#f8f9ff] p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="font-semibold text-[#131b2e]">In-app route</h3>
                          <p className="mt-1 text-sm text-[#464555]">
                            Follow the pickup, drop, and rider pins on this screen. Open Maps only when you need turn-by-turn guidance.
                          </p>
                        </div>
                        <Button
                          type="button"
                          className="w-full sm:w-auto"
                          disabled={!detailNavigationUrl}
                          onClick={() => {
                            if (!detailNavigationUrl) return;
                            window.open(detailNavigationUrl, "_blank", "noopener,noreferrer");
                          }}
                        >
                          <Route size={16} className="mr-2" />
                          Open in Maps
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-3 w-full rounded-2xl border-[#dcd7ff]"
                        onClick={() => handleDownloadInvoice(detailOrder)}
                      >
                        <FileText size={16} className="mr-2" />
                        Download printable bill
                      </Button>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-2xl bg-white px-3 py-3 ring-1 ring-[#4f46e5]/10">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#777587]">
                            Pickup
                          </p>
                          <p className="mt-1 text-sm font-medium text-[#131b2e]">
                            {detailPickupAddress}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white px-3 py-3 ring-1 ring-[#4f46e5]/10">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#777587]">
                            Drop
                          </p>
                          <p className="mt-1 text-sm font-medium text-[#131b2e]">
                            {detailDropAddress}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                {!detailStoreLocation || !detailDeliveryLocation ? (
                  detailResolvedNavigationUrl ? (
                    <div className="mt-4 rounded-2xl border border-[#4f46e5]/10 bg-[#f8f9ff] p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="font-semibold text-[#131b2e]">Turn-by-turn navigation</h3>
                          <p className="mt-1 text-sm text-[#464555]">
                            Open driving directions using the pickup and drop addresses.
                          </p>
                        </div>
                        <Button
                          type="button"
                          className="w-full sm:w-auto"
                          onClick={() => {
                            if (!detailResolvedNavigationUrl) return;
                            window.open(detailResolvedNavigationUrl, "_blank", "noopener,noreferrer");
                          }}
                        >
                          <Route size={16} className="mr-2" />
                          Open in Maps
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-3 w-full rounded-2xl border-[#dcd7ff]"
                        onClick={() => handleDownloadInvoice(detailOrder)}
                      >
                        <FileText size={16} className="mr-2" />
                        Download printable bill
                      </Button>
                    </div>
                  ) : null
                ) : null}

                <div className="rounded-3xl border border-[#4f46e5]/10 bg-white p-4">
                  {(() => {
                    const isPickupStage = ["ready_for_pickup", "confirmed", "accepted"].includes(
                      String(detailOrder.status || "").toLowerCase()
                    );
                    const isHandoverStage = ["out_for_delivery"].includes(
                      String(detailOrder.status || "").toLowerCase()
                    );
                    const storeName = detailStore?.business_name || detailStore?.name || "the store";
                    const proofLabel = isPickupStage
                      ? `Pickup photo at ${storeName}`
                      : isHandoverStage
                        ? "Handover photo at customer door"
                        : "Upload proof";
                    const proofHint = isPickupStage
                      ? `Take a photo at ${storeName}'s pickup point to confirm you collected the order.`
                      : isHandoverStage
                        ? "Take a photo at the customer's door to confirm delivery."
                        : "Attach pickup or handover proof from the device camera.";
                    return (
                      <>
                        <div className="flex flex-col gap-3">
                          <div>
                            <h3 className="font-semibold text-[#131b2e]">Proof</h3>
                            <p className="mt-0.5 text-sm text-[#464555]">{proofHint}</p>
                          </div>
                          {isPickupStage && (
                            <div className="flex items-center gap-2 rounded-2xl bg-[#fff8e6] px-3 py-2 text-xs font-medium text-[#92600a]">
                              <MapPin size={13} className="shrink-0" />
                              You are at: <span className="font-semibold">{storeName}</span>
                            </div>
                          )}
                          {isHandoverStage && (
                            <div className="flex items-center gap-2 rounded-2xl bg-[#edfbf0] px-3 py-2 text-xs font-medium text-[#166534]">
                              <MapPin size={13} className="shrink-0" />
                              You are at: <span className="font-semibold">Customer drop point</span>
                            </div>
                          )}
                          <label
                            htmlFor="proof-upload"
                            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#4f46e5] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd]"
                          >
                            {proofUploading ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <Camera size={16} />
                            )}
                            {proofUploading ? "Uploading…" : proofLabel}
                            <input
                              id="proof-upload"
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              onChange={(event) => handleProofUpload(event, detailOrder)}
                              disabled={proofUploading}
                            />
                          </label>
                        </div>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
	                          {(orderDetails?.proofs || []).length ? (
	                            orderDetails.proofs.map((proof) => {
                                const proofUrl = resolveAssetUrl(proof.file_url);
                                return (
	                              <div
	                                key={proof.id}
	                                className="rounded-2xl border border-[#4f46e5]/10 bg-[#f8f9ff] p-3"
                              >
                                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#777587]">
                                  {proof.proof_type === "pickup_photo" ? "Pickup photo"
                                    : proof.proof_type === "delivery_photo" ? "Delivery photo"
                                    : proof.proof_type === "handover_photo" ? "Handover photo"
                                    : proof.proof_type === "signature" ? "Customer signature"
                                    : "Proof"}
                                </p>
	                                {proofUrl ? (
	                                  <img
	                                    src={proofUrl}
	                                    alt="Delivery proof"
                                    className="mt-3 h-36 w-full rounded-2xl border border-[#4f46e5]/10 object-cover"
                                    loading="lazy"
                                    decoding="async"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                  />
                                ) : null}
	                                <p className="mt-2 text-xs text-[#777587]">
	                                  Captured {formatTime(proof.created_at)}
	                                </p>
	                              </div>
	                            );
                              })
                          ) : (
                            <div className="rounded-2xl border border-dashed border-[#d8dcf0] bg-[#fafbff] p-4 text-sm text-[#464555] sm:col-span-2">
                              No proof uploaded yet. Use the button above to capture proof at this location.
                            </div>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl border border-[#4f46e5]/10 bg-white p-4">
                  <h3 className="font-semibold text-[#131b2e]">Next action</h3>
                  <p className="mt-2 text-sm text-[#464555]">
                    Keep the workflow simple and move the delivery only one stage at a time.
                  </p>
                  {buildActionConfig(
                    detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                    detailOrder
                  ) ? (
                    <Button
                      className="mt-4 w-full"
                      disabled={
                        isUpdatingOrderId === detailOrder.id ||
                        (
                          buildActionConfig(
                            detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                            detailOrder
                          )?.nextStatus === "delivered" &&
                          (!detailHasPickupProof || !detailHasPackageProof || !detailHasHandoverProof)
                        )
                      }
                      onClick={() =>
                        handleOrderUpdate(
                          detailOrder.id,
                          buildActionConfig(
                            detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                            detailOrder
                          )
                        )
                      }
                      title={
                        buildActionConfig(
                          detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                          detailOrder
                        )?.nextStatus === "delivered" && (!detailHasPickupProof || !detailHasPackageProof || !detailHasHandoverProof)
                          ? !detailHasPickupProof
                            ? "Upload pickup proof first"
                            : !detailHasPackageProof
                              ? "Upload package proof first"
                            : "Upload delivery proof first"
                          : ""
                      }
                    >
                      {statusLoading[detailOrder.id] ? (
                        <>
                          <Loader2 size={16} className="mr-2 animate-spin" /> Updating...
                        </>
                      ) : buildActionConfig(
                          detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                          detailOrder
                        )?.nextStatus === "delivered" ? (
                        !detailHasPickupProof
                          ? "Upload pickup proof first"
                          : !detailHasPackageProof
                            ? "Upload package proof first"
                            : !detailHasHandoverProof
                              ? "Upload delivery proof first"
                            : "Mark as delivered"
                      ) : (
                        buildActionConfig(
                          detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                          detailOrder
                        )?.label
                      )}
                      <ArrowRight size={16} className="ml-2" />
                    </Button>
	                  ) : (
	                    <div className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
                        String(detailOrder.status || "").toLowerCase() === "delivery_failed"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-[#edf9f1] text-[#1f8f4f]"
                      }`}>
	                      {String(detailOrder.status || "").toLowerCase() === "delivery_failed"
                          ? "Delivery failed. Refund handling has been triggered for the customer."
                          : "This delivery is already closed."}
	                    </div>
	                  )}
                  {detailOrder.status === "out_for_delivery" && (
                    <button
                      type="button"
                      className="mt-3 w-full rounded-2xl border border-rose-200 bg-rose-50 py-3 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
                      disabled={isUpdatingOrderId === detailOrder.id}
                      onClick={() =>
                        handleOrderUpdate(detailOrder.id, {
                          nextStatus: "delivery_failed",
                          note: "Delivery partner could not complete delivery. Marked as failed.",
                          success: "Delivery marked as failed. The store and customer have been notified.",
                        })
                      }
                    >
                      {statusLoading[detailOrder.id] ? (
                        <span className="flex items-center justify-center gap-2">
                          <Loader2 size={15} className="animate-spin" /> Updating…
                        </span>
                      ) : (
                        "Could not deliver — mark as failed"
                      )}
                    </button>
                  )}
                </div>

                <div className="rounded-3xl border border-[#4f46e5]/10 bg-white p-4">
                  <h3 className="font-semibold text-[#131b2e]">Rider notes</h3>
                  <p className="mt-2 text-sm text-[#464555]">
                    Add a short update for the store or customer if anything changes on the route.
                  </p>

                  <ScrollArea className="mt-4 h-48 rounded-2xl border border-[#eceef7] bg-[#fafbff] p-3">
                    <div className="space-y-3">
                      {(orderDetails?.comments || []).length ? (
                        orderDetails.comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="flex items-start gap-2"
                          >
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#4f46e5] text-xs font-semibold text-white">
                              {(comment.author || "U").charAt(0).toUpperCase()}
                            </div>
                            <div className="rounded-2xl rounded-tl-none bg-[#e2e7ff] px-3 py-2">
                              <p className="text-sm text-[#131b2e]">{comment.message}</p>
                              <p className="mt-0.5 text-[10px] text-[#777587]">
                                {formatTime(comment.created_at)}
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-2xl border border-dashed border-[#d8dcf0] bg-white px-3 py-4 text-sm text-[#464555]">
                          No rider notes yet.
                        </div>
                      )}
                    </div>
                  </ScrollArea>

                  <form className="mt-4 flex gap-2" onSubmit={handleCommentSubmit}>
                    <input
                      value={commentMessage}
                      onChange={(event) => setCommentMessage(event.target.value)}
                      placeholder="Share a pickup or delivery note"
                      className="flex-1 rounded-2xl border border-[#d8dcf0] bg-white px-3 py-2.5 text-sm text-[#131b2e] outline-none transition-colors focus:border-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]/15"
                    />
                    <Button type="submit" disabled={sendingComment || !commentMessage.trim()}>
                      {sendingComment ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Send size={16} />
                      )}
                    </Button>
                  </form>
                  {!["cancelled", "disputed"].includes(String(detailOrder.status || "").toLowerCase()) ? (
                    <button
                      onClick={() => {
                        setDisputeOrderId(detailOrder.id);
                        setShowDisputeModal(true);
                      }}
                      className="mt-3 w-full rounded-2xl border border-[#fca5a5] bg-[#fff5f5] py-2.5 text-sm font-semibold text-[#dc2626] transition-colors hover:bg-[#fef2f2]"
                    >
                      Raise a dispute
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showDisputeModal} onOpenChange={setShowDisputeModal}>
        <DialogContent className="max-w-lg rounded-[28px] border border-[#4f46e5]/10 bg-white p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle>Raise a dispute</DialogTitle>
            <DialogDescription>Describe the issue. Our team will review within 24 hours.</DialogDescription>
          </DialogHeader>
            <textarea
              rows={4}
              placeholder="e.g. Customer was unreachable, wrong address, damaged item..."
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              className="mt-4 w-full resize-none rounded-2xl border border-[#131b2e]/10 px-4 py-3 text-sm focus:border-[#4f46e5] focus:outline-none"
            />
            <button
              disabled={!disputeReason.trim() || disputeLoading}
              onClick={async () => {
                setDisputeLoading(true);
                try {
                  await addOrderComment(
                    disputeOrderId,
                    {
                      message: `[DISPUTE] ${disputeReason.trim()}`,
                      commentType: "dispute",
                    },
                    "delivery_partner"
                  );
                  setShowDisputeModal(false);
                  setDisputeReason("");
                  setNotification("Dispute raised. We'll review within 24h.");
                  if (selectedOrder) {
                    await loadOrderDetails(selectedOrder);
                  }
                } catch {
                  setNotification("Could not raise dispute. Try again.");
                } finally {
                  setDisputeLoading(false);
                }
              }}
              className="mt-3 w-full rounded-2xl bg-[#4f46e5] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3525cd] disabled:opacity-50"
            >
              {disputeLoading ? "Submitting..." : "Submit dispute"}
            </button>
        </DialogContent>
      </Dialog>

      {photoModal ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#131b2e]/60 px-4">
          <div className="w-full max-w-md rounded-[28px] bg-white p-5 shadow-2xl">
            <h2 className="text-xl font-bold text-[#131b2e]">
              {photoModal.type === "dropoff"
                ? "Take a photo of the delivered items"
                : "Take a photo of the package before you leave"}
            </h2>
            <p className="mt-2 text-sm text-[#464555]">
              This proof is attached to the order before the status changes.
            </p>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
              className="mt-5 w-full rounded-2xl border border-[#131b2e]/10 px-4 py-3"
            />
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                className="min-h-12 rounded-2xl border border-[#131b2e]/10 px-4 font-semibold"
                onClick={() => {
                  setPhotoModal(null);
                  setPhotoFile(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!photoFile || photoUploading}
                className="min-h-12 rounded-2xl bg-[#4f46e5] px-4 font-semibold text-white disabled:opacity-50"
                onClick={submitPhotoProof}
              >
                {photoUploading
                  ? "Uploading..."
                  : photoModal.type === "dropoff"
                    ? "Upload & Mark Delivered"
                    : "Upload & Mark Picked Up"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <Dialog open={partnerChatOpen} onOpenChange={setPartnerChatOpen}>
        <DialogContent className="flex max-w-[calc(100vw-1rem)] flex-col rounded-[28px] border border-[#4f46e5]/10 bg-white p-0 shadow-2xl sm:max-w-xl" style={{ height: "min(540px, 80vh)" }}>
          <DialogHeader>
            <div className="px-4 pt-4 sm:px-6 sm:pt-5">
            <DialogTitle>Rider assistant</DialogTitle>
            <DialogDescription>
              Ask for pickup help, proof guidance, or the next best route step.
            </DialogDescription>
            </div>
          </DialogHeader>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 sm:px-6" style={{ minHeight: 0 }}>
            {partnerChatMessages.map((msg, i) => (
              <div
                key={msg.id || i}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role !== "user" && (
                  <div className="mr-2 h-7 w-7 shrink-0 rounded-full bg-[#4f46e5] flex items-center justify-center self-end text-xs font-bold text-white">
                    B
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "rounded-br-sm bg-[#4f46e5] text-white"
                      : "rounded-bl-sm border border-[#4f46e5]/10 bg-white text-[#131b2e] shadow-sm"
                  }`}
                >
                  {msg.content || msg.text || msg.message}
                </div>
              </div>
            ))}
            {partnerChatLoading && (
              <div className="flex justify-start">
                <div className="mr-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#4f46e5] text-xs font-bold text-white">
                  B
                </div>
                <div className="rounded-2xl rounded-bl-sm border border-[#4f46e5]/10 bg-white px-4 py-2.5 shadow-sm">
                  <div className="flex items-center gap-1 h-4">
                    <span className="h-2 w-2 rounded-full bg-[#4f46e5] animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="h-2 w-2 rounded-full bg-[#4f46e5] animate-bounce" style={{ animationDelay: "150ms" }} />
                    <span className="h-2 w-2 rounded-full bg-[#4f46e5] animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              </div>
            )}
          </div>
          <form
            className="flex gap-2 border-t border-[#4f46e5]/10 px-4 py-3 sm:px-6"
            onSubmit={handlePartnerChatSubmit}
          >
            <input
              type="text"
              placeholder="Ask about pickups, proofs, or route steps"
              value={partnerChatInput}
              onChange={(event) => setPartnerChatInput(event.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handlePartnerChatSubmit(e)}
              className="flex-1 rounded-full border border-[#131b2e]/10 bg-[#f5f3ff] px-4 py-2.5 text-sm focus:border-[#4f46e5] focus:outline-none"
            />
            <button
              type="submit"
              disabled={partnerChatLoading || !partnerChatInput.trim()}
              className="h-10 w-10 shrink-0 rounded-full bg-[#4f46e5] flex items-center justify-center text-white transition-colors hover:bg-[#3525cd] disabled:opacity-50"
            >
              <Send size={16} />
            </button>
          </form>
        </DialogContent>
      </Dialog>
      <MobileBottomNav
        label="Delivery partner mobile navigation"
        items={[
          { id: "available", label: t("available"), icon: <Package size={18} /> },
          { id: "active", label: t("active_delivery"), icon: <Truck size={18} /> },
          { id: "completed", label: t("earnings"), icon: <Wallet size={18} /> },
          { id: "profile", label: t("profile"), icon: <ShieldCheck size={18} /> },
        ]}
        activeId={activeTab}
        onSelect={(tabId) => {
          if (tabId === "profile") {
            window.scrollTo({ top: 0, behavior: "smooth" });
            setNotification("Rider profile is shown at the top of this dashboard.");
            return;
          }
          setActiveTab(tabId);
        }}
      />
      <BackToTop />
    </div>
  );
}
