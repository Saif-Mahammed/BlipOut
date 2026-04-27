import { Router } from "express";
import adminRoutes from "./admin-routes.js";
import aiRoutes from "./ai-routes.js";
import disputeRoutes from "./dispute-routes.js";
import engagementRoutes from "./engagement-routes.js";
import orderRoutes from "./order-routes.js";
import productRoutes from "./product-routes.js";
import profileRoutes from "./profile-routes.js";
import razorpayRoutes from "./razorpay-routes.js";
import storeRoutes from "./store-routes.js";
import thelaRoutes from "./thela-routes.js";
import walletRoutes from "./wallet-routes.js";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();

router.use("/admin", adminRoutes);
router.use("/ai", aiRoutes);
router.use("/stores", storeRoutes);
router.use("/products", productRoutes);
router.use("/orders", orderRoutes);
router.use("/wallet", walletRoutes);
router.use("/payments/razorpay", razorpayRoutes);
router.use("/disputes", disputeRoutes);
router.use("/engagement", engagementRoutes);
router.use("/profile", profileRoutes);
router.use("/thela", thelaRoutes);
router.post("/push/subscribe", asyncHandler(async (req, res) => {
  res.status(201).json({
    success: true,
    data: {
      subscribed: true,
      subscription: req.body?.subscription || null,
    },
  });
}));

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
