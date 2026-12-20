import crypto from "crypto";
import { Router } from "express";
import adminRoutes from "./admin-routes.js";
import aiRoutes from "./ai-routes.js";
import i18nRoutes from "./i18n-routes.js";
import alertRoutes from "./alert-routes.js";
import cartRoutes from "./cart-routes.js";
import disputeRoutes from "./dispute-routes.js";
import engagementRoutes from "./engagement-routes.js";
import orderRoutes from "./order-routes.js";
import pricingRoutes from "./pricing-routes.js";
import productRoutes from "./product-routes.js";
import profileRoutes from "./profile-routes.js";
import dataExportRoutes from "./data-export.js";
import pushRoutes from "./push-routes.js";
import razorpayRoutes from "./razorpay-routes.js";
import storeRoutes from "./store-routes.js";
import supportRoutes from "./support-routes.js";
import notificationRoutes from "./notification-routes.js";
import loyaltyRoutes from "./loyalty-routes.js";
import wishlistRoutes from "./wishlist-routes.js";
import vendorRoutes from "./vendor-routes.js";
import visionRoutes from "./vision-routes.js";
import walletRoutes from "./wallet-routes.js";
import waitlistRoutes from "./waitlist-routes.js";
import thelaRoutes from "./thela-routes.js";
import callsRoutes from "./calls-routes.js";
import { query } from "../db/pool.js";
import { logoutLocalSession, refreshLocalSession } from "../controllers/auth-controller.js";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/require-role.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.use("/admin", requireAuth, adminRoutes);
router.use("/ai", aiRoutes);
router.use("/i18n", i18nRoutes);
router.use("/vision", visionRoutes);
router.use("/alerts", alertRoutes);
router.use("/cart", cartRoutes);
router.use("/stores", storeRoutes);
router.use("/products", productRoutes);
router.use("/orders", orderRoutes);
router.use("/pricing", pricingRoutes);
router.use("/wallet", walletRoutes);
router.post("/auth/refresh", asyncHandler(refreshLocalSession));
router.post("/auth/logout", asyncHandler(logoutLocalSession));
router.use("/payments/razorpay", razorpayRoutes);
router.use("/disputes", disputeRoutes);
router.use("/engagement", engagementRoutes);
router.use("/profile", profileRoutes);
router.use("/profile", dataExportRoutes);
router.use("/push", pushRoutes);
router.use("/notifications", notificationRoutes);
router.use("/loyalty", loyaltyRoutes);
router.use("/wishlist", wishlistRoutes);
router.use("/support", supportRoutes);
router.use("/vendor", vendorRoutes);
router.use("/thela", thelaRoutes);
router.use("/calls", callsRoutes);
router.post("/partner/availability", requireRole(ROLES.LOCAL_MOBILITY_PROVIDER), asyncHandler(async (req, res) => {
  const isAvailable = Boolean(req.body?.isAvailable);
  await query(
    "update delivery_partners set is_available = $2, updated_at = now() where user_id = $1",
    [req.auth.profile.id, isAvailable],
  );
  res.json({ success: true, data: { isAvailable } });
}));
router.use("/partner", (_req, res) => res.status(410).json({
  success: false,
  error: { code: "DELIVERY_OPERATIONS_RETIRED", message: "BlipOut no longer manages delivery-partner workflows." },
}));
router.use("/waitlist", waitlistRoutes);

router.get("/ice-servers", (_req, res) => {
  const iceServers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
  const turnSecret = String(process.env.TURN_SECRET || "").trim();
  const turnUrls = String(process.env.TURN_URLS || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  if (turnSecret && turnUrls.length) {
    const ttlSeconds = 3600;
    const expiry = Math.floor(Date.now() / 1000) + ttlSeconds;
    const username = `${expiry}:blipout`;
    const credential = crypto.createHmac("sha1", turnSecret).update(username).digest("base64");
    iceServers.push({
      urls: turnUrls,
      username,
      credential,
    });
  }
  res.json({ success: true, data: { iceServers } });
});

if (process.env.ENABLE_DEV_AUTH_BYPASS === "true") {
  router.post("/dev/reset-local-seed-data", asyncHandler(async (req, res) => {
    await query(`delete from order_items where order_id in
      (select id from orders where created_at < now() - interval '1 hour')`);
    await query(`delete from wallet_transactions where created_at
      < now() - interval '1 hour' and transaction_type != 'topup'`);
    await query(`delete from orders where created_at
      < now() - interval '1 hour'`);
    res.json({ success: true, message: "Local seed data cleared." });
  }));
}

export default router;
