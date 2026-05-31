import { ROLES } from "../config/constants.js";

const DEFAULT_IDENTITY_BY_ROLE = {
  [ROLES.CUSTOMER]: {
    sub: "local-customer",
    email: "customer@blipout.local",
    name: "BlipOut Customer",
    role: ROLES.CUSTOMER,
  },
  [ROLES.STORE_OWNER]: {
    sub: "local-store_owner",
    email: "owner@blipout.local",
    name: "BlipOut Store Owner",
    role: ROLES.STORE_OWNER,
  },
  [ROLES.LOCAL_MOBILITY_PROVIDER]: {
    sub: "local-delivery_partner",
    email: "partner@blipout.local",
    name: "BlipOut Rider",
    role: ROLES.LOCAL_MOBILITY_PROVIDER,
  },
  [ROLES.THELA_VENDOR]: {
    sub: "local-thela_vendor",
    email: "thela@blipout.local",
    name: "Small Vendor",
    role: ROLES.THELA_VENDOR,
  },
};

function normalizeRole(value) {
  const requestedRole = String(value || "").trim().toLowerCase();

  if (requestedRole === ROLES.STORE_OWNER) {
    return ROLES.STORE_OWNER;
  }

  if (requestedRole === ROLES.LOCAL_MOBILITY_PROVIDER) {
    return ROLES.LOCAL_MOBILITY_PROVIDER;
  }

  if (requestedRole === ROLES.THELA_VENDOR) {
    return ROLES.THELA_VENDOR;
  }

  return ROLES.CUSTOMER;
}

export function shouldUseExplicitDevAuth(req, isEnabled) {
  return (
    isEnabled &&
    Boolean(req.headers["x-dev-user-id"] || req.query.devRole || req.query.role)
  );
}

export function buildDevClaims(req) {
  const hasQueryRoleOverride = Boolean(req.query.devRole || req.query.role);
  const normalizedRole = normalizeRole(
    (hasQueryRoleOverride ? null : req.headers["x-dev-role"]) ||
      req.query.devRole ||
      req.query.role ||
      ROLES.CUSTOMER,
  );
  const fallbackIdentity = DEFAULT_IDENTITY_BY_ROLE[normalizedRole];
  const devUserId = hasQueryRoleOverride
    ? fallbackIdentity.sub
    : req.headers["x-dev-user-id"] || fallbackIdentity.sub;

  return {
    sub: String(devUserId),
    email: String(
      hasQueryRoleOverride
        ? fallbackIdentity.email
        : req.headers["x-dev-email"] || fallbackIdentity.email,
    ),
    name: String(
      hasQueryRoleOverride
        ? fallbackIdentity.name
        : req.headers["x-dev-name"] || fallbackIdentity.name,
    ),
    role: String(
      hasQueryRoleOverride
        ? fallbackIdentity.role
        : req.headers["x-dev-role"] || fallbackIdentity.role,
    ),
    auth_source: "dev_bypass",
  };
}
