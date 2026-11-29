import { env } from "../config/env.js";

function normalizeEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  return email || null;
}

function normalizePhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  return null;
}

export function isFounderIdentity({
  email,
  phone,
  emailVerified = false,
  phoneVerified = false,
  verifiedIdentifier = null,
} = {}, allowlist = { email: env.adminEmail, phone: env.adminPhone }) {
  const normalizedAllowEmail = normalizeEmail(allowlist.email);
  const normalizedAllowPhone = normalizePhone(allowlist.phone);
  if (verifiedIdentifier?.type === "email" && normalizedAllowEmail) {
    return normalizeEmail(verifiedIdentifier.email) === normalizedAllowEmail;
  }
  if (verifiedIdentifier?.type === "phone" && normalizedAllowPhone) {
    const verifiedPhone = normalizePhone(verifiedIdentifier.phone);
    return Boolean(verifiedPhone && verifiedPhone === normalizedAllowPhone);
  }
  if (emailVerified && normalizedAllowEmail && normalizeEmail(email) === normalizedAllowEmail) return true;
  const normalizedPhone = normalizePhone(phone);
  return Boolean(phoneVerified && normalizedAllowPhone && normalizedPhone && normalizedPhone === normalizedAllowPhone);
}

