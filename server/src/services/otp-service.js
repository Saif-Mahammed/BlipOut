import bcrypt from "bcryptjs";
import crypto from "crypto";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { sendWhatsAppOtp } from "./whatsapp-service.js";
import { AppError } from "../utils/app-error.js";

function generateOtp() {
  return String(crypto.randomInt(100000, 999999));
}

function getOtpSecret() {
  return env.localAuthJwtSecret || env.databaseUrl || "blipout-local-otp-secret";
}

function hashOtp({ phone, purpose, otp }) {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${phone}:${purpose}:${otp}`)
    .digest("hex");
}

function isSameHash(left, right) {
  const leftBuffer = Buffer.from(String(left || ""), "utf8");
  const rightBuffer = Buffer.from(String(right || ""), "utf8");
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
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
  const otpHash = hashOtp({ phone: normalizedPhone, purpose, otp });
  const expiresAt = new Date(Date.now() + env.otpExpiryMinutes * 60 * 1000);

  await query(
    "insert into phone_otps (phone, otp_hash, purpose, expires_at) values ($1, $2, $3, $4)",
    [normalizedPhone, otpHash, purpose, expiresAt],
  );

  try {
    const delivery = await sendWhatsAppOtp({ phone: normalizedPhone, otp, purpose, language });
    if (delivery?.sent !== true) {
      throw new AppError("MSG91 did not confirm OTP delivery.", 503, "OTP_DELIVERY_UNCONFIRMED");
    }
  } catch (error) {
    await query(
      "delete from phone_otps where phone = $1 and otp_hash = $2 and purpose = $3 and used_at is null",
      [normalizedPhone, otpHash, purpose],
    ).catch(() => {});
    throw error;
  }

  return { sent: true };
}

export async function verifyPhoneOtp({ phone, otp, purpose = "login", consume = true }) {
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
  const expectedHash = hashOtp({ phone: normalizedPhone, purpose, otp: String(otp) });
  const storedHash = rows[0].otp_hash;
  const match = String(storedHash || "").startsWith("$2")
    ? await bcrypt.compare(String(otp), storedHash)
    : isSameHash(expectedHash, storedHash);
  if (!match) return { valid: false, reason: "Invalid OTP" };

  if (consume) {
    await query("update phone_otps set used_at = now() where id = $1", [rows[0].id]);
  }

  return { valid: true, phone: normalizedPhone, otpId: rows[0].id };
}

export async function consumePhoneOtp(otpId) {
  if (!otpId) return;
  await query("update phone_otps set used_at = now() where id = $1 and used_at is null", [otpId]);
}
