import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  CheckCircle2,
  Flame,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Minus,
  Package,
  Pencil,
  Phone,
  Plus,
  RadioTower,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useClerk, useUser } from "@/lib/auth-hooks";
import {
  analyzeProductImage,
  createThelaItem,
  deleteThelaItem,
  getSessionProfile,
  getThelaItems,
  getThelaReservations,
  getThelaStatus,
  getThelaStopRequests,
  getThelaThreadsForVendor,
  lookupThelaOtp,
  updateSessionProfile,
  updateThelaBroadcast,
  updateThelaItem,
  updateThelaSpecials,
  verifyThelaOtp,
} from "@/lib/api";
import { ROUTES } from "@/lib/app-config";
import { updateLocalAuthSnapshot } from "@/lib/auth-storage";
import { getFriendlyErrorMessage } from "@/lib/error-utils";
import { MobileBottomNav } from "@/components/AppShell";
import GoogleMap from "@/components/GoogleMap";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const UNIT_OPTIONS = ["kg", "g", "piece", "dozen", "litre", "pack"];
const CATEGORY_OPTIONS = ["Vegetables", "Fruits", "Groceries", "Snacks", "Beverages", "Dairy", "Other"];
const MAX_PRODUCT_PHOTO_BYTES = 1_400_000;

async function compressProductPhoto(file) {
  let image;
  let objectUrl;
  try {
    if (typeof createImageBitmap === "function") {
      image = await createImageBitmap(file);
    } else {
      objectUrl = URL.createObjectURL(file);
      image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("Could not read this image."));
        element.src = objectUrl;
      });
    }

    const originalWidth = image.width;
    const originalHeight = image.height;
    if (!originalWidth || !originalHeight) throw new Error("Choose a valid image file.");
    let scale = Math.min(1, 1280 / Math.max(originalWidth, originalHeight));
    const qualities = [0.84, 0.74, 0.64];

    for (let resizeAttempt = 0; resizeAttempt < 4; resizeAttempt += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(originalWidth * scale));
      canvas.height = Math.max(1, Math.round(originalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Photo processing is unavailable in this browser.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of qualities) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (!blob) continue;
        if (blob.size <= MAX_PRODUCT_PHOTO_BYTES) {
          return await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
            reader.onerror = () => reject(new Error("Could not prepare this image."));
            reader.readAsDataURL(blob);
          });
        }
      }
      scale *= 0.78;
    }

    throw new Error("This image is too large to save. Choose a smaller photo.");
  } finally {
    image?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export default function ThelaDashboard() {
  const { user } = useUser();
  const { signOut } = useClerk();

  const [isLoading, setIsLoading] = useState(true);
  const [isSavingLocation, setIsSavingLocation] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [displayName, setDisplayName] = useState(user?.fullName || user?.name || "Thela Seller");
  const [nameDraft, setNameDraft] = useState(user?.fullName || user?.name || "");
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameError, setNameError] = useState("");
  const [nameMessage, setNameMessage] = useState("");
  const [coordinates, setCoordinates] = useState(null);
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [locationError, setLocationError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Today's Specials state
  const [specials, setSpecials] = useState([]);
  const [specialDraft, setSpecialDraft] = useState({ name: "", price: "" });
  const [isSavingSpecials, setIsSavingSpecials] = useState(false);
  const [specialsMessage, setSpecialsMessage] = useState("");

  // Inventory state
  const [items, setItems] = useState([]);
  const [newItem, setNewItem] = useState({
    name: "",
    priceRupees: "",
    stockQty: "10",
    unit: "kg",
    category: "Vegetables",
    description: "",
    imageUrl: "",
  });
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [isScanningPhoto, setIsScanningPhoto] = useState(false);
  const [itemError, setItemError] = useState("");

  // Reservations, Stop requests, Chat threads
  const [reservations, setReservations] = useState([]);
  const [stopRequests, setStopRequests] = useState([]);
  const [threads, setThreads] = useState([]);
  const [chatTarget, setChatTarget] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeNav, setActiveNav] = useState("otp");
  const [otpInput, setOtpInput] = useState("");
  const [otpLookupResults, setOtpLookupResults] = useState([]);
  const [otpError, setOtpError] = useState("");
  const [otpSuccess, setOtpSuccess] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);

  const watchIdRef = useRef(null);
  const currentCoordinates = useRef(null);
  const otpSectionRef = useRef(null);
  const liveSectionRef = useRef(null);
  const stockSectionRef = useRef(null);
  const chatSectionRef = useRef(null);
  const queueSectionRef = useRef(null);

  const stopLocationWatch = useCallback(() => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (currentCoordinates.current?.intervalId) {
      window.clearInterval(currentCoordinates.current.intervalId);
      currentCoordinates.current.intervalId = null;
    }
  }, []);

  const startLocationWatch = useCallback(() => {
    if (!navigator.geolocation) return;
    stopLocationWatch();
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        currentCoordinates.current = { lat, lng, intervalId: currentCoordinates.current?.intervalId };
        setCoordinates({ lat, lng, updatedAt: new Date().toISOString() });
        updateThelaBroadcast({ isBroadcasting: true, lat, lng }).catch(() => null);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 15_000 },
    );
    const intervalId = window.setInterval(() => {
      const point = currentCoordinates.current;
      if (!point) return;
      updateThelaBroadcast({ isBroadcasting: true, lat: point.lat, lng: point.lng }).catch(() => null);
    }, 60_000);
    currentCoordinates.current = { ...(currentCoordinates.current || {}), intervalId };
  }, [stopLocationWatch]);

  const loadWorkspace = useCallback(async () => {
    try {
      const [statusRes, itemsRes, resRes, stopRes, profileRes, threadsRes] = await Promise.all([
        getThelaStatus(),
        getThelaItems(),
        getThelaReservations(),
        getThelaStopRequests().catch(() => ({ data: [] })),
        getSessionProfile("thela_vendor").catch(() => null),
        getThelaThreadsForVendor().catch(() => ({ data: [] })),
      ]);
      const profileName = profileRes?.data?.profile?.full_name;
      if (profileName) {
        setDisplayName(profileName);
        setNameDraft((prev) => prev || profileName);
      }
      const status = statusRes?.data || {};
      setIsBroadcasting(Boolean(status.isBroadcasting));
      setArea(status.area || "");
      setAddress(status.address || "");
      setSpecials(Array.isArray(status.specials) ? status.specials : []);
      if (Number.isFinite(status.lat) && Number.isFinite(status.lng)) {
        currentCoordinates.current = { ...(currentCoordinates.current || {}), lat: status.lat, lng: status.lng };
        setCoordinates({ lat: status.lat, lng: status.lng, updatedAt: status.locationUpdatedAt });
      }
      if (status.isBroadcasting) startLocationWatch();
      setItems(Array.isArray(itemsRes?.data) ? itemsRes.data : []);
      setReservations(Array.isArray(resRes?.data) ? resRes.data : []);
      setStopRequests(Array.isArray(stopRes?.data) ? stopRes.data : []);
      setThreads(Array.isArray(threadsRes?.data) ? threadsRes.data : []);
    } catch (err) {
      setLocationError(getFriendlyErrorMessage(err, "Could not load your Thela workspace."));
    } finally {
      setIsLoading(false);
    }
  }, [startLocationWatch]);

  useEffect(() => {
    loadWorkspace();
    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        Promise.all([
          getThelaReservations().catch(() => null),
          getThelaStopRequests().catch(() => null),
          getThelaThreadsForVendor().catch(() => null),
        ]).then(([resRes, stopRes, threadsRes]) => {
          if (Array.isArray(resRes?.data)) setReservations(resRes.data);
          if (Array.isArray(stopRes?.data)) setStopRequests(stopRes.data);
          if (Array.isArray(threadsRes?.data)) setThreads(threadsRes.data);
        });
      }
    }, 20_000);
    return () => {
      window.clearInterval(refreshTimer);
      stopLocationWatch();
    };
  }, [loadWorkspace, stopLocationWatch]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadWorkspace();
    } finally {
      setIsRefreshing(false);
    }
  };

  const scrollToSection = (sectionId) => {
    setActiveNav(sectionId);
    const refMap = {
      otp: otpSectionRef,
      live: liveSectionRef,
      stock: stockSectionRef,
      chat: chatSectionRef,
      queue: queueSectionRef,
    };
    refMap[sectionId]?.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleBroadcastToggle = async () => {
    setLocationError("");
    setStatusMessage("");
    setIsSavingLocation(true);
    try {
      if (isBroadcasting) {
        await updateThelaBroadcast({ isBroadcasting: false, area, address });
        stopLocationWatch();
        setIsBroadcasting(false);
        setStatusMessage("Location sharing stopped.");
        return;
      }

      let lat = currentCoordinates.current?.lat ?? null;
      let lng = currentCoordinates.current?.lng ?? null;

      if (navigator.geolocation) {
        try {
          const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              maximumAge: 10_000,
              timeout: 12_000,
            });
          });
          lat = position.coords.latitude;
          lng = position.coords.longitude;
          currentCoordinates.current = { ...(currentCoordinates.current || {}), lat, lng };
        } catch {
          // Fall back to manual area/address if GPS is unavailable
        }
      }

      if ((lat == null || lng == null) && !area.trim() && !address.trim()) {
        throw new Error("Allow GPS access or enter your street / area below to go live.");
      }

      const response = await updateThelaBroadcast({
        isBroadcasting: true,
        ...(lat != null && lng != null ? { lat, lng } : {}),
        area: area.trim(),
        address: address.trim(),
      });

      const next = response?.data || {};
      if (Number.isFinite(next.lat) && Number.isFinite(next.lng)) {
        setCoordinates({ lat: next.lat, lng: next.lng, updatedAt: next.locationUpdatedAt });
        startLocationWatch();
      }
      setIsBroadcasting(true);
      setStatusMessage("You are live! Followers within 100m will be notified automatically.");
    } catch (err) {
      setLocationError(getFriendlyErrorMessage(err, "Could not update your live location."));
    } finally {
      setIsSavingLocation(false);
    }
  };

  const handleSaveManualLocation = async (e) => {
    e.preventDefault();
    setLocationError("");
    setStatusMessage("");
    if (!area.trim() && !address.trim()) {
      setLocationError("Enter your area or street name.");
      return;
    }
    setIsSavingLocation(true);
    try {
      await updateThelaBroadcast({
        isBroadcasting: true,
        ...(currentCoordinates.current?.lat != null ? { lat: currentCoordinates.current.lat, lng: currentCoordinates.current.lng } : {}),
        area: area.trim(),
        address: address.trim(),
      });
      setIsBroadcasting(true);
      setStatusMessage("Area updated and cart is live.");
    } catch (err) {
      setLocationError(getFriendlyErrorMessage(err, "Could not save area."));
    } finally {
      setIsSavingLocation(false);
    }
  };

  const handleAddSpecial = async (e) => {
    e.preventDefault();
    const cleanName = specialDraft.name.trim();
    if (cleanName.length < 2) return;
    const nextList = [
      ...specials,
      {
        name: cleanName,
        price: specialDraft.price ? Number(specialDraft.price) : null,
      },
    ].slice(0, 12);
    setIsSavingSpecials(true);
    setSpecialsMessage("");
    try {
      const res = await updateThelaSpecials(nextList);
      setSpecials(Array.isArray(res?.data?.specials) ? res.data.specials : nextList);
      setSpecialDraft({ name: "", price: "" });
      setSpecialsMessage("Today's offers updated for nearby customers.");
    } catch (err) {
      setSpecialsMessage(getFriendlyErrorMessage(err, "Could not save Today's offers."));
    } finally {
      setIsSavingSpecials(false);
    }
  };

  const handleRemoveSpecial = async (index) => {
    const nextList = specials.filter((_, i) => i !== index);
    setIsSavingSpecials(true);
    try {
      const res = await updateThelaSpecials(nextList);
      setSpecials(Array.isArray(res?.data?.specials) ? res.data.specials : nextList);
    } finally {
      setIsSavingSpecials(false);
    }
  };

  const handlePhotoScan = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setItemError("");
    setIsScanningPhoto(true);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file for the product photo.");
      const dataUrl = await compressProductPhoto(file);
      setNewItem((prev) => ({ ...prev, imageUrl: dataUrl }));
      try {
        const base64 = dataUrl.split(",")[1];
        const res = await analyzeProductImage(base64, "image/jpeg");
        const detected = res?.data;
        if (detected) {
          setNewItem((prev) => ({
            ...prev,
            name: detected.name || prev.name,
            priceRupees: detected.price ? String(detected.price) : prev.priceRupees,
            category: CATEGORY_OPTIONS.includes(detected.category) ? detected.category : prev.category,
            unit: UNIT_OPTIONS.includes(detected.unit) ? detected.unit : prev.unit,
            description: detected.description || prev.description,
          }));
        }
      } catch (err) {
        setItemError(getFriendlyErrorMessage(err, "Photo added. AI could not read it, so enter the item details manually."));
      }
    } catch (err) {
      setItemError(getFriendlyErrorMessage(err, "Could not prepare this product photo."));
    } finally {
      setIsScanningPhoto(false);
      event.target.value = "";
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    setItemError("");
    if (!newItem.name.trim()) {
      setItemError("Enter an item name (e.g. Fresh Tomatoes).");
      return;
    }
    if (!newItem.priceRupees || Number(newItem.priceRupees) <= 0) {
      setItemError("Enter a valid price in ₹.");
      return;
    }
    setIsAddingItem(true);
    try {
      const res = await createThelaItem({
        name: newItem.name.trim(),
        priceRupees: Number(newItem.priceRupees),
        stockQty: Math.max(0, Number(newItem.stockQty || 0)),
        unit: newItem.unit,
        category: newItem.category,
        description: newItem.description.trim(),
        imageUrl: newItem.imageUrl || null,
      });
      if (res?.data) {
        setItems((prev) => [res.data, ...prev]);
        setNewItem({
          name: "",
          priceRupees: "",
          stockQty: "10",
          unit: "kg",
          category: "Vegetables",
          description: "",
          imageUrl: "",
        });
      }
    } catch (err) {
      setItemError(getFriendlyErrorMessage(err, "Could not add item."));
    } finally {
      setIsAddingItem(false);
    }
  };

  const handleAdjustStock = async (item, delta) => {
    const nextStock = Math.max(0, Number(item.stockQty || 0) + delta);
    try {
      const res = await updateThelaItem(item.id, { stockQty: nextStock });
      if (res?.data) {
        setItems((prev) => prev.map((entry) => (entry.id === item.id ? res.data : entry)));
      }
    } catch (err) {
      setItemError(getFriendlyErrorMessage(err, "Could not update stock."));
    }
  };

  const handleDeleteItem = async (itemId) => {
    try {
      await deleteThelaItem(itemId);
      setItems((prev) => prev.filter((entry) => entry.id !== itemId));
    } catch (err) {
      setItemError(getFriendlyErrorMessage(err, "Could not remove item."));
    }
  };

  const handleLookupOtp = async (e) => {
    e.preventDefault();
    setOtpError("");
    setOtpSuccess("");
    setOtpLookupResults([]);
    const cleanOtp = otpInput.trim();
    if (!/^\d{4,6}$/.test(cleanOtp)) {
      setOtpError("Enter the 4-digit OTP shared by the customer.");
      return;
    }
    setOtpLoading(true);
    try {
      const res = await lookupThelaOtp(cleanOtp);
      setOtpLookupResults(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setOtpError(getFriendlyErrorMessage(err, "No active reservation matches this OTP."));
    } finally {
      setOtpLoading(false);
    }
  };

  const handleConfirmHandover = async (reservationId) => {
    setOtpError("");
    setOtpSuccess("");
    setOtpLoading(true);
    try {
      await verifyThelaOtp(otpInput.trim(), reservationId);
      setOtpSuccess("Reservation verified and marked as handed over!");
      setOtpLookupResults([]);
      setOtpInput("");
      const resRes = await getThelaReservations();
      setReservations(Array.isArray(resRes?.data) ? resRes.data : []);
    } catch (err) {
      setOtpError(getFriendlyErrorMessage(err, "Could not verify OTP."));
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSaveName = async (event) => {
    event.preventDefault();
    const nextName = nameDraft.trim();
    setNameError("");
    setNameMessage("");
    if (nextName.length < 2 || nextName.length > 120) {
      setNameError("Enter a name between 2 and 120 characters.");
      return;
    }

    setIsSavingName(true);
    try {
      const response = await updateSessionProfile({ fullName: nextName }, "thela_vendor");
      const savedName = response?.data?.profile?.full_name || nextName;
      updateLocalAuthSnapshot({ fullName: savedName, name: savedName });
      setDisplayName(savedName);
      setNameDraft(savedName);
      setIsEditingName(false);
      setNameMessage("Your cart name has been updated across BlipOut.");
    } catch (error) {
      setNameError(getFriendlyErrorMessage(error, "Could not update your name."));
    } finally {
      setIsSavingName(false);
    }
  };

  const activeReservations = reservations.filter((r) => r.status === "reserved");
  const unreadMessagesCount = threads.reduce((sum, th) => sum + Number(th.unread_count || 0), 0);

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#faf7f2] px-4 pb-28 pt-6 text-[#1c1915] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Emergent Shell Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)] sm:items-center sm:p-7">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="rounded-full bg-[#f3e7db] px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#5b4a40]">
                BlipOut Thela
              </Badge>
              <Badge className={`rounded-full px-3 py-1 text-xs font-bold ${isBroadcasting ? "bg-emerald-100 text-emerald-800" : "bg-[#f3e7db] text-[#7b6558]"}`}>
                {isBroadcasting ? "LIVE ON MAP" : "OFFLINE"}
              </Badge>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#1c1915] sm:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
                {displayName}&apos;s Street Cart
              </h1>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setNameDraft(displayName);
                  setNameError("");
                  setNameMessage("");
                  setIsEditingName((open) => !open);
                }}
                className="min-h-10 rounded-full border-[#d8c7b8] bg-[#faf7f2] px-3.5 text-xs font-semibold text-[#1c1915] hover:bg-[#f3e7db]"
              >
                <Pencil className="mr-1.5 size-3.5" />
                Edit cart name
              </Button>
            </div>
            <p className="mt-1 text-sm text-[#7b6558]">
              Go live, notify followers within 100m, chat or voice call customers, and verify ₹5 reservations.
            </p>
            {isEditingName ? (
              <form onSubmit={handleSaveName} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <label htmlFor="thela-display-name" className="sr-only">Street cart name</label>
                  <input
                    id="thela-display-name"
                    type="text"
                    autoComplete="name"
                    maxLength={120}
                    value={nameDraft}
                    onChange={(event) => setNameDraft(event.target.value)}
                    placeholder="Your street cart name"
                    className="min-h-11 w-full rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915] focus:border-[#1c1915] focus:outline-none"
                    disabled={isSavingName}
                  />
                  {nameError ? <p className="mt-1 text-sm text-red-600" role="alert">{nameError}</p> : null}
                </div>
                <Button type="submit" disabled={isSavingName} className="min-h-11 rounded-full bg-[#1c1915] px-5 font-semibold text-white hover:bg-[#332d26]">
                  {isSavingName ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                  Save name
                </Button>
              </form>
            ) : null}
            {nameMessage && !isEditingName ? <p className="mt-2 text-sm font-medium text-emerald-700" role="status">{nameMessage}</p> : null}
          </div>
          <div className="flex w-full items-center justify-end gap-2.5 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={handleRefresh}
              disabled={isRefreshing || isLoading}
              className="min-h-11 rounded-full border-[#d8c7b8] bg-[#faf7f2] gap-2 px-4 text-[#1c1915] hover:bg-[#f3e7db]"
              aria-label="Refresh workspace"
            >
              <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <Button
              variant="outline"
              className="min-h-11 rounded-full border-[#d8c7b8] bg-white gap-2 px-4 text-[#1c1915] hover:bg-[#faf7f2]"
              onClick={() => signOut()}
            >
              <LogOut className="size-4" />
              Sign out
            </Button>
          </div>
        </header>

        {/* Emergent KPI Row */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border border-[#d8c7b8]/80 bg-white p-4 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.05)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#7b6558]">Cart Status</p>
            <p className="mt-1.5 text-xl font-bold text-[#1c1915]">{isBroadcasting ? "Live" : "Offline"}</p>
          </div>
          <div className="rounded-2xl border border-[#d8c7b8]/80 bg-white p-4 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.05)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#7b6558]">Listed Items</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#1c1915]">{items.length}</p>
          </div>
          <div className="rounded-2xl border border-[#d8c7b8]/80 bg-white p-4 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.05)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#7b6558]">Active OTPs</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#1c1915]">{activeReservations.length}</p>
          </div>
          <div className="rounded-2xl border border-[#d8c7b8]/80 bg-white p-4 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.05)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#7b6558]">Chats &amp; Calls</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#1c1915]">
              {threads.length} {unreadMessagesCount > 0 ? <span className="text-xs font-semibold text-amber-700">({unreadMessagesCount} new)</span> : null}
            </p>
          </div>
        </div>

        {/* Doorstep OTP Verification */}
        <section ref={otpSectionRef} className="scroll-mt-4 rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)] sm:p-7">
          <div className="flex items-start gap-3.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#1c1915] text-white">
              <KeyRound className="size-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#1c1915]">Verify Customer OTP at Doorstep</h2>
              <p className="mt-1 text-sm text-[#7b6558]">
                Ask the customer for their 4-digit reservation OTP to view their items and complete handover.
              </p>
            </div>
          </div>

          <form onSubmit={handleLookupOtp} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="Enter 4-digit OTP"
              className="min-h-12 flex-1 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-5 text-center text-xl font-bold tracking-[0.35em] text-[#1c1915] focus:border-[#1c1915] focus:outline-none"
            />
            <Button
              type="submit"
              disabled={otpLoading}
              className="min-h-12 rounded-full bg-[#1c1915] px-7 text-base font-semibold text-white hover:bg-[#332d26]"
            >
              {otpLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Check OTP
            </Button>
          </form>

          {otpError ? (
            <p className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{otpError}</p>
          ) : null}
          {otpSuccess ? (
            <p className="mt-3 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="size-4 shrink-0" />
              {otpSuccess}
            </p>
          ) : null}

          {otpLookupResults.length > 0 ? (
            <div className="mt-4 space-y-3">
              {otpLookupResults.map((res) => (
                <div key={res.id} className="rounded-2xl border border-[#d8c7b8] bg-[#faf7f2] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-[#1c1915]">
                        {res.quantity} {res.item_unit} × {res.item_name}
                      </p>
                      <p className="mt-0.5 text-sm text-[#7b6558]">
                        Customer: <span className="font-semibold text-[#1c1915]">{res.customer_name || "Customer"}</span>
                        {res.customer_phone ? ` · ${res.customer_phone}` : ""}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#5b4a40]">
                        ₹5 BlipOut reservation fee already paid · Collect ₹{((Number(res.item_price_paise || 0) * Number(res.quantity || 1)) / 100).toLocaleString("en-IN")} at doorstep
                      </p>
                    </div>
                    <Button
                      onClick={() => handleConfirmHandover(res.id)}
                      disabled={otpLoading}
                      className="min-h-11 rounded-full bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700"
                    >
                      Confirm &amp; Handover
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* Live Location & Manual Area Fallback */}
        <section ref={liveSectionRef} className="scroll-mt-4 rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)] sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#f3e7db] text-[#1c1915]">
                <RadioTower className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#1c1915]">Live Cart Location</h2>
                <p className="mt-1 text-sm text-[#7b6558]">
                  {isLoading
                    ? "Checking status…"
                    : isBroadcasting
                      ? "Your cart is LIVE — followers within 100m get notified automatically."
                      : "Your cart is currently offline."}
                </p>
              </div>
            </div>
            <Badge className={`rounded-full px-3 py-1 text-xs font-bold ${isBroadcasting ? "bg-emerald-100 text-emerald-800" : "bg-[#f3e7db] text-[#7b6558]"}`}>
              {isBroadcasting ? "LIVE" : "OFFLINE"}
            </Badge>
          </div>

          {coordinates ? (
            <div className="mt-4 space-y-3">
              <p className="flex items-center gap-2 rounded-2xl bg-[#faf7f2] px-4 py-3 text-sm text-[#5b4a40]">
                <MapPin className="size-4 shrink-0 text-[#1c1915]" />
                <span className="truncate">
                  GPS: {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}
                  {coordinates.updatedAt ? ` · Updated ${new Date(coordinates.updatedAt).toLocaleTimeString()}` : ""}
                </span>
              </p>
              <GoogleMap
                center={{ lat: coordinates.lat, lng: coordinates.lng }}
                zoom={15}
                markers={[{ lat: coordinates.lat, lng: coordinates.lng, title: `${displayName}'s Street Cart` }]}
                className="h-44 w-full rounded-2xl border border-[#d8c7b8]"
              />
            </div>
          ) : null}

          <Button
            className={`mt-4 min-h-12 w-full rounded-full text-base font-semibold ${isBroadcasting ? "bg-red-600 text-white hover:bg-red-700" : "bg-[#1c1915] text-white hover:bg-[#332d26]"}`}
            onClick={handleBroadcastToggle}
            disabled={isLoading || isSavingLocation}
          >
            {isSavingLocation ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            {isSavingLocation ? "Updating…" : isBroadcasting ? "Stop Sharing Location" : "Go Live with GPS"}
          </Button>

          <form onSubmit={handleSaveManualLocation} className="mt-5 grid gap-3 border-t border-[#d8c7b8]/60 pt-5 sm:grid-cols-2">
            <input
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Area / Locality (e.g. Main Market, Guntakal)"
              className="min-h-12 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915] focus:border-[#1c1915] focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Landmark / Street"
                className="min-h-12 flex-1 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915] focus:border-[#1c1915] focus:outline-none"
              />
              <Button type="submit" variant="outline" disabled={isSavingLocation} className="min-h-12 rounded-full border-[#d8c7b8] bg-white px-5 font-semibold text-[#1c1915] hover:bg-[#f3e7db]">
                Save Area
              </Button>
            </div>
          </form>

          {locationError ? (
            <p className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{locationError}</p>
          ) : null}
          {statusMessage ? (
            <p className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{statusMessage}</p>
          ) : null}
        </section>

        {/* Today's Offers / Specials */}
        <section className="rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)] sm:p-7">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-[#f3e7db] text-[#1c1915]">
              <Flame className="size-5 text-amber-600" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#1c1915]">Today&apos;s Offers &amp; Specials</h2>
              <p className="text-sm text-[#7b6558]">Highlight fresh deals so nearby customers spot them right away.</p>
            </div>
          </div>

          <form onSubmit={handleAddSpecial} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={specialDraft.name}
              onChange={(e) => setSpecialDraft((p) => ({ ...p, name: e.target.value }))}
              placeholder="Offer (e.g. Fresh Alphonso Mangoes 2kg)"
              className="min-h-11 flex-1 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-sm text-[#1c1915] focus:border-[#1c1915] focus:outline-none"
            />
            <input
              type="number"
              min="1"
              value={specialDraft.price}
              onChange={(e) => setSpecialDraft((p) => ({ ...p, price: e.target.value }))}
              placeholder="₹ Price"
              className="min-h-11 w-full rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-sm text-[#1c1915] focus:border-[#1c1915] focus:outline-none sm:w-32"
            />
            <Button type="submit" disabled={isSavingSpecials} className="min-h-11 rounded-full bg-[#1c1915] px-5 text-sm font-semibold text-white hover:bg-[#332d26]">
              Add Offer
            </Button>
          </form>

          {specialsMessage ? <p className="mt-2 text-xs font-medium text-emerald-700">{specialsMessage}</p> : null}

          {specials.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {specials.map((sp, idx) => (
                <div key={`${sp.name}-${idx}`} className="inline-flex items-center gap-2 rounded-full border border-[#d8c7b8] bg-[#faf7f2] py-1.5 pl-3.5 pr-2 text-xs font-semibold text-[#1c1915]">
                  <span>{sp.name}{sp.price != null ? ` · ₹${sp.price}` : ""}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSpecial(idx)}
                    className="grid size-6 place-items-center rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                    aria-label={`Delete offer ${sp.name}`}
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* Customer Chat & Voice Call Inbox */}
        <section ref={chatSectionRef} className="scroll-mt-4 rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-[#f3e7db] text-[#1c1915]">
                <MessageSquare className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#1c1915]">Customer Messages &amp; Voice Calls</h2>
                <p className="text-sm text-[#7b6558]">Reply to nearby shoppers or start a direct voice call.</p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {threads.length === 0 ? (
              <p className="rounded-2xl bg-[#faf7f2] p-5 text-center text-sm text-[#7b6558]">
                No customer messages yet. When someone messages or calls you, it appears here.
              </p>
            ) : (
              threads.map((th) => (
                <button
                  key={th.customer_user_id}
                  type="button"
                  onClick={() => setChatTarget({ id: th.customer_user_id, name: th.customer_name })}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#d8c7b8]/70 bg-[#faf7f2] p-4 text-left transition hover:bg-[#f3e7db]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-bold text-[#1c1915]">{th.customer_name}</p>
                      {Number(th.unread_count) > 0 ? (
                        <Badge className="rounded-full bg-[#1c1915] px-2 py-0.5 text-[10px] font-bold text-white">
                          {th.unread_count} new
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#7b6558]">
                      {th.message_type === "call_offer" ? "Incoming / recent voice call" : th.message_text}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1c1915] px-3.5 py-2 text-xs font-semibold text-white">
                    <Phone className="size-3" />
                    Open Chat
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Add & Manage Cart Items */}
        <section ref={stockSectionRef} className="scroll-mt-4 rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-[#f3e7db] text-[#1c1915]">
                <Package className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#1c1915]">My Cart Stock</h2>
                <p className="text-sm text-[#7b6558]">Add what you are selling today (e.g. 10 kg Tomatoes).</p>
              </div>
            </div>

            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-sm font-semibold text-[#1c1915] transition hover:bg-[#f3e7db]">
              {isScanningPhoto ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              <span>{isScanningPhoto ? "Processing photo…" : "Add product photo"}</span>
              <Sparkles className="size-3.5" aria-hidden="true" />
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={handlePhotoScan} aria-label="Add product photo and auto-fill details" />
            </label>
          </div>
          <p className="mt-2 text-sm text-[#7b6558]">Customers will see this photo with your item. AI can also fill in the item details.</p>

          <form onSubmit={handleAddItem} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              value={newItem.name}
              onChange={(e) => setNewItem((p) => ({ ...p, name: e.target.value }))}
              placeholder="Item name (e.g. Tomatoes)"
              className="min-h-12 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915] sm:col-span-2"
            />
            <select
              value={newItem.category}
              onChange={(e) => setNewItem((p) => ({ ...p, category: e.target.value }))}
              aria-label="Item category"
              className="min-h-12 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915]"
            >
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              step="0.5"
              value={newItem.priceRupees}
              onChange={(e) => setNewItem((p) => ({ ...p, priceRupees: e.target.value }))}
              placeholder="Price (₹)"
              className="min-h-12 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915]"
            />
            <div className="flex gap-2 sm:col-span-2 lg:col-span-2">
              <input
                type="number"
                min="0"
                value={newItem.stockQty}
                onChange={(e) => setNewItem((p) => ({ ...p, stockQty: e.target.value }))}
                placeholder="Qty"
                className="min-h-12 w-24 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915]"
              />
              <select
                value={newItem.unit}
                onChange={(e) => setNewItem((p) => ({ ...p, unit: e.target.value }))}
                aria-label="Item unit"
                className="min-h-12 flex-1 rounded-full border border-[#d8c7b8] bg-[#faf7f2] px-4 text-base text-[#1c1915]"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <Button
              type="submit"
              disabled={isAddingItem}
              className="min-h-12 rounded-full bg-[#1c1915] font-semibold text-white hover:bg-[#332d26] sm:col-span-2 lg:col-span-2"
            >
              {isAddingItem ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
              Add Item to Cart
            </Button>
          </form>

          {newItem.imageUrl ? (
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#faf7f2] p-3">
              <img src={newItem.imageUrl} alt={`${newItem.name || "Product"} photo preview`} className="size-16 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#1c1915]">Product photo ready</p>
                <p className="text-xs text-[#7b6558]">It will appear to customers after you add the item.</p>
              </div>
              <Button type="button" variant="outline" onClick={() => setNewItem((prev) => ({ ...prev, imageUrl: "" }))} className="min-h-10 rounded-full border-[#d8c7b8] px-3">
                Remove photo
              </Button>
            </div>
          ) : null}

          {itemError ? (
            <p className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{itemError}</p>
          ) : null}

          <div className="mt-5 space-y-3">
            {items.length === 0 ? (
              <p className="rounded-2xl bg-[#faf7f2] p-5 text-center text-sm text-[#7b6558]">
                No items added yet. Add a product photo or enter the item details above.
              </p>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d8c7b8]/70 bg-[#faf7f2] p-4"
                >
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={`${item.name} photo`} loading="lazy" className="size-16 rounded-xl object-cover" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[#1c1915]">{item.name}</p>
                    <p className="mt-0.5 text-sm text-[#7b6558]">
                      ₹{Number(item.priceRupees || 0).toLocaleString("en-IN")} / {item.unit} ·{" "}
                      <span className={item.stockQty > 0 ? "font-semibold text-emerald-700" : "font-semibold text-red-600"}>
                        {item.stockQty > 0 ? `${item.stockQty} ${item.unit} left` : "Out of stock"}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item, -1)}
                      className="grid size-10 place-items-center rounded-full border border-[#d8c7b8] bg-white text-[#1c1915] hover:bg-[#f3e7db]"
                      aria-label="Decrease stock"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="min-w-8 text-center text-sm font-bold text-[#1c1915]">{item.stockQty}</span>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item, 1)}
                      className="grid size-10 place-items-center rounded-full border border-[#d8c7b8] bg-white text-[#1c1915] hover:bg-[#f3e7db]"
                      aria-label="Increase stock"
                    >
                      <Plus className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="ml-1 grid size-10 place-items-center rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700"
                      aria-label="Delete item"
                      title="Delete item"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Active Reservations Queue */}
        <section ref={queueSectionRef} className="scroll-mt-4 rounded-3xl border border-[#d8c7b8]/80 bg-white p-5 shadow-[0_4px_20px_-2px_rgba(28,25,21,0.06)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#1c1915]">Customer Reservations ({activeReservations.length} active)</h2>
            <span className="text-xs font-semibold text-[#7b6558]">₹5 BlipOut fee per reservation</span>
          </div>
          {stopRequests.length > 0 ? (
            <div className="mt-4 rounded-2xl border border-[#d8c7b8] bg-[#faf7f2] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7b6558]">
                Nearby Stop Requests ({stopRequests.length})
              </p>
              <div className="mt-2 space-y-2">
                {stopRequests.map((req) => (
                  <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm">
                    <span className="font-semibold text-[#1c1915]">
                      {req.customer_name || "Nearby customer"} requested a stop
                    </span>
                    <span className="text-xs text-[#7b6558]">
                      {new Date(req.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-4 space-y-3">
            {reservations.length === 0 ? (
              <p className="rounded-2xl bg-[#faf7f2] p-5 text-center text-sm text-[#7b6558]">
                No reservations yet. Once you go live, nearby customers can reserve your items for ₹5.
              </p>
            ) : (
              reservations.map((res) => (
                <div key={res.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d8c7b8]/70 bg-[#faf7f2] p-4">
                  <div>
                    <p className="font-bold text-[#1c1915]">
                      {res.quantity} {res.item_unit} × {res.item_name}
                    </p>
                    <p className="mt-0.5 text-sm text-[#7b6558]">
                      {res.customer_name || "Customer"} · Collect ₹{((Number(res.item_price_paise || 0) * Number(res.quantity || 1)) / 100).toLocaleString("en-IN")} at door
                    </p>
                  </div>
                  <Badge className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${res.status === "fulfilled" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                    {res.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 px-2 pt-2 text-xs text-[#7b6558]">
          <span>BlipOut Thela Seller Workspace</span>
          <Link
            to={ROUTES.DELETE_ACCOUNT}
            className="inline-flex min-h-11 items-center font-semibold text-red-600 hover:underline"
          >
            Delete Account
          </Link>
        </footer>
      </div>

      <MobileBottomNav
        label="Thela seller quick navigation"
        activeId={activeNav}
        onSelect={scrollToSection}
        items={[
          { id: "otp", label: "OTP", icon: <KeyRound className="size-5" /> },
          { id: "live", label: "Live", icon: <RadioTower className="size-5" /> },
          { id: "stock", label: "Stock", icon: <Package className="size-5" /> },
          { id: "chat", label: unreadMessagesCount > 0 ? `Chat (${unreadMessagesCount})` : "Chat", icon: <MessageSquare className="size-5" /> },
          { id: "queue", label: `Queue (${activeReservations.length})`, icon: <CheckCircle2 className="size-5" /> },
        ]}
      />

      <ThelaChatCallModal
        open={Boolean(chatTarget)}
        onClose={() => {
          setChatTarget(null);
          loadWorkspace();
        }}
        mode="vendor"
        peerId={chatTarget?.id}
        peerName={chatTarget?.name}
      />
    </main>
  );
}
