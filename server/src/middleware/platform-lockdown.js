import { getConfigBoolean } from "../services/platform-config-service.js";

function isAllowedDuringLockdown(req) {
  if (["OPTIONS", "HEAD"].includes(req.method)) return true;
  if (req.path === "/api/health" || req.path === "/api/readiness") return true;
  if (req.path.startsWith("/api/v1/auth")) return true;
  if (["/api/v1/public/config", "/api/v1/public/announcements", "/api/v1/public/csp-report"].includes(req.path)) {
    return true;
  }
  if (req.path.startsWith("/blipout-admin")) return true;
  if (req.path.startsWith("/customer-care")) return true;
  if (req.path.startsWith("/developer-portal")) return true;
  return false;
}

export async function enforcePlatformEnabled(req, res, next) {
  if (isAllowedDuringLockdown(req)) return next();

  let enabled = true;
  try {
    enabled = await getConfigBoolean("platform_enabled", true);
  } catch (error) {
    console.warn("[platform-lockdown] could not read platform_enabled; allowing request", error?.message || error);
  }

  if (enabled) return next();

  return res.status(503).json({
    success: false,
    error: "BlipOut is temporarily paused. Login remains available; marketplace actions are disabled until service resumes.",
    code: "PLATFORM_DISABLED",
  });
}
