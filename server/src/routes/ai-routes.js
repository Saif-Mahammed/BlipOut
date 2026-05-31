import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { env } from "../config/env.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { validate } from "../middleware/validate.js";
import { postAssistantChat } from "../controllers/ai-controller.js";
import { chatRequestSchema } from "../validators/ai.js";

const router = Router();

router.post(
  "/chat",
  createRateLimiter({
    prefix: "ai-chat",
    max: env.rateLimitAiMax,
  }),
  validate({ body: chatRequestSchema }),
  asyncHandler(postAssistantChat),
);

export default router;
