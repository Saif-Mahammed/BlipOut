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

const AskStore = ({ s }) => {
  const { isAuthed } = useAuth();
  const { location } = useShop();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [thread, setThread] = useState([]);

  useEffect(() => {
    if (!isAuthed || !s?.id) { setThread([]); return; }
    let alive = true;
    const load = () => {
      api.myStoreInquiries(s.id)
        .then((rows) => { if (alive) setThread(asList(rows, "inquiries")); })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 15000);
    return () => { alive = false; clearInterval(timer); };
  }, [isAuthed, s?.id]);

  const send = async () => {
    if (!isAuthed) return toast.error("Sign in to ask this store a question.");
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><MessageCircleQuestion className="h-4 w-4" />Ask Aria about this store</p>
      <p className="mt-1 text-xs text-slate-500">Aria answers first from store catalog &amp; hours. Stock questions are relayed without sharing your number.</p>
      <label htmlFor="ask-store" className="sr-only">Your question</label>
      <textarea id="ask-store" data-testid="ask-store-input" value={q} onChange={(e) => setQ(e.target.value)} maxLength={1000} rows={2} placeholder="Stock, timings, delivery…" className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-slate-400 focus:bg-white" />
      <Btn data-testid="ask-store-send" disabled={busy || q.trim().length < 3} onClick={send} className="mt-2 h-10 w-full">{busy ? "Sending…" : "Send question"}</Btn>
      {thread.length > 0 && (
        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
          {thread.slice(0, 5).map((item) => (
            <div key={item.id} data-testid="ask-store-answer" className="space-y-1.5 rounded-xl bg-[#FAF7F2] p-3 text-xs">
              <p className="font-semibold text-slate-900">You: <span className="font-normal text-slate-700">{item.question}</span></p>
              {item.seller_reply ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-2 font-medium text-emerald-900">
                  Store replied: {item.seller_reply}
                </p>
              ) : item.ai_reply ? (
                <p className="text-slate-500">{item.ai_reply}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ThelaDirectChatCard = ({ s, onOpenChat }) => (
  <div className="rounded-2xl border border-[#E5DDD0] bg-white p-4 shadow-card">
    <p className="flex items-center gap-2 text-sm font-semibold text-[#1C1915]">
      <Phone className="h-4 w-4 text-[#7C5E3C]" />
      Chat or Call {s.name}
    </p>
    <p className="mt-1.5 text-xs leading-5 text-[#6B6156]">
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
  const cats = useMemo(() => [...new Set((products.data || []).map((p) => p.category).filter(Boolean))], [products.data]);
  const shown = (products.data || []).filter((p) => (cat === "all" || p.category === cat) && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <section className="mt-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold tracking-tight text-slate-900 md:text-lg">Products {products.data && <span className="text-sm font-normal text-slate-500">· {products.data.length}</span>}</h2>
        <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 sm:w-72">
          <Search className="h-4 w-4 text-slate-400" /><span className="sr-only">Search this store</span>
          <input data-testid="store-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this store" className="w-full bg-transparent text-sm outline-none" />
        </label>
      </div>
      {cats.length > 1 && (
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {["all", ...cats].map((c) => (
            <button type="button" key={c} data-testid={`store-cat-${c}`} onClick={() => setCat(c)} className={`h-10 shrink-0 rounded-full px-3.5 text-xs font-semibold capitalize transition-colors ${cat === c ? "bg-[#1C1915] text-[#FAF7F2]" : "border border-[#E5DDD0] bg-white text-[#5C5347] hover:border-[#D8CBB8]"}`}>{c === "all" ? "All" : c}</button>
          ))}
        </div>
      )}
      <div className="mt-4">
        {products.loading ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl bg-slate-200/70" />)}</div>
          : products.error ? <ErrorState testid="store-products-error" message={products.error} onRetry={products.reload} />
          : !shown.length ? <EmptyState testid="store-products-empty" title={q || cat !== "all" ? "Nothing matches" : "No products listed yet"} text={q ? "Try another word." : "Check back soon or ask the store."} />
          : <div data-testid="store-product-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{shown.map((p) => <ProductCard key={p.id} p={p} store={s} />)}</div>}
      </div>
    </section>
  );
};

export default function StorePage() {
  const { storeId } = useParams();
  const stores = useNearbyStores();
  const { isAuthed } = useAuth();
  const { add, setCartOpen, location } = useShop();
  const [reviews, setReviews] = useState(false);
  const [thelaChatOpen, setThelaChatOpen] = useState(false);
  const [storeChatOpen, setStoreChatOpen] = useState(false);
  const [storeContactAccess, setStoreContactAccess] = useState({ checked: false, canContact: false, reason: "" });
  const s = (stores.data || []).find((x) => String(x.id) === String(storeId)) || cachedStore(storeId);
  const thela = s?.vendorType === "thela";
  const products = useLoad(() => (s && !thela ? api.products({ storeId: s.id }).then((d) => asList(d, "products").map(toProduct)) : Promise.resolve([])), [s?.id, thela], Boolean(s && !thela));

  useEffect(() => {
    if (!isAuthed || !s?.id || thela) {
      setStoreContactAccess({ checked: false, canContact: false, reason: "" });
      return undefined;
    }
    let alive = true;
    api.getStoreContactAccess(s.id)
      .then((res) => {
        if (alive) {
          setStoreContactAccess({
            checked: true,
            canContact: Boolean(res?.canContact),
            reason: res?.reason || "Place an order with this store to unlock calling and chat (stays open for 7 days after delivery).",
          });
        }
      })
      .catch(() => {
        if (alive) setStoreContactAccess({ checked: true, canContact: false, reason: "Place an order with this store to unlock calling and chat (stays open for 7 days after delivery)." });
      });
    return () => { alive = false; };
  }, [isAuthed, s?.id, thela]);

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
          : <EmptyState testid="store-not-found" title="Store not available" text={stores.hasLoc ? "This store isn't listed near your current location." : "Set your location to see this store."} action={<Link to="/shop" className="mt-4 inline-block text-sm font-semibold text-slate-900 underline-offset-4 hover:underline">Browse nearby stores</Link>} />}</div>
      </div>
    );
  }
  return (
    <div data-testid="store-page" className="mx-auto max-w-7xl px-4 pb-44 pt-3 sm:px-6 lg:px-8 lg:pb-24">
      <BackButton />
      <div className="relative mt-2 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card">
        <Img src={s.image} name={s.name} className="aspect-[16/7] w-full sm:aspect-[16/5]" fallback={<StoreCover s={s} />} />
        <span className="absolute right-3 top-3"><OpenBadge open={s.isOpen} testid="store-page-open" /></span>
        {!thela && <FavButton id={s.id} className="absolute left-3 top-3" />}
        <div className="p-4 sm:p-6">
          <h1 data-testid="store-page-name" className="break-words text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{s.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-500">
            {s.distance != null && <span className="font-medium text-slate-700">{s.distance.toFixed(1)} km away</span>}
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
            {s.lat != null && <a data-testid="store-page-directions" href={directionsUrl(s.lat, s.lng)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"><Navigation className="h-4 w-4" />Get directions</a>}
            {!thela && (
              <Btn
                data-testid="store-chat-call"
                variant="secondary"
                onClick={() => {
                  if (!isAuthed) return toast.error("Sign in and place an order to chat or call this store.");
                  if (!storeContactAccess.canContact) {
                    return toast.info(storeContactAccess.reason || "Place an order with this store to unlock calling and chat (stays open for 7 days after delivery).");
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
            <AskStore s={s} />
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
