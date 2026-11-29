import { createHash } from "crypto";
import { resolveAuthClaims } from "../auth/resolve-auth.js";
import { isFounderIdentity } from "../auth/admin-identity.js";
import { AppError } from "../utils/app-error.js";
import { ensureProfileFromClaims } from "../services/profile-service.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { getCookieToken } from "../auth/session-cookie.js";
import { ROLES } from "../config/constants.js";

function getBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  return authHeader.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "")
    : null;
}

function getRequestToken(req) {
  return getCookieToken(req) || getBearerToken(req);
}

function getTokenDenylistId(claims, token) {
  return claims?.jti || createHash("sha256").update(token).digest("hex");
}

async function assertTokenNotRevoked(req, claims) {
  const token = getRequestToken(req);
  if (!token) return;

  const redis = await ensureRedisConnection();
  if (!redis) return;

  const tokenId = getTokenDenylistId(claims, token);
  const isRevoked = await redis.get(`denylist:token:${tokenId}`);
  if (isRevoked) {
    throw new AppError("Session expired. Please log in again.", 401, "AUTH_SESSION_REVOKED");
  }
}

export async function requireAuth(req, res, next) {
  try {
    const claims = await resolveAuthClaims(req);
    await assertTokenNotRevoked(req, claims);
    const profile = await ensureProfileFromClaims(claims);
    if (profile.deleted_at || profile.is_active === false) {
      throw new AppError("This account is not active.", 403, "AUTH_ACCOUNT_INACTIVE");
    }
    if (
      profile.default_role === ROLES.ADMIN &&
      !isFounderIdentity({
        email: profile.email,
        phone: profile.phone,
        emailVerified: profile.email_verified === true,
        phoneVerified: profile.phone_verified === true,
      })
    ) {
      throw new AppError("Admin access is restricted to the configured founder account.", 403, "AUTH_ADMIN_NOT_ALLOWED");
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
