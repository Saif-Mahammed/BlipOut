import { Router } from "express";
import {
  acceptTnc,
  confirmOtp,
  loginLocalAccount,
  registerLocalAccount,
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

router.post("/register", authLimiter, validate({ body: registerSchema }), asyncHandler(registerLocalAccount));
router.post("/login", authLimiter, validate({ body: loginSchema }), asyncHandler(loginLocalAccount));
router.post("/otp/send", otpLimiter, asyncHandler(sendOtp));
router.post("/otp/verify", asyncHandler(confirmOtp));
router.post("/tnc/accept", asyncHandler(acceptTnc));

export default router;
