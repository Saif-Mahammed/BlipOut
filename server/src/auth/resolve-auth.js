import { env } from "../config/env.js";
import { buildDevClaims, shouldUseExplicitDevAuth } from "./dev-auth.js";
import {
  getLocalAuthReadiness,
  verifyLocalAccessToken,
} from "./local-auth-provider.js";
import {
  getConfiguredAuthProviderName,
  getJwtAuthReadiness,
  verifyJwtAccessToken,
} from "./jwt-auth-provider.js";
import { AppError } from "../utils/app-error.js";

function getBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  return authHeader.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "")
    : null;
}

export async function resolveAuthClaims(req) {
  const token = getBearerToken(req);

  if (shouldUseExplicitDevAuth(req, env.enableDevAuthBypass)) {
    return buildDevClaims(req);
  }

  if (token) {
    if (env.authProvider === "local") {
      return verifyLocalAccessToken(token);
    }
    return verifyJwtAccessToken(token);
  }

  if (env.enableDevAuthBypass) {
    return buildDevClaims(req);
  }

  throw new AppError("Authentication is required.", 401, "AUTH_REQUIRED");
}

export function getAuthReadiness() {
  return {
    provider: getConfiguredAuthProviderName(),
    devBypassEnabled: env.enableDevAuthBypass,
    local: getLocalAuthReadiness(),
    jwt: getJwtAuthReadiness(),
  };
}
