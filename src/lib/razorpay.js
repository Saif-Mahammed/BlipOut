import { loadScript } from "@/lib/api";

export async function openRazorpay(order, { user, description }) {
  await loadScript("https://checkout.razorpay.com/v1/checkout.js");
  const key = order.key || order.keyId || order.key_id || import.meta.env.VITE_RAZORPAY_KEY_ID;
  if (!key) throw new Error("Payment is not configured yet. Please try again later.");
  const orderId = order.id || order.order_id || order.razorpay_order_id;
  if (!orderId || !Number.isFinite(Number(order.amount)) || Number(order.amount) < 100) {
    throw new Error("Payment details were incomplete. No payment was started; please try again.");
  }
  if (typeof window.Razorpay !== "function") throw new Error("Secure checkout did not initialize. Please try again.");
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (callback, value) => {
      if (settled) return;
      settled = true;
      callback(value);
    };
    const rz = new window.Razorpay({
      key,
      order_id: orderId,
      amount: order.amount,
      currency: order.currency || "INR",
      name: "BlipOut",
      description,
      prefill: {
        name: user?.name || user?.full_name || "",
        contact: user?.phone || user?.mobile || "",
        email: user?.email || "",
      },
      config: {
        display: {
          blocks: {
            upi: {
              name: "UPI · PhonePe, GPay, Paytm, FamPay",
              instruments: [
                { method: "upi", flows: ["intent", "collect", "qr"] },
              ],
            },
            other: {
              name: "Cards, Wallets & Netbanking",
              instruments: [
                { method: "card" },
                { method: "wallet" },
                { method: "netbanking" },
              ],
            },
          },
          sequence: ["block.upi", "block.other"],
          preferences: { show_default_blocks: true },
        },
      },
      theme: { color: "#1C1915" },
      handler: (payment) => settle(resolve, payment),
      modal: { ondismiss: () => settle(reject, new Error("Payment cancelled")) },
    });
    rz.on("payment.failed", (r) => settle(reject, new Error(r?.error?.description || "Payment failed")));
    if (typeof document !== "undefined" && document.body) {
      document.body.style.pointerEvents = "";
    }
    try { rz.open(); }
    catch (error) { settle(reject, new Error(error?.message || "Secure checkout could not open. Please try again.")); }
  });
}
