import { getDemoBootstrap } from "../services/demo-service.js";
import { updateProfile } from "../services/profile-service.js";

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
  const profile = await updateProfile(req.auth.profile.id, req.body);

  res.json({
    success: true,
    data: {
      profile,
    },
  });
}

export async function getCurrentSessionBootstrap(req, res) {
  const data = await getDemoBootstrap(req.auth.profile);

  res.json({
    success: true,
    data,
  });
}
