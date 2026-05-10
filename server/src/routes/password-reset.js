import crypto from "crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { validate } from "../middleware/validate.js";
import { passwordSchema } from "../validators/auth.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";

const router = Router();

const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1),
  newPassword: passwordSchema,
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

function createTransporter() {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
    throw new AppError("Password reset email is not configured.", 503, "SMTP_NOT_CONFIGURED");
  }

  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });
}

async function sendResetEmail({ email, resetLink }) {
  const transporter = createTransporter();
  await transporter.sendMail({
    from: env.smtpFrom,
    to: email,
    subject: "Reset your BlipOut password",
    text: `Use this link to reset your BlipOut password. It expires in 1 hour: ${resetLink}`,
    html: `
      <p>Use this link to reset your BlipOut password. It expires in 1 hour.</p>
      <p><a href="${resetLink}">Reset password</a></p>
    `,
  });
}

router.post(
  "/forgot-password",
  passwordResetLimiter,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase();
    const genericResponse = {
      success: true,
      message: "If this email is registered, you'll receive reset instructions.",
    };

    const { rows } = await query(
      `
        select id, email
        from profiles
        where lower(email) = $1
          and deleted_at is null
          and coalesce(is_active, true) = true
        limit 1
      `,
      [email],
    );

    const profile = rows[0];
    if (!profile) {
      res.json(genericResponse);
      return;
    }

    const token = crypto.randomBytes(32).toString("hex");
    await query(
      `
        insert into password_reset_tokens (profile_id, token_hash, expires_at)
        values ($1, $2, now() + interval '1 hour')
      `,
      [profile.id, hashToken(token)],
    );

    const resetLink = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await sendResetEmail({ email: profile.email, resetLink });

    res.json(genericResponse);
  }),
);

router.post(
  "/reset-password",
  validate({ body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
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
