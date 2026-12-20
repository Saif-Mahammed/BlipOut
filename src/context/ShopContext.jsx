import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api, asList, errorMessage } from "@/lib/api";
import { pickBalance } from "@/lib/normalize";
import { useAuth } from "@/context/AuthContext";

const FAV_KEY = "blipout_favs";
const NOTE_KEY = "blipout_notes";
const LOC_KEY = "blipout_location";
const CART_KEY = "blipout_cart";
const Ctx = createContext(null);
export const useShop = () => useContext(Ctx);

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };

export function ShopProvider({ children }) {
  const { isAuthed, role, user } = useAuth();
  const [location, setLocationState] = useState(() => read(LOC_KEY, null));
  const [cart, setCart] = useState(() => read(CART_KEY, {}));
  const [search, setSearch] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [wallet, setWallet] = useState(null);

  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);

  // Hydrate location & cart from backend if localStorage was cleared on device
  useEffect(() => {
    if (!isAuthed || !user) return;
    if (!read(LOC_KEY, null)) {
      const saved = user.savedLocations?.[0] || user.addresses?.[0];
      if (saved && Number.isFinite(Number(saved.lat ?? saved.latitude)) && Number.isFinite(Number(saved.lng ?? saved.longitude))) {
        const restored = {
          lat: Number(saved.lat ?? saved.latitude),
          lng: Number(saved.lng ?? saved.longitude),
          label: saved.label || saved.locality || saved.city || "Saved location",
        };
        localStorage.setItem(LOC_KEY, JSON.stringify(restored));
        setLocationState(restored);
      }
    }
    if (role === "customer" && Object.keys(read(CART_KEY, {})).length === 0) {
      api.getCart().then((res) => {
        if (res?.enabled === false) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        if (!items.length) return;
        const next = {};
        items.forEach((item) => {
          const pid = item.product_id || item.productId;
          if (!pid) return;
          next[pid] = {
            product: {
              id: pid,
              storeId: item.store_id || item.storeId,
              storeName: item.store_name || item.storeName || "Store",
              name: item.product_name || item.name || "Item",
              price: Number(item.unit_price_snapshot ?? item.price ?? 0),
              image: item.image_url || item.imageUrl || null,
            },
            qty: Number(item.quantity || 1),
          };
        });
        if (Object.keys(next).length) setCart(next);
      }).catch(() => {});
    }
  }, [isAuthed, role, user]);

  const [favs, setFavs] = useState(() => read(FAV_KEY, []));
  useEffect(() => { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); }, [favs]);
  useEffect(() => {
    if (!isAuthed || !role || ["store_owner", "thela_vendor"].includes(role)) return;
    api.favorites().then((d) => {
      const ids = asList(d, "favorites", "stores").map((x) => String(typeof x === "object" ? x.store_id ?? x.id ?? x._id : x));
      setFavs((f) => [...new Set([...ids, ...f])]);
    }).catch((error) => toast.error(errorMessage(error)));
  }, [isAuthed, role]);
  const [localNotes, setLocalNotes] = useState(() => read(NOTE_KEY, []).filter((n) => Date.now() - new Date(n.createdAt) < 864e5));
  useEffect(() => { localStorage.setItem(NOTE_KEY, JSON.stringify(localNotes.slice(0, 30))); }, [localNotes]);
  const pushNote = useCallback((n) => setLocalNotes((l) => (l.some((x) => x.id === n.id) ? l : [{ read: false, createdAt: new Date().toISOString(), ...n }, ...l])), []);
  const markLocalRead = () => setLocalNotes((l) => l.map((n) => ({ ...n, read: true })));
  const toggleFav = async (id) => {
    const on = !favs.includes(id);
    if (!isAuthed) { toast.error("Sign in to save favourites to your account."); return; }
    try {
      try {
        await (on ? api.addFavorite(id) : api.removeFavorite(id));
      } catch {
        await (on ? api.followThela(id) : api.unfollowThela(id));
      }
      setFavs((f) => (on ? [...f, id] : f.filter((x) => x !== id)));
      toast.success(on ? "Saved to favourites" : "Removed from favourites");
    } catch (error) { toast.error(errorMessage(error)); }
  };

  const setLocation = (l) => { localStorage.setItem(LOC_KEY, JSON.stringify(l)); setLocationState(l); };

  const refreshWallet = useCallback(() => {
    if (!isAuthed || !role || ["store_owner", "thela_vendor"].includes(role)) { setWallet(null); return Promise.resolve(); }
    return api.wallet().then((d) => setWallet(pickBalance(d))).catch((error) => { setWallet(null); toast.error(errorMessage(error)); });
  }, [isAuthed, role]);
  useEffect(() => { refreshWallet(); }, [refreshWallet]);

  const setQty = useCallback((product, qty, store) =>
    setCart((c) => {
      const next = { ...c };
      const hasStock = product.stockQty !== undefined && product.stockQty !== null && Number.isFinite(Number(product.stockQty));
      const maxQty = hasStock ? Math.max(0, Math.floor(Number(product.stockQty))) : Number.MAX_SAFE_INTEGER;
      const safeQty = Math.min(Math.floor(Number(qty) || 0), maxQty);
      if (safeQty <= 0) delete next[product.id];
      else next[product.id] = {
        product: { ...product, storeName: product.storeName || store?.name || null, storeDelivery: store?.deliveryEnabled ?? product.storeDelivery ?? false, legalDisclosure: store?.legalDisclosure || product.legalDisclosure || null },
        qty: safeQty,
      };
      return next;
    }), []);

  const lines = Object.values(cart);
  const groups = useMemo(() => {
    const g = {};
    lines.forEach((l) => {
      const k = l.product.storeId || "store";
      (g[k] ||= { storeId: k, storeName: l.product.storeName || "Store", legalDisclosure: l.product.legalDisclosure || null, deliveryEnabled: false, lines: [], subtotal: 0 });
      g[k].lines.push(l);
      g[k].subtotal += l.qty * l.product.price;
      if (l.product.storeDelivery === true) g[k].deliveryEnabled = true;
    });
    return Object.values(g);
  }, [lines]);

  const value = {
    location, setLocation, locationOpen, setLocationOpen,
    search, setSearch, cartOpen, setCartOpen, topupOpen, setTopupOpen,
    wallet, refreshWallet, favs, toggleFav, localNotes, pushNote, markLocalRead,
    cart, setQty, groups,
    count: lines.reduce((s, l) => s + l.qty, 0),
    total: lines.reduce((s, l) => s + l.qty * l.product.price, 0),
    clearCart: () => setCart({}),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
