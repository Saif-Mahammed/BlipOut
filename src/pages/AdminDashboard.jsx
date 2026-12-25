import { useCallback, useEffect, useState } from "react";
import { RefreshCw, IndianRupee, Store, Users, Radio, ShoppingBag, Ticket, AlertCircle, Phone, ShieldAlert } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import AdminDisputesPanel from "@/components/admin/AdminDisputesPanel";

function money(val) {
  if (val == null) return "—";
  return `₹${Number(val).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function BigCard({ title, value, subtext, icon: Icon, accent = false, loading = false }) {
  return (
    <div
      className={`rounded-2xl border p-5 shadow-card transition sm:p-6 ${
        accent
          ? "border-[#7A4E00] bg-gradient-to-br from-[#22252A] to-[#7A4E00] text-[#F7F8F7]"
          : "border-[#CFD6D4] bg-[#F7F8F7] text-[#22252A]"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className={`text-sm font-semibold ${accent ? "text-[#FDF3DC]" : "text-[#4E5659]"}`}>
          {title}
        </p>
        {Icon && (
          <span className={`grid h-10 w-10 place-items-center rounded-xl ${accent ? "bg-[#F7F8F7]/15 text-[#F7F8F7]" : "bg-[#FDF3DC] text-[#7A4E00]"}`}>
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton className={`mt-4 h-10 w-36 rounded-xl ${accent ? "bg-[#F7F8F7]/25" : "bg-slate-200/70"}`} />
      ) : (
        <p className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {value}
        </p>
      )}
      {subtext && (
        <p className={`mt-2 text-xs leading-5 ${accent ? "text-[#FDF3DC]" : "text-[#6D7578]"}`}>
          {subtext}
        </p>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [callStats, setCallStats] = useState(null);
  const [callStatsError, setCallStatsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async () => {
    try {
      const [summaryRes, callRes] = await Promise.allSettled([
        api.adminFounderSummary(),
        api.adminCallStats(),
      ]);
      if (summaryRes.status === "fulfilled") {
        setData(summaryRes.value);
        setError("");
      } else {
        setError(errorMessage(summaryRes.reason));
      }
      if (callRes.status === "fulfilled") {
        setCallStats(callRes.value);
        setCallStatsError("");
      } else {
        setCallStatsError(errorMessage(callRes.reason));
      }
      setLastUpdated(new Date());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  const counts = data?.counts || {};
  const breakdown = data?.breakdown || {};
  const recent = data?.recentMoney || [];

  return (
    <div data-testid="page-admin" className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#CFD6D4] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#22252A] sm:text-3xl">
            BlipOut Money &amp; Business
          </h1>
          <p className="mt-1 text-sm text-[#4E5659]">
            Live overview of earnings, orders, street carts, and call health.
            {lastUpdated ? ` · Updated ${lastUpdated.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#BCC5C2] bg-[#F7F8F7] px-4 text-sm font-semibold text-[#22252A] shadow-sm hover:border-[#E59500]/40 hover:bg-[#FDF3DC]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Top Earnings */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <BigCard
          accent
          loading={loading}
          icon={IndianRupee}
          title="Earnings today"
          value={money(data?.moneyTodayRupees)}
          subtext="From ₹1 cart reservations, ₹5 daily cart passes, and shop fees today."
        />
        <BigCard
          loading={loading}
          icon={IndianRupee}
          title="Lifetime earnings"
          value={money(data?.totalMoneyRupees)}
          subtext="Your total BlipOut earnings across all carts and shops."
        />
      </div>

      {/* Earnings by source */}
      <div className="mt-5 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card sm:p-6">
        <h2 className="font-display text-lg font-semibold text-[#22252A]">Earnings by source</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="border-l-2 border-[#CFD6D4] px-4 py-1">
            <p className="text-xs font-semibold text-[#4E5659]">₹1 Cart Reservations</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#22252A]">{money(breakdown.thelaReservationFeesRupees)}</p>
            <p className="mt-1 text-xs text-[#6D7578]">{counts.totalReservations ?? "—"} reservations total</p>
          </div>
          <div className="border-l-2 border-[#CFD6D4] px-4 py-1">
            <p className="text-xs font-semibold text-[#4E5659]">₹5 Daily Cart Passes</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#22252A]">{money(breakdown.thelaDailyPassesRupees)}</p>
            <p className="mt-1 text-xs text-[#6D7578]">{counts.activeDailyPasses ?? "—"} active right now</p>
          </div>
          <div className="border-l-2 border-[#CFD6D4] px-4 py-1">
            <p className="text-xs font-semibold text-[#4E5659]">Shop Order Fees</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#22252A]">{money(breakdown.orderPlatformFeesRupees)}</p>
            <p className="mt-1 text-xs text-[#6D7578]">{counts.totalOrders ?? "—"} shop orders total</p>
          </div>
        </div>
      </div>

      {/* Total Shop Sales */}
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <BigCard
          loading={loading}
          icon={ShoppingBag}
          title="Shop Sales Today"
          value={money(data?.grossSalesTodayRupees)}
          subtext={`${counts.ordersToday ?? "—"} orders placed today`}
        />
        <BigCard
          loading={loading}
          icon={ShoppingBag}
          title="Total Shop Sales (All Time)"
          value={money(data?.totalGrossSalesRupees)}
          subtext={`Online: ${money(data?.razorpaySalesRupees)} · Wallet: ${money(data?.walletSalesRupees)}`}
        />
        <BigCard
          loading={loading}
          icon={Ticket}
          title="Cart Reservations Today"
          value={String(counts.reservationsToday ?? "—")}
          subtext="₹1 per item goes to BlipOut"
        />
      </div>

      {/* How Everything Is Going */}
      <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <BigCard loading={loading} icon={Users} title="Customers" value={String(counts.totalCustomers ?? "—")} />
        <BigCard loading={loading} icon={Store} title="Active Shops" value={String(counts.activeStores ?? "—")} />
        <BigCard loading={loading} icon={Radio} title="Live Carts Now" value={String(counts.liveThelas ?? "—")} />
        <BigCard loading={loading} icon={AlertCircle} title="Open Issues" value={String(counts.openIssues ?? "—")} />
      </div>

      {/* Calls, Sales Protection & Aria Relay */}
      <div className="mt-5 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#22252A]">Calls, Sales Protection &amp; Call Passes</h2>
            <p className="text-xs text-[#6D7578]">Live watch on calls vs. orders, ₹29 / 7-day passes, rotating numbers, and AI moderation flags.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E8ECEB] px-2.5 py-1 text-xs font-semibold text-[#2E7D4F]">
            <Phone className="h-3.5 w-3.5" /> {callStats ? `${callStats.totalCalls ?? 0} calls total` : "—"}
          </span>
        </div>
        {callStatsError && (
          <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
            Could not load call stats: {callStatsError}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="border-l-2 border-[#CFD6D4] px-4 py-1">
            <p className="text-xs font-semibold text-[#4E5659]">Calls Today</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#22252A]">{callStats ? (callStats.callsToday ?? 0) : "—"}</p>
            <p className="mt-0.5 text-[11px] text-[#6D7578]">{callStats ? `${callStats.videoCalls ?? 0} video (Thela/Delivery)` : "Unavailable"}</p>
          </div>
          <div className="border-l-2 border-[#CFD6D4] px-4 py-1">
            <p className="text-xs font-semibold text-[#4E5659]">₹29 Call Passes</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#2E7D4F]">{callStats ? money(callStats.callPassRevenueRupees) : "—"}</p>
            <p className="mt-0.5 text-[11px] text-[#6D7578]">{callStats ? `${callStats.activeCallPasses ?? 0} active now` : "Unavailable"}</p>
          </div>
          <div className="border-l-2 border-[#CFD6D4] px-4 py-1">
            <p className="text-xs font-semibold text-[#4E5659]">AI Strikes / Flags</p>
            <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-[#22252A]">
              {(callStats?.flaggedCalls ?? 0) > 0 && <ShieldAlert className="h-5 w-5 text-rose-600" />}
              {callStats ? (callStats.flaggedCalls ?? 0) : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6D7578]">{callStats ? `${callStats.rotatedNumbersCount ?? 0} rotated numbers saved` : "Unavailable"}</p>
          </div>
          <div className="border-l-2 border-[#CFD6D4] px-4 py-1">
            <p className="text-xs font-semibold text-[#4E5659]">Aria Store Relay</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#22252A]">{callStats ? (callStats.inquiriesTotal ?? 0) : "—"}</p>
            <p className="mt-0.5 text-[11px] text-[#6D7578]">{callStats ? `${callStats.inquiriesOpen ?? 0} waiting for reply` : "Unavailable"}</p>
          </div>
        </div>
        {Array.isArray(callStats?.storeRatios) && callStats.storeRatios.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-[#CFD6D4]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E8ECEB] text-[#4E5659]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Store</th>
                  <th className="px-4 py-2.5 font-semibold">Calls (30d)</th>
                  <th className="px-4 py-2.5 font-semibold">Orders (30d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {callStats.storeRatios.map((s) => (
                  <tr key={s.store_id}>
                    <td className="px-4 py-2.5 font-semibold text-[#22252A]">{s.business_name}</td>
                    <td className="px-4 py-2.5 text-[#4E5659]">{s.calls_30d}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#2E7D4F]">{s.orders_30d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Disputes & AI Moderation Console */}
      <AdminDisputesPanel />

      {/* Recent Money Coming In */}
      <div className="mt-5 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-[#22252A]">Recent Money &amp; Activity</h2>
          <p className="text-xs text-[#6D7578]">Latest ₹1 reservations, ₹5 daily cart passes, and shop orders</p>
        </div>
        {loading && !recent.length ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-14 rounded-xl bg-slate-200/60" />
            <Skeleton className="h-14 rounded-xl bg-slate-200/60" />
          </div>
        ) : recent.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-[#6D7578]">No transactions yet. They will appear here automatically.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {recent.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-md bg-[#FDF3DC] px-2 py-0.5 text-[11px] font-semibold text-[#E59500]">
                    {item.kind}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-[#22252A]">{item.title}</p>
                  <p className="text-xs text-[#6D7578]">
                    Paid via {item.method === "wallet" ? "BlipOut Wallet" : "Razorpay"} ·{" "}
                    {new Date(item.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
                <p className="font-display text-lg font-bold text-[#2E7D4F]">+{money(item.amountRupees)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
