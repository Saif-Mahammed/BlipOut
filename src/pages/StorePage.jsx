import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Navigation, MapPin, Radio, MessageCircleQuestion, Clock, Search, Phone, Lock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toProduct } from "@/lib/normalize";
import useLoad from "@/lib/useLoad";
import useNearbyStores, { cachedStore } from "@/lib/useNearbyStores";
import { Img, Btn, EmptyState, ErrorState } from "@/components/Primitives";
import { FavButton, OpenBadge, VendorBadge, FulfillmentBadge, ProductCard, StoreCover, directionsUrl } from "@/components/Cards";
import { SpecialsStrip } from "@/components/Specials";
import StoreReviews, { RatingChip } from "@/components/StoreReviews";
import ThelaItems from "@/components/ThelaItems";
import BackButton from "@/components/BackButton";
import ThelaChatCallModal from "@/components/thela/ThelaChatCallModal";

const AskStore = ({ s, contactAccess }) => {
  const { isAuthed } = useAuth();
  const { location } = useShop();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [thread, setThread] = useState([]);

  useEffect(() => {
    if (!isAuthed || !s?.id || !contactAccess.canContact) { setThread([]); return; }
    let alive = true;
    const load = () => {
      api.myStoreInquiries(s.id)
        .then((rows) => { if (alive) setThread(asList(rows, "inquiries")); })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 15000);
    return () => { alive = false; clearInterval(timer); };
  }, [isAuthed, s?.id, contactAccess.canContact]);

  const send = async () => {
    if (!isAuthed) return toast.error("Sign in to ask this store a question.");
    if (!contactAccess.canContact) return toast.error(contactAccess.reason || "Place an order with this store to send a question.");
    setBusy(true);
    try {
      const r = await api.createStoreInquiry(s.id, { question: q, latitude: location?.lat, longitude: location?.lng });
      setQ("");
      if (r?.id) setThread((prev) => [r, ...prev.filter((x) => x.id !== r.id)]);
      toast.success("Question sent to the store");
    } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  return (
    <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
      <p className="flex items-center gap-2 text-sm font-semibold text-[#22252A]"><MessageCircleQuestion className="h-4 w-4" />Ask Aria about this store</p>
      <p className="mt-1 text-sm text-[#6D7578]">{contactAccess.canContact ? "Aria answers from store catalog and hours. Stock questions are relayed without sharing your number." : !isAuthed ? "Sign in and place an order with this store to unlock messages and calls." : contactAccess.checked ? contactAccess.reason : "Checking whether you can contact this store…"}</p>
      <label htmlFor="ask-store" className="sr-only">Your question</label>
      <textarea id="ask-store" data-testid="ask-store-input" disabled={!contactAccess.canContact || busy} value={q} onChange={(e) => setQ(e.target.value)} maxLength={1000} rows={2} placeholder="Stock, timings, delivery…" className="mt-3 w-full rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-3 text-base outline-none focus:border-indigo-500 focus:bg-[#F7F8F7] disabled:opacity-60" />
      <Btn data-testid="ask-store-send" disabled={!contactAccess.canContact || busy || q.trim().length < 3} onClick={send} className="mt-2 h-10 w-full">{busy ? "Sending…" : contactAccess.canContact ? "Send question" : "Order to message store"}</Btn>
      {thread.length > 0 && (
        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
          {thread.slice(0, 5).map((item) => (
            <div key={item.id} data-testid="ask-store-answer" className="space-y-1.5 rounded-xl bg-[#E8ECEB] p-3 text-xs">
              <p className="font-semibold text-[#22252A]">You: <span className="font-normal text-[#353B3E]">{item.question}</span></p>
              {item.seller_reply ? (
                <p className="rounded-lg border border-[#CFD6D4] bg-[#E8ECEB]/80 px-2.5 py-2 font-medium text-emerald-900">
                  Store replied: {item.seller_reply}
                </p>
              ) : item.ai_reply ? (
                <p className="text-[#6D7578]">{item.ai_reply}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ThelaDirectChatCard = ({ s, onOpenChat }) => (
  <div className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
    <p className="flex items-center gap-2 text-sm font-semibold text-[#22252A]">
      <Phone className="h-4 w-4 text-[#4E5659]" />
      Chat or Call {s.name}
    </p>
    <p className="mt-1.5 text-xs leading-5 text-[#6D7578]">
      Message or voice-call this street cart directly to ask about today&apos;s fresh items, prices, or where they are stopping next.
    </p>
    <Btn data-testid="thela-aside-chat-call" onClick={onOpenChat} className="mt-3 h-11 w-full">
      <Phone className="h-4 w-4" />
      Open Cart Chat &amp; Call
    </Btn>
  </div>
);

const ThelaActions = ({ s, chatOpen, setChatOpen }) => {
  const { isAuthed } = useAuth();
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const uid = s.thelaUserId || s.id;

  useEffect(() => {
    if (!isAuthed || !uid) return;
    api.followingThelas().then((rows) => {
      const list = Array.isArray(rows) ? rows : Array.isArray(rows?.following) ? rows.following : [];
      if (list.some((r) => String(r.thela_user_id) === String(uid))) setFollowing(true);
    }).catch(() => {});
  }, [isAuthed, uid]);

  const follow = async () => {
    if (!isAuthed) return toast.error("Sign in to get 100m alerts for this street cart.");
    setBusy(true);
    try {
      if (following) {
        await api.unfollowThela(uid);
        setFollowing(false);
        toast.success("Stopped 100m alerts for this cart");
      } else {
        const coords = await new Promise((resolve) => {
          if (!navigator.geolocation) return resolve(null);
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 6000 },
          );
        });
        await api.followThela(uid, { ...(coords || {}), notifyRadiusMeters: 100 });
        setFollowing(true);
        toast.success("Subscribed — you'll be alerted when this cart is within 100m!");
      }
    } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  const stop = () => {
    if (!isAuthed) return toast.error("Sign in to request a stop.");
    if (!navigator.geolocation) return toast.error("Location isn't available on this device");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try { await api.requestThelaStop(uid, { latitude: coords.latitude, longitude: coords.longitude }); toast.success("Stop request sent"); }
      catch (e) { toast.error(errorMessage(e)); }
      setBusy(false);
    }, () => { setBusy(false); toast.error("Allow location access to request a stop."); }, { enableHighAccuracy: true, timeout: 15000 });
  };
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <Btn data-testid="thela-follow" variant="secondary" disabled={busy} onClick={follow} className="h-11 px-2 text-xs sm:px-3 sm:text-sm"><Radio className="h-4 w-4 shrink-0" />{following ? "100m Alerts On" : "Notify (100m)"}</Btn>
        <Btn data-testid="thela-stop" variant="secondary" disabled={busy} onClick={stop} className="h-11 px-2 text-xs sm:px-3 sm:text-sm"><MapPin className="h-4 w-4 shrink-0" />Request stop</Btn>
        <Btn data-testid="thela-chat-call" variant="secondary" onClick={() => {
          if (!isAuthed) return toast.error("Sign in to chat or call this cart.");
          setChatOpen(true);
        }} className="h-11 px-2 text-xs sm:px-3 sm:text-sm"><Phone className="h-4 w-4 shrink-0" />Chat / Call</Btn>
      </div>
      <ThelaChatCallModal open={chatOpen} onClose={() => setChatOpen(false)} mode="customer" peerId={uid} peerName={s.name} callNumber={s.callNumber} />
    </>
  );
};

const Products = ({ s, products }) => {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [showOutOfStock, setShowOutOfStock] = useState(false);
  const cats = useMemo(() => [...new Set((products.data || []).map((p) => p.category).filter(Boolean))], [products.data]);
  const matched = (products.data || []).filter((p) => (cat === "all" || p.category === cat) && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
  const inStockItems = matched.filter((p) => p.inStock !== false && Number(p.stockQty) > 0);
  const outOfStockItems = matched.filter((p) => p.inStock === false || Number(p.stockQty) <= 0);
  return (
    <section className="mt-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-lg font-semibold text-[#22252A]">Products {products.data && <span className="text-sm font-normal text-[#6D7578]">· {inStockItems.length} in stock</span>}</h2>
        <label className="flex h-10 items-center gap-2 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-3 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100 sm:w-72">
          <Search className="h-4 w-4 text-slate-400" /><span className="sr-only">Search this store</span>
          <input data-testid="store-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this store" className="w-full bg-transparent text-sm outline-none" />
        </label>
      </div>
      {cats.length > 1 && (
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {["all", ...cats].map((c) => (
            <button type="button" key={c} data-testid={`store-cat-${c}`} onClick={() => setCat(c)} className={`h-9 shrink-0 rounded-xl border px-3.5 text-xs font-semibold capitalize transition-colors ${cat === c ? "border-slate-900 bg-[#22252A] text-[#F7F8F7]" : "border-[#CFD6D4] bg-[#F7F8F7] text-[#4E5659] hover:border-indigo-300 hover:text-[#22252A]"}`}>{c === "all" ? "All" : c}</button>
          ))}
        </div>
      )}
      <div className="mt-4">
        {products.loading ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl bg-slate-200/70" />)}</div>
          : products.error ? <ErrorState testid="store-products-error" message={products.error} onRetry={products.reload} />
          : !inStockItems.length && !outOfStockItems.length ? <EmptyState testid="store-products-empty" title={q || cat !== "all" ? "Nothing matches" : "No products listed yet"} text={q ? "Try another word." : "Check back soon or ask the store."} />
          : !inStockItems.length ? <EmptyState testid="store-products-empty" title="Currently out of stock" text="Use the toggle below to view unavailable items." />
          : <div data-testid="store-product-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{inStockItems.map((p) => <ProductCard key={p.id} p={p} store={s} />)}</div>}
        {outOfStockItems.length > 0 && (
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setShowOutOfStock((v) => !v)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] px-4 text-xs font-semibold text-[#353B3E] hover:border-indigo-200 hover:text-[#22252A]"
            >
              {showOutOfStock ? "Hide" : "Show"} {outOfStockItems.length} out-of-stock {outOfStockItems.length === 1 ? "item" : "items"}
            </button>
            {showOutOfStock && (
              <div className="mt-3 grid grid-cols-2 gap-3 opacity-65 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
                {outOfStockItems.map((p) => <ProductCard key={p.id} p={p} store={s} />)}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default function StorePage() {
  const { storeId } = useParams();
  const stores = useNearbyStores();
  const { isAuthed, user } = useAuth();
  const { add, setCartOpen, location } = useShop();
  const [reviews, setReviews] = useState(false);
  const [thelaChatOpen, setThelaChatOpen] = useState(false);
  const [storeChatOpen, setStoreChatOpen] = useState(false);
  const [storeContactState, setStoreContactAccess] = useState({ checked: false, canContact: false, reason: "" });
  const s = (stores.data || []).find((x) => String(x.id) === String(storeId)) || cachedStore(storeId);
  const storeContactAccess = isAuthed && storeContactState.storeId === s?.id && storeContactState.userId === user?.id
    ? storeContactState
    : { checked: false, canContact: false, reason: "" };
  const thela = s?.vendorType === "thela";
  const products = useLoad(() => (s && !thela ? api.products({ storeId: s.id }).then((d) => asList(d, "products").map(toProduct)) : Promise.resolve([])), [s?.id, thela], Boolean(s && !thela));

  useEffect(() => {
    if (!isAuthed || !s?.id || thela) {
      setStoreContactAccess({ checked: false, canContact: false, reason: "" });
      return undefined;
    }
    let alive = true;
    const load = () => api.getStoreContactAccess(s.id)
      .then((res) => {
        if (alive) {
          setStoreContactAccess({
            storeId: s.id,
            userId: user?.id,
            checked: true,
            canContact: Boolean(res?.canContact),
            reason: res?.reason || "Calling and messaging are available only while you have an active, paid order with this store.",
          });
        }
      })
      .catch((error) => {
        if (alive) setStoreContactAccess({ storeId: s.id, userId: user?.id, checked: true, canContact: false, reason: `Could not check contact access. ${errorMessage(error)}` });
      });
    load();
    window.addEventListener("focus", load);
    const timer = window.setInterval(load, 15000);
    return () => { alive = false; window.removeEventListener("focus", load); window.clearInterval(timer); };
  }, [isAuthed, user?.id, s?.id, thela]);

  const handleOrderSpecial = async (special, matchedProduct) => {
    if (matchedProduct) {
      add(matchedProduct, s);
      setCartOpen(true);
      toast.success(`${matchedProduct.name} added to cart`);
      return;
    }
    if (!isAuthed) {
      toast.error("Sign in to order this special from the store.");
      return;
    }
    if (!storeContactAccess.canContact) {
      toast.info(storeContactAccess.reason || "Place an order with this store before sending a special request.");
      return;
    }
    try {
      await api.createStoreInquiry(s.id, {
        question: `Order request for Today's Special: ${special.name}${special.price != null ? ` (₹${special.price})` : ""}`,
        latitude: location?.lat,
        longitude: location?.lng,
      });
      toast.success(`Order request for "${special.name}" sent to ${s.name}!`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (!s) {
    if (stores.loading || (stores.hasLoc && !stores.data && !stores.error)) return <div className="mx-auto max-w-7xl px-4 pt-6"><Skeleton className="h-64 rounded-3xl bg-slate-200/70" /></div>;
    return (
      <div className="mx-auto max-w-2xl px-4 pb-28 pt-6">
        <BackButton />
        <div className="mt-4">{stores.error ? <ErrorState testid="store-error" message={stores.error} onRetry={stores.reload} />
          : <EmptyState testid="store-not-found" title="Store not available" text={stores.hasLoc ? "This store isn't listed near your current location." : "Set your location to see this store."} action={<Link to="/shop" className="mt-4 inline-block text-sm font-semibold text-[#22252A] underline-offset-4 hover:underline">Browse nearby stores</Link>} />}</div>
      </div>
    );
  }
  return (
    <div data-testid="store-page" className="mx-auto max-w-7xl px-4 pb-44 pt-3 sm:px-6 lg:px-8 lg:pb-24">
      <BackButton />
      <div className="relative mt-2 overflow-hidden rounded-xl bg-[#F7F8F7]">
        <Img src={s.image} name={s.name} className="aspect-[16/7] w-full sm:aspect-[16/5]" fallback={<StoreCover s={s} />} />
        <span className="absolute right-3 top-3"><OpenBadge open={s.isOpen} testid="store-page-open" /></span>
        {!thela && <FavButton id={s.id} className="absolute left-3 top-3" />}
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-3.5">
            {s.logo && (
              <img src={s.logo} alt={`${s.name} logo`} className="h-14 w-14 shrink-0 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] object-cover shadow-sm" />
            )}
            <h1 data-testid="store-page-name" className="min-w-0 break-words font-display text-2xl font-semibold tracking-tight text-[#22252A] sm:text-3xl">{s.name}</h1>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-[#6D7578]">
            {s.distance != null && <span className="font-medium text-[#353B3E]">{s.distance.toFixed(1)} km away</span>}
            {s.eta != null && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{s.eta} min</span>}
            <RatingChip s={s} onClick={() => setReviews(true)} />
            {s.address && <span className="w-full break-words text-xs sm:w-auto">{s.address}</span>}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <VendorBadge type={s.vendorType} testid="store-page-vendor" />
            <FulfillmentBadge deliveryEnabled={s.deliveryEnabled} testid="store-page-fulfillment" />
          </div>
          <SpecialsStrip s={s} max={6} testid="store-page-specials" products={products.data} onOrderSpecial={handleOrderSpecial} />
          <div className="mt-4 grid gap-2 sm:flex">
            {s.lat != null && <a data-testid="store-page-directions" href={directionsUrl(s.lat, s.lng)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#22252A] px-5 text-sm font-semibold text-[#F7F8F7] hover:bg-slate-800"><Navigation className="h-4 w-4" />Get directions</a>}
            {!thela && (
              <Btn
                data-testid="store-chat-call"
                variant="secondary"
                onClick={() => {
                  if (!isAuthed) return toast.error("Sign in and place an order to chat or call this store.");
                  if (!storeContactAccess.canContact) {
                    return toast.info(storeContactAccess.reason || "Calling and messaging are available only while you have an active, paid order with this store.");
                  }
                  setStoreChatOpen(true);
                }}
                className="h-11 px-5 text-sm"
              >
                {isAuthed && storeContactAccess.canContact ? (
                  <>
                    <Phone className="h-4 w-4 shrink-0" />
                    Chat / Call Store
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 shrink-0" />
                    Order to Chat &amp; Call
                  </>
                )}
              </Btn>
            )}
            {thela && <ThelaActions s={s} chatOpen={thelaChatOpen} setChatOpen={setThelaChatOpen} />}
          </div>
        </div>
      </div>
      <div className="mt-2 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">{thela ? (s.items?.length ? <ThelaItems thelas={[s]} title="Today's cart items" onReserved={stores.reload} /> : <div className="mt-8"><EmptyState testid="thela-no-items" title="Nothing on the cart right now" text="Follow this cart to get an alert when fresh items are posted." /></div>) : <Products s={s} products={products} />}</div>
        <aside className="mt-8 lg:mt-10">
          {thela ? (
            <ThelaDirectChatCard
              s={s}
              onOpenChat={() => {
                if (!isAuthed) return toast.error("Sign in to chat or call this cart.");
                setThelaChatOpen(true);
              }}
            />
          ) : (
            <AskStore key={s.id} s={s} contactAccess={storeContactAccess} />
          )}
        </aside>
      </div>
      {reviews && <StoreReviews store={s} open={reviews} onOpenChange={setReviews} />}
      {!thela && storeContactAccess.canContact && (
        <ThelaChatCallModal
          kind="store"
          open={storeChatOpen}
          onClose={() => setStoreChatOpen(false)}
          mode="customer"
          peerId={s.id}
          peerName={s.name}
        />
      )}
    </div>
  );
}
