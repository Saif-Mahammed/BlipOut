import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { analyzeProductImage, transcribeProductVoice } from "../controllers/vision-controller.js";

const router = Router();

const visionLimiter = createRateLimiter({ prefix: "vision", max: 20 });

router.post("/analyze-image", requireAuth, visionLimiter, asyncHandler(analyzeProductImage));
router.post("/voice-to-product", requireAuth, visionLimiter, asyncHandler(transcribeProductVoice));

export default router;
