import bcrypt from "bcryptjs";
import crypto from "crypto";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { sendOtpEmail } from "./email-service.js";

function generateOtp() {
  return String(crypto.randomInt(100000, 999999));
}

export async function createAndSendOtp({ email, purpose = "signup" }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + env.otpExpiryMinutes * 60 * 1000);

  await query(
    "insert into email_otps (email, otp_hash, purpose, expires_at) values ($1, $2, $3, $4)",
    [normalizedEmail, otpHash, purpose, expiresAt],
  );
  await sendOtpEmail({ to: normalizedEmail, otp, purpose });
  return { sent: true };
}

export async function verifyOtp({ email, otp, purpose = "signup" }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const { rows } = await query(
    `select id, otp_hash from email_otps
     where email = $1 and purpose = $2 and used_at is null and expires_at > now()
     order by created_at desc limit 1`,
    [normalizedEmail, purpose],
  );

  if (!rows.length) return { valid: false, reason: "OTP expired or not found" };
  const match = await bcrypt.compare(String(otp), rows[0].otp_hash);
  if (!match) return { valid: false, reason: "Invalid OTP" };

  await query("update email_otps set used_at = now() where id = $1", [rows[0].id]);
  await query("update profiles set email_verified = true where email = $1", [
    normalizedEmail,
  ]);

  return { valid: true };
}
