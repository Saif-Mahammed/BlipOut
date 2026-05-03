import bcrypt from "bcryptjs";
import crypto from "crypto";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { sendOtpEmail } from "./email-service.js";
import { sendWhatsAppOtp } from "./whatsapp-service.js";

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

export function normalizeIndianPhone(phone) {
  const digits = String(phone || "").replace(/[^\d]/g, "");
  const withoutPrefix =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;

  if (!/^[6-9]\d{9}$/.test(withoutPrefix)) {
    return null;
  }

  return `+91${withoutPrefix}`;
}

export async function createAndSendPhoneOtp({ phone, purpose = "login", language = "en" }) {
  const normalizedPhone = normalizeIndianPhone(phone);
  if (!normalizedPhone) {
    return { sent: false, reason: "Invalid Indian phone number" };
  }

  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + env.otpExpiryMinutes * 60 * 1000);

  await query(
    "insert into phone_otps (phone, otp_hash, purpose, expires_at) values ($1, $2, $3, $4)",
    [normalizedPhone, otpHash, purpose, expiresAt],
  );

  await sendWhatsAppOtp({ phone: normalizedPhone, otp, purpose, language });
  return { sent: true };
}

export async function verifyPhoneOtp({ phone, otp, purpose = "login" }) {
  const normalizedPhone = normalizeIndianPhone(phone);
  if (!normalizedPhone) {
    return { valid: false, reason: "Invalid Indian phone number" };
  }

  const { rows } = await query(
    `select id, otp_hash from phone_otps
     where phone = $1 and purpose = $2 and used_at is null and expires_at > now()
     order by created_at desc limit 1`,
    [normalizedPhone, purpose],
  );

  if (!rows.length) return { valid: false, reason: "OTP expired or not found" };
  const match = await bcrypt.compare(String(otp), rows[0].otp_hash);
  if (!match) return { valid: false, reason: "Invalid OTP" };

  await query("update phone_otps set used_at = now() where id = $1", [rows[0].id]);

  return { valid: true, phone: normalizedPhone };
}
