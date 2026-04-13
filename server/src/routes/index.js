import { Router } from "express";
import adminRoutes from "./admin-routes.js";
import aiRoutes from "./ai-routes.js";
import disputeRoutes from "./dispute-routes.js";
import engagementRoutes from "./engagement-routes.js";
import orderRoutes from "./order-routes.js";
import productRoutes from "./product-routes.js";
import profileRoutes from "./profile-routes.js";
import storeRoutes from "./store-routes.js";
import walletRoutes from "./wallet-routes.js";

const router = Router();

router.use("/admin", adminRoutes);
router.use("/ai", aiRoutes);
router.use("/stores", storeRoutes);
router.use("/products", productRoutes);
router.use("/orders", orderRoutes);
router.use("/wallet", walletRoutes);
router.use("/disputes", disputeRoutes);
router.use("/engagement", engagementRoutes);
router.use("/profile", profileRoutes);

export default router;
