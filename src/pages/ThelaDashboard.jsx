import { useCallback, useEffect, useMemo, useState } from "react";
import { LogOut, Plus, Radio, RefreshCw, Wallet } from "lucide-react";
import {
  createRazorpayOrder,
  getThelaFollowers,
  getThelaStopRequests,
  getWalletSummary,
  renewThelaSubscription,
  startThelaBroadcast,
  stopThelaBroadcast,
  updateThelaStopRequest,
} from "@/lib/api";
import { USER_ROLES } from "@/lib/app-config";
import { useClerk, useUser } from "@/lib/auth";

const tabs = ["Go Live", "Stop Requests", "Inventory", "Earnings", "Subscription"];

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-IN");
}

export default function ThelaDashboard() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const [activeTab, setActiveTab] = useState("Go Live");
  const [isLive, setIsLive] = useState(false);
  const [followers, setFollowers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [message, setMessage] = useState("");
  const [items, setItems] = useState([
    { id: "tea", name: "Masala chai", price: 15, stock: 40 },
    { id: "samosa", name: "Samosa", price: 20, stock: 25 },
  ]);
  const expiresAt = user?.subscription_expires_at || user?.publicMetadata?.subscriptionExpiresAt;
  const active = !expiresAt || new Date(expiresAt) > new Date();

  const load = useCallback(async () => {
    const [followerResult, requestResult, walletResult] = await Promise.allSettled([
      getThelaFollowers(),
      getThelaStopRequests(),
      getWalletSummary(USER_ROLES.THELA_VENDOR),
    ]);
    if (followerResult.status === "fulfilled") setFollowers(followerResult.value?.data || []);
    if (requestResult.status === "fulfilled") setRequests(requestResult.value?.data || []);
    if (walletResult.status === "fulfilled") setWallet(walletResult.value?.data || null);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (activeTab !== "Stop Requests") return undefined;
    const id = window.setInterval(load, 30000);
    return () => window.clearInterval(id);
  }, [activeTab, load]);

  const goLive = () => {
    if (!navigator.geolocation) {
      setMessage("Location is not available on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(async (position) => {
      await startThelaBroadcast({
        lat: position.coords.latitude,
        lon: position.coords.longitude,
      });
      setIsLive(true);
      setMessage("You are live.");
    });
  };

  const stopLive = async () => {
    await stopThelaBroadcast();
    setIsLive(false);
    setMessage("Broadcast stopped.");
  };

  const renew = async () => {
    const order = await createRazorpayOrder({ type: "thela" }, USER_ROLES.THELA_VENDOR);
    const paymentId = window.prompt(`Razorpay order ${order.data.orderId} created. Enter payment id after checkout.`);
    if (paymentId) {
      await renewThelaSubscription({ razorpay_payment_id: paymentId });
      setMessage("Subscription renewed.");
    }
  };

  const earnings = useMemo(() => {
    const balance = Number(wallet?.wallet?.current_balance || wallet?.balance || 0);
    return { today: balance, week: balance, month: balance };
  }, [wallet]);

  return (
    <main className="min-h-screen bg-[#f5f6fa] px-4 py-5 text-[#1e1633]">
      <section className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#6c5ce7]">Thela Dashboard</p>
            <h1 className="text-3xl font-bold">{user?.fullName || "Thela Vendor"}</h1>
          </div>
          <button className="min-h-12 rounded-full border px-5 font-semibold" onClick={signOut}>
            <LogOut className="mr-2 inline size-4" /> Sign out
          </button>
        </header>

        {message ? <div className="mt-4 rounded-lg bg-white p-3 text-sm text-[#6c5ce7]">{message}</div> : null}

        <nav className="mt-4 flex gap-2 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab}
              className={`min-h-12 rounded-full px-4 font-semibold ${activeTab === tab ? "bg-[#6c5ce7] text-white" : "bg-white"}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </nav>

        <section className="mt-4 rounded-lg bg-white p-5 shadow-sm">
          {activeTab === "Go Live" ? (
            <div className="text-center">
              <div className={`inline-flex rounded-full px-4 py-2 text-sm font-bold ${active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                {active ? `Active until ${formatDate(expiresAt) || "current period"}` : "Subscription Expired"}
              </div>
              <div className="mt-8">
                {isLive ? (
                  <button className="min-h-16 rounded-full bg-red-600 px-8 text-xl font-bold text-white" onClick={stopLive}>
                    🔴 Stop Broadcasting
                  </button>
                ) : (
                  <button disabled={!active} className="min-h-16 rounded-full bg-green-600 px-8 text-xl font-bold text-white disabled:opacity-50" onClick={goLive}>
                    🛺 Go Live
                  </button>
                )}
              </div>
              {isLive ? <p className="mt-4 animate-pulse font-semibold text-green-700">Live - customers within 75m can see you</p> : null}
              <p className="mt-6 text-[#6f7291]">{followers.length} people follow your Thela</p>
            </div>
          ) : null}

          {activeTab === "Stop Requests" ? (
            <div className="space-y-3">
              <button className="min-h-12 rounded-full border px-4" onClick={load}><RefreshCw className="mr-2 inline size-4" />Refresh</button>
              {requests.map((request) => (
                <div key={request.id} className="rounded-lg border p-4">
                  <p className="font-bold">{request.customer_name || "Customer"}</p>
                  <p className="text-sm text-[#6f7291]">{formatDate(request.created_at)}</p>
                  <button className="mt-3 min-h-12 rounded-full bg-[#6c5ce7] px-5 font-bold text-white" onClick={() => updateThelaStopRequest(request.id, { status: "acknowledged" }).then(load)}>
                    On My Way
                  </button>
                </div>
              ))}
              {!requests.length ? <p className="text-[#6f7291]">No pending stop requests.</p> : null}
            </div>
          ) : null}

          {activeTab === "Inventory" ? (
            <div>
              <button className="min-h-12 rounded-full bg-[#6c5ce7] px-5 font-bold text-white" onClick={() => setItems((current) => [...current, { id: Date.now(), name: "New item", price: 0, stock: 0 }])}>
                <Plus className="mr-2 inline size-4" /> Add Item
              </button>
              <div className="mt-4 grid gap-3">
                {items.map((item) => (
                  <div key={item.id} className="rounded-lg border p-4">
                    <p className="font-bold">{item.name}</p>
                    <p className="text-sm text-[#6f7291]">Rs {item.price} - Stock {item.stock}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {activeTab === "Earnings" ? (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border p-4"><Wallet className="mb-3" /> Today<br /><b>Rs {earnings.today}</b></div>
              <div className="rounded-lg border p-4">This week<br /><b>Rs {earnings.week}</b></div>
              <div className="rounded-lg border p-4">This month<br /><b>Rs {earnings.month}</b></div>
            </div>
          ) : null}

          {activeTab === "Subscription" ? (
            <div>
              <Radio className="mb-3 text-[#6c5ce7]" />
              <h2 className="text-2xl font-bold">{active ? "Subscription Active" : "Subscription Expired"}</h2>
              <p className="mt-2 text-[#6f7291]">Rs 83.90 + Rs 15.10 GST = Rs 99.00</p>
              <button className="mt-5 min-h-12 rounded-full bg-[#6c5ce7] px-6 font-bold text-white" onClick={renew}>
                Renew - Rs 99
              </button>
            </div>
          ) : null}
        </section>
      </section>
    </main>
  );
}
