import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { validate } from "../middleware/validate.js";
import { postAssistantChat } from "../controllers/ai-controller.js";
import { chatRequestSchema } from "../validators/ai.js";

const router = Router();

router.post("/chat", validate({ body: chatRequestSchema }), asyncHandler(postAssistantChat));

export default router;
