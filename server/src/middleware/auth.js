import { resolveAuthClaims } from "../auth/resolve-auth.js";
import { AppError } from "../utils/app-error.js";
import { ensureProfileFromClaims } from "../services/profile-service.js";

export async function requireAuth(req, res, next) {
  try {
    const claims = await resolveAuthClaims(req);
    const profile = await ensureProfileFromClaims(claims);
    if (profile.deleted_at || profile.is_active === false) {
      throw new AppError("This account is not active.", 403, "AUTH_ACCOUNT_INACTIVE");
    }
    req.auth = { claims, profile };
    next();
  } catch (error) {
    next(
      error instanceof AppError
        ? error
        : new AppError("Could not verify your session.", 401, "AUTH_INVALID")
    );
  }
}
