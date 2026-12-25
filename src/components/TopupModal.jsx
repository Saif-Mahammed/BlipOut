import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useShop } from "@/context/ShopContext";
import { useAuth } from "@/context/AuthContext";
import { api, errorMessage } from "@/lib/api";
import { openRazorpay } from "@/lib/razorpay";
import { inr } from "@/lib/normalize";
import { Btn } from "@/components/Primitives";

const AMOUNTS = [100, 200, 500];

export default function TopupModal() {
  const { topupOpen, setTopupOpen, wallet, refreshWallet } = useShop();
  const { user } = useAuth();
  const [amount, setAmount] = useState("200");
  const [busy, setBusy] = useState(false);
  const amountRupees = Number(amount);
  const amountPaise = Math.round(amountRupees * 100);
  const validAmount = Number.isFinite(amountRupees) && amountPaise >= 100 && amountPaise <= 1000000
    && Math.abs(amountRupees * 100 - amountPaise) < 1e-7;

  const topup = async () => {
    setBusy(true);
    try {
      if (!validAmount) throw new Error("Enter an amount from ₹1 to ₹10,000, with up to two decimal places.");
      const res = await api.topupWallet({ amount: amountPaise / 100 });
      const order = res?.razorpay_order || res?.order || res;
      if (!(order?.id || order?.order_id || order?.razorpay_order_id)) throw new Error("Razorpay did not return a payment order. Your wallet was not changed.");
      setTopupOpen(false);
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      const pay = await openRazorpay(order, { user, description: `Wallet top-up ${inr(amountPaise / 100)}` });
      await api.verifyRazorpay({ ...pay, purpose: "wallet_topup", amount: amountPaise / 100 });
      await refreshWallet();
      toast.success(`${inr(amountPaise / 100)} added to your wallet`);
      setTopupOpen(false);
    } catch (e) {
      if (e.message !== "Payment cancelled") toast.error(e.response ? errorMessage(e) : e.message);
    }
    setBusy(false);
  };

  return (
    <Dialog open={topupOpen} onOpenChange={setTopupOpen}>
      <DialogContent data-testid="topup-modal" className="rounded-2xl border-[#CFD6D4] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold tracking-tight">Wallet</DialogTitle>
          <DialogDescription>Current balance <b data-testid="topup-balance" className="font-semibold text-[#22252A]">{wallet === null ? "—" : inr(wallet)}</b></DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2">
          {AMOUNTS.map((a) => (
            <button key={a} data-testid={`topup-amount-${a}`} onClick={() => setAmount(String(a))}
              className={`h-12 rounded-xl border text-sm font-semibold tabular-nums transition-colors ${amount === a ? "border-slate-900 bg-[#22252A] text-[#F7F8F7]" : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A] hover:border-slate-400"}`}>
              {inr(a)}
            </button>
          ))}
        </div>
        <label className="block text-sm font-medium text-[#353B3E]" htmlFor="wallet-custom-amount">Or enter an amount</label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-[#6D7578]">₹</span>
          <input id="wallet-custom-amount" data-testid="topup-custom-amount" type="number" inputMode="decimal" min="1" max="10000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} aria-describedby="wallet-topup-hint" className="h-12 w-full rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] pl-8 pr-3 text-base font-medium text-[#22252A] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
        </div>
        <p id="wallet-topup-hint" className="text-xs text-[#6D7578]">₹1 minimum · up to ₹10,000 · paise supported</p>
        <Btn data-testid="topup-submit-btn" disabled={busy || !validAmount} onClick={topup} className="w-full">{busy ? "Processing…" : `Add ${inr(validAmount ? amountPaise / 100 : 0)}`}</Btn>
        <p className="text-center text-[11px] text-slate-400">Secured by Razorpay</p>
      </DialogContent>
    </Dialog>
  );
}
