import { env } from "../config/env.js";
import { buildDevClaims, shouldUseExplicitDevAuth } from "./dev-auth.js";
import {
  getLocalAuthReadiness,
  verifyLocalAccessToken,
} from "./local-auth-provider.js";
import { getCookieToken } from "./session-cookie.js";
import { AppError } from "../utils/app-error.js";

function getBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  return authHeader.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "")
    : null;
}

export async function resolveAuthClaims(req) {
  const token = getCookieToken(req) || getBearerToken(req);

  if (shouldUseExplicitDevAuth(req, env.enableDevAuthBypass)) {
    return buildDevClaims(req);
  }

  if (token) {
    if (env.authProvider === "local") {
      return verifyLocalAccessToken(token);
    }
    throw new AppError(
      "The configured auth provider is not supported on this VPS deployment.",
      503,
      "AUTH_PROVIDER_UNAVAILABLE",
      { provider: env.authProvider },
    );
  }

  if (env.enableDevAuthBypass) {
    return buildDevClaims(req);
  }

  throw new AppError("Authentication is required.", 401, "AUTH_REQUIRED");
}

export function getAuthReadiness() {
  return {
    provider: env.authProvider,
    devBypassEnabled: env.enableDevAuthBypass,
    local: getLocalAuthReadiness(),
  };
}
