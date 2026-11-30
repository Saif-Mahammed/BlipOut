import { Router } from "express";
import {
  acceptTnc,
  confirmPhoneOtp,
  loginPhoneAccount,
  loginLocalAccount,
  registerPhoneAccount,
  registerLocalAccount,
  sendPhoneOtp,
  verifyWidgetOtp,
} from "../controllers/auth-controller.js";
import { asyncHandler } from "../utils/async-handler.js";
import { validate } from "../middleware/validate.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { verifyTurnstileIfEnabled } from "../middleware/turnstile.js";
import { requireAuth } from "../middleware/auth.js";
import {
  loginSchema,
  registerSchema,
} from "../validators/auth.js";
import passwordResetRoutes from "./password-reset.js";

const router = Router();
const authLimiter = createRateLimiter({
  prefix: "auth",
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyBy: "ip",
  message: "Too many login attempts. Please try again in 15 minutes.",
});
const phoneOtpLimiter = createRateLimiter({
  prefix: "phone-otp-send",
  windowMs: 10 * 60 * 1000,
  max: 6,
  keyBy: (req) => String(req.body?.phone || req.ip || "unknown").replace(/[^\d]/g, "") || req.ip,
  requireRedis: process.env.NODE_ENV === "production",
});
const phoneAuthLimiter = createRateLimiter({
  prefix: "phone-auth",
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyBy: (req) => String(req.body?.phone || req.ip || "unknown").replace(/[^\d]/g, "") || req.ip,
  requireRedis: process.env.NODE_ENV === "production",
  message: "Too many phone verification attempts. Please try again in 15 minutes.",
});

router.post("/register", authLimiter, verifyTurnstileIfEnabled, validate({ body: registerSchema }), asyncHandler(registerLocalAccount));
router.post("/login", authLimiter, verifyTurnstileIfEnabled, validate({ body: loginSchema }), asyncHandler(loginLocalAccount));
router.post("/otp/phone/send", phoneOtpLimiter, asyncHandler(sendPhoneOtp));
router.post("/otp/phone/verify", phoneAuthLimiter, asyncHandler(confirmPhoneOtp));
router.post("/verify-widget-otp", phoneAuthLimiter, asyncHandler(verifyWidgetOtp));
router.post("/login/phone", phoneAuthLimiter, asyncHandler(loginPhoneAccount));
router.post("/register/phone", phoneAuthLimiter, asyncHandler(registerPhoneAccount));
router.post("/tnc/accept", requireAuth, asyncHandler(acceptTnc));
router.use("/", passwordResetRoutes);

export default router;
