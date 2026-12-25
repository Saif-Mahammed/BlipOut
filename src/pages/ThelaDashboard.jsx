import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Minus,
  Package,
  Pencil,
  Phone,
  PhoneIncoming,
  Plus,
  Radio,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, errorMessage } from "@/lib/api";
import { pickUser } from "@/lib/normalize";
import { openRazorpay } from "@/lib/razorpay";
import { playBeep, registerSpeechRec, startRingtone, stopRingtone } from "@/lib/voiceCall";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Shell, Kpi, Panel, ListSkeleton, when } from "@/components/Dash";
import { EmptyState, ErrorState, Img } from "@/components/Primitives";
import { directionsUrl } from "@/components/Cards";
import ThelaPin from "@/components/store/ThelaPin";
import StoreMap from "@/components/StoreMap";
import AccountDeletionZone from "@/components/AccountDeletionZone";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";

const UNITS = ["kg", "g", "piece", "dozen", "litre", "pack"];
const CATEGORIES = ["Vegetables", "Fruits", "Groceries", "Snacks", "Beverages", "Dairy", "Other"];

const UNIT_ALIASES = {
  kg: "kg", kilo: "kg", kilos: "kg", kilogram: "kg", kilograms: "kg",
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g",
  piece: "piece", pieces: "piece", pc: "piece", pcs: "piece",
  dozen: "dozen", dozens: "dozen",
  litre: "litre", litres: "litre", liter: "litre", liters: "litre", l: "litre",
  pack: "pack", packs: "pack", packet: "pack", packets: "pack",
};

const CATEGORY_HINTS = [
  [/tomato|potato|onion|carrot|spinach|palak|bhindi|okra|brinjal|coriander|chilli|ginger|garlic|cabbage|cauliflower|peas|beans|cucumber|radish|veg/i, "Vegetables"],
  [/apple|banana|mango|orange|grape|papaya|watermelon|guava|pomegranate|lemon|lime|fruit/i, "Fruits"],
  [/milk|curd|dahi|paneer|butter|cheese|ghee|dairy/i, "Dairy"],
  [/juice|tea|chai|coffee|lassi|soda|water|drink|nimbu/i, "Beverages"],
  [/samosa|chaat|pakora|chips|snack|biscuit|namkeen|vada|kachori/i, "Snacks"],
  [/rice|dal|atta|flour|oil|sugar|salt|spice|masala|grocery/i, "Groceries"],
];

function parseVoiceItemText(transcript, fallback = {}) {
  const raw = String(transcript || "").trim();
  if (!raw) return fallback;
  let working = raw;

  let priceRupees = fallback.priceRupees || "";
  const priceMatch = working.match(/(?:₹|rs\.?|rupees?|for|at|rate)\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|rupees?)/i);
  if (priceMatch) {
    priceRupees = priceMatch[1] || priceMatch[2];
    working = working.replace(priceMatch[0], " ");
  }

  let stockQty = fallback.stockQty || "10";
  let unit = fallback.unit || "kg";
  const qtyUnitMatch = working.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|kilograms?|g|gms?|grams?|pieces?|pcs?|dozens?|litres?|liters?|l|packs?|packets?)\b/i);
  if (qtyUnitMatch) {
    stockQty = String(Math.max(0, Math.round(Number(qtyUnitMatch[1]))));
    unit = UNIT_ALIASES[qtyUnitMatch[2].toLowerCase()] || unit;
    working = working.replace(qtyUnitMatch[0], " ");
  } else {
    const unitOnly = working.match(/\b(?:per|a|one)\s*(kg|kilo|gram|piece|dozen|litre|liter|pack|packet)\b/i);
    if (unitOnly) {
      unit = UNIT_ALIASES[unitOnly[1].toLowerCase()] || unit;
      working = working.replace(unitOnly[0], " ");
    }
  }

  const cleanedName = working
    .replace(/\b(add|item|stock|qty|quantity|price|rate|per|each|only|at|for|of|with|and|rupees?|rs)\b/gi, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const name = cleanedName
    ? cleanedName.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 80)
    : fallback.name || "";

  let category = fallback.category || "Vegetables";
  for (const [pattern, cat] of CATEGORY_HINTS) {
    if (pattern.test(raw)) {
      category = cat;
      break;
    }
  }

  return { ...fallback, name, priceRupees, stockQty, unit, category };
}

export default function ThelaDashboard() {
  const { user, updateUser, sessionError, retrySession } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = ["reservations", "stock", "messages", "map", "account"].includes(params.get("tab")) ? params.get("tab") : "reservations";
  const setTab = (t) => { setParams(t === "reservations" ? {} : { tab: t }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const [cartName, setCartName] = useState(user?.name || "");
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    if (user?.name) setCartName(user.name);
  }, [user?.name]);

  const handleSaveCartName = async (e) => {
    e.preventDefault();
    const clean = cartName.trim();
    if (clean.length < 2 || savingName) return;
    setSavingName(true);
    try {
      const saved = await api.updateProfile({ fullName: clean });
      const session = await api.session().catch(() => null);
      updateUser?.({ ...(pickUser(session) || pickUser(saved) || {}), name: clean, fullName: clean, full_name: clean });
      toast.success("Cart name updated across the app!");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingName(false);
    }
  };

  const [status, setStatus] = useState(null);
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [savingArea, setSavingArea] = useState(false);
  const [togglingLive, setTogglingLive] = useState(false);

  const [items, setItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [addingItem, setAddingItem] = useState(false);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [newItem, setNewItem] = useState({
    name: "",
    priceRupees: "",
    stockQty: "10",
    unit: "kg",
    category: "Vegetables",
    description: "",
    imageUrl: "",
  });

  const [reservations, setReservations] = useState([]);
  const seenReservationStatusRef = useRef(null);
  const [stopRequests, setStopRequests] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [activeChatCustomer, setActiveChatCustomer] = useState(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpResults, setOtpResults] = useState([]);
  const [otpBusy, setOtpBusy] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [voiceListeningTarget, setVoiceListeningTarget] = useState(null); // "new" | "edit" | null
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [passBusy, setPassBusy] = useState(false);

  const [workspaceError, setWorkspaceError] = useState("");
  const loadWorkspace = useCallback(async () => {
    setLoadingItems(true);
    try {
      const [statusRes, itemsRes, resRes, stopRes, inboxRes] = await Promise.all([
        api.thelaStatus(),
        api.thelaItems(),
        api.thelaReservations(),
        api.thelaStopRequests(),
        api.getThelaInbox(),
      ]);
      if (statusRes) {
        setStatus(statusRes);
        setArea(statusRes.area || "");
        setAddress(statusRes.address || "");
      }
      setItems(Array.isArray(itemsRes) ? itemsRes : []);
      const nextReservations = Array.isArray(resRes) ? resRes : [];
      seenReservationStatusRef.current = new Map(nextReservations.map((row) => [String(row.id), row.status]));
      setReservations(nextReservations);
      setStopRequests(Array.isArray(stopRes) ? stopRes : Array.isArray(stopRes?.data) ? stopRes.data : []);
      setInbox(Array.isArray(inboxRes) ? inboxRes : Array.isArray(inboxRes?.data) ? inboxRes.data : []);
      setWorkspaceError("");
    } catch (err) {
      setWorkspaceError(errorMessage(err));
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Continuous live GPS tracking while Thela is broadcasting
  const lastBroadcastRef = useRef({ lat: null, lng: null, at: 0 });
  useEffect(() => {
    if (!status?.isBroadcasting || !status?.hasActiveLivePass) return undefined;
    if (!navigator?.geolocation?.watchPosition) return undefined;

    const toRad = (v) => (v * Math.PI) / 180;
    const distMeters = (lat1, lon1, lat2, lon2) => {
      const dLat = toRad(lat2 - lat1);
      const dLon = toRad(lon2 - lon1);
      const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
      return 6371000 * 2 * Math.asin(Math.sqrt(h));
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) return;
        const prev = lastBroadcastRef.current;
        const now = Date.now();
        const moved = prev.lat == null ? Infinity : distMeters(prev.lat, prev.lng, nextLat, nextLng);
        // Send update if moved >= 8m or at least every 8s
        if (moved < 8 && now - prev.at < 8000) return;
        lastBroadcastRef.current = { lat: nextLat, lng: nextLng, at: now };
        api.updateThelaBroadcast({ isBroadcasting: true, lat: nextLat, lng: nextLng })
          .then((updated) => {
            if (updated) {
              setStatus((curr) => (curr ? { ...curr, ...updated, isBroadcasting: true } : curr));
            }
          })
          .catch(() => null);
      },
      () => null,
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 12000 },
    );

    return () => {
      try { navigator.geolocation.clearWatch(watchId); } catch { /* ignore */ }
    };
  }, [status?.isBroadcasting, status?.hasActiveLivePass]);

  const seenStopIdsRef = useRef(null);
  const seenInboxUnreadRef = useRef(null);
  const seenResIdsRef = useRef(null);
  const ringingForCallRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      Promise.all([
        api.thelaStopRequests().catch(() => null),
        api.getThelaInbox().catch(() => null),
        api.thelaReservations().catch(() => null),
      ]).then(([stopRes, inboxRes, resList]) => {
        if (stopRes) {
          const nextStops = Array.isArray(stopRes) ? stopRes : Array.isArray(stopRes?.data) ? stopRes.data : [];
          if (seenStopIdsRef.current) {
            const freshStops = nextStops.filter((s) => !seenStopIdsRef.current.has(s.id));
            if (freshStops.length > 0) {
              playBeep(784, 240);
              toast.info(`${freshStops[0].customer_name || "A customer"} wants you to stop!`);
            }
          }
          seenStopIdsRef.current = new Set(nextStops.map((s) => s.id));
          setStopRequests(nextStops);
        }
        if (inboxRes) {
          const nextInbox = Array.isArray(inboxRes) ? inboxRes : Array.isArray(inboxRes?.data) ? inboxRes.data : [];
          const nextMap = new Map(nextInbox.map((t) => [String(t.customer_user_id), Number(t.unread_count || 0)]));
          if (seenInboxUnreadRef.current) {
            const freshMsg = nextInbox.find((t) => {
              const prevCount = seenInboxUnreadRef.current.get(String(t.customer_user_id)) ?? 0;
              return Number(t.unread_count || 0) > prevCount && t.sender_role === "customer";
            });
            if (freshMsg && !freshMsg.has_active_call) {
              playBeep(880, 220);
              toast.info(`New message from ${freshMsg.customer_name || "Customer"}`);
            }
          }
          seenInboxUnreadRef.current = nextMap;
          setInbox(nextInbox);
        }
        if (resList) {
          const nextRes = Array.isArray(resList) ? resList : Array.isArray(resList?.data) ? resList.data : [];
          const previousStatuses = seenReservationStatusRef.current;
          const stockChanged = previousStatuses && nextRes.some((row) => previousStatuses.get(String(row.id)) !== row.status);
          if (seenResIdsRef.current) {
            const freshRes = nextRes.filter((r) => !seenResIdsRef.current.has(r.id));
            if (freshRes.length > 0) {
              playBeep(784, 240);
              toast.success(`New cart reservation from ${freshRes[0].customer_name || "Customer"}!`);
            }
          }
          seenResIdsRef.current = new Set(nextRes.map((r) => r.id));
          seenReservationStatusRef.current = new Map(nextRes.map((row) => [String(row.id), row.status]));
          setReservations(nextRes);
          if (stockChanged) {
            api.thelaItems().then((nextItems) => setItems(Array.isArray(nextItems) ? nextItems : [])).catch(() => null);
          }
        }
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const handleToggleLive = async () => {
    if (togglingLive) return;
    const nextLive = !status?.isBroadcasting;
    if (nextLive && !status?.hasActiveLivePass) {
      setPassModalOpen(true);
      return;
    }
    setTogglingLive(true);
    try {
      let coords = null;
      if (nextLive && navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 6000 },
          );
        });
      }
      const updated = await api.updateThelaBroadcast({
        isBroadcasting: nextLive,
        ...(coords || {}),
      });
      setStatus((prev) => ({ ...(prev || {}), ...(updated || {}), isBroadcasting: nextLive }));
      toast.success(nextLive ? "Your cart is LIVE! It stays live even if you lock your phone." : "Your cart is now offline.");
    } catch (err) {
      if (err?.response?.status === 402 || err?.response?.data?.code === "THELA_LIVE_PASS_REQUIRED") {
        setPassModalOpen(true);
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setTogglingLive(false);
    }
  };

  const handlePayDailyPass = async (method) => {
    if (passBusy) return;
    setPassBusy(true);
    try {
      let payload = { paymentMethod: "wallet" };
      if (method === "razorpay") {
        const order = await api.createThelaLivePassRazorpayOrder();
        const p = await openRazorpay(
          { ...order, id: order.razorpayOrderId, key: order.keyId, amount: order.amountPaise },
          { user, description: "BlipOut 24-hour Street Cart Live Pass (₹5)" },
        );
        payload = {
          paymentMethod: "razorpay",
          razorpayOrderId: p.razorpay_order_id,
          razorpayPaymentId: p.razorpay_payment_id,
          razorpaySignature: p.razorpay_signature,
        };
      }
      const passRes = await api.activateThelaLivePass(payload);
      setStatus((prev) => ({
        ...(prev || {}),
        hasActiveLivePass: true,
        livePassExpiresAt: passRes.livePassExpiresAt,
      }));
      setPassModalOpen(false);
      toast.success("₹5 Daily Pass active for 24 hours! Going live…");
      let coords = null;
      if (navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 6000 },
          );
        });
      }
      const updated = await api.updateThelaBroadcast({ isBroadcasting: true, ...(coords || {}) });
      setStatus((prev) => ({ ...(prev || {}), ...(updated || {}), isBroadcasting: true, hasActiveLivePass: true }));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPassBusy(false);
    }
  };

  const handleSaveArea = async (e) => {
    e.preventDefault();
    if (!area.trim() && !address.trim()) {
      toast.error("Enter your area or street name.");
      return;
    }
    setSavingArea(true);
    try {
      const updated = await api.updateThelaBroadcast({
        isBroadcasting: true,
        area: area.trim(),
        address: address.trim(),
      });
      setStatus((prev) => ({ ...(prev || {}), ...(updated || {}), isBroadcasting: true, area: area.trim(), address: address.trim() }));
      toast.success("Area saved and cart is live on the map!");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingArea(false);
    }
  };

  const handlePhotoScan = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setScanningPhoto(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.split(",")[1];
      setNewItem((p) => ({ ...p, imageUrl: dataUrl }));
      try {
        const detected = await api.analyzeProductImage(base64, file.type || "image/jpeg");
        if (detected) {
          setNewItem((p) => ({
            ...p,
            name: detected.name || p.name,
            priceRupees: detected.price ? String(detected.price) : p.priceRupees,
            category: CATEGORIES.includes(detected.category) ? detected.category : p.category,
            unit: UNITS.includes(detected.unit) ? detected.unit : p.unit,
            description: detected.description || p.description,
          }));
          toast.success("AI filled item details from photo!");
        }
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        setScanningPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!newItem.name.trim()) return toast.error("Enter an item name.");
    if (!newItem.priceRupees || Number(newItem.priceRupees) <= 0) return toast.error("Enter a valid price in ₹.");
    setAddingItem(true);
    try {
      const created = await api.createThelaItem({
        name: newItem.name.trim(),
        priceRupees: Number(newItem.priceRupees),
        stockQty: Math.max(0, Number(newItem.stockQty || 0)),
        unit: newItem.unit,
        category: newItem.category,
        description: newItem.description.trim(),
        imageUrl: newItem.imageUrl || null,
      });
      setItems((prev) => [created, ...prev]);
      setNewItem({ name: "", priceRupees: "", stockQty: "10", unit: "kg", category: "Vegetables", description: "", imageUrl: "" });
      toast.success("Item added to your cart!");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAddingItem(false);
    }
  };

  const handleAdjustStock = async (item, delta) => {
    const nextStock = Math.max(0, Number(item.stockQty || 0) + delta);
    try {
      const updated = await api.updateThelaItem(item.id, { stockQty: nextStock });
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleDeleteItem = async (itemId) => {
    try {
      await api.deleteThelaItem(itemId);
      setItems((prev) => prev.filter((x) => x.id !== itemId));
      if (editingItem?.id === itemId) setEditingItem(null);
      toast.success("Item removed.");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleSaveEditItem = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editingItem.name?.trim()) return toast.error("Enter an item name.");
    if (!editingItem.priceRupees || Number(editingItem.priceRupees) <= 0) return toast.error("Enter a valid price in ₹.");
    setSavingEdit(true);
    try {
      const updated = await api.updateThelaItem(editingItem.id, {
        name: editingItem.name.trim(),
        priceRupees: Number(editingItem.priceRupees),
        stockQty: Math.max(0, Number(editingItem.stockQty || 0)),
        unit: editingItem.unit,
        category: editingItem.category,
        description: String(editingItem.description || "").trim(),
      });
      setItems((prev) => prev.map((x) => (x.id === editingItem.id ? updated : x)));
      setEditingItem(null);
      toast.success("Cart item updated for all customers!");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleVoiceAutoFill = (target) => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error("Voice input is not supported in this browser. Try Chrome on Android or desktop.");
      return;
    }
    if (voiceListeningTarget) return;
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setVoiceListeningTarget(target);
    toast.info("Speak item details, e.g. '2 kg fresh tomatoes 40 rupees'");
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (target === "new") {
        setNewItem((prev) => parseVoiceItemText(transcript, prev));
      } else if (target === "edit") {
        setEditingItem((prev) => (prev ? parseVoiceItemText(transcript, prev) : prev));
      }
      toast.success(`Voice filled: "${transcript}"`);
    };
    rec.onerror = (event) => {
      const msg = event?.error === "not-allowed"
        ? "Microphone permission denied. Allow mic access in browser settings."
        : "Could not hear clearly. Please try again.";
      toast.error(msg);
    };
    rec.onend = () => setVoiceListeningTarget(null);
    try {
      registerSpeechRec(rec);
      rec.start();
    } catch {
      setVoiceListeningTarget(null);
      toast.error("Could not start microphone.");
    }
  };

  const handleAcknowledgeStop = async (stopId) => {
    try {
      await api.acknowledgeThelaStopRequest(stopId, "acknowledged");
      setStopRequests((prev) => prev.filter((r) => r.id !== stopId));
      toast.success("Stop request acknowledged!");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleLookupOtp = async (e) => {
    e.preventDefault();
    const clean = otpInput.trim();
    if (!/^\d{4,6}$/.test(clean)) return toast.error("Enter the 4-digit customer OTP.");
    setOtpBusy(true);
    setOtpResults([]);
    try {
      const rows = await api.lookupThelaOtp(clean);
      setOtpResults(Array.isArray(rows) ? rows : []);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setOtpBusy(false);
    }
  };

  const handleConfirmHandover = async (reservationId) => {
    setOtpBusy(true);
    try {
      await api.verifyThelaOtp(otpInput.trim(), reservationId);
      toast.success("Reservation verified & handed over!");
      setOtpResults([]);
      setOtpInput("");
      const [latest, latestItems] = await Promise.all([
        api.thelaReservations().catch(() => []),
        api.thelaItems().catch(() => []),
      ]);
      const nextReservations = Array.isArray(latest) ? latest : [];
      seenReservationStatusRef.current = new Map(nextReservations.map((row) => [String(row.id), row.status]));
      setReservations(nextReservations);
      setItems(Array.isArray(latestItems) ? latestItems : []);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setOtpBusy(false);
    }
  };

  const activeReservations = reservations.filter((r) => r.status === "reserved");
  const inStockCount = items.filter((i) => Number(i.stockQty || 0) > 0).length;
  const incomingCallThread = useMemo(() => {
    const cutoff = Date.now() - 60_000;
    return inbox.find(
      (t) => t.has_active_call || (t.message_type === "call_offer" && t.sender_role === "customer" && new Date(t.created_at).getTime() > cutoff),
    );
  }, [inbox]);
  const incomingCallThreadId = incomingCallThread?.customer_user_id || null;

  useEffect(() => {
    if (incomingCallThreadId && !activeChatCustomer) {
      ringingForCallRef.current = true;
      startRingtone();
      return () => {
        if (ringingForCallRef.current) {
          ringingForCallRef.current = false;
          stopRingtone();
        }
      };
    }
    if (ringingForCallRef.current) {
      ringingForCallRef.current = false;
      stopRingtone();
    }
    return undefined;
  }, [incomingCallThreadId, activeChatCustomer]);

  const mapCenter = useMemo(() => {
    if (Number.isFinite(status?.lat) && Number.isFinite(status?.lng)) {
      return { lat: status.lat, lng: status.lng };
    }
    return { lat: 15.1677, lng: 77.3769 }; // Guntakal default
  }, [status?.lat, status?.lng]);

  const mapStores = useMemo(() => {
    if (!Number.isFinite(status?.lat) || !Number.isFinite(status?.lng)) return [];
    return [{
      id: user?.id || "my-thela",
      name: user?.name || "Your Thela",
      vendorType: "thela",
      isOpen: Boolean(status?.isBroadcasting),
      lat: status.lat,
      lng: status.lng,
      locality: area || status?.area || "Live spot",
      specials: items.slice(0, 3).map((i) => ({ name: i.name, price: i.priceRupees })),
    }];
  }, [area, items, status?.area, status?.isBroadcasting, status?.lat, status?.lng, user?.id, user?.name]);

  if (workspaceError) {
    return (
      <Shell title="Street cart workspace" testid="page-thela">
        <ErrorState message={workspaceError} onRetry={loadWorkspace} />
      </Shell>
    );
  }

  return (
    <Shell
      glow
      testid="page-thela"
      title={user?.name || "Thela workspace"}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-2 text-sm text-[#4E5659]">
          <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold ${status?.isBroadcasting ? "bg-[#E8ECEB] text-[#2E7D4F] ring-1 ring-emerald-200" : "bg-[#DDE3E1] text-[#4E5659]"}`}>
            <Radio className="h-3 w-3" />
            {status?.isBroadcasting ? "Live on map" : "Offline"}
          </span>
          <span>Street cart · ₹1/item reservation &amp; OTP handover</span>
        </span>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="thela-go-live-btn"
            disabled={togglingLive || !status}
            onClick={handleToggleLive}
            className={`inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-sm transition disabled:opacity-60 ${
              status?.isBroadcasting
                ? "border border-emerald-300 bg-[#E8ECEB] text-emerald-800 hover:bg-emerald-100"
                : "bg-[#22252A] text-[#F7F8F7] hover:bg-indigo-600"
            }`}
          >
            {togglingLive ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span className={`h-2.5 w-2.5 rounded-full ${status?.isBroadcasting ? "bg-[#2E7D4F] animate-pulse" : "bg-orange-400"}`} />
            )}
            {status?.isBroadcasting ? "Live · Tap to Pause" : "Go Live"}
          </button>
          <Link to="/account" className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-4 text-sm font-semibold text-[#22252A] shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50/40">
            <Settings className="h-4 w-4 text-indigo-600" />
            Settings
          </Link>
        </div>
      }
    >
      {sessionError && (
        <div className="mt-6">
          <ErrorState testid="thela-session-error" message={sessionError} onRetry={retrySession} />
        </div>
      )}

      {incomingCallThread && !activeChatCustomer && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-[#E8ECEB] px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[#2E7D4F] text-[#F7F8F7]">
              <PhoneIncoming className="h-5 w-5 animate-pulse" />
            </span>
            <div>
              <p className="text-sm font-semibold text-emerald-950">Incoming voice call from {incomingCallThread.customer_name || "Customer"}</p>
              <p className="text-xs text-emerald-800">Tap Answer to speak with them directly.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveChatCustomer({ id: incomingCallThread.customer_user_id, name: incomingCallThread.customer_name || "Customer" })}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2E7D4F] px-4 text-xs font-semibold text-[#F7F8F7] hover:bg-emerald-700"
          >
            <Phone className="h-3.5 w-3.5" />
            Answer Call
          </button>
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi loading={loadingItems} label="Active reservations" value={activeReservations.length} hint="Awaiting doorstep OTP" />
        <Kpi loading={loadingItems} label="Items in stock" value={`${inStockCount} / ${items.length}`} hint="Visible when live" />
        <Kpi className="col-span-2 sm:col-span-1" loading={loadingItems} label="Location status" value={status?.isBroadcasting ? "Live" : "Offline"} hint={area || "Set area or GPS"} />
      </div>

      {tab === "reservations" && (
        <div className="mt-6 space-y-5">
          {stopRequests.length > 0 && (
            <Panel title="Nearby Stop Requests" meta={`${stopRequests.length} waiting`}>
              <div className="divide-y divide-[#CFD6D4]">
                {stopRequests.map((req) => (
                  <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div>
                      <p className="text-sm font-semibold text-[#22252A]">{req.customer_name || "Nearby Customer"} wants you to stop</p>
                      <p className="text-xs text-[#6D7578]">Requested {when(req.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {req.customer_lat != null && req.customer_lon != null && (
                        <a
                          href={directionsUrl(req.customer_lat, req.customer_lon)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-xs font-semibold text-[#22252A] hover:bg-[#DDE3E1]"
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#4E5659]" />
                          Directions
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAcknowledgeStop(req.id)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#22252A] px-3.5 text-xs font-semibold text-[#E8ECEB] hover:bg-[#2E333A]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Got it
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel title="Verify Customer OTP at Doorstep" meta="Ask customer for their 4-digit code">
            <div className="p-5">
              <form onSubmit={handleLookupOtp} className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/[^\d]/g, ""))}
                    placeholder="Enter 4-digit OTP"
                    className="h-12 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] pl-11 pr-4 text-center text-lg font-semibold tracking-[0.35em] text-[#22252A] outline-none placeholder:text-sm placeholder:font-medium placeholder:tracking-normal focus:border-slate-900"
                  />
                </div>
                <button type="submit" disabled={otpBusy} className="inline-flex h-12 items-center justify-center rounded-xl bg-[#22252A] px-6 text-sm font-semibold text-[#F7F8F7] hover:bg-slate-800 disabled:opacity-60">
                  {otpBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Check OTP
                </button>
              </form>

              {otpResults.length > 0 && (
                <div className="mt-4 space-y-3">
                  {otpResults.map((res) => (
                    <div key={res.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB]/70 p-4">
                      <div>
                        <p className="text-base font-semibold text-[#22252A]">{res.quantity} {res.item_unit} × {res.item_name}</p>
                        <p className="mt-0.5 text-sm text-[#4E5659]">
                          Customer: <span className="font-semibold text-[#22252A]">{res.customer_name || "Customer"}</span>
                          {res.customer_phone ? ` · ${res.customer_phone}` : ""}
                        </p>
                        <p className="mt-1 text-xs font-medium text-emerald-800">
                          ₹{Math.round(Number(res.reservation_fee_paise || 100) / 100)} BlipOut fee paid · Collect ₹{((Number(res.item_price_paise || 0) * Number(res.quantity || 1)) / 100).toLocaleString("en-IN")} at door
                        </p>
                      </div>
                      <button type="button" onClick={() => handleConfirmHandover(res.id)} disabled={otpBusy} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2E7D4F] px-5 text-sm font-semibold text-[#F7F8F7] hover:bg-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />Confirm &amp; Handover
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>

          <Panel title="Customer Reservations" meta="₹1/item BlipOut fee · OTP handover">
            {reservations.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No reservations yet" text="Add items in My Cart Stock and go live on the map so nearby customers can reserve them." />
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reservations.map((res) => (
                  <div key={res.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="font-semibold text-[#22252A]">{res.quantity} {res.item_unit} × {res.item_name}</p>
                      <p className="mt-0.5 text-sm text-[#6D7578]">
                        {res.customer_name || "Customer"} · Collect ₹{((Number(res.item_price_paise || 0) * Number(res.quantity || 1)) / 100).toLocaleString("en-IN")} · {when(res.created_at)}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase ${res.status === "fulfilled" ? "bg-[#E8ECEB] text-[#2E7D4F]" : "bg-[#FDF3DC] text-amber-700"}`}>
                      {res.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "stock" && (
        <div className="mt-6 space-y-5">
          <Panel
            title="Add Cart Item"
            meta={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleVoiceAutoFill("new")}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    voiceListeningTarget === "new"
                      ? "border-rose-300 bg-rose-50 text-rose-700"
                      : "border-[#BCC5C2] bg-[#E8ECEB] text-[#22252A] hover:bg-[#DDE3E1]"
                  }`}
                >
                  {voiceListeningTarget === "new" ? <MicOff className="h-3.5 w-3.5 animate-pulse" /> : <Mic className="h-3.5 w-3.5 text-[#4E5659]" />}
                  <span>{voiceListeningTarget === "new" ? "Listening…" : "Voice Auto-Fill"}</span>
                </button>
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#BCC5C2] bg-[#E8ECEB] px-3.5 py-1.5 text-xs font-semibold text-[#22252A] hover:bg-[#DDE3E1]">
                  {scanningPhoto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5 text-[#4E5659]" />}
                  <span>{scanningPhoto ? "AI Reading Photo…" : "AI Photo Auto-Fill"}</span>
                  <Sparkles className="h-3 w-3 text-[#C2620C]" />
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoScan} />
                </label>
              </div>
            }
          >
            <form onSubmit={handleAddItem} className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={newItem.name}
                onChange={(e) => setNewItem((p) => ({ ...p, name: e.target.value }))}
                placeholder="Item name (e.g. Fresh Tomatoes)"
                className="h-11 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-slate-900 sm:col-span-2"
              />
              <input
                type="number"
                min="1"
                step="0.5"
                value={newItem.priceRupees}
                onChange={(e) => setNewItem((p) => ({ ...p, priceRupees: e.target.value }))}
                placeholder="Price (₹)"
                className="h-11 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-slate-900"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  value={newItem.stockQty}
                  onChange={(e) => setNewItem((p) => ({ ...p, stockQty: e.target.value }))}
                  placeholder="Qty"
                  className="h-11 w-24 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-slate-900"
                />
                <select value={newItem.unit} onChange={(e) => setNewItem((p) => ({ ...p, unit: e.target.value }))} className="h-11 flex-1 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-slate-900">
                  {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <button type="submit" disabled={addingItem} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#22252A] px-5 text-sm font-semibold text-[#F7F8F7] hover:bg-slate-800 disabled:opacity-60 sm:col-span-2 lg:col-span-4">
                {addingItem ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add Item to Cart
              </button>
            </form>
          </Panel>

          <Panel title="Available Stock" meta={`${items.length} item${items.length === 1 ? "" : "s"}`}>
            <p className="px-5 pt-4 text-sm text-[#4E5659]">Confirmed reservations are held out of available stock. Handoff updates the reservation status without deducting the same items twice.</p>
            {loadingItems ? (
              <ListSkeleton rows={3} h="h-20" />
            ) : items.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={Package} title="No items on your cart yet" text="Use AI Photo Auto-Fill or add an item above." />
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {items.map((item) => (
                  <div key={item.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Img src={item.imageUrl || item.image_url || item.image} name={item.name} className="h-14 w-14 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#22252A]">{item.name}</p>
                        <p className="mt-0.5 text-sm text-[#6D7578]">
                          ₹{Number(item.priceRupees || 0).toLocaleString("en-IN")} / {item.unit} ·{" "}
                          <span className={item.stockQty > 0 ? "font-semibold text-[#2E7D4F]" : "font-semibold text-rose-600"}>
                            {item.stockQty > 0 ? `${item.stockQty} ${item.unit} left` : "Out of stock"}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => handleAdjustStock(item, -1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] text-[#22252A] hover:bg-[#DDE3E1]" aria-label="Decrease stock"><Minus className="h-4 w-4" /></button>
                        <span className="min-w-8 text-center text-sm font-bold tabular-nums text-[#22252A]">{item.stockQty}</span>
                        <button type="button" onClick={() => handleAdjustStock(item, 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] text-[#22252A] hover:bg-[#DDE3E1]" aria-label="Increase stock"><Plus className="h-4 w-4" /></button>
                        <button
                          type="button"
                          onClick={() => setEditingItem({
                            id: item.id,
                            name: item.name || "",
                            priceRupees: String(item.priceRupees ?? ""),
                            stockQty: String(item.stockQty ?? 0),
                            unit: item.unit || "kg",
                            category: item.category || "Vegetables",
                            description: item.description || "",
                          })}
                          className="ml-1 grid h-11 w-11 place-items-center rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] text-[#22252A] hover:bg-[#DDE3E1]"
                          aria-label="Edit item"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => handleDeleteItem(item.id)} className="grid h-11 w-11 place-items-center rounded-xl border border-rose-200 bg-[#F7F8F7] text-rose-600 hover:bg-rose-50" aria-label="Delete item"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>

                    {editingItem?.id === item.id && (
                      <form onSubmit={handleSaveEditItem} className="mt-3 grid gap-2.5 rounded-2xl border border-[#CFD6D4] bg-[#E8ECEB] p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="flex items-center justify-between sm:col-span-2 lg:col-span-4">
                          <span className="text-xs font-semibold text-[#6D7578]">Edit cart item</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleVoiceAutoFill("edit")}
                              className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold ${
                                voiceListeningTarget === "edit"
                                  ? "border-rose-300 bg-rose-50 text-rose-700"
                                  : "border-[#BCC5C2] bg-[#F7F8F7] text-[#22252A] hover:bg-[#DDE3E1]"
                              }`}
                            >
                              <Mic className="h-3 w-3 text-[#4E5659]" />
                              {voiceListeningTarget === "edit" ? "Listening…" : "Voice Fill"}
                            </button>
                            <button type="button" onClick={() => setEditingItem(null)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-[#CFD6D4]" aria-label="Close edit">
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={editingItem.name}
                          onChange={(e) => setEditingItem((p) => ({ ...p, name: e.target.value }))}
                          placeholder="Item name"
                          className="h-10 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-[#4E5659] sm:col-span-2"
                        />
                        <input
                          type="number"
                          min="1"
                          step="0.5"
                          value={editingItem.priceRupees}
                          onChange={(e) => setEditingItem((p) => ({ ...p, priceRupees: e.target.value }))}
                          placeholder="Price (₹)"
                          className="h-10 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-[#4E5659]"
                        />
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="0"
                            value={editingItem.stockQty}
                            onChange={(e) => setEditingItem((p) => ({ ...p, stockQty: e.target.value }))}
                            placeholder="Qty"
                            className="h-10 w-20 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-2.5 text-sm text-[#22252A] outline-none focus:border-[#4E5659]"
                          />
                          <select
                            value={editingItem.unit}
                            onChange={(e) => setEditingItem((p) => ({ ...p, unit: e.target.value }))}
                            className="h-10 flex-1 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-2.5 text-sm text-[#22252A] outline-none focus:border-[#4E5659]"
                          >
                            {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </div>
                        <select
                          value={editingItem.category}
                          onChange={(e) => setEditingItem((p) => ({ ...p, category: e.target.value }))}
                          className="h-10 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-[#4E5659]"
                        >
                          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <input
                          type="text"
                          value={editingItem.description}
                          onChange={(e) => setEditingItem((p) => ({ ...p, description: e.target.value }))}
                          placeholder="Short note (optional)"
                          className="h-10 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3 text-sm text-[#22252A] outline-none focus:border-[#4E5659] sm:col-span-2"
                        />
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#22252A] px-4 text-xs font-semibold text-[#E8ECEB] hover:bg-[#2E333A] disabled:opacity-60"
                        >
                          {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          Save Changes
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "map" && (
        <div className="mt-6 space-y-5">
          <Panel title="Your Live Cart Map" meta={status?.isBroadcasting ? "Broadcasting within 10 km" : "Go live to appear to buyers"}>
            <div className="p-4">
              <StoreMap center={mapCenter} stores={mapStores} onBrowse={() => setTab("stock")} />
            </div>
          </Panel>

          <Panel title="GPS & Area Controls" meta="Update your street spot">
            <div className="p-5">
              <ThelaPin store={{}} />
              <form onSubmit={handleSaveArea} className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input type="text" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area / Locality (e.g. Main Market)" className="h-11 w-full rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] pl-10 pr-3.5 text-sm outline-none focus:border-slate-900" />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street / Landmark" className="h-11 flex-1 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm outline-none focus:border-[#4E5659]" />
                  <button type="submit" disabled={savingArea} className="h-11 rounded-xl bg-[#22252A] px-5 text-sm font-semibold text-[#E8ECEB] hover:bg-[#2E333A] disabled:opacity-60">
                    {savingArea ? "Saving…" : "Save Area"}
                  </button>
                </div>
              </form>
            </div>
          </Panel>
        </div>
      )}

      {tab === "messages" && (
        <div className="mt-6 space-y-5">
          <Panel title="Customer Messages & Voice Calls" meta="Reply or call nearby customers directly">
            {inbox.length === 0 ? (
              <EmptyState title="No customer messages yet" text="When a customer chats or calls your street cart, their thread appears here." />
            ) : (
              <div className="divide-y divide-slate-100">
                {inbox.map((thread) => (
                  <div key={thread.customer_user_id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#22252A]">{thread.customer_name || "Customer"}</p>
                      <p className="truncate text-xs text-[#6D7578]">
                        {thread.message_text || (thread.message_type?.startsWith("call_") ? "Voice call activity" : "New message")}
                        {thread.created_at ? ` · ${when(thread.created_at)}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveChatCustomer({ id: thread.customer_user_id, name: thread.customer_name || "Customer" })}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#22252A] px-4 text-xs font-semibold text-[#F7F8F7] hover:bg-slate-800"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <Phone className="h-3.5 w-3.5" />
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "account" && (
        <div className="mt-6 space-y-5">
          <Panel title="Cart Display Name" meta="Shown to nearby customers on the map">
            <form onSubmit={handleSaveCartName} className="flex flex-col gap-3 p-5 sm:flex-row">
              <input
                type="text"
                value={cartName}
                onChange={(e) => setCartName(e.target.value)}
                placeholder="Your street cart name"
                className="h-11 w-full shrink-0 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-slate-900 sm:flex-1"
              />
              <button type="submit" disabled={savingName || cartName.trim().length < 2} className="h-11 rounded-xl bg-[#22252A] px-5 text-sm font-semibold text-[#F7F8F7] hover:bg-slate-800 disabled:opacity-50">
                {savingName ? "Saving…" : "Save Name"}
              </button>
            </form>
          </Panel>
          <AccountDeletionZone accountLabel="Thela account" />
        </div>
      )}

      <ThelaChatCallModal
        open={Boolean(activeChatCustomer)}
        onClose={() => { setActiveChatCustomer(null); loadWorkspace(); }}
        mode="vendor"
        peerId={activeChatCustomer?.id}
        peerName={activeChatCustomer?.name || "Customer"}
      />

      <Dialog open={passModalOpen} onOpenChange={setPassModalOpen}>
        <DialogContent className="max-w-sm rounded-2xl border-[#CFD6D4] bg-[#E8ECEB]">
          <DialogHeader>
            <DialogTitle className="text-[#22252A]">Go Live for 24 Hours · ₹5</DialogTitle>
            <DialogDescription className="text-[#6D7578]">
              Pay the ₹5 daily pass to show your street cart on the customer map for the next 24 hours.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 space-y-2.5">
            <button
              type="button"
              disabled={passBusy}
              onClick={() => handlePayDailyPass("razorpay")}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-[#22252A] px-4 text-sm font-semibold text-[#E8ECEB] hover:bg-[#2E333A] disabled:opacity-60"
            >
              {passBusy ? "Opening payment…" : "Pay ₹5 with Razorpay"}
            </button>
            <button
              type="button"
              disabled={passBusy}
              onClick={() => handlePayDailyPass("wallet")}
              className="flex h-12 w-full items-center justify-center rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-4 text-sm font-semibold text-[#22252A] hover:bg-[#DDE3E1] disabled:opacity-60"
            >
              Pay ₹5 from BlipOut Wallet
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
