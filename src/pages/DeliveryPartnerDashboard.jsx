import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock3,
  ImagePlus,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  RefreshCcw,
  Route,
  Send,
  ShieldCheck,
  Truck,
  Wallet,
} from "lucide-react";
import {
  addOrderComment,
  getOrderDetails,
  getOrders,
  getPublicStores,
  sendAssistantChat,
  updateOrderStatus,
  uploadOrderProof,
} from "@/lib/api";
import { useClerk, useUser } from "@/lib/auth";
import { ROUTES } from "@/lib/app-config";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

const PARTNER_ROLE = "local_mobility_provider";
const TAB_OPTIONS = [
  { id: "available", label: "Ready pickups" },
  { id: "active", label: "On route" },
  { id: "completed", label: "Completed" },
];
const PROOF_TYPES = {
  ready_for_pickup: "pickup_photo",
  out_for_delivery: "handover_photo",
};

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatTime(value) {
  if (!value) return "Just now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function normalizeStatus(value = "") {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function statusMeta(status) {
  switch (status) {
    case "ready_for_pickup":
      return {
        label: "Pickup ready",
        chip: "border-[#efe1c6] bg-[#fff4de] text-[#b06b00]",
        accent: "bg-[#F39C12]",
        help: "Store has packed the order and it is waiting for a rider.",
      };
    case "out_for_delivery":
      return {
        label: "On route",
        chip: "border-[#d7d3fb] bg-[#f1eeff] text-[#5d4ad8]",
        accent: "bg-[#6C5CE7]",
        help: "Package is with the rider and moving to the customer.",
      };
    case "delivered":
      return {
        label: "Delivered",
        chip: "border-[#cfe9d9] bg-[#edf9f1] text-[#1f8f4f]",
        accent: "bg-[#2ECC71]",
        help: "Delivery is closed and payout can be settled.",
      };
    default:
      return {
        label: normalizeStatus(status),
        chip: "border-[#d8dcf0] bg-[#f5f6fa] text-[#6f7291]",
        accent: "bg-[#A0A4B8]",
        help: "Follow the next step shown on the order card.",
      };
  }
}

function buildPickupAddress(order, store) {
  const parts = [
    store?.business_name || store?.name,
    store?.specialization,
    order?.pickup_address,
  ].filter(Boolean);
  return parts.join(" • ") || "Pickup point shared by the store";
}

function buildDropAddress(order) {
  return (
    order?.delivery_address ||
    order?.customer_address ||
    order?.address_label ||
    "Customer drop point available after pickup"
  );
}

function buildActionConfig(tabId, order) {
  if (tabId === "available") {
    return {
      label: "Claim pickup",
      nextStatus: "out_for_delivery",
      note: "Delivery partner accepted and picked up the order.",
      success: "Pickup claimed and moved to the route board.",
    };
  }

  if (tabId === "active") {
    if (order.status === "ready_for_pickup") {
      return {
        label: "Start trip",
        nextStatus: "out_for_delivery",
        note: "Delivery partner picked up the order from the store.",
        success: "Trip started and customer tracking is now live.",
      };
    }

    return {
      label: "Complete delivery",
      nextStatus: "delivered",
      note: "Delivery partner confirmed customer handover.",
      success: "Delivery marked as completed.",
    };
  }

  return null;
}

export default function DeliveryPartnerDashboard() {
  const navigate = useNavigate();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [activeTab, setActiveTab] = useState("available");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUpdatingOrderId, setIsUpdatingOrderId] = useState(null);
  const [notification, setNotification] = useState("");
  const [availableOrders, setAvailableOrders] = useState([]);
  const [assignedOrders, setAssignedOrders] = useState([]);
  const [completedOrders, setCompletedOrders] = useState([]);
  const [storesById, setStoresById] = useState({});
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderDetails, setOrderDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [proofUploading, setProofUploading] = useState(false);
  const [commentMessage, setCommentMessage] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [partnerChatOpen, setPartnerChatOpen] = useState(false);
  const [partnerChatInput, setPartnerChatInput] = useState("");
  const [partnerChatLoading, setPartnerChatLoading] = useState(false);
  const [partnerChatMessages, setPartnerChatMessages] = useState([
    {
      id: "partner-chat-1",
      role: "assistant",
      text: "I can help with pickup steps, proof guidance, and route-side delivery notes.",
    },
  ]);

  const dashboardName = user?.fullName || "BlipOut Rider";

  const loadDashboardData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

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
      setNotification((current) =>
        current && current.startsWith("We couldn't") ? "" : current
      );
    } catch (error) {
      console.error("Could not load delivery dashboard.", error);
      setNotification("We couldn't load the delivery dashboard right now.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const loadOrderDetails = useCallback(async (order) => {
    setSelectedOrder(order);
    setDetailsLoading(true);
    setCommentMessage("");

    try {
      const response = await getOrderDetails(order.id, PARTNER_ROLE);
      setOrderDetails(response?.data || null);
    } catch (error) {
      console.error("Could not load delivery order details.", error);
      setNotification("We couldn't open that delivery right now.");
      setOrderDetails(null);
    } finally {
      setDetailsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadDashboardData({ silent: true });
      }
    }, 20000);

    return () => window.clearInterval(intervalId);
  }, [loadDashboardData]);

  useEffect(() => {
    const onKey = (event) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "1") setActiveTab("available");
      if (event.key === "2") setActiveTab("active");
      if (event.key === "3") setActiveTab("completed");
      if (event.key.toLowerCase() === "r") loadDashboardData({ silent: true });
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loadDashboardData]);

  const handleOrderUpdate = useCallback(
    async (orderId, config) => {
      setIsUpdatingOrderId(orderId);
      setNotification("");

      try {
        await updateOrderStatus(
          orderId,
          {
            status: config.nextStatus,
            note: config.note,
          },
          PARTNER_ROLE
        );
        setNotification(config.success);
        await loadDashboardData({ silent: true });

        if (selectedOrder?.id === orderId) {
          await loadOrderDetails({ ...selectedOrder, status: config.nextStatus });
        }
      } catch (error) {
        console.error("Could not update delivery order.", error);
        setNotification("We couldn't update that delivery right now.");
      } finally {
        setIsUpdatingOrderId(null);
      }
    },
    [loadDashboardData, loadOrderDetails, selectedOrder]
  );

  const handleProofUpload = useCallback(
    async (event, order) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      const proofType =
        PROOF_TYPES[order.status] || PROOF_TYPES.out_for_delivery;

      setProofUploading(true);
      setNotification("");

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("proofType", proofType);
        formData.append(
          "note",
          proofType === "pickup_photo"
            ? "Pickup proof captured by delivery partner."
            : "Handover proof captured by delivery partner."
        );
        await uploadOrderProof(order.id, formData, PARTNER_ROLE);
        setNotification("Proof uploaded and attached to the order.");
        await loadOrderDetails(order);
      } catch (error) {
        console.error("Could not upload proof.", error);
        setNotification("We couldn't upload that proof right now.");
      } finally {
        setProofUploading(false);
      }
    },
    [loadOrderDetails]
  );

  const handleCommentSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      if (!selectedOrder || !commentMessage.trim()) return;

      setSendingComment(true);
      try {
        await addOrderComment(
          selectedOrder.id,
          { message: commentMessage.trim() },
          PARTNER_ROLE
        );
        setCommentMessage("");
        await loadOrderDetails(selectedOrder);
      } catch (error) {
        console.error("Could not post rider note.", error);
        setNotification("We couldn't send that note right now.");
      } finally {
        setSendingComment(false);
      }
    },
    [commentMessage, loadOrderDetails, selectedOrder]
  );

  const handlePartnerChatSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      const message = partnerChatInput.trim();
      if (!message || partnerChatLoading) return;
      const currentDetailOrder = orderDetails?.order || selectedOrder;

      setPartnerChatMessages((prev) => [
        ...prev,
        { id: `partner-chat-user-${Date.now()}`, role: "user", text: message },
      ]);
      setPartnerChatInput("");
      setPartnerChatLoading(true);

      try {
        const response = await sendAssistantChat(
          {
            message,
            role: "delivery_partner",
            context: {
              activeTab,
              selectedOrderNumber: currentDetailOrder?.order_number || "",
              selectedOrderStatus: currentDetailOrder?.status || "",
            },
          },
          PARTNER_ROLE
        );

        setPartnerChatMessages((prev) => [
          ...prev,
          {
            id: `partner-chat-assistant-${Date.now()}`,
            role: "assistant",
            text: response?.data?.text || "I could not help with that route step right now.",
          },
        ]);
      } catch (error) {
        console.error("Delivery assistant failed.", error);
        setPartnerChatMessages((prev) => [
          ...prev,
          {
            id: `partner-chat-error-${Date.now()}`,
            role: "assistant",
            text: "The rider assistant is unavailable right now. Please try again in a moment.",
          },
        ]);
      } finally {
        setPartnerChatLoading(false);
      }
    },
    [activeTab, orderDetails, partnerChatInput, partnerChatLoading, selectedOrder]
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

  const detailOrder = orderDetails?.order || selectedOrder;
  const detailStore = detailOrder ? storesById[detailOrder.store_id] : null;

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fafbff_0%,#f4f5fb_40%,#eeedff_100%)] text-[#1E1633]">
      <header className="sticky top-0 z-20 border-b border-[#6c5ce7]/10 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => navigate(ROUTES.HOME)}
            className="flex items-center rounded-2xl px-2 py-1 transition-colors hover:bg-[#ede9ff]"
          >
            <div className="flex items-center gap-3">
              <BlipOutWordmark className="scale-[0.78] origin-left" />
              <div className="text-left">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6f7291]">
                  Delivery Partner
                </p>
                <h1 className="text-xl font-semibold tracking-[-0.04em] text-[#1E1633]">
                  {dashboardName}
                </h1>
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setPartnerChatOpen(true)}>
              <Bot size={16} className="mr-2" />
              Chat
            </Button>
            <Button variant="outline" onClick={() => loadDashboardData({ silent: true })}>
              {isRefreshing ? (
                <Loader2 size={16} className="mr-2 animate-spin" />
              ) : (
                <RefreshCcw size={16} className="mr-2" />
              )}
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
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Ready pickups",
              value: summary.available,
              note: "Orders waiting at the store",
              renderIcon: () => <Package size={20} />,
              iconTone: "bg-[#fff4de] text-[#F39C12]",
            },
            {
              label: "Active runs",
              value: summary.active,
              note: "Trips currently on your route",
              renderIcon: () => <Truck size={20} />,
              iconTone: "bg-[#f1eeff] text-[#6C5CE7]",
            },
            {
              label: "Route payout",
              value: formatCurrency(summary.activePayout),
              note: "Pending from active deliveries",
              renderIcon: () => <Wallet size={20} />,
              iconTone: "bg-[#edf9f1] text-[#2ECC71]",
            },
            {
              label: "Settled payout",
              value: formatCurrency(summary.completedPayout),
              note: "Completed delivery earnings",
              renderIcon: () => <CheckCircle2 size={20} />,
              iconTone: "bg-[#eef3ff] text-[#3498DB]",
            },
          ].map(({ label, value, note, renderIcon, iconTone }) => (
            <Card key={label} className="border border-[#6c5ce7]/10 bg-white/92 shadow-sm">
              <CardContent className="flex items-center gap-4 p-5">
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${iconTone}`}>
                  {renderIcon()}
                </div>
                <div>
                  <p className="text-sm text-[#6f7291]">{label}</p>
                  <p className="text-2xl font-semibold text-[#1E1633]">{value}</p>
                  <p className="mt-1 text-xs text-[#8a8fab]">{note}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Card className="border border-[#6c5ce7]/10 bg-[linear-gradient(180deg,#ffffff_0%,#f5f6fa_100%)] shadow-[0_18px_42px_rgba(30,22,51,0.08)]">
            <CardHeader className="pb-3">
              <CardTitle className="text-2xl font-semibold text-[#1E1633]">
                Delivery Board
              </CardTitle>
              <CardDescription className="text-[#6f7291]">
                Claim ready pickups, move them to the route, upload proof, and close each handover cleanly.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {notification ? (
                <div className="rounded-2xl border border-[#6c5ce7]/14 bg-[#f3f0ff] px-4 py-3 text-sm text-[#4b4484]">
                  {notification}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {TAB_OPTIONS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? "bg-[#6C5CE7] text-white"
                        : "border border-[#6c5ce7]/10 bg-white text-[#6f7291]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, index) => (
                    <div
                      key={index}
                      className="h-56 animate-pulse rounded-[24px] border border-[#6c5ce7]/10 bg-white/70"
                    />
                  ))
                ) : visibleOrders.length ? (
                  visibleOrders.map((order) => {
                    const store = storesById[order.store_id];
                    const action = buildActionConfig(activeTab, order);
                    const meta = statusMeta(order.status);

                    return (
                      <Card
                        key={order.id}
                        className="border border-[#6c5ce7]/10 bg-white/92 shadow-sm transition-transform hover:-translate-y-0.5"
                      >
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8a8fab]">
                                {order.order_number}
                              </p>
                              <h3 className="mt-2 text-lg font-semibold text-[#1E1633]">
                                {store?.business_name || store?.name || "Local store pickup"}
                              </h3>
                              <p className="mt-1 text-sm text-[#6f7291]">
                                {meta.help}
                              </p>
                            </div>
                            <Badge className={`rounded-full px-3 py-1 text-xs ${meta.chip}`}>
                              {meta.label}
                            </Badge>
                          </div>

                          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                            <div className="rounded-2xl bg-[#f5f6fa] px-3 py-3">
                              <p className="text-xs uppercase tracking-[0.14em] text-[#8a8fab]">
                                Order total
                              </p>
                              <p className="mt-1 font-semibold text-[#1E1633]">
                                {formatCurrency(order.grand_total)}
                              </p>
                            </div>
                            <div className="rounded-2xl bg-[#f5f6fa] px-3 py-3">
                              <p className="text-xs uppercase tracking-[0.14em] text-[#8a8fab]">
                                Rider payout
                              </p>
                              <p className="mt-1 font-semibold text-[#1E1633]">
                                {formatCurrency(order.delivery_partner_payout_amount)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 space-y-2 text-sm text-[#6f7291]">
                            <div className="flex items-center gap-2">
                              <Clock3 size={15} className="text-[#6C5CE7]" />
                              <span>Created {formatTime(order.created_at)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MapPin size={15} className="text-[#F39C12]" />
                              <span>{buildPickupAddress(order, store)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Route size={15} className="text-[#3498DB]" />
                              <span>{buildDropAddress(order)}</span>
                            </div>
                          </div>

                          <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Button
                              variant="outline"
                              onClick={() => loadOrderDetails(order)}
                            >
                              <MessageSquare size={16} className="mr-2" />
                              Open details
                            </Button>

                            {action ? (
                              <Button
                                onClick={() => handleOrderUpdate(order.id, action)}
                                disabled={isUpdatingOrderId === order.id}
                              >
                                {isUpdatingOrderId === order.id ? "Updating..." : action.label}
                                <ArrowRight size={16} className="ml-2" />
                              </Button>
                            ) : (
                              <Button variant="outline" onClick={() => loadOrderDetails(order)}>
                                <ShieldCheck size={16} className="mr-2" />
                                View summary
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })
                ) : (
                  <Card className="border border-dashed border-[#d8dcf0] bg-white/80 lg:col-span-2">
                    <CardContent className="p-10 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#f1eeff] text-[#6C5CE7]">
                        <Truck size={24} />
                      </div>
                      <h3 className="mt-4 text-lg font-semibold text-[#1E1633]">
                        Nothing in this lane right now
                      </h3>
                      <p className="mt-2 text-sm text-[#6f7291]">
                        Switch tabs or refresh in a moment. New pickup-ready orders will appear here automatically.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border border-[#6c5ce7]/10 bg-white/92 shadow-sm">
            <CardHeader>
              <CardTitle className="text-xl font-semibold text-[#1E1633]">
                Rider playbook
              </CardTitle>
              <CardDescription className="text-[#6f7291]">
                Keep every order simple: claim, open details, upload proof, add a note, and complete the handover.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                {
                  title: "1. Claim pickup",
                  body: "Available orders already come from the ready-for-pickup backend scope, so riders only see work that can actually be claimed.",
                  tone: "bg-[#fff4de] text-[#b06b00]",
                },
                {
                  title: "2. Open details",
                  body: "Use the detail view to review order items, pickup address, payout, comments, and proof history before moving.",
                  tone: "bg-[#eef3ff] text-[#236aa0]",
                },
                {
                  title: "3. Upload proof",
                  body: "Pickup and handover proof can be captured directly from the device camera so the order closes more cleanly.",
                  tone: "bg-[#edf9f1] text-[#1f8f4f]",
                },
                {
                  title: "4. Add note",
                  body: "If anything changes on the route, drop a short rider note so the store and customer have one shared thread.",
                  tone: "bg-[#f3f0ff] text-[#5d4ad8]",
                },
                {
                  title: "5. Complete delivery",
                  body: "Once handover is done, close the delivery from the same screen so payout and history stay in sync.",
                  tone: "bg-[#fff2f1] text-[#b94b3f]",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#6c5ce7]/10 bg-[#f8f9ff] p-4"
                >
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${item.tone}`}>
                    Step
                  </span>
                  <h3 className="mt-3 font-semibold text-[#1E1633]">{item.title}</h3>
                  <p className="mt-2 text-sm text-[#6f7291]">{item.body}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      </main>

      <Dialog open={Boolean(selectedOrder)} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <DialogContent className="max-w-[92vw] sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {detailOrder?.order_number || "Delivery order"}
            </DialogTitle>
            <DialogDescription>
              Keep the delivery updated, add a rider note, and attach proof from one clean workspace.
            </DialogDescription>
          </DialogHeader>

          {detailsLoading || !detailOrder ? (
            <div className="space-y-3 py-6">
              <div className="h-20 animate-pulse rounded-2xl bg-[#f5f6fa]" />
              <div className="h-36 animate-pulse rounded-2xl bg-[#f5f6fa]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#f5f6fa]" />
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="space-y-4">
                <div className="rounded-3xl border border-[#6c5ce7]/10 bg-[#f8f9ff] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a8fab]">
                        Pickup store
                      </p>
                      <h3 className="mt-2 text-lg font-semibold text-[#1E1633]">
                        {detailStore?.business_name || detailStore?.name || "Local store"}
                      </h3>
                      <p className="mt-1 text-sm text-[#6f7291]">
                        {buildPickupAddress(detailOrder, detailStore)}
                      </p>
                    </div>
                    <Badge className={statusMeta(detailOrder.status).chip}>
                      {statusMeta(detailOrder.status).label}
                    </Badge>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-[#6c5ce7]/10">
                      <p className="text-xs uppercase tracking-[0.14em] text-[#8a8fab]">
                        Customer drop
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#1E1633]">
                        {buildDropAddress(detailOrder)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-[#6c5ce7]/10">
                      <p className="text-xs uppercase tracking-[0.14em] text-[#8a8fab]">
                        Payout
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#1E1633]">
                        {formatCurrency(detailOrder.delivery_partner_payout_amount)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#6c5ce7]/10 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-[#1E1633]">Order items</h3>
                      <p className="text-sm text-[#6f7291]">
                        Quick glance before pickup or handover.
                      </p>
                    </div>
                    <Badge variant="outline">{orderDetails?.items?.length || 0} items</Badge>
                  </div>
                  <div className="mt-4 space-y-3">
                    {(orderDetails?.items || []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-2xl bg-[#f5f6fa] px-3 py-3"
                      >
                        <div>
                          <p className="font-medium text-[#1E1633]">
                            {item.product_name_snapshot}
                          </p>
                          <p className="text-sm text-[#6f7291]">
                            Qty {item.quantity}
                          </p>
                        </div>
                        <p className="font-semibold text-[#2A2147]">
                          {formatCurrency(item.total_amount)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl border border-[#6c5ce7]/10 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-[#1E1633]">Proofs</h3>
                      <p className="text-sm text-[#6f7291]">
                        Attach pickup or handover proof straight from the device camera.
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center rounded-2xl bg-[#6C5CE7] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5a4ad6]">
                      {proofUploading ? (
                        <Loader2 size={16} className="mr-2 animate-spin" />
                      ) : (
                        <ImagePlus size={16} className="mr-2" />
                      )}
                      Upload proof
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(event) => handleProofUpload(event, detailOrder)}
                        disabled={proofUploading}
                      />
                    </label>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {(orderDetails?.proofs || []).length ? (
                      orderDetails.proofs.map((proof) => (
                        <div
                          key={proof.id}
                          className="rounded-2xl border border-[#6c5ce7]/10 bg-[#f8f9ff] p-3"
                        >
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8a8fab]">
                            {normalizeStatus(proof.proof_type)}
                          </p>
                          <a
                            href={proof.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 block text-sm font-medium text-[#6C5CE7] underline-offset-2 hover:underline"
                          >
                            Open uploaded proof
                          </a>
                          <p className="mt-2 text-xs text-[#8a8fab]">
                            Captured {formatTime(proof.created_at)}
                          </p>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-dashed border-[#d8dcf0] bg-[#fafbff] p-4 text-sm text-[#6f7291] sm:col-span-2">
                        No proof uploaded yet. Use the upload button to capture pickup or handover.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl border border-[#6c5ce7]/10 bg-white p-4">
                  <h3 className="font-semibold text-[#1E1633]">Next action</h3>
                  <p className="mt-2 text-sm text-[#6f7291]">
                    Keep the workflow simple and move the delivery only one stage at a time.
                  </p>
                  {buildActionConfig(
                    detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                    detailOrder
                  ) ? (
                    <Button
                      className="mt-4 w-full"
                      disabled={isUpdatingOrderId === detailOrder.id}
                      onClick={() =>
                        handleOrderUpdate(
                          detailOrder.id,
                          buildActionConfig(
                            detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                            detailOrder
                          )
                        )
                      }
                    >
                      {isUpdatingOrderId === detailOrder.id ? "Updating..." : buildActionConfig(
                        detailOrder.status === "delivered" ? "completed" : detailOrder.delivery_partner_id ? "active" : "available",
                        detailOrder
                      )?.label}
                      <ArrowRight size={16} className="ml-2" />
                    </Button>
                  ) : (
                    <div className="mt-4 rounded-2xl bg-[#edf9f1] px-4 py-3 text-sm text-[#1f8f4f]">
                      This delivery is already closed.
                    </div>
                  )}
                </div>

                <div className="rounded-3xl border border-[#6c5ce7]/10 bg-white p-4">
                  <h3 className="font-semibold text-[#1E1633]">Rider notes</h3>
                  <p className="mt-2 text-sm text-[#6f7291]">
                    Add a short update for the store or customer if anything changes on the route.
                  </p>

                  <ScrollArea className="mt-4 h-48 rounded-2xl border border-[#eceef7] bg-[#fafbff] p-3">
                    <div className="space-y-3">
                      {(orderDetails?.comments || []).length ? (
                        orderDetails.comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="rounded-2xl bg-white px-3 py-3 ring-1 ring-[#6c5ce7]/10"
                          >
                            <p className="text-sm text-[#1E1633]">{comment.message}</p>
                            <p className="mt-1 text-xs text-[#8a8fab]">
                              {formatTime(comment.created_at)}
                            </p>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-2xl border border-dashed border-[#d8dcf0] bg-white px-3 py-4 text-sm text-[#6f7291]">
                          No rider notes yet.
                        </div>
                      )}
                    </div>
                  </ScrollArea>

                  <form className="mt-4 flex gap-2" onSubmit={handleCommentSubmit}>
                    <input
                      value={commentMessage}
                      onChange={(event) => setCommentMessage(event.target.value)}
                      placeholder="Share a pickup or delivery note"
                      className="flex-1 rounded-2xl border border-[#d8dcf0] bg-white px-3 py-2.5 text-sm text-[#1E1633] outline-none transition-colors focus:border-[#6C5CE7] focus:ring-2 focus:ring-[#6C5CE7]/15"
                    />
                    <Button type="submit" disabled={sendingComment || !commentMessage.trim()}>
                      {sendingComment ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Send size={16} />
                      )}
                    </Button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={partnerChatOpen} onOpenChange={setPartnerChatOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Rider assistant</DialogTitle>
            <DialogDescription>
              Ask for pickup help, proof guidance, or the next best route step.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <ScrollArea className="h-72 rounded-2xl border border-[#e6e9f7] bg-[#fafbff] p-4">
              <div className="space-y-3">
                {partnerChatMessages.map((message) => (
                  <div
                    key={message.id}
                    className={`rounded-2xl px-4 py-3 text-sm ${
                      message.role === "user"
                        ? "ml-auto max-w-[88%] bg-[#6C5CE7] text-white"
                        : "max-w-[88%] bg-white text-[#1E1633] ring-1 ring-[#6c5ce7]/10"
                    }`}
                  >
                    {message.text}
                  </div>
                ))}
                {partnerChatLoading ? (
                  <div className="max-w-[88%] rounded-2xl bg-white px-4 py-3 text-sm text-[#6f7291] ring-1 ring-[#6c5ce7]/10">
                    Thinking through the route...
                  </div>
                ) : null}
              </div>
            </ScrollArea>
            <form className="flex gap-2" onSubmit={handlePartnerChatSubmit}>
              <input
                value={partnerChatInput}
                onChange={(event) => setPartnerChatInput(event.target.value)}
                placeholder="Ask about pickups, proofs, or route steps"
                className="flex-1 rounded-2xl border border-[#d8dcf0] bg-white px-4 py-2.5 text-sm text-[#1E1633] outline-none transition-colors focus:border-[#6C5CE7] focus:ring-2 focus:ring-[#6C5CE7]/15"
              />
              <Button type="submit" disabled={!partnerChatInput.trim() || partnerChatLoading}>
                <Send size={16} />
              </Button>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
