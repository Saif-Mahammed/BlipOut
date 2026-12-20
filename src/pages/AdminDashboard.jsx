import { useCallback, useEffect, useState } from "react";
import { RefreshCw, IndianRupee, Store, Users, Radio, ShoppingBag, Ticket, AlertCircle, Phone, ShieldAlert } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";

function money(val) {
  return `₹${Number(val || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function BigCard({ title, value, subtext, icon: Icon, accent = false, loading = false }) {
  return (
    <div
      className={`rounded-3xl border p-6 shadow-card transition ${
        accent
          ? "border-[#1C1915] bg-[#1C1915] text-[#FAF7F2]"
          : "border-[#E5DDD0] bg-white text-[#1C1915]"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className={`text-sm font-semibold ${accent ? "text-[#D8CBB8]" : "text-[#6B6156]"}`}>
          {title}
        </p>
        {Icon && (
          <span className={`grid h-10 w-10 place-items-center rounded-2xl ${accent ? "bg-white/10 text-[#F09A2A]" : "bg-[#FAF7F2] text-[#7C5E3C]"}`}>
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton className="mt-4 h-10 w-36 rounded-xl bg-slate-200/50" />
      ) : (
        <p className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {value}
        </p>
      )}
      {subtext && (
        <p className={`mt-2 text-xs leading-5 ${accent ? "text-[#D8CBB8]" : "text-[#6B6156]"}`}>
          {subtext}
        </p>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [callStats, setCallStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async () => {
    try {
      const [res, cStats] = await Promise.all([
        api.adminFounderSummary(),
        api.adminCallStats().catch(() => null),
      ]);
      setData(res);
      if (cStats) setCallStats(cStats);
      setError("");
      setLastUpdated(new Date());
    } catch (err) {
      setError(errorMessage(err));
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
    <div data-testid="page-admin" className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1C1915] sm:text-4xl">
            BlipOut Money &amp; Business
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6156]">
            Simple view of how much money BlipOut is making and how everything is running.
            {lastUpdated ? ` · Updated ${lastUpdated.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex h-12 items-center gap-2 rounded-2xl border border-[#D8CBB8] bg-white px-5 text-sm font-semibold text-[#1C1915] shadow-card hover:bg-[#F3EEE6]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Top Earnings */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <BigCard
          accent
          loading={loading}
          icon={IndianRupee}
          title="Money You Made Today"
          value={money(data?.moneyTodayRupees)}
          subtext="From ₹1 cart reservations, ₹5 daily cart passes, and shop fees today."
        />
        <BigCard
          loading={loading}
          icon={IndianRupee}
          title="Total Money You Made (All Time)"
          value={money(data?.totalMoneyRupees)}
          subtext="Your total BlipOut earnings across all carts and shops."
        />
      </div>

      {/* Where Your Money Came From */}
      <div className="mt-6 rounded-3xl border border-[#E5DDD0] bg-white p-6 shadow-card">
        <h2 className="text-lg font-bold text-[#1C1915]">Where Your Money Came From</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#6B6156]">₹1 Cart Reservations</p>
            <p className="mt-1 text-2xl font-bold text-[#1C1915]">{money(breakdown.thelaReservationFeesRupees)}</p>
            <p className="mt-1 text-xs text-[#6B6156]">{counts.totalReservations || 0} reservations total</p>
          </div>
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#6B6156]">₹5 Daily Cart Passes</p>
            <p className="mt-1 text-2xl font-bold text-[#1C1915]">{money(breakdown.thelaDailyPassesRupees)}</p>
            <p className="mt-1 text-xs text-[#6B6156]">{counts.activeDailyPasses || 0} active right now</p>
          </div>
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#6B6156]">Shop Order Fees</p>
            <p className="mt-1 text-2xl font-bold text-[#1C1915]">{money(breakdown.orderPlatformFeesRupees)}</p>
            <p className="mt-1 text-xs text-[#6B6156]">{counts.totalOrders || 0} shop orders total</p>
          </div>
        </div>
      </div>

      {/* Total Shop Sales */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <BigCard
          loading={loading}
          icon={ShoppingBag}
          title="Shop Sales Today"
          value={money(data?.grossSalesTodayRupees)}
          subtext={`${counts.ordersToday || 0} orders placed today`}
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
          value={String(counts.reservationsToday || 0)}
          subtext="₹1 per item goes to BlipOut"
        />
      </div>

      {/* How Everything Is Going */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <BigCard loading={loading} icon={Users} title="Customers" value={String(counts.totalCustomers || 0)} />
        <BigCard loading={loading} icon={Store} title="Active Shops" value={String(counts.activeStores || 0)} />
        <BigCard loading={loading} icon={Radio} title="Live Carts Now" value={String(counts.liveThelas || 0)} />
        <BigCard loading={loading} icon={AlertCircle} title="Open Issues" value={String(counts.openIssues || 0)} />
      </div>

      {/* Calls, Sales Protection & Aria Relay */}
      <div className="mt-6 rounded-3xl border border-[#E5DDD0] bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#1C1915]">Calls, Sales Protection &amp; Call Passes</h2>
            <p className="text-xs text-[#6B6156]">Live watch on calls vs. orders, ₹29 / 7-day passes, rotating numbers, and AI moderation flags.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <Phone className="h-3.5 w-3.5" /> {callStats?.totalCalls ?? 0} calls total
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#6B6156]">Calls Today</p>
            <p className="mt-1 text-2xl font-bold text-[#1C1915]">{callStats?.callsToday ?? 0}</p>
            <p className="mt-0.5 text-[11px] text-[#6B6156]">{callStats?.videoCalls ?? 0} video (Thela/Delivery)</p>
          </div>
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#6B6156]">₹29 Call Passes</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{money(callStats?.callPassRevenueRupees)}</p>
            <p className="mt-0.5 text-[11px] text-[#6B6156]">{callStats?.activeCallPasses ?? 0} active now</p>
          </div>
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#6B6156]">AI Strikes / Flags</p>
            <p className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-[#1C1915]">
              {(callStats?.flaggedCalls ?? 0) > 0 && <ShieldAlert className="h-5 w-5 text-rose-600" />}
              {callStats?.flaggedCalls ?? 0}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B6156]">{callStats?.rotatedNumbersCount ?? 0} rotated numbers saved</p>
          </div>
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#6B6156]">Aria Store Relay</p>
            <p className="mt-1 text-2xl font-bold text-[#1C1915]">{callStats?.inquiriesTotal ?? 0}</p>
            <p className="mt-0.5 text-[11px] text-[#6B6156]">{callStats?.inquiriesOpen ?? 0} waiting for reply</p>
          </div>
        </div>
        {Array.isArray(callStats?.storeRatios) && callStats.storeRatios.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#EDE6DA]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F2] text-[#6B6156]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Store</th>
                  <th className="px-4 py-2.5 font-semibold">Calls (30d)</th>
                  <th className="px-4 py-2.5 font-semibold">Orders (30d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE6DA]">
                {callStats.storeRatios.map((s) => (
                  <tr key={s.store_id}>
                    <td className="px-4 py-2.5 font-semibold text-[#1C1915]">{s.business_name}</td>
                    <td className="px-4 py-2.5 text-[#5C5347]">{s.calls_30d}</td>
                    <td className="px-4 py-2.5 text-emerald-700 font-semibold">{s.orders_30d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Money Coming In */}
      <div className="mt-6 rounded-3xl border border-[#E5DDD0] bg-white shadow-card">
        <div className="border-b border-[#EDE6DA] px-6 py-4">
          <h2 className="text-lg font-bold text-[#1C1915]">Recent Money &amp; Activity</h2>
          <p className="text-xs text-[#6B6156]">Latest ₹1 reservations, ₹5 daily cart passes, and shop orders</p>
        </div>
        {loading && !recent.length ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-14 rounded-2xl bg-slate-200/60" />
            <Skeleton className="h-14 rounded-2xl bg-slate-200/60" />
          </div>
        ) : recent.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-[#6B6156]">No transactions yet. They will appear here automatically.</p>
        ) : (
          <div className="divide-y divide-[#EDE6DA]">
            {recent.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#7C5E3C]">
                    {item.kind}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-[#1C1915]">{item.title}</p>
                  <p className="text-xs text-[#6B6156]">
                    Paid via {item.method === "wallet" ? "BlipOut Wallet" : "Razorpay"} ·{" "}
                    {new Date(item.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
                <p className="text-lg font-bold text-emerald-700">+{money(item.amountRupees)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
