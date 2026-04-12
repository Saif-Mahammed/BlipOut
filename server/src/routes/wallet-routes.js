import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { getWallet, topupWallet } from "../controllers/wallet-controller.js";
import { validate } from "../middleware/validate.js";
import { walletTopupSchema } from "../validators/wallet.js";

const router = Router();

router.get("/", asyncHandler(getWallet));
router.post("/topups", validate({ body: walletTopupSchema }), asyncHandler(topupWallet));

export default router;
