export function normalizeIndianMobileInput(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(2, 12);
  }
  if (digits.length > 10 && digits.startsWith("0")) {
    return digits.slice(1, 11);
  }
  return digits.slice(0, 10);
}

export function toE164IndiaPhone(value) {
  const mobile = normalizeIndianMobileInput(value);
  return mobile.length === 10 ? `+91${mobile}` : "";
}
