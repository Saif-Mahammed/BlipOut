import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Minus,
  Package,
  Phone,
  Plus,
  Radio,
  Settings,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, errorMessage } from "@/lib/api";
import { pickUser } from "@/lib/normalize";
import { Shell, Kpi, Panel, SubTabs, when } from "@/components/Dash";
import { EmptyState, ErrorState, Img } from "@/components/Primitives";
import ThelaPin from "@/components/store/ThelaPin";
import StoreMap from "@/components/StoreMap";
import AccountDeletionZone from "@/components/AccountDeletionZone";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";

const UNITS = ["kg", "g", "piece", "dozen", "litre", "pack"];
const CATEGORIES = ["Vegetables", "Fruits", "Groceries", "Snacks", "Beverages", "Dairy", "Other"];

export default function ThelaDashboard() {
  const { user, updateUser, sessionError, retrySession } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = ["reservations", "stock", "map", "account"].includes(params.get("tab")) ? params.get("tab") : "reservations";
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
  const [inbox, setInbox] = useState([]);
  const [activeChatCustomer, setActiveChatCustomer] = useState(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpResults, setOtpResults] = useState([]);
  const [otpBusy, setOtpBusy] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const [statusRes, itemsRes, resRes, inboxRes] = await Promise.all([
        api.thelaStatus().catch(() => null),
        api.thelaItems().catch(() => []),
        api.thelaReservations().catch(() => []),
        api.getThelaInbox().catch(() => []),
      ]);
      if (statusRes) {
        setStatus(statusRes);
        setArea(statusRes.area || "");
        setAddress(statusRes.address || "");
      }
      setItems(Array.isArray(itemsRes) ? itemsRes : []);
      setReservations(Array.isArray(resRes) ? resRes : []);
      setInbox(Array.isArray(inboxRes) ? inboxRes : Array.isArray(inboxRes?.data) ? inboxRes.data : []);
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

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
      toast.success("Item removed.");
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
      const latest = await api.thelaReservations().catch(() => []);
      setReservations(Array.isArray(latest) ? latest : []);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setOtpBusy(false);
    }
  };

  const activeReservations = reservations.filter((r) => r.status === "reserved");
  const inStockCount = items.filter((i) => Number(i.stockQty || 0) > 0).length;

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

  return (
    <Shell
      testid="page-thela"
      title={user?.name || "Thela workspace"}
      subtitle={
        <span className="inline-flex items-center gap-2 text-sm text-slate-500">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status?.isBroadcasting ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
            <Radio className="h-3 w-3" />
            {status?.isBroadcasting ? "Live on map" : "Offline"}
          </span>
          <span>Street cart · ₹5 reservations &amp; OTP handover</span>
        </span>
      }
      actions={
        <Link to="/account" className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#E5DDD0] bg-white px-4 text-sm font-semibold text-[#1C1915] shadow-card transition hover:border-[#D8CBB8] hover:bg-[#F3EEE6]">
          <Settings className="h-4 w-4 text-[#7C5E3C]" />
          Account settings
        </Link>
      }
    >
      {sessionError && (
        <div className="mt-6">
          <ErrorState testid="thela-session-error" message={sessionError} onRetry={retrySession} />
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi label="Active reservations" value={activeReservations.length} hint="Awaiting doorstep OTP" />
        <Kpi label="Items in stock" value={`${inStockCount} / ${items.length}`} hint="Visible when live" />
        <Kpi className="col-span-2 sm:col-span-1" label="Location status" value={status?.isBroadcasting ? "Live" : "Offline"} hint={area || "Set area or GPS"} />
      </div>

      <div className="sticky top-[61px] z-30 -mx-4 mt-6 border-b border-[#E5DDD0] bg-[#FAF7F2]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-3">
        <SubTabs
          prefix="thela-tab"
          value={tab}
          onChange={setTab}
          tabs={[
            ["reservations", "OTP & Reservations", activeReservations.length],
            ["stock", "My Cart Stock", items.length],
            ["messages", "Chat & Calls", inbox.length || null],
            ["map", "Live Map & Area", null],
            ["account", "Account", null],
          ]}
        />
      </div>

      {tab === "reservations" && (
        <div className="mt-6 space-y-5">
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
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-center text-lg font-semibold tracking-[0.35em] text-slate-900 outline-none placeholder:text-sm placeholder:font-medium placeholder:tracking-normal focus:border-slate-900"
                  />
                </div>
                <button type="submit" disabled={otpBusy} className="inline-flex h-12 items-center justify-center rounded-xl bg-slate-900 px-6 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
                  {otpBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Check OTP
                </button>
              </form>

              {otpResults.length > 0 && (
                <div className="mt-4 space-y-3">
                  {otpResults.map((res) => (
                    <div key={res.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                      <div>
                        <p className="text-base font-semibold text-slate-900">{res.quantity} {res.item_unit} × {res.item_name}</p>
                        <p className="mt-0.5 text-sm text-slate-600">
                          Customer: <span className="font-semibold text-slate-900">{res.customer_name || "Customer"}</span>
                          {res.customer_phone ? ` · ${res.customer_phone}` : ""}
                        </p>
                        <p className="mt-1 text-xs font-medium text-emerald-800">
                          ₹5 BlipOut fee paid · Collect ₹{((Number(res.item_price_paise || 0) * Number(res.quantity || 1)) / 100).toLocaleString("en-IN")} at door
                        </p>
                      </div>
                      <button type="button" onClick={() => handleConfirmHandover(res.id)} disabled={otpBusy} className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />Confirm &amp; Handover
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>

          <Panel title="Customer Reservations" meta="₹5 BlipOut fee per reservation">
            {reservations.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No reservations yet" text="Add items in My Cart Stock and go live on the map so nearby customers can reserve them." />
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reservations.map((res) => (
                  <div key={res.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="font-semibold text-slate-900">{res.quantity} {res.item_unit} × {res.item_name}</p>
                      <p className="mt-0.5 text-sm text-slate-500">
                        {res.customer_name || "Customer"} · Collect ₹{((Number(res.item_price_paise || 0) * Number(res.quantity || 1)) / 100).toLocaleString("en-IN")} · {when(res.created_at)}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase ${res.status === "fulfilled" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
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
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#D8CBB8] bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-semibold text-[#1C1915] hover:bg-[#F3EEE6]">
                {scanningPhoto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5 text-[#7C5E3C]" />}
                <span>{scanningPhoto ? "AI Reading Photo…" : "AI Photo Auto-Fill"}</span>
                <Sparkles className="h-3 w-3 text-[#C2620C]" />
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoScan} />
              </label>
            }
          >
            <form onSubmit={handleAddItem} className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={newItem.name}
                onChange={(e) => setNewItem((p) => ({ ...p, name: e.target.value }))}
                placeholder="Item name (e.g. Fresh Tomatoes)"
                className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-slate-900 sm:col-span-2"
              />
              <input
                type="number"
                min="1"
                step="0.5"
                value={newItem.priceRupees}
                onChange={(e) => setNewItem((p) => ({ ...p, priceRupees: e.target.value }))}
                placeholder="Price (₹)"
                className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-slate-900"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  value={newItem.stockQty}
                  onChange={(e) => setNewItem((p) => ({ ...p, stockQty: e.target.value }))}
                  placeholder="Qty"
                  className="h-11 w-24 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
                <select value={newItem.unit} onChange={(e) => setNewItem((p) => ({ ...p, unit: e.target.value }))} className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900">
                  {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <button type="submit" disabled={addingItem} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 sm:col-span-2 lg:col-span-4">
                {addingItem ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add Item to Cart
              </button>
            </form>
          </Panel>

          <Panel title="Current Stock" meta={`${items.length} item${items.length === 1 ? "" : "s"}`}>
            {loadingItems ? (
              <ListSkeleton rows={3} h="h-20" />
            ) : items.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={Package} title="No items on your cart yet" text="Use AI Photo Auto-Fill or add an item above." />
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {items.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <Img src={item.imageUrl || item.image_url || item.image} name={item.name} className="h-14 w-14 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="mt-0.5 text-sm text-slate-500">
                        ₹{Number(item.priceRupees || 0).toLocaleString("en-IN")} / {item.unit} ·{" "}
                        <span className={item.stockQty > 0 ? "font-semibold text-emerald-700" : "font-semibold text-rose-600"}>
                          {item.stockQty > 0 ? `${item.stockQty} ${item.unit} left` : "Out of stock"}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => handleAdjustStock(item, -1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#D8CBB8] bg-white text-[#1C1915] hover:bg-[#F3EEE6]" aria-label="Decrease stock"><Minus className="h-4 w-4" /></button>
                      <span className="min-w-8 text-center text-sm font-bold tabular-nums text-[#1C1915]">{item.stockQty}</span>
                      <button type="button" onClick={() => handleAdjustStock(item, 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#D8CBB8] bg-white text-[#1C1915] hover:bg-[#F3EEE6]" aria-label="Increase stock"><Plus className="h-4 w-4" /></button>
                      <button type="button" onClick={() => handleDeleteItem(item.id)} className="ml-1 grid h-11 w-11 place-items-center rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50" aria-label="Delete item"><Trash2 className="h-4 w-4" /></button>
                    </div>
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
                  <input type="text" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area / Locality (e.g. Main Market)" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm outline-none focus:border-slate-900" />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street / Landmark" className="h-11 flex-1 rounded-xl border border-[#D8CBB8] bg-white px-3.5 text-sm outline-none focus:border-[#7C5E3C]" />
                  <button type="submit" disabled={savingArea} className="h-11 rounded-xl bg-[#1C1915] px-5 text-sm font-semibold text-[#FAF7F2] hover:bg-[#332D26] disabled:opacity-60">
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
                      <p className="truncate text-sm font-semibold text-slate-900">{thread.customer_name || "Customer"}</p>
                      <p className="truncate text-xs text-slate-500">
                        {thread.message_text || (thread.message_type?.startsWith("call_") ? "Voice call activity" : "New message")}
                        {thread.created_at ? ` · ${when(thread.created_at)}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveChatCustomer({ id: thread.customer_user_id, name: thread.customer_name || "Customer" })}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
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
                className="h-11 w-full shrink-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-slate-900 sm:flex-1"
              />
              <button type="submit" disabled={savingName || cartName.trim().length < 2} className="h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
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
    </Shell>
  );
}
