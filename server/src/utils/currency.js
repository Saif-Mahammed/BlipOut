import { AppError } from "./app-error.js";

export function parseRupeesToPaise(amount) {
  const rupees = Number(amount);
  const paise = Math.round(rupees * 100);

  if (
    !Number.isFinite(rupees) ||
    !Number.isFinite(paise) ||
    rupees <= 0 ||
    Math.abs(rupees * 100 - paise) >= 1e-7
  ) {
    throw new AppError("Enter a valid amount with up to two decimal places.", 400, "INVALID_AMOUNT");
  }

  return paise;
}
