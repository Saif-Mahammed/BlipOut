import crypto from "crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { validate } from "../middleware/validate.js";
import { verifyTurnstileIfEnabled } from "../middleware/turnstile.js";
import { passwordSchema } from "../validators/auth.js";
import {
  createAndSendPhoneOtp,
  normalizeIndianPhone,
  verifyPhoneOtp,
} from "../services/otp-service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";

const router = Router();

const forgotPasswordSchema = z.object({
  phone: z.string().trim().min(8).max(32),
  language: z.string().trim().max(12).optional(),
});

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1).optional(),
    phone: z.string().trim().min(8).max(32).optional(),
    otp: z.string().trim().regex(/^\d{6}$/).optional(),
    newPassword: passwordSchema,
  })
  .superRefine((value, context) => {
    if (value.token) return;
    if (!value.phone) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Phone number is required.",
      });
    }
    if (!value.otp) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["otp"],
        message: "OTP is required.",
      });
    }
  });

const passwordResetLimiter = createRateLimiter({
  prefix: "password-reset",
  windowMs: 15 * 60 * 1000,
  max: 3,
  keyBy: "ip",
  message: "Too many password reset requests. Please try again in 15 minutes.",
});

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function buildGenericPhoneResetResponse() {
  return {
    success: true,
    message: "If this phone number is registered, you'll receive a WhatsApp OTP.",
  };
}

async function getProfileByPhone(phone) {
  const normalizedPhone = normalizeIndianPhone(phone);
  const phoneDigits = String(normalizedPhone || phone || "").replace(/[^\d]/g, "").slice(-10);
  if (!phoneDigits) {
    return null;
  }

  const { rows } = await query(
    `
      select id, phone
      from profiles
      where right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) = $1
        and deleted_at is null
        and coalesce(is_active, true) = true
      order by created_at asc
      limit 1
    `,
    [phoneDigits],
  );
  return rows[0] || null;
}

router.post(
  "/forgot-password",
  passwordResetLimiter,
  verifyTurnstileIfEnabled,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(async (req, res) => {
    const genericResponse = buildGenericPhoneResetResponse();
    const profile = await getProfileByPhone(req.body.phone);

    if (!profile) {
      res.json(genericResponse);
      return;
    }

    await createAndSendPhoneOtp({
      phone: profile.phone,
      purpose: "password_reset",
      language: req.body.language || "en",
    });

    res.json(genericResponse);
  }),
);

router.post(
  "/reset-password",
  validate({ body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    if (!req.body.token) {
      const profile = await getProfileByPhone(req.body.phone);
      if (!profile) {
        throw new AppError("OTP expired or invalid.", 400, "PASSWORD_RESET_OTP_INVALID");
      }

      const verified = await verifyPhoneOtp({
        phone: profile.phone,
        otp: req.body.otp,
        purpose: "password_reset",
      });

      if (!verified.valid) {
        throw new AppError(verified.reason || "OTP expired or invalid.", 400, "PASSWORD_RESET_OTP_INVALID");
      }

      const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
      await query("update profiles set password_hash = $1, updated_at = now() where id = $2", [
        passwordHash,
        profile.id,
      ]);

      res.json({ success: true, message: "Password updated. You can now log in." });
      return;
    }

    const tokenHash = hashToken(req.body.token);
    const { rows } = await query(
      `
        select id, profile_id
        from password_reset_tokens
        where token_hash = $1
          and expires_at > now()
          and used_at is null
        limit 1
      `,
      [tokenHash],
    );

    const resetToken = rows[0];
    if (!resetToken) {
      throw new AppError(
        "This reset link is invalid or has expired.",
        400,
        "PASSWORD_RESET_INVALID",
      );
    }

    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await query("update profiles set password_hash = $1, updated_at = now() where id = $2", [
      passwordHash,
      resetToken.profile_id,
    ]);
    await query("update password_reset_tokens set used_at = now() where id = $1", [resetToken.id]);

    res.json({ success: true, message: "Password updated. You can now log in." });
  }),
);

export default router;
