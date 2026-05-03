import { Router } from "express";
import adminRoutes from "./admin-routes.js";
import aiRoutes from "./ai-routes.js";
import disputeRoutes from "./dispute-routes.js";
import engagementRoutes from "./engagement-routes.js";
import orderRoutes from "./order-routes.js";
import partnerRoutes from "./partner-routes.js";
import pricingRoutes from "./pricing-routes.js";
import productRoutes from "./product-routes.js";
import profileRoutes from "./profile-routes.js";
import pushRoutes from "./push-routes.js";
import razorpayRoutes from "./razorpay-routes.js";
import storeRoutes from "./store-routes.js";
import supportRoutes from "./support-routes.js";
import thelaRoutes from "./thela-routes.js";
import notificationRoutes from "./notification-routes.js";
import vendorRoutes from "./vendor-routes.js";
import walletRoutes from "./wallet-routes.js";
import { query } from "../db/pool.js";
import { refreshLocalSession } from "../controllers/auth-controller.js";
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();

router.use("/admin", adminRoutes);
router.use("/ai", aiRoutes);
router.use("/stores", storeRoutes);
router.use("/products", productRoutes);
router.use("/orders", orderRoutes);
router.use("/pricing", pricingRoutes);
router.use("/wallet", walletRoutes);
router.post("/auth/refresh", asyncHandler(refreshLocalSession));
router.use("/payments/razorpay", razorpayRoutes);
router.use("/disputes", disputeRoutes);
router.use("/engagement", engagementRoutes);
router.use("/profile", profileRoutes);
router.use("/push", pushRoutes);
router.use("/notifications", notificationRoutes);
router.use("/support", supportRoutes);
router.use("/thela", thelaRoutes);
router.use("/vendor", vendorRoutes);
router.use("/partner", partnerRoutes);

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
