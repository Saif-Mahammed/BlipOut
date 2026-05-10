import { getSessionBootstrapData, updateProfile } from "../services/profile-service.js";
import { sanitizeText } from "../lib/sanitize.js";

function sanitizeProfileInput(input) {
  return {
    ...input,
    fullName: sanitizeText(input.fullName),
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

  res.json({
    success: true,
    data: {
      profile,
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
