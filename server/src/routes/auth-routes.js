import { Router } from "express";
import {
  acceptTnc,
  confirmOtp,
  confirmPhoneOtp,
  loginPhoneAccount,
  loginLocalAccount,
  registerPhoneAccount,
  registerLocalAccount,
  sendPhoneOtp,
  sendOtp,
} from "../controllers/auth-controller.js";
import { asyncHandler } from "../utils/async-handler.js";
import { validate } from "../middleware/validate.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import {
  loginSchema,
  registerSchema,
} from "../validators/auth.js";

const router = Router();
const authLimiter = createRateLimiter({
  prefix: "auth",
  windowMs: 60 * 1000,
  max: 10,
  keyBy: "ip",
});
const otpLimiter = createRateLimiter({
  prefix: "otp-send",
  windowMs: 10 * 60 * 1000,
  max: 3,
  keyBy: "ip",
});
const phoneOtpLimiter = createRateLimiter({
  prefix: "phone-otp-send",
  windowMs: 10 * 60 * 1000,
  max: 3,
  keyBy: (req) => String(req.body?.phone || req.ip || "unknown").replace(/[^\d]/g, "") || req.ip,
});

router.post("/register", authLimiter, validate({ body: registerSchema }), asyncHandler(registerLocalAccount));
router.post("/login", authLimiter, validate({ body: loginSchema }), asyncHandler(loginLocalAccount));
router.post("/otp/send", otpLimiter, asyncHandler(sendOtp));
router.post("/otp/verify", asyncHandler(confirmOtp));
router.post("/otp/phone/send", phoneOtpLimiter, asyncHandler(sendPhoneOtp));
router.post("/otp/phone/verify", asyncHandler(confirmPhoneOtp));
router.post("/login/phone", authLimiter, asyncHandler(loginPhoneAccount));
router.post("/register/phone", authLimiter, asyncHandler(registerPhoneAccount));
router.post("/tnc/accept", asyncHandler(acceptTnc));

export default router;
