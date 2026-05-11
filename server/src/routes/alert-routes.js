import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { createNotifyMeAlert } from "../controllers/alert-controller.js";

const router = Router();

router.post("/notify-me", asyncHandler(createNotifyMeAlert));

export default router;
