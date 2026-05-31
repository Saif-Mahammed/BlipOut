import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth } from "../middleware/auth.js";
import {
  createWaitlistSignup,
  getReferralStats,
  getWaitlistSummary,
} from "../services/waitlist-service.js";

const router = Router();

// POST /api/waitlist — public signup endpoint
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { email, phone, name, referredBy, source, city } = req.body;
    const result = await createWaitlistSignup({
      email,
      phone,
      name,
      referredBy,
      source,
      city,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    const statusCode = result.alreadyRegistered ? 200 : 201;
    res.status(statusCode).json({ success: true, data: result });
  }),
);

// GET /api/waitlist/referral/:code — check referral stats (public, no auth required)
router.get(
  "/referral/:code",
  asyncHandler(async (req, res) => {
    const stats = await getReferralStats(req.params.code);
    res.json({ success: true, data: stats });
  }),
);

// GET /api/waitlist/summary — admin summary (requires auth)
router.get(
  "/summary",
  requireAuth,
  asyncHandler(async (req, res) => {
    const summary = await getWaitlistSummary();
    res.json({ success: true, data: summary });
  }),
);

export default router;
