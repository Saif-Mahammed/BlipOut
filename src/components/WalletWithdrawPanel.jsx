import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowUpRight, Landmark, RefreshCw, Wallet } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { inr } from "@/lib/normalize";
import { Badge, Btn } from "@/components/Primitives";
import { Panel, when } from "@/components/Dash";

const STATUS_TONE = {
  processed: "emerald",
  paid: "emerald",
  pending: "amber",
  rejected: "rose",
};

export default function WalletWithdrawPanel({ title = "Wallet & Bank Withdrawals" }) {
  const [balance, setBalance] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState("upi");
  const [amount, setAmount] = useState("");
  const [accountDetail, setAccountDetail] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, listRes] = await Promise.all([
        api.wallet().catch(() => null),
        api.myWithdrawals().catch(() => []),
      ]);
      const bal = Number(
        wRes?.wallet?.current_balance
        ?? wRes?.current_balance
        ?? wRes?.balance
        ?? 0,
      );
      setBalance(Number.isFinite(bal) ? bal : 0);
      setRows(Array.isArray(listRes) ? listRes : Array.isArray(listRes?.data) ? listRes.data : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt < 10) {
      toast.error("Minimum withdrawal is ₹10.");
      return;
    }
    if (balance != null && numAmt > balance) {
      toast.error("Amount exceeds your available wallet balance.");
      return;
    }
    if (accountDetail.trim().length < 5) {
      toast.error(method === "upi" ? "Enter a valid UPI ID (e.g. name@upi)." : "Enter bank account number and IFSC.");
      return;
    }
    setBusy(true);
    try {
      await api.requestWithdrawal({
        amount: numAmt,
        method,
        accountDetail: accountDetail.trim(),
      });
      toast.success("Withdrawal request submitted! Processing within 1–2 business days.");
      setAmount("");
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={<span className="flex items-center gap-2"><Wallet className="h-4 w-4 text-[#4E5659]" />{title}</span>}
      meta={balance == null ? "Loading…" : `Available: ${inr(balance)}`}
      right={
        <button
          type="button"
          onClick={load}
          className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] px-2.5 text-xs font-medium text-[#22252A]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      }
    >
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CFD6D4] bg-[#E8ECEB] px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4E5659]">Withdrawable Wallet Balance</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#22252A]">
              {loading && balance == null ? "…" : inr(balance || 0)}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8F7] px-3 py-1 text-[11px] font-medium text-[#4E5659] ring-1 ring-[#CFD6D4]">
            <Landmark className="h-3.5 w-3.5 text-[#4E5659]" /> Min ₹10 · UPI or Bank
          </span>
        </div>

        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="flex gap-1.5 sm:col-span-2">
            {[
              { id: "upi", label: "UPI Transfer" },
              { id: "bank", label: "Bank Account (IMPS/NEFT)" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                className={`h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${method === m.id ? "bg-[#22252A] text-[#F7F8F7]" : "border border-[#CFD6D4] bg-[#F7F8F7] text-[#4E5659] hover:bg-[#E8ECEB]"}`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <input
            type="number"
            min="10"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹ min 10)"
            className="h-11 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#22252A]"
          />
          <input
            type="text"
            value={accountDetail}
            onChange={(e) => setAccountDetail(e.target.value)}
            placeholder={method === "upi" ? "UPI ID (e.g. shop@ybl)" : "Account No. + IFSC (e.g. 1234567890 / HDFC0001234)"}
            className="h-11 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-3.5 text-sm text-[#22252A] outline-none focus:border-[#22252A]"
          />
          <Btn
            type="submit"
            disabled={busy || (balance != null && balance < 10)}
            className="h-11 bg-emerald-700 text-[#F7F8F7] hover:bg-emerald-800 sm:col-span-2"
          >
            <ArrowUpRight className="h-4 w-4" />
            {busy ? "Submitting…" : "Request Withdrawal"}
          </Btn>
        </form>

        {rows.length > 0 && (
          <div className="divide-y divide-[#CFD6D4] rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7]">
            {rows.slice(0, 8).map((r) => {
              const status = r.request_status || r.status || "pending";
              return (
                <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#22252A]">
                      {String(r.method || "upi").toUpperCase()} · {r.account_detail || r.note || "Withdrawal"}
                    </p>
                    <p className="text-[#6D7578]">
                      {r.created_at ? when(r.created_at) : ""}
                      {r.admin_note ? ` · ${r.admin_note}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={STATUS_TONE[status] || "amber"}>{status}</Badge>
                    <span className="font-semibold tabular-nums text-[#22252A]">{inr(r.amount)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Panel>
  );
}
