import { query } from "../db/pool.js";

const SENSITIVE_KEYS = new Set(["password", "currentPassword", "newPassword", "confirmPassword", "otp", "totp", "code"]);

function redactSensitive(value) {
  if (!value || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => redactSensitive(entry));
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      SENSITIVE_KEYS.has(key) ? "[redacted]" : redactSensitive(entry),
    ]),
  );
}

export function auditLog(action) {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = async (body) => {
      if (res.statusCode < 400) {
        try {
          const targetId =
            req.params?.id ||
            Object.values(req.params || {})[0] ||
            req.body?.id ||
            null;
          await query(
            `INSERT INTO admin_audit_log (admin_profile_id, action, target_id, metadata_json, created_at)
             VALUES ($1, $2, $3, $4::jsonb, NOW())`,
            [
              req.user?.id || req.auth?.profile?.id || null,
              action,
              targetId,
              JSON.stringify({ ip: req.ip, path: req.path, body: redactSensitive(req.body) }),
            ],
          );
        } catch {
          // Audit failure must never break the response.
        }
      }
      return originalJson(body);
    };
    next();
  };
}
