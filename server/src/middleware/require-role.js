import { AppError } from "../utils/app-error.js";
import { ROLES } from "../config/constants.js";

function isWhitelistedAdmin(profile) {
  const adminEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const normalizePhone = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  };
  const adminPhone = normalizePhone(process.env.ADMIN_PHONE);
  const profileEmail = String(profile?.email || "").trim().toLowerCase();
  const profilePhone = normalizePhone(profile?.phone);
  return Boolean((adminEmail && profileEmail && profileEmail === adminEmail)
    || (adminPhone && profilePhone && profilePhone === adminPhone));
}

export function requireAdmin(req, res, next) {
  if (req.auth?.profile?.default_role !== ROLES.ADMIN || !isWhitelistedAdmin(req.auth.profile)) {
    next(new AppError("You do not have access to this resource.", 403, "FORBIDDEN"));
    return;
  }
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    const currentRole = req.auth?.profile?.default_role;

    if (!currentRole || !roles.includes(currentRole)) {
      next(new AppError("You do not have access to this resource.", 403, "FORBIDDEN"));
      return;
    }

    if (currentRole === ROLES.ADMIN && roles.includes(ROLES.ADMIN) && !isWhitelistedAdmin(req.auth.profile)) {
      next(new AppError("You do not have access to this resource.", 403, "FORBIDDEN"));
      return;
    }

    next();
  };
}
