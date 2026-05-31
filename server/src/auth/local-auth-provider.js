import jwt from "jsonwebtoken";
import crypto from "crypto";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

export function signLocalAccessToken(profile) {
  if (!env.localAuthJwtSecret) {
    throw new AppError(
      "Local auth is not configured correctly.",
      503,
      "LOCAL_AUTH_NOT_CONFIGURED",
    );
  }

  return jwt.sign(
    {
      sub: profile.auth_subject,
      email: profile.email,
      name: profile.full_name,
      role: profile.default_role,
      auth_source: "local",
    },
    env.localAuthJwtSecret,
    {
      issuer: "blipout-local-auth",
      audience: "blipout-app",
      expiresIn: env.localAuthJwtExpiresIn,
      jwtid: crypto.randomUUID(),
    },
  );
}

export function verifyLocalAccessToken(token) {
  if (!token) {
    throw new AppError("Authentication is required.", 401, "AUTH_REQUIRED");
  }

  if (!env.localAuthJwtSecret) {
    throw new AppError(
      "Local auth is not configured correctly.",
      503,
      "LOCAL_AUTH_NOT_CONFIGURED",
    );
  }

  const verifyOptions = {
    issuer: "blipout-local-auth",
    audience: "blipout-app",
  };

  try {
    return jwt.verify(token, env.localAuthJwtSecret, verifyOptions);
  } catch (currentError) {
    if (env.localAuthJwtSecretPrevious) {
      try {
        return jwt.verify(token, env.localAuthJwtSecretPrevious, verifyOptions);
      } catch {
        // Fall through to the same public auth error.
      }
    }
    void currentError;
    throw new AppError("Could not verify your session.", 401, "AUTH_INVALID");
  }
}

export function getLocalAuthReadiness() {
  return {
    provider: "local",
    configured: Boolean(env.localAuthJwtSecret),
    previousSecretConfigured: Boolean(env.localAuthJwtSecretPrevious),
  };
}
