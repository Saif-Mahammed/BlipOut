import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { getWallet, topupWallet } from "../controllers/wallet-controller.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { env } from "../config/env.js";
import { validate } from "../middleware/validate.js";
import { walletTopupSchema } from "../validators/wallet.js";

const router = Router();

router.get("/", asyncHandler(getWallet));
router.post(
  "/topups",
  createRateLimiter({
    prefix: "wallet-topups",
    max: env.rateLimitWalletMax,
  }),
  validate({ body: walletTopupSchema }),
  asyncHandler(topupWallet),
);

export default router;
