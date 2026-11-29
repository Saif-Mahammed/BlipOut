import { createHash } from "crypto";
import jwt from "jsonwebtoken";
import {
  authenticateVerifiedWidgetIdentifier,
  loginWithLocalAuth,
  registerWithLocalAuth,
} from "../services/local-auth-service.js";
import {
  clearSessionCookie,
  getCookieToken,
  setSessionCookie,
} from "../auth/session-cookie.js";
import { query } from "../db/pool.js";
import { signLocalAccessToken } from "../auth/local-auth-provider.js";
import {
  consumePhoneOtp,
  createAndSendPhoneOtp,
  verifyPhoneOtp,
} from "../services/otp-service.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { ROLES } from "../config/constants.js";
import { env } from "../config/env.js";

function getBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  return authHeader.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "")
    : null;
}

function getRequestToken(req) {
  return getCookieToken(req) || getBearerToken(req);
}

function sendAuthPayload(res, statusCode, data) {
  if (data?.token) {
    setSessionCookie(res, data.token);
  }
  return res.status(statusCode).json({ success: true, data });
}

function getTokenDenylistId(decoded, token) {
  return decoded?.jti || createHash("sha256").update(token).digest("hex");
}

const LOGIN_LOCKOUT_MESSAGE =
  "Account temporarily locked due to too many failed attempts. Try again in 15 minutes or reset your password.";

export async function verifyWidgetOtp(req, res) {
  const accessToken = typeof req.body?.accessToken === "string" ? req.body.accessToken.trim() : "";
  if (!accessToken || accessToken.length > 4096) {
    return res.status(400).json({ success: false, error: { code: "MSG91_ACCESS_TOKEN_REQUIRED", message: "A valid MSG91 access token is required." } });
  }
  if (!process.env.MSG91_AUTH_KEY) {
    return res.status(503).json({ success: false, error: { code: "MSG91_NOT_CONFIGURED", message: "Secure sign-in is temporarily unavailable." } });
  }

  const response = await fetch("https://control.msg91.com/api/v5/widget/verifyAccessToken", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ authkey: process.env.MSG91_AUTH_KEY, "access-token": accessToken }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.type !== "success") {
    return res.status(401).json({ success: false, error: { code: "MSG91_TOKEN_INVALID", message: "The verification token could not be confirmed." } });
  }

  const identity = data.data || data;
  const rawIdentifier = identity.phone || identity.mobile || identity.email || identity.identifier || identity.user_id || data.phone || data.mobile || data.email;
  if (typeof rawIdentifier !== "string" || !rawIdentifier.trim()) {
    return res.status(401).json({ success: false, error: { code: "MSG91_IDENTIFIER_MISSING", message: "MSG91 did not return a verified phone or email." } });
  }
  const identifier = rawIdentifier.trim().includes("@")
    ? rawIdentifier.trim().toLowerCase()
    : rawIdentifier.trim().replace(/[^+\d]/g, "");
  if (identifier.length < (identifier.includes("@") ? 5 : 8) || identifier.length > 254) {
    return res.status(401).json({ success: false, error: { code: "MSG91_IDENTIFIER_INVALID", message: "MSG91 returned an invalid identifier." } });
  }

  const session = await authenticateVerifiedWidgetIdentifier(identifier);
  return sendAuthPayload(res, 200, session);
}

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
  return Number.isFinite(fails) && fails >= 5;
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
  const { phone, otp, role } = req.body;
  if (role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    return res.status(403).json({
      success: false,
      error: "Delivery partner accounts are issued by BlipOut operations. Please sign in with the credentials provided to you.",
    });
  }
  let verified = { phone, otpId: null };
  if (env.signupPhoneOtpRequired) {
    const lockKey = `otp_fail:${phone}`;
    if (await isLocked(lockKey)) {
      return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
    }
    verified = await verifyPhoneOtp({ phone, otp: String(otp || ""), purpose: "signup", consume: false });
    if (!verified.valid) {
      const fails = await recordFailedAttempt(lockKey);
      if (fails > 10) {
        return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
      }
      return res.status(400).json({ success: false, error: verified.reason });
    }
    await clearFailedAttempts(lockKey);
  }
  const data = await registerWithLocalAuth({
    ...req.body,
    phone: verified.phone,
    phoneVerified: env.signupPhoneOtpRequired,
  });
  await consumePhoneOtp(verified.otpId);
  sendAuthPayload(res, 201, data);
}

export async function loginLocalAccount(req, res) {
  const data = await loginWithLocalAuth(req.body);
  return sendAuthPayload(res, 200, data);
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
  if ((purpose || "signup") !== "signup") {
    return res.status(400).json({
      success: false,
      error: "WhatsApp OTP is only used for first-time phone verification. Please sign in with your email and password.",
    });
  }
  const result = await createAndSendPhoneOtp({
    phone,
    purpose: "signup",
    language: language || "en",
  });
  if (!result.sent) {
    return res.status(400).json({ success: false, error: result.reason || "Could not send OTP" });
  }
  return res.json({ success: true });
}

export async function confirmPhoneOtp(req, res) {
  const { phone, otp, purpose } = req.body;
  if ((purpose || "signup") !== "signup") {
    return res.status(400).json({
      success: false,
      error: "WhatsApp OTP is only used for first-time phone verification. Please sign in with your email and password.",
    });
  }
  const lockKey = `otp_fail:${phone}`;
  if (await isLocked(lockKey)) {
    return res.status(429).json({ success: false, error: LOGIN_LOCKOUT_MESSAGE });
  }
  const result = await verifyPhoneOtp({
    phone,
    otp: String(otp),
    purpose: "signup",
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
  res.status(410).json({
    success: false,
    error: "OTP login has been disabled. Please sign in with your email and password, or use forgot password.",
    code: "OTP_LOGIN_DISABLED",
  });
}

export async function registerPhoneAccount(req, res) {
  res.status(410).json({
    success: false,
    error: "Phone-only signup has been disabled. Verify your phone once, then create an email and password account.",
    code: "PHONE_ONLY_SIGNUP_DISABLED",
  });
}

export async function refreshLocalSession(req, res) {
  const profile = req.auth?.profile;
  if (!profile) {
    return res.status(401).json({ success: false, error: "Authentication required" });
  }

  const token = signLocalAccessToken(profile);
  return sendAuthPayload(res, 200, {
    token,
    profile: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      phone: profile.phone,
      role: profile.default_role,
      roles: profile.roles || [profile.default_role],
    },
  });
}

export async function logoutLocalSession(req, res) {
  const token = getRequestToken(req);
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

  clearSessionCookie(res);
  res.json({ success: true });
}
