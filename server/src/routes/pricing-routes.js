import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { previewPricing } from "../services/pricing-service.js";

const router = Router();

router.post("/quote", asyncHandler(async (req, res) => {
  const distanceMeters = Number(req.body?.distanceMeters ?? req.body?.distance_meters ?? 0);
  const data = await previewPricing(distanceMeters);
  res.json({ success: true, data });
}));

export default router;
