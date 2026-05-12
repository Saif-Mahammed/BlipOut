import { ensureRedisConnection } from "../lib/redis.js";

export const ADMIN_IP_ALLOWLIST_KEY = "admin:ip_allowlist";

export function getAdminRequestIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return forwarded[0] || req.ip || req.socket?.remoteAddress || "";
}

export async function readAdminIpAllowlist() {
  const redis = await ensureRedisConnection().catch(() => null);
  if (!redis) {
    return null;
  }
  return redis.smembers(ADMIN_IP_ALLOWLIST_KEY);
}

export async function requireAdminPortalIpAllowlist(req, res, next) {
  try {
    const entries = await readAdminIpAllowlist();
    if (entries === null) {
      res.status(503).json({ success: false, error: "Admin panel unavailable: cannot verify IP allowlist." });
      return;
    }
    if (!entries.length || entries.includes(getAdminRequestIp(req))) {
      next();
      return;
    }
    res.status(403).json({ success: false, error: "Admin access is not allowed from this IP." });
  } catch (error) {
    next(error);
  }
}
