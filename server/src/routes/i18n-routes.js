import express, { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { translateBatch } from "../controllers/i18n-controller.js";

const router = Router();
router.use(express.json({ limit: "512kb" }));

const i18nLimiter = createRateLimiter({ prefix: "i18n", max: 60 });

router.post("/translate-batch", i18nLimiter, asyncHandler(translateBatch));

export default router;
