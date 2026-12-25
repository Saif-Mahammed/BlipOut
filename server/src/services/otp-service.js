import axios from "axios";
import https from "node:https";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { sendWhatsAppOtp } from "./whatsapp-service.js";
import { AppError } from "../utils/app-error.js";

const ipv4Agent = new https.Agent({ family: 4, keepAlive: true });

export async function sendMsg91SmsOtp({ phone, otp }) {
  const authKey = env.msg91AuthKey;
  const templateId = process.env.MSG91_SMS_OTP_TEMPLATE_ID || process.env.MSG91_OTP_TEMPLATE_ID || "";
  if (!authKey || !templateId) {
    return { sent: false, skipped: "sms_template_unconfigured" };
  }
  const mobile = String(phone || "").replace(/[^\d]/g, "");
  const response = await axios.post(
    "https://control.msg91.com/api/v5/otp",
    { template_id: templateId, mobile, otp },
    {
      headers: { "Content-Type": "application/json", authkey: authKey },
      httpsAgent: ipv4Agent,
      timeout: 8000,
      validateStatus: () => true,
    },
  );
  if (response.status >= 200 && response.status < 300 && response.data?.type === "success") {
    return { sent: true, channel: "sms" };
  }
  return { sent: false, reason: response.data?.message || "SMS OTP send failed" };
}

export async function verifyMsg91SmsAccessToken(accessToken) {
  if (!accessToken || typeof accessToken !== "string" || accessToken.trim().length < 8) {
    throw new AppError("A valid MSG91 SMS verification token is required.", 400, "MSG91_ACCESS_TOKEN_REQUIRED");
  }
  if (!env.msg91AuthKey) {
    throw new AppError("MSG91 SMS is not configured.", 503, "MSG91_NOT_CONFIGURED");
  }
  const response = await axios.post(
    "https://control.msg91.com/api/v5/widget/verifyAccessToken",
    { authkey: env.msg91AuthKey, "access-token": accessToken.trim() },
    {
      headers: { "Content-Type": "application/json", Accept: "application/json", authkey: env.msg91AuthKey },
      httpsAgent: ipv4Agent,
      timeout: 8000,
      validateStatus: () => true,
    },
  );
  const verification = response.data;
  const verificationType = verification?.type || verification?.data?.type;
  if (response.status < 200 || response.status >= 300 || verificationType !== "success") {
    throw new AppError("SMS OTP verification is invalid or expired.", 401, "MSG91_ACCESS_TOKEN_INVALID");
  }
  const identity = verification.data || verification.message || verification;
  const raw = typeof identity === "string"
    ? identity
    : identity.phone || identity.mobile || identity.identifier || identity.message || verification?.message;
  const normalizedPhone = normalizeIndianPhone(raw);
  if (!normalizedPhone) {
    throw new AppError("Could not confirm your phone number from SMS OTP.", 401, "MSG91_PHONE_INVALID");
  }
  return normalizedPhone;
}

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
    const sms = await sendMsg91SmsOtp({ phone: normalizedPhone, otp });
    if (sms?.sent === true) {
      return { sent: true, channel: "sms" };
    }
    const delivery = await sendWhatsAppOtp({ phone: normalizedPhone, otp, purpose, language });
    if (delivery?.sent !== true) {
      throw new AppError(
        "SMS OTP is not configured for this endpoint. Use the SMS OTP button to verify via MSG91.",
        503,
        "SMS_OTP_NOT_CONFIGURED",
      );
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
