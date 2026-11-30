import crypto from "node:crypto";
import { AppError } from "../utils/app-error.js";

function secretKey() {
  const value = String(process.env.DELIVERY_OTP_ENCRYPTION_KEY || "").trim();
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new AppError("Delivery OTP protection is not configured.", 503, "DELIVERY_OTP_NOT_CONFIGURED");
  }
  return Buffer.from(value, "hex");
}

export function issueDeliveryOtp() {
  const otp = String(crypto.randomInt(1000, 10000));
  const key = secretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(otp, "utf8"), cipher.final()]);
  return {
    otp,
    hash: crypto.createHmac("sha256", key).update(otp).digest("hex"),
    ciphertext: [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join("."),
  };
}

export function readDeliveryOtp(ciphertext) {
  const [iv, tag, encrypted] = String(ciphertext || "").split(".");
  if (!iv || !tag || !encrypted) {
    throw new AppError("Delivery OTP data is invalid.", 500, "DELIVERY_OTP_DATA_INVALID");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function matchesDeliveryOtp(otp, expectedHash) {
  const candidate = String(otp || "");
  if (!/^\d{4}$/.test(candidate)) return false;
  const actual = crypto.createHmac("sha256", secretKey()).update(candidate).digest();
  const expected = Buffer.from(String(expectedHash || ""), "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
}
