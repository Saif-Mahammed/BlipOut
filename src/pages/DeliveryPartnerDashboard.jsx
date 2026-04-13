import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  LogOut,
  MapPin,
  Package,
  RefreshCcw,
  Truck,
  Wallet,
} from "lucide-react";
import { getOrders, getPublicStores, updateOrderStatus } from "@/lib/api";
import { useClerk, useUser } from "@/lib/auth";
import { ROUTES } from "@/lib/app-config";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const PARTNER_ROLE = "local_mobility_provider";

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function normalizeStatus(value = "") {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

export default function DeliveryPartnerDashboard() {
  const navigate = useNavigate();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [activeTab, setActiveTab] = useState("available");
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingOrderId, setIsUpdatingOrderId] = useState(null);
  const [notification, setNotification] = useState("");
  const [availableOrders, setAvailableOrders] = useState([]);
  const [assignedOrders, setAssignedOrders] = useState([]);
  const [completedOrders, setCompletedOrders] = useState([]);
  const [storesById, setStoresById] = useState({});

  const loadDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [availableResponse, assignedResponse, completedResponse, storesResponse] =
        await Promise.all([
          getOrders({ scope: "available" }, PARTNER_ROLE),
          getOrders({ scope: "assigned" }, PARTNER_ROLE),
          getOrders({ scope: "completed" }, PARTNER_ROLE),
          getPublicStores(),
        ]);

      setAvailableOrders(availableResponse?.data || []);
      setAssignedOrders(assignedResponse?.data || []);
      setCompletedOrders(completedResponse?.data || []);
      setStoresById(
        Object.fromEntries((storesResponse?.data || []).map((store) => [store.id, store]))
      );
    } catch (error) {
      console.error("Could not load delivery dashboard.", error);
      setNotification("We couldn't load the delivery dashboard right now.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleOrderUpdate = useCallback(
    async (orderId, status, successMessage) => {
      setIsUpdatingOrderId(orderId);
      setNotification("");
      try {
        await updateOrderStatus(
          orderId,
          {
            status,
            note:
              status === "out_for_delivery"
                ? "Delivery partner picked up the order."
                : "Order handover completed by delivery partner.",
          },
          PARTNER_ROLE
        );
        setNotification(successMessage);
        await loadDashboardData();
      } catch (error) {
        console.error("Could not update delivery order.", error);
        setNotification("We couldn't update that delivery right now.");
      } finally {
        setIsUpdatingOrderId(null);
      }
    },
    [loadDashboardData]
  );

  const summary = useMemo(() => {
    const activePayout = assignedOrders.reduce(
      (sum, order) => sum + Number(order.delivery_partner_payout_amount || 0),
      0
    );
    const completedPayout = completedOrders.reduce(
      (sum, order) => sum + Number(order.delivery_partner_payout_amount || 0),
      0
    );

    return {
      available: availableOrders.length,
      active: assignedOrders.length,
      completed: completedOrders.length,
      activePayout,
      completedPayout,
    };
  }, [assignedOrders, availableOrders.length, completedOrders]);

  const visibleOrders =
    activeTab === "available"
      ? availableOrders
      : activeTab === "active"
        ? assignedOrders
        : completedOrders;

  const dashboardName = user?.fullName || "BlipOut Rider";

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fbf7f1_0%,#f2e8dd_100%)] text-[#171b1a]">
      <header className="sticky top-0 z-20 border-b border-[#171b1a]/8 bg-[#fffaf4]/92 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate(ROUTES.HOME)}
            className="flex items-center rounded-2xl px-2 py-1 transition-colors hover:bg-[#f1e4d5]"
          >
            <Truck size={24} className="mr-2 text-[#a5633f]" />
            <div className="text-left">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8c796d]">
                Delivery Partner
              </p>
              <h1 className="text-xl font-semibold tracking-[-0.04em] text-[#221814]">
                {dashboardName}
              </h1>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={loadDashboardData}>
              <RefreshCcw size={16} className="mr-2" />
              Refresh
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await signOut();
                navigate(ROUTES.HOME);
              }}
            >
              <LogOut size={16} className="mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-5 pb-24 sm:px-6 xl:px-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Ready pickups", value: summary.available },
            { label: "Active deliveries", value: summary.active },
            { label: "Active payout", value: formatCurrency(summary.activePayout) },
            { label: "Completed payout", value: formatCurrency(summary.completedPayout) },
          ].map(({ label, value }) => (
            <Card key={label} className="border border-[#171b1a]/8 bg-white/85 shadow-sm">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3e4d6] text-[#a5633f]">
                  <Icon size={20} />
                </div>
                <div>
                  <p className="text-sm text-[#6c5b52]">{label}</p>
                  <p className="text-2xl font-semibold text-[#221814]">{value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="mt-6 border border-[#171b1a]/8 bg-[linear-gradient(180deg,#fffdfa_0%,#f8f0e5_100%)] shadow-[0_18px_42px_rgba(24,25,24,0.06)]">
          <CardHeader className="pb-3">
            <CardTitle className="text-2xl font-semibold text-[#221814]">
              Delivery Board
            </CardTitle>
            <CardDescription className="text-[#6c5b52]">
              Claim ready pickups, manage active runs, and close completed handovers from one place.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {notification ? (
              <div className="rounded-2xl border border-[#d7c4b6] bg-white/90 px-4 py-3 text-sm text-[#6c5b52]">
                {notification}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {[
                ["available", "Available"],
                ["active", "Active"],
                ["completed", "Completed"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    activeTab === id
                      ? "bg-[#243430] text-white"
                      : "bg-white text-[#5f625f] border border-[#d8c7b8]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-44 animate-pulse rounded-[24px] border border-[#171b1a]/8 bg-white/65"
                  />
                ))
              ) : visibleOrders.length ? (
                visibleOrders.map((order) => {
                  const store = storesById[order.store_id];
                  const actionLabel =
                    activeTab === "available"
                      ? "Claim delivery"
                      : activeTab === "active"
                        ? order.status === "ready_for_pickup"
                          ? "Start trip"
                          : "Mark delivered"
                        : null;

                  const nextStatus =
                    activeTab === "available"
                      ? "out_for_delivery"
                      : activeTab === "active"
                        ? order.status === "ready_for_pickup"
                          ? "out_for_delivery"
                          : "delivered"
                        : null;

                  return (
                    <Card key={order.id} className="border border-[#171b1a]/8 bg-white/90 shadow-sm">
                      <CardContent className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8c796d]">
                              {order.order_number}
                            </p>
                            <h3 className="mt-2 text-lg font-semibold text-[#221814]">
                              {store?.business_name || "Local store pickup"}
                            </h3>
                            <p className="mt-1 text-sm text-[#6c5b52]">
                              {normalizeStatus(order.status)}
                            </p>
                          </div>
                          <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs">
                            {formatCurrency(order.delivery_partner_payout_amount)}
                          </Badge>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-[#564840]">
                          <div className="rounded-2xl bg-[#fbf6f0] px-3 py-3">
                            <p className="text-xs uppercase tracking-[0.14em] text-[#8c796d]">
                              Order total
                            </p>
                            <p className="mt-1 font-semibold text-[#221814]">
                              {formatCurrency(order.grand_total)}
                            </p>
                          </div>
                          <div className="rounded-2xl bg-[#fbf6f0] px-3 py-3">
                            <p className="text-xs uppercase tracking-[0.14em] text-[#8c796d]">
                              Created
                            </p>
                            <p className="mt-1 font-semibold text-[#221814]">
                              {new Date(order.created_at).toLocaleTimeString("en-IN", {
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center gap-2 text-sm text-[#6c5b52]">
                          <MapPin size={16} className="text-[#a5633f]" />
                          <span>Assigned around Tirupati local route</span>
                        </div>

                        {actionLabel && nextStatus ? (
                          <Button
                            className="mt-5 w-full"
                            onClick={() =>
                              handleOrderUpdate(
                                order.id,
                                nextStatus,
                                nextStatus === "delivered"
                                  ? "Delivery marked as completed."
                                  : "Delivery claimed and moved to route."
                              )
                            }
                            disabled={isUpdatingOrderId === order.id}
                          >
                            {isUpdatingOrderId === order.id ? "Updating..." : actionLabel}
                            <ArrowRight size={16} className="ml-2" />
                          </Button>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })
              ) : (
                <Card className="border border-dashed border-[#d7c7b9] bg-white/75 lg:col-span-2">
                  <CardContent className="p-10 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#f3e4d6] text-[#a5633f]">
                      <Truck size={24} />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-[#221814]">
                      No deliveries in this lane yet
                    </h3>
                    <p className="mt-2 text-sm text-[#6c5b52]">
                      Switch tabs or refresh in a moment. New ready orders will appear here automatically.
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
