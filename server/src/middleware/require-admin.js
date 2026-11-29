import { ROLES } from "../config/constants.js";
import { isFounderIdentity } from "../auth/admin-identity.js";
import { AppError } from "../utils/app-error.js";

export function requireAdmin(req, res, next) {
  const profile = req.auth?.profile;
  if (
    profile?.default_role !== ROLES.ADMIN ||
    !isFounderIdentity({
      email: profile.email,
      phone: profile.phone,
      emailVerified: profile.email_verified === true,
      phoneVerified: profile.phone_verified === true,
    })
  ) {
    next(new AppError("You do not have access to this resource.", 403, "FORBIDDEN"));
    return;
  }
  next();
}
