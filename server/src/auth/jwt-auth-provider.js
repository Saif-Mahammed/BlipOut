import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

let jwks = null;

function getJwks() {
  if (!env.authJwksUrl) {
    return null;
  }

  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(env.authJwksUrl));
  }

  return jwks;
}

export function getConfiguredAuthProviderName() {
  if (env.authProvider === "local") {
    return "local";
  }

  if (env.authProvider === "kinde") {
    return "kinde";
  }

  if (env.authProvider === "jwks") {
    return "jwks";
  }

  return env.authProvider;
}

export async function verifyJwtAccessToken(token) {
  const keySet = getJwks();

  if (!token) {
    throw new AppError("Authentication is required.", 401, "AUTH_REQUIRED");
  }

  if (!keySet || !env.authIssuerUrl) {
    throw new AppError(
      "The configured auth provider is not ready.",
      503,
      "AUTH_PROVIDER_UNAVAILABLE",
      { provider: getConfiguredAuthProviderName() },
    );
  }

  const verifyOptions = {
    issuer: env.authIssuerUrl,
  };

  if (env.authAudience) {
    verifyOptions.audience = env.authAudience;
  }

  const { payload } = await jwtVerify(token, keySet, verifyOptions);
  return {
    ...payload,
    auth_source: getConfiguredAuthProviderName(),
  };
}

export function getJwtAuthReadiness() {
  return {
    provider: getConfiguredAuthProviderName(),
    configured: Boolean(env.authIssuerUrl && env.authJwksUrl),
    issuer: env.authIssuerUrl || null,
    audience: env.authAudience || null,
  };
}
