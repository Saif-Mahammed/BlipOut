import {
  acceptDpdpNotice,
  getSessionBootstrapData,
  updateProfile,
} from "../services/profile-service.js";
import { getConfigValue } from "../services/platform-config-service.js";
import { signLocalAccessToken } from "../auth/local-auth-provider.js";
import { setSessionCookie } from "../auth/session-cookie.js";
import { query } from "../db/pool.js";
import { sanitizeText } from "../lib/sanitize.js";

function sanitizeProfileInput(input) {
  const rawName = input.fullName ?? input.name;
  return {
    ...input,
    ...(typeof rawName === "string" ? { fullName: sanitizeText(rawName) } : {}),
    address: sanitizeText(input.address),
    preferredPayment: sanitizeText(input.preferredPayment),
    savedLocations: Array.isArray(input.savedLocations)
      ? input.savedLocations.map((location) => ({
          ...location,
          name: sanitizeText(location.name),
          address: sanitizeText(location.address),
        }))
      : input.savedLocations,
  };
}

export async function getCurrentSessionProfile(req, res) {
  res.json({
    success: true,
    data: {
      claims: req.auth.claims,
      profile: req.auth.profile,
    },
  });
}

export async function updateCurrentSessionProfile(req, res) {
  const profile = await updateProfile(req.auth.profile.id, sanitizeProfileInput(req.body));
  let token = null;
  try {
    token = signLocalAccessToken(profile);
    setSessionCookie(res, token);
  } catch {
    // Keep going when local JWT is not active (e.g. dev bypass tests)
  }

  res.json({
    success: true,
    data: {
      profile,
      ...(token ? { token } : {}),
    },
  });
}

export async function acceptCurrentSessionDpdpNotice(req, res) {
  const profile = await acceptDpdpNotice(req.auth.profile.id);

  res.json({
    success: true,
    data: {
      profile,
    },
  });
}

export async function getCurrentTermsStatus(req, res) {
  const role = req.auth.profile.default_role;
  const currentVersion = await getConfigValue("terms_current_version", "1.1-privacy-1.2");
  const { rows } = await query(
    `
      select accepted_at
      from tnc_acceptances
      where user_id = $1
        and role = $2
        and version = $3
      limit 1
    `,
    [req.auth.profile.id, role, currentVersion],
  );

  res.json({
    success: true,
    data: {
      role,
      currentVersion,
      acceptedAt: rows[0]?.accepted_at || null,
      requiresAcceptance: !rows.length,
    },
  });
}

export async function getCurrentSessionBootstrap(req, res) {
  const data = await getSessionBootstrapData(req.auth.profile);

  res.json({
    success: true,
    data,
  });
}
