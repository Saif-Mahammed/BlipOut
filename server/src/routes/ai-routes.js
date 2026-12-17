import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { env } from "../config/env.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { validate } from "../middleware/validate.js";
import { postAssistantCancelOrder, postAssistantChat } from "../controllers/ai-controller.js";
import { assistantCancelOrderSchema, chatRequestSchema } from "../validators/ai.js";
import { postDisputeAiTts } from "../controllers/dispute-controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/require-role.js";
import { ROLES } from "../config/constants.js";

const router = Router();

router.post(
  "/chat",
  createRateLimiter({
    prefix: "ai-chat",
    max: env.rateLimitAiMax,
  }),
  requireAuth,
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN),
  validate({ body: chatRequestSchema }),
  asyncHandler(postAssistantChat),
);

router.post(
  "/tts",
  createRateLimiter({ prefix: "ai-tts", max: 30 }),
  requireAuth,
  requireRole(ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.THELA_VENDOR, ROLES.LOCAL_MOBILITY_PROVIDER, ROLES.ADMIN),
  asyncHandler(postDisputeAiTts),
);

router.post(
  "/orders/:orderId/cancel",
  createRateLimiter({ prefix: "ai-order-cancel", max: 5 }),
  requireAuth,
  requireRole(ROLES.CUSTOMER),
  validate({ body: assistantCancelOrderSchema }),
  asyncHandler(postAssistantCancelOrder),
);

export default router;
