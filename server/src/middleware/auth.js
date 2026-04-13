import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env.js";
import { ROLES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";
import { ensureProfileFromClaims } from "../services/profile-service.js";

const jwks = env.kindeIssuerUrl
  ? createRemoteJWKSet(new URL(`${env.kindeIssuerUrl}/.well-known/jwks.json`))
  : null;

async function verifyToken(token) {
  const verifyOptions = {
    issuer: env.kindeIssuerUrl,
  };

  if (env.kindeApiAudience) {
    verifyOptions.audience = env.kindeApiAudience;
  }

  const { payload } = await jwtVerify(token, jwks, verifyOptions);
  return payload;
}

function getDevClaims(req) {
  const hasQueryRoleOverride = Boolean(req.query.devRole || req.query.role);
  const requestedRole = String(
    (hasQueryRoleOverride ? null : req.headers["x-dev-role"]) ||
      req.query.devRole ||
      req.query.role ||
      ROLES.CUSTOMER
  ).trim().toLowerCase();

  const normalizedRole =
    requestedRole === ROLES.STORE_OWNER
      ? ROLES.STORE_OWNER
      : requestedRole === ROLES.LOCAL_MOBILITY_PROVIDER
        ? ROLES.LOCAL_MOBILITY_PROVIDER
        : ROLES.CUSTOMER;

  const defaultIdentityByRole = {
    [ROLES.CUSTOMER]: {
      sub: "local-customer",
      email: "customer@blipout.local",
      name: "Saif Mohammed",
      role: ROLES.CUSTOMER,
    },
    [ROLES.STORE_OWNER]: {
      sub: "local-store_owner",
      email: "owner@blipout.local",
      name: "Fresh Basket Owner",
      role: ROLES.STORE_OWNER,
    },
    [ROLES.LOCAL_MOBILITY_PROVIDER]: {
      sub: "local-delivery_partner",
      email: "partner@blipout.local",
      name: "BlipOut Rider",
      role: ROLES.LOCAL_MOBILITY_PROVIDER,
    },
  };

  const fallbackIdentity = defaultIdentityByRole[normalizedRole];
  const devUserId = hasQueryRoleOverride
    ? fallbackIdentity.sub
    : req.headers["x-dev-user-id"] || fallbackIdentity.sub;

  return {
    sub: String(devUserId),
    email: String(
      hasQueryRoleOverride ? fallbackIdentity.email : req.headers["x-dev-email"] || fallbackIdentity.email
    ),
    name: String(
      hasQueryRoleOverride ? fallbackIdentity.name : req.headers["x-dev-name"] || fallbackIdentity.name
    ),
    role: String(
      hasQueryRoleOverride ? fallbackIdentity.role : req.headers["x-dev-role"] || fallbackIdentity.role
    ),
  };
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.replace("Bearer ", "")
      : null;
    const hasExplicitDevOverride =
      env.enableDevAuthBypass &&
      Boolean(req.headers["x-dev-user-id"] || req.query.devRole || req.query.role);

    let claims;

    if (hasExplicitDevOverride) {
      claims = getDevClaims(req);
    } else if (token && jwks) {
      claims = await verifyToken(token);
    } else if (env.enableDevAuthBypass) {
      claims = getDevClaims(req);
    } else {
      throw new AppError("Authentication is required.", 401, "AUTH_REQUIRED");
    }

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
