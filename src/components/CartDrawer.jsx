import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Store, Bike, Lock, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useShop } from "@/context/ShopContext";
import { useAuth } from "@/context/AuthContext";
import { api, errorMessage, loadScript } from "@/lib/api";
import { openRazorpay } from "@/lib/razorpay";
import { inr } from "@/lib/normalize";
import { Btn, Img, Stepper, EmptyState } from "@/components/Primitives";
import { FulfillmentBadge } from "@/components/Cards";

const Group = ({ g, setQty, mode, setMode, onNavigate }) => (
  <div data-testid={`cart-group-${g.storeId}`} className="border-b border-[#CFD6D4] pb-3">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#22252A]"><Store className="h-4 w-4 shrink-0 text-slate-400" /><Link to={`/s/${g.storeId}`} onClick={onNavigate} className="truncate hover:underline">{g.storeName}</Link></span>
      <FulfillmentBadge deliveryEnabled={g.deliveryEnabled} testid={`cart-group-badge-${g.storeId}`} />
    </div>
    <div className="px-4 pt-3">
      {g.deliveryEnabled ? (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#D6DDDB] p-1">
          {[["delivery", "Delivery", Bike], ["pickup", "Get it myself", Store]].map(([k, l, Icon]) => (
            <button type="button" key={k} data-testid={`fulfillment-${g.storeId}-${k}`} onClick={() => setMode(k)}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors sm:text-sm ${mode === k ? "bg-[#F7F8F7] text-[#22252A] shadow-sm" : "text-[#4E5659] hover:text-[#22252A]"}`}>
              <Icon className="h-4 w-4" />{l}
            </button>
          ))}
        </div>
      ) : (
        <div data-testid={`fulfillment-${g.storeId}-locked`} className="flex h-11 items-center gap-2 rounded-xl bg-[#DDE3E1] px-3 text-sm font-medium text-[#22252A]">
          <Lock className="h-3.5 w-3.5 text-[#E59500]" /> Get it myself
        </div>
      )}
    </div>
    {g.legalDisclosure && <div className="mx-4 mt-3 rounded-xl bg-[#E8ECEB] p-3 text-[11px] leading-5 text-[#4E5659]">
      <p><span className="font-semibold text-[#22252A]">Seller:</span> {g.legalDisclosure.legalBusinessName}</p>
      <p><span className="font-semibold text-[#22252A]">Address:</span> {g.legalDisclosure.registeredAddress}</p>
      {(g.legalDisclosure.customerCarePhone || g.legalDisclosure.customerCareEmail) && (
        <p><span className="font-semibold text-[#22252A]">Care:</span> {g.legalDisclosure.customerCarePhone || g.legalDisclosure.customerCareEmail}</p>
      )}
      {g.legalDisclosure.returnPolicy && !/before ordering/i.test(g.legalDisclosure.returnPolicy) && (
        <p>{g.legalDisclosure.returnPolicy}</p>
      )}
      <p className="text-[#6D7578]">Direct chat and calling are available only while you have an active, paid order with this store.</p>
      {g.legalDisclosure.fulfillmentTerms && <p>{g.legalDisclosure.fulfillmentTerms}</p>}
    </div>}
    <ul className="divide-y divide-slate-100">
      {g.lines.map(({ product: p, qty }) => (
        <li key={p.id} data-testid={`cart-line-${p.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
          <Img contain src={p.image} name={p.name} className="h-12 w-12 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <Link to={`/s/${g.storeId}/p/${p.id}`} onClick={onNavigate} className="block truncate text-sm font-medium text-[#22252A] hover:underline">{p.name}</Link>
            <p className="text-xs tabular-nums text-[#4E5659]">{qty} × {inr(p.price)}</p>
            <p className="text-xs text-[#6D7578]">{Number(p.stockQty) > 0 ? `${p.stockQty} available` : "Out of stock"}</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <Stepper qty={qty} maxQty={Number(p.stockQty) || 0} onChange={(q) => setQty(p, q)} testid={`cart-${p.id}`} />
            <button
              type="button"
              data-testid={`cart-remove-${p.id}`}
              aria-label={`Remove ${p.name} from cart`}
              title={`Remove ${p.name}`}
              onClick={() => { setQty(p, 0); toast.success(`Removed ${p.name} from cart`); }}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 hover:text-rose-700"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </li>
      ))}
    </ul>
    <div className="space-y-1 border-t border-slate-100 px-4 py-3 text-sm">
      {mode === "delivery" && !g.legalDisclosure?.fulfillmentTerms && <p className="text-xs leading-5 text-[#6D7578]">Delivery arrangements are made directly by the store.</p>}
      <div className="flex justify-between font-semibold text-[#22252A]"><span>Subtotal</span><span data-testid={`cart-group-subtotal-${g.storeId}`} className="tabular-nums">{inr(g.subtotal)}</span></div>
    </div>
  </div>
);

export default function CartDrawer() {
  const { cartOpen, setCartOpen, groups, total, setQty, clearCart, location, wallet, setTopupOpen, refreshWallet } = useShop();
  const { isAuthed, user } = useAuth();
  const [modes, setModes] = useState({});
  const [busy, setBusy] = useState(null);
  const [quoteState, setQuoteState] = useState({ key: "", loading: false, error: null, quotes: [] });
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const nav = useNavigate();
  const modeOf = (g) => (g.deliveryEnabled ? modes[g.storeId] || "pickup" : "pickup");
  const orderInput = (g, paymentMethod, payment = {}) => ({
    storeId: g.storeId,
    paymentMethod,
    fulfillmentType: modeOf(g),
    ...(modeOf(g) === "delivery" && location ? {
      deliveryAddress: {
        label: location.label || location.address || "Customer-selected location",
        ...(Number.isFinite(Number(location.lat)) && { lat: Number(location.lat) }),
        ...(Number.isFinite(Number(location.lng)) && { lng: Number(location.lng) }),
        locality: location.locality,
        city: location.city,
        state: location.state,
        pincode: location.pincode,
      },
    } : {}),
    items: g.lines.map(({ product, qty }) => ({ productId: product.id, quantity: qty })),
    ...payment,
  });
  const quoteInputs = groups.map((group) => orderInput(group, "gateway"));
  const quoteInputsRef = useRef(quoteInputs);
  quoteInputsRef.current = quoteInputs;
  const needsDeliveryLoc = quoteInputs.some((q) => q.fulfillmentType === "delivery");
  const quoteKey = JSON.stringify({
    inputs: quoteInputs.map(({ storeId, fulfillmentType, deliveryAddress, items }) => ({ storeId, fulfillmentType, deliveryAddress, items })),
    location: needsDeliveryLoc && location
      ? { lat: Number(location.lat?.toFixed?.(4) ?? location.lat), lng: Number(location.lng?.toFixed?.(4) ?? location.lng), pincode: location.pincode }
      : null,
  });
  useEffect(() => {
    if (!cartOpen) return undefined;
    if (!isAuthed || !groups.length) {
      setQuoteState({ key: quoteKey, loading: false, error: null, quotes: [] });
      return undefined;
    }
    let active = true;
    setQuoteState({ key: quoteKey, loading: true, error: null, quotes: [] });
    const safety = window.setTimeout(() => {
      if (active) {
        active = false;
        setQuoteState({ key: quoteKey, loading: false, error: "Total calculation timed out. Tap Retry.", quotes: [] });
      }
    }, 10000);
    Promise.all(quoteInputsRef.current.map((input) => api.previewOrder(input)))
      .then((quotes) => {
        window.clearTimeout(safety);
        if (active) setQuoteState({ key: quoteKey, loading: false, error: null, quotes });
      })
      .catch((error) => {
        window.clearTimeout(safety);
        if (active) setQuoteState({ key: quoteKey, loading: false, error: errorMessage(error), quotes: [] });
      });
    return () => {
      active = false;
      window.clearTimeout(safety);
    };
  }, [cartOpen, isAuthed, groups.length, quoteKey, quoteAttempt]);
  const quotesReady = quoteState.key === quoteKey && !quoteState.loading && !quoteState.error && quoteState.quotes.length === groups.length;
  const onceFeeTotal = quotesReady ? Number(quoteState.quotes[0]?.convenienceFee || 0) : 0;
  const quotedTotal = quotesReady
    ? quoteState.quotes.reduce((sum, quote, index) => (
        sum + Number(quote.grandTotal || 0) - (index > 0 ? Number(quote.convenienceFee || 0) : 0)
      ), 0)
    : null;

  const guard = () => {
    if (!isAuthed) { setCartOpen(false); nav("/login"); return false; }
    return true;
  };

  const removePurchasedGroup = (g) => g.lines.forEach(({ product }) => setQty(product, 0));
  const done = (count) => { if (groups.length === count) clearCart(); setCartOpen(false); refreshWallet(); nav("/orders"); toast.success(count > 1 ? `${count} store orders placed` : "Order placed"); };
  const fail = (e, placed = 0) => {
    if (placed > 0) {
      done(placed);
      toast.error(`${placed} store order${placed === 1 ? " was" : "s were"} placed; the remaining items stayed in your cart. ${e.response ? errorMessage(e) : e.message}`);
      return;
    }
    if (e.message !== "Payment cancelled") toast.error(e.response ? errorMessage(e) : e.message);
  };

  const checkoutAddressPayload = () => {
    const needsDelivery = groups.some((g) => modeOf(g) === "delivery");
    if (!needsDelivery || !location) return undefined;
    return {
      label: location.label || location.address || "Customer-selected location",
      ...(Number.isFinite(Number(location.lat)) && { lat: Number(location.lat) }),
      ...(Number.isFinite(Number(location.lng)) && { lng: Number(location.lng) }),
      locality: location.locality,
      city: location.city,
      state: location.state,
      pincode: location.pincode,
    };
  };

  const checkoutGroupsPayload = () => groups.map((g) => ({
    storeId: g.storeId,
    fulfillmentType: modeOf(g),
    items: g.lines.map(({ product, qty }) => ({ productId: product.id, quantity: qty })),
  }));

  const payRazorpay = async () => {
    if (!guard()) return;
    setBusy("loading");
    let placed = 0;
    let paymentCapturedForCurrentGroup = false;
    try {
      await loadScript("https://checkout.razorpay.com/v1/checkout.js");
      if (groups.length > 1) {
        setBusy("preparing");
        const multiGroups = checkoutGroupsPayload();
        const address = checkoutAddressPayload();
        const order = await api.createRazorpayOrder({ groups: multiGroups, ...(address ? { address } : {}) });
        setBusy("checkout");
        setCartOpen(false);
        await new Promise((resolve) => window.setTimeout(resolve, 350));
        const payment = await openRazorpay(order, { user, description: `${groups.length} store orders` });
        paymentCapturedForCurrentGroup = true;
        setBusy("saving");
        await api.verifyRazorpay({
          groups: multiGroups,
          razorpay_order_id: payment.razorpay_order_id,
          razorpay_payment_id: payment.razorpay_payment_id,
          razorpay_signature: payment.razorpay_signature,
        });
        paymentCapturedForCurrentGroup = false;
        placed = groups.length;
        done(placed);
      } else {
        const group = groups[0];
        setBusy("preparing");
        const input = orderInput(group, "gateway");
        const quote = await api.previewOrder(input);
        const order = await api.createRazorpayOrder({ amount: quote.grandTotal, storeId: group.storeId, transferAmount: quote.storePayoutAmount });
        setBusy("checkout");
        setCartOpen(false);
        await new Promise((resolve) => window.setTimeout(resolve, 350));
        const payment = await openRazorpay(order, { user, description: `${group.storeName} order` });
        paymentCapturedForCurrentGroup = true;
        setBusy("saving");
        await api.createOrder({
          ...input,
          gatewayOrderId: payment.razorpay_order_id,
          gatewayPaymentId: payment.razorpay_payment_id,
          gatewaySignature: payment.razorpay_signature,
        });
        paymentCapturedForCurrentGroup = false;
        placed += 1;
        removePurchasedGroup(group);
        done(placed);
      }
    } catch (e) {
      fail(e, placed);
      if (paymentCapturedForCurrentGroup) {
        toast.error("Payment completed, but order confirmation is still pending. Check Orders before trying another payment.");
      }
    }
    setBusy(null);
  };

  const payWallet = async () => {
    if (!guard()) return;
    setBusy("wallet");
    let placed = 0;
    try {
      if (groups.length > 1) {
        const quotes = [];
        for (const group of groups) quotes.push({ group, quote: await api.previewOrder(orderInput(group, "wallet")) });
        const amountDue = quotes.reduce((sum, entry, index) => (
          sum + Number(entry.quote.grandTotal) - (index > 0 ? Number(entry.quote.convenienceFee || 0) : 0)
        ), 0);
        if (wallet !== null && wallet < amountDue) {
          toast("Not enough wallet balance — top up to continue");
          setTopupOpen(true);
          setBusy(null);
          return;
        }
        const address = checkoutAddressPayload();
        await api.createOrder({ groups: checkoutGroupsPayload(), ...(address ? { address } : {}) });
        placed = groups.length;
        done(placed);
      } else {
        const group = groups[0];
        const quote = await api.previewOrder(orderInput(group, "wallet"));
        const amountDue = Number(quote.grandTotal);
        if (wallet !== null && wallet < amountDue) {
          toast("Not enough wallet balance — top up to continue");
          setTopupOpen(true);
          setBusy(null);
          return;
        }
        await api.createOrder({ ...orderInput(group, "wallet"), walletAmount: amountDue });
        placed += 1;
        removePurchasedGroup(group);
        done(placed);
      }
    } catch (e) { fail(e, placed); }
    setBusy(null);
  };

  return (
    <Sheet open={cartOpen} onOpenChange={setCartOpen}>
      <SheetContent data-testid="cart-drawer" className="flex h-[100dvh] max-h-[100dvh] w-full flex-col gap-0 border-[#CFD6D4] bg-[#E8ECEB] p-0 sm:max-w-md">
        <SheetHeader className="border-b border-[#CFD6D4] bg-[#F7F8F7] px-5 py-4 text-left">
          <SheetTitle className="text-lg font-semibold tracking-tight text-[#22252A]">Cart</SheetTitle>
          <SheetDescription className="text-[#6D7578]">{groups.length ? `${groups.length} ${groups.length === 1 ? "store" : "stores"}` : "No items yet"}</SheetDescription>
        </SheetHeader>
        {!groups.length ? (
          <div className="flex flex-1 flex-col justify-center p-5"><EmptyState testid="cart-empty" title="Your cart is empty" text="Add products from stores near you." action={<Btn data-testid="cart-empty-browse" onClick={() => { setCartOpen(false); nav("/shop"); }} className="mt-5 h-10">Browse stores</Btn>} /></div>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {groups.map((g) => <Group key={g.storeId} g={g} setQty={setQty} mode={modeOf(g)} setMode={(m) => setModes((s) => ({ ...s, [g.storeId]: m }))} onNavigate={() => setCartOpen(false)} />)}
            </div>
            <div className="shrink-0 space-y-2.5 border-t border-[#CFD6D4] bg-[#F7F8F7] p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
              {groups.length > 1 && (
                <p data-testid="multi-store-note" className="rounded-lg border border-[#F0CE86] bg-[#FDF3DC] px-3 py-2 text-[11px] leading-4 text-[#573700]">
                  Each store accepts separately. If only one store accepts, only that store&apos;s items are delivered and the other is refunded.
                </p>
              )}
              <p className="text-center text-[11px] text-[#6D7578]">By placing an order, you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/refunds" className="underline">Refund Policy</Link>.</p>
              {isAuthed && quotesReady && <div data-testid="checkout-fee-breakdown" className="space-y-1 rounded-xl bg-[#E8ECEB] px-3 py-2 text-xs text-[#4E5659]">
                {quoteState.quotes.map((quote, index) => <div key={groups[index].storeId} className="space-y-1 border-b border-[#CFD6D4] pb-2 last:border-0 last:pb-0">
                  <p className="font-semibold text-[#22252A]">{groups[index].storeName}</p>
                  <p className="flex justify-between"><span>Items</span><span>{inr(quote.subtotal)}</span></p>
                  {Number(quote.productTaxTotal) > 0 && <p className="flex justify-between"><span>Tax</span><span>{inr(quote.productTaxTotal)}</span></p>}
                  {Number(quote.deliveryFee) > 0 && <p className="flex justify-between"><span>Delivery fee</span><span>{inr(quote.deliveryFee)}</span></p>}
                  {Number(quote.platformFee) > 0 && <p className="flex justify-between"><span>Platform fee</span><span>{inr(quote.platformFee)}</span></p>}
                  {Number(quote.platformFeeTax) > 0 && <p className="flex justify-between"><span>Platform fee tax</span><span>{inr(quote.platformFeeTax)}</span></p>}
                  <p className="flex justify-between font-semibold text-[#22252A]"><span>Store items total</span><span>{inr(Number(quote.grandTotal || 0) - Number(quote.convenienceFee || 0))}</span></p>
                </div>)}
                {onceFeeTotal > 0 && <p className="flex justify-between pt-1 font-medium text-[#22252A]"><span>Platform / convenience fee {groups.length > 1 ? "(charged once)" : ""}</span><span>{inr(onceFeeTotal)}</span></p>}
              </div>}
              {isAuthed && quoteState.key === quoteKey && quoteState.loading && <p role="status" className="text-center text-xs text-[#6D7578]">Calculating your secure checkout total…</p>}
              {isAuthed && quoteState.key === quoteKey && quoteState.error && <div role="alert" className="flex items-center justify-between gap-2 text-xs text-red-600"><span>{quoteState.error}</span><button type="button" className="font-semibold underline" onClick={() => setQuoteAttempt((n) => n + 1)}>Retry</button></div>}
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#6D7578]">{isAuthed && quotesReady ? "Amount due" : "Items subtotal"}</span>
                <span data-testid="cart-total" className="text-lg font-semibold tabular-nums text-[#22252A]">{inr(isAuthed && quotesReady ? quotedTotal : total)}</span>
              </div>
              <Btn data-testid="pay-razorpay-btn" disabled={!!busy || (isAuthed && !quotesReady)} onClick={payRazorpay} className="w-full">{busy === "loading" ? "Loading secure checkout…" : busy === "preparing" ? "Preparing order…" : busy === "checkout" ? "Opening secure checkout…" : busy === "saving" ? "Confirming your order…" : `Pay ${inr(isAuthed && quotesReady ? quotedTotal : total)} · UPI / Cards`}</Btn>
              <p className="text-center text-[11px] text-[#6D7578]">Supports PhonePe, Google Pay, Paytm, FamPay, UPI, Cards &amp; Netbanking</p>
              <Btn data-testid="pay-wallet-btn" variant="secondary" disabled={!!busy || (isAuthed && !quotesReady)} onClick={payWallet} className="w-full">
                {busy === "wallet" ? "Placing order…" : <>Pay {isAuthed && quotesReady ? inr(quotedTotal) : "with Wallet"}{isAuthed && wallet !== null && <span className="font-normal text-[#6D7578]">· balance {inr(wallet)}</span>}</>}
              </Btn>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
