import { createHash } from "crypto";
import jwt from "jsonwebtoken";
import {
  loginWithPhoneOtp,
  loginWithLocalAuth,
  registerWithPhoneOtp,
  registerWithLocalAuth,
} from "../services/local-auth-service.js";
import { query } from "../db/pool.js";
import { signLocalAccessToken } from "../auth/local-auth-provider.js";
import {
  consumePhoneOtp,
  createAndSendPhoneOtp,
  verifyPhoneOtp,
} from "../services/otp-service.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { ROLES } from "../config/constants.js";

function getBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  return authHeader.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "")
    : null;
}

function getTokenDenylistId(decoded, token) {
  return decoded?.jti || createHash("sha256").update(token).digest("hex");
}

const LOGIN_LOCKOUT_MESSAGE =
  "Account temporarily locked due to too many failed attempts. Try again in 15 minutes or reset your password.";

async function getRedisForLockout() {
  try {
    return await ensureRedisConnection();
  } catch {
    return null;
  }
}

async function isLocked(lockKey) {
  const redis = await getRedisForLockout();
  if (!redis) return false;
  const fails = Number(await redis.get(lockKey));
  return Number.isFinite(fails) && fails > 10;
}

async function recordFailedAttempt(lockKey) {
  const redis = await getRedisForLockout();
  if (!redis) return 0;
  const fails = await redis.incr(lockKey);
  if (fails === 1) await redis.expire(lockKey, 15 * 60);
  return fails;
}

async function clearFailedAttempts(lockKey) {
  const redis = await getRedisForLockout();
  if (redis) await redis.del(lockKey);
}

export async function registerLocalAccount(req, res) {
  const data = await registerWithLocalAuth(req.body);
  res.status(201).json({ success: true, data });
}

export async function loginLocalAccount(req, res) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const lockKey = `login_fail:${email}`;
  if (await isLocked(lockKey)) {
    return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
  }

  try {
    const data = await loginWithLocalAuth(req.body);
    await clearFailedAttempts(lockKey);
    return res.json({ success: true, data });
  } catch (error) {
    const fails = await recordFailedAttempt(lockKey);
    if (fails > 10) {
      return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
    }
    throw error;
  }
}

export async function acceptTnc(req, res) {
  const userId = req.auth?.userId || req.auth?.profile?.id || req.body.userId;
  const { role, version } = req.body;
  if (!userId || !role) {
    return res.status(400).json({ success: false, error: "userId and role required" });
  }

  await query(
    "insert into tnc_acceptances (user_id, role, version, ip_address, user_agent) values ($1,$2,$3,$4,$5) on conflict do nothing",
    [userId, role, version || "1.0", req.ip, req.headers["user-agent"] || ""],
  );
  return res.json({ success: true });
}

export async function sendPhoneOtp(req, res) {
  const { phone, purpose, language } = req.body;
  if (!phone) return res.status(400).json({ success: false, error: "Phone required" });
  const result = await createAndSendPhoneOtp({
    phone,
    purpose: purpose || "login",
    language: language || "en",
  });
  if (!result.sent) {
    return res.status(400).json({ success: false, error: result.reason || "Could not send OTP" });
  }
  return res.json({ success: true });
}

export async function confirmPhoneOtp(req, res) {
  const { phone, otp, purpose } = req.body;
  const lockKey = `otp_fail:${phone}`;
  if (await isLocked(lockKey)) {
    return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
  }
  const result = await verifyPhoneOtp({
    phone,
    otp: String(otp),
    purpose: purpose || "login",
  });
  if (!result.valid) {
    const fails = await recordFailedAttempt(lockKey);
    if (fails > 10) {
      return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
    }
    return res.status(400).json({ success: false, error: result.reason });
  }
  await clearFailedAttempts(lockKey);
  return res.json({ success: true });
}

export async function loginPhoneAccount(req, res) {
  const { phone, otp } = req.body;
  const lockKey = `otp_fail:${phone}`;
  if (await isLocked(lockKey)) {
    return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
  }
  const verified = await verifyPhoneOtp({ phone, otp: String(otp), purpose: "login", consume: false });
  if (!verified.valid) {
    const fails = await recordFailedAttempt(lockKey);
    if (fails > 10) {
      return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
    }
    return res.status(400).json({ success: false, error: verified.reason });
  }
  const data = await loginWithPhoneOtp({ phone: verified.phone });
  await consumePhoneOtp(verified.otpId);
  await clearFailedAttempts(lockKey);
  res.json({ success: true, data });
}

export async function registerPhoneAccount(req, res) {
  const { phone, otp, fullName, role } = req.body;
  if (role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    return res.status(403).json({
      success: false,
      error: "Delivery partner accounts are issued by BlipOut operations. Please sign in with the credentials provided to you.",
    });
  }
  const lockKey = `otp_fail:${phone}`;
  if (await isLocked(lockKey)) {
    return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
  }
  const verified = await verifyPhoneOtp({ phone, otp: String(otp), purpose: "signup", consume: false });
  if (!verified.valid) {
    const fails = await recordFailedAttempt(lockKey);
    if (fails > 10) {
      return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
    }
    return res.status(400).json({ success: false, error: verified.reason });
  }
  const data = await registerWithPhoneOtp({
    phone: verified.phone,
    fullName,
    role,
  });
  await consumePhoneOtp(verified.otpId);
  await clearFailedAttempts(lockKey);
  res.status(201).json({ success: true, data });
}

export async function refreshLocalSession(req, res) {
  const profile = req.auth?.profile;
  if (!profile) {
    return res.status(401).json({ success: false, error: "Authentication required" });
  }

  const token = signLocalAccessToken(profile);
  res.json({
    success: true,
    data: {
      token,
      profile: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        phone: profile.phone,
        role: profile.default_role,
        roles: profile.roles || [profile.default_role],
      },
    },
  });
}

export async function logoutLocalSession(req, res) {
  const token = getBearerToken(req);
  if (token) {
    const decoded = jwt.decode(token);
    const ttlSeconds = Math.max(0, Number(decoded?.exp || 0) - Math.floor(Date.now() / 1000));
    if (ttlSeconds > 0) {
      const redis = await ensureRedisConnection();
      if (redis) {
        await redis.setex(`denylist:token:${getTokenDenylistId(decoded, token)}`, ttlSeconds, "1");
      }
    }
  }

  res.json({ success: true });
}
