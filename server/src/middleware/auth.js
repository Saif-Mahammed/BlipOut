import { resolveAuthClaims } from "../auth/resolve-auth.js";
import { AppError } from "../utils/app-error.js";
import { ensureProfileFromClaims } from "../services/profile-service.js";

export async function requireAuth(req, res, next) {
  try {
    const claims = await resolveAuthClaims(req);
    const profile = await ensureProfileFromClaims(claims);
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
