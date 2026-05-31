import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { getMyLoyalty, getMyReferral } from "../controllers/loyalty-controller.js";

const router = Router();

router.get("/me", asyncHandler(getMyLoyalty));
router.get("/referral", asyncHandler(getMyReferral));

export default router;
