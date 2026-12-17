import { createHash } from "crypto";
import crypto from "node:crypto";
import https from "node:https";
import axios from "axios";
import jwt from "jsonwebtoken";
import { loginWithLocalAuth, registerWithLocalAuth } from "../services/local-auth-service.js";
import {
  clearSessionCookie,
  getCookieToken,
  setSessionCookie,
} from "../auth/session-cookie.js";
import { query } from "../db/pool.js";
import { signLocalAccessToken } from "../auth/local-auth-provider.js";
import { withTransaction } from "../db/transaction.js";
import {
  consumePhoneOtp,
  createAndSendPhoneOtp,
  verifyPhoneOtp,
} from "../services/otp-service.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { ROLES } from "../config/constants.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import { normalizeIndianPhone } from "../services/otp-service.js";
import { isFounderIdentity } from "../auth/admin-identity.js";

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
    emailVerified: false,
  });
  await consumePhoneOtp(verified.otpId);
  sendAuthPayload(res, 201, data);
}

export async function loginLocalAccount(req, res) {
  const data = await loginWithLocalAuth(req.body);
  return sendAuthPayload(res, 200, data);
}

export async function acceptTnc(req, res) {
  const userId = req.auth?.profile?.id;
  const role = String(req.body?.role || req.auth?.profile?.default_role || "").trim();
  const version = String(req.body?.version || "").trim();
  if (!userId || ![ROLES.CUSTOMER, ROLES.STORE_OWNER, ROLES.ADMIN, ROLES.THELA_VENDOR].includes(role) || !version || version.length > 40) {
    return res.status(400).json({ success: false, error: "A valid role and terms version are required" });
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

function normalizeWidgetIdentifier(identifier) {
  const value = String(identifier || "").trim();
  if (value.includes("@")) {
    const email = value.toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError("MSG91 returned an invalid verified identifier.", 401, "MSG91_IDENTIFIER_INVALID");
    }
    return { type: "email", email, phone: null };
  }

  const phone = normalizeIndianPhone(value);
  if (!phone) {
    throw new AppError("MSG91 returned an invalid verified identifier.", 401, "MSG91_IDENTIFIER_INVALID");
  }
  return { type: "phone", email: null, phone };
}

async function findOrCreateWidgetProfile(identifier) {
  return withTransaction(async (client) => {
    const lookupSql = identifier.type === "email"
      ? "select * from profiles where email = $1 limit 1 for update"
      : "select * from profiles where phone = $1 limit 1 for update";
    const lookupValue = identifier.type === "email" ? identifier.email : identifier.phone;
    const isFounder = isFounderIdentity({ verifiedIdentifier: identifier });
    let result = await client.query(lookupSql, [lookupValue]);
    let profile = result.rows[0];

    if (profile && (profile.deleted_at || profile.is_active === false)) {
      throw new AppError("This account is disabled. Contact BlipOut support.", 403, "AUTH_ACCOUNT_DISABLED");
    }

    if (!profile) {
      const uniqueSuffix = identifier.phone
        ? String(identifier.phone).slice(-4)
        : crypto.randomBytes(2).toString("hex").toUpperCase();
      const fullName = identifier.type === "email"
        ? identifier.email.split("@")[0].slice(0, 120) || `User #${uniqueSuffix}`
        : `User #${uniqueSuffix}`;
      const authSubject = `msg91:${crypto.randomUUID()}`;
      const defaultRole = isFounder ? ROLES.ADMIN : ROLES.CUSTOMER;
      const insertSql = identifier.type === "email"
        ? `insert into profiles (
             auth_subject, auth_provider, email, full_name, default_role,
             email_verified, phone_verified
           ) values ($1, 'local', $2, $3, $4, true, false)
           on conflict (email) do nothing
           returning *`
        : `insert into profiles (
             auth_subject, auth_provider, phone, full_name, default_role,
             email_verified, phone_verified
           ) values ($1, 'local', $2, $3, $4, false, true)
           on conflict (phone) where phone is not null do nothing
           returning *`;
      const insertValues = identifier.type === "email"
        ? [authSubject, identifier.email, fullName, defaultRole]
        : [authSubject, identifier.phone, fullName, defaultRole];
      result = await client.query(insertSql, insertValues);
      profile = result.rows[0];

      // A concurrent widget login may have created this verified identity first.
      if (!profile) {
        result = await client.query(lookupSql, [lookupValue]);
        profile = result.rows[0];
      }
      if (!profile) {
        throw new AppError("Could not create the verified account.", 500, "AUTH_PROFILE_CREATE_FAILED");
      }
      if (profile.deleted_at || profile.is_active === false) {
        throw new AppError("This account is disabled. Contact BlipOut support.", 403, "AUTH_ACCOUNT_DISABLED");
      }
      profile.__isNewUser = true;
    }

    const effectiveRole = isFounder
      ? ROLES.ADMIN
      : profile.default_role === ROLES.ADMIN ? ROLES.CUSTOMER : profile.default_role || ROLES.CUSTOMER;
    const isNewUser = Boolean(profile.__isNewUser);
    const updated = await client.query(
      `update profiles
       set default_role = $2,
           email_verified = email_verified or $3,
           phone_verified = phone_verified or $4,
           updated_at = now()
       where id = $1
       returning *`,
      [profile.id, effectiveRole, identifier.type === "email", identifier.type === "phone"],
    );
    profile = updated.rows[0];
    await client.query("delete from user_roles where user_id = $1", [profile.id]);

    await client.query(
      `insert into user_roles (user_id, role_id)
       select $1, id from roles where key = $2
       on conflict (user_id, role_id) do nothing`,
      [profile.id, effectiveRole],
    );
    const rolesResult = await client.query(
      `select r.key
       from user_roles ur
       join roles r on r.id = ur.role_id
       where ur.user_id = $1
       order by r.key asc`,
      [profile.id],
    );
    return { ...profile, roles: rolesResult.rows.map((row) => row.key), isNewUser };
  });
}

export async function verifyWidgetOtp(req, res) {
  const accessToken = typeof req.body?.accessToken === "string"
    ? req.body.accessToken.trim()
    : "";
  if (!accessToken || accessToken.length > 4096) {
    throw new AppError("A valid MSG91 access token is required.", 400, "MSG91_ACCESS_TOKEN_REQUIRED");
  }
  if (!env.msg91AuthKey) {
    throw new AppError("MSG91 authentication is not configured.", 503, "MSG91_NOT_CONFIGURED");
  }

  let response;
  try {
    response = await axios.post(
      "https://control.msg91.com/api/v5/widget/verifyAccessToken",
      { authkey: env.msg91AuthKey, "access-token": accessToken },
      {
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          authkey: env.msg91AuthKey,
        },
        httpsAgent: new https.Agent({ family: 4, keepAlive: true }),
        timeout: 8000,
        validateStatus: () => true,
      },
    );
  } catch {
    throw new AppError("MSG91 verification is temporarily unavailable.", 502, "MSG91_VERIFICATION_UNAVAILABLE");
  }

  const verification = response.data;
  const providerDetails = [
    typeof verification === "string" ? verification : null,
    verification?.code,
    verification?.type,
    verification?.message,
    verification?.data?.code,
    verification?.data?.message,
    verification?.error,
    verification?.error?.message,
  ].filter(Boolean).join(" ");
  if (response.status === 418 || String(verification?.code) === "418" || /ip[\s_-]*blocked|blocked[\s_-]*ip/i.test(providerDetails)) {
    throw new AppError(
      "MSG91 has blocked an IP for OTP sign-in. The blocked IP must be cleared in the OTP Widget token settings.",
      503,
      "MSG91_IP_BLOCKED",
    );
  }
  if (response.status < 200 || response.status >= 300) {
    throw new AppError("MSG91 could not verify this access token.", 502, "MSG91_VERIFICATION_FAILED");
  }
  const verificationType = verification?.type || verification?.data?.type;
  if (verificationType !== "success") {
    throw new AppError("The MSG91 OTP verification is invalid or expired.", 401, "MSG91_ACCESS_TOKEN_INVALID");
  }

  const identity = verification.data || verification.message || verification;
  const rawIdentifier = typeof identity === "string"
    ? identity
    : identity.phone || identity.mobile || identity.email || identity.identifier || identity.user_id || identity.message || verification?.message;
  const identifier = normalizeWidgetIdentifier(rawIdentifier);
  const profile = await findOrCreateWidgetProfile(identifier);
  const token = signLocalAccessToken(profile);
  return sendAuthPayload(res, 200, {
    token,
    isNewUser: Boolean(profile.isNewUser),
    profile: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      phone: profile.phone,
      role: profile.default_role,
      roles: profile.roles.length ? profile.roles : [profile.default_role],
    },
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
