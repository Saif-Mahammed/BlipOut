import bcrypt from "bcryptjs";
import crypto from "crypto";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { ROLES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";
import { ensureDeliveryPartnerProfile } from "./profile-service.js";
import { signLocalAccessToken } from "../auth/local-auth-provider.js";
import { isFounderIdentity } from "../auth/admin-identity.js";
import { ensureRedisConnection } from "../lib/redis.js";

const EMAIL_LOCKOUT_LIMIT = 5;
const EMAIL_LOCKOUT_SECONDS = 15 * 60;
const LOGIN_LOCKOUT_MESSAGE =
  "Account temporarily locked due to too many failed attempts. Try again in 15 minutes or reset your password.";

function emailLockoutKey(email) {
  return `lockout:email:${email}`;
}

async function getRedisForEmailLockout() {
  try {
    return await ensureRedisConnection();
  } catch {
    return null;
  }
}

async function assertEmailNotLocked(email) {
  const redis = await getRedisForEmailLockout();
  if (!redis) return;

  const attempts = Number(await redis.get(emailLockoutKey(email)));
  if (Number.isFinite(attempts) && attempts >= EMAIL_LOCKOUT_LIMIT) {
    const retryAfter = Math.max(1, await redis.ttl(emailLockoutKey(email)));
    throw new AppError(LOGIN_LOCKOUT_MESSAGE, 429, "AUTH_ACCOUNT_LOCKED", {
      retry_after_seconds: retryAfter,
    });
  }
}

async function recordEmailLoginFailure(email) {
  const redis = await getRedisForEmailLockout();
  if (!redis) return 0;

  const key = emailLockoutKey(email);
  const attempts = await redis.incr(key);
  if (attempts === 1) {
    await redis.expire(key, EMAIL_LOCKOUT_SECONDS);
  }
  return attempts;
}

async function clearEmailLoginFailures(email) {
  const redis = await getRedisForEmailLockout();
  if (redis) {
    await redis.del(emailLockoutKey(email));
  }
}

async function throwInvalidLoginAndRecord(email) {
  const attempts = await recordEmailLoginFailure(email);
  if (attempts >= EMAIL_LOCKOUT_LIMIT) {
    throw new AppError(LOGIN_LOCKOUT_MESSAGE, 429, "AUTH_ACCOUNT_LOCKED", {
      retry_after_seconds: EMAIL_LOCKOUT_SECONDS,
    });
  }
  throw new AppError("Invalid email or password.", 401, "AUTH_INVALID_CREDENTIALS");
}

function normalizeRole(role) {
  if (role === ROLES.STORE_OWNER) {
    return ROLES.STORE_OWNER;
  }

  if (role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    return ROLES.LOCAL_MOBILITY_PROVIDER;
  }

  if (role === ROLES.THELA_VENDOR) {
    return ROLES.THELA_VENDOR;
  }

  return ROLES.CUSTOMER;
}

function assertPublicRegistrationRole(role) {
  if (role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    throw new AppError(
      "Delivery partner accounts are issued by BlipOut operations. Please sign in with the credentials provided to you.",
      403,
      "DELIVERY_PARTNER_SELF_SIGNUP_DISABLED",
    );
  }
}

function buildAuthPayload(profile) {
  return {
    token: signLocalAccessToken(profile),
    profile: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      phone: profile.phone,
      role: profile.default_role,
      roles: [profile.default_role],
    },
  };
}

async function enforceSingleRoleUser(client, profileId, role) {
  await client.query("delete from user_roles where user_id = $1", [profileId]);
  await client.query(
    `
      insert into user_roles (user_id, role_id)
      select $1, roles.id
      from roles
      where roles.key = $2
      on conflict (user_id, role_id) do nothing
    `,
    [profileId, role],
  );
}

async function synchronizeFounderRole(profile) {
  const isFounder = isFounderIdentity({
    email: profile.email,
    phone: profile.phone,
    emailVerified: profile.email_verified === true,
    phoneVerified: profile.phone_verified === true,
  });
  const role = isFounder
    ? ROLES.ADMIN
    : profile.default_role === ROLES.ADMIN ? ROLES.CUSTOMER : profile.default_role;
  if (role === profile.default_role) return profile;

  return withTransaction(async (client) => {
    const updated = await client.query(
      "update profiles set default_role = $2, updated_at = now() where id = $1 returning *",
      [profile.id, role],
    );
    await enforceSingleRoleUser(client, profile.id, role);
    return updated.rows[0];
  });
}

export async function registerWithLocalAuth(input) {
  const email = String(input.email).trim().toLowerCase();
  const role = isFounderIdentity({
    email,
    phone: input.phone,
    emailVerified: false,
    phoneVerified: input.phoneVerified === true,
  }) ? ROLES.ADMIN : normalizeRole(input.role);
  assertPublicRegistrationRole(role);
  const passwordHash = await bcrypt.hash(input.password, 12);

  return withTransaction(async (client) => {
    const existing = await client.query(
      `
        select id, default_role
        from profiles
        where email = $1
          or phone = $2
        limit 1
      `,
      [email, input.phone],
    );

    if (existing.rowCount) {
      throw new AppError(
        "An account with this email or phone number already exists. One account can only belong to one role.",
        409,
        "AUTH_ACCOUNT_IN_USE",
      );
    }

    const authSubject = `local:${crypto.randomUUID()}`;
    const inserted = await client.query(
      `
        insert into profiles (
          auth_subject,
          auth_provider,
          email,
          full_name,
          phone,
          default_role,
          password_hash,
          email_verified,
          phone_verified
        )
        values ($1, 'local', $2, $3, $4, $5, $6, false, $7)
        returning *
      `,
      [authSubject, email, input.fullName, input.phone, role, passwordHash, input.phoneVerified !== false],
    );

    const profile = inserted.rows[0];
    await enforceSingleRoleUser(client, profile.id, role);

    if (role === ROLES.LOCAL_MOBILITY_PROVIDER) {
      await ensureDeliveryPartnerProfile(profile.id, {
        phone: input.phone,
      });
    }

    return buildAuthPayload(profile);
  });
}

export async function loginWithLocalAuth(input) {
  const email = String(input.email).trim().toLowerCase();
  await assertEmailNotLocked(email);
  const result = await query(
    `
      select *
      from profiles
      where email = $1
        and deleted_at is null
        and coalesce(is_active, true) = true
      limit 1
    `,
    [email],
  );

  if (!result.rowCount) {
    await throwInvalidLoginAndRecord(email);
  }

  const profile = result.rows[0];

  if (profile.auth_provider !== "local" || !profile.password_hash) {
    throw new AppError(
      "This account is not available for local-password sign-in.",
      403,
      "AUTH_PROVIDER_MISMATCH",
    );
  }

  const isValidPassword = await bcrypt.compare(input.password, profile.password_hash);

  if (!isValidPassword) {
    await throwInvalidLoginAndRecord(email);
  }

  await clearEmailLoginFailures(email);
  return buildAuthPayload(await synchronizeFounderRole(profile));
}

export async function loginWithPhoneOtp({ phone }) {
  const result = await query(
    `
      select *
      from profiles
      where phone = $1
        and deleted_at is null
        and coalesce(is_active, true) = true
      order by created_at asc
      limit 1
    `,
    [phone],
  );

  if (result.rowCount) {
    return buildAuthPayload(await synchronizeFounderRole(result.rows[0]));
  }

  throw new AppError(
    "No account with this number. Please sign up.",
    404,
    "PHONE_NOT_REGISTERED",
  );
}

export async function authenticateVerifiedWidgetIdentifier(identifier) {
  const email = identifier.includes("@") ? identifier.toLowerCase() : null;
  const phone = email ? null : identifier;

  return withTransaction(async (client) => {
    const existing = await client.query(
      `select * from profiles
       where deleted_at is null and coalesce(is_active, true)=true
         and (($1::text is not null and lower(email)=lower($1)) or ($2::text is not null and phone=$2))
       limit 1 for update`,
      [email, phone],
    );
    if (existing.rowCount) return { ...buildAuthPayload(existing.rows[0]), isNewUser: false };

    const subject = `msg91:${crypto.randomUUID()}`;
    const callNumber = String(20000000 + crypto.randomInt(0, 80000000));
    const created = await client.query(
      `insert into profiles (
         auth_subject, auth_provider, email, full_name, phone, default_role,
         email_verified, phone_verified, call_number
       ) values ($1, 'local', $2, $3, $4, $5, $6, $7, $8)
       on conflict do nothing returning *`,
      [subject, email, email ? email.split("@")[0] : "BlipOut Customer", phone, ROLES.CUSTOMER, Boolean(email), Boolean(phone), callNumber],
    );
    const profile = created.rows[0] || (await client.query(
      `select * from profiles
       where deleted_at is null and coalesce(is_active, true)=true
         and (($1::text is not null and lower(email)=lower($1)) or ($2::text is not null and phone=$2))
       limit 1 for update`,
      [email, phone],
    )).rows[0];
    if (!profile) throw new AppError("Could not create your account. Please try again.", 409, "AUTH_PROFILE_CREATE_FAILED");
    await client.query(
      `insert into user_roles (user_id, role_id)
       select $1, id from roles where key=$2 on conflict (user_id, role_id) do nothing`,
      [profile.id, profile.default_role],
    );
    return { ...buildAuthPayload(profile), isNewUser: Boolean(created.rowCount) };
  });
}

export async function registerWithPhoneOtp(input) {
  const role = isFounderIdentity({
    phone: input.phone,
    phoneVerified: input.phoneVerified === true,
  }) ? ROLES.ADMIN : normalizeRole(input.role);
  assertPublicRegistrationRole(role);
  const phone = input.phone;

  return withTransaction(async (client) => {
    const existing = await client.query(
      `
        select id, default_role
        from profiles
        where phone = $1
        limit 1
      `,
      [phone],
    );

    if (existing.rowCount) {
      throw new AppError(
        "An account with this phone number already exists.",
        409,
        "AUTH_PHONE_IN_USE",
      );
    }

    const authSubject = `phone:${crypto.randomUUID()}`;
    const inserted = await client.query(
      `
        insert into profiles (
          auth_subject,
          auth_provider,
          full_name,
          phone,
          default_role,
          email_verified,
          phone_verified
        )
        values ($1, 'local', $2, $3, $4, true, true)
        returning *
      `,
      [authSubject, input.fullName, phone, role],
    );

    const profile = inserted.rows[0];
    await enforceSingleRoleUser(client, profile.id, role);

    if (role === ROLES.LOCAL_MOBILITY_PROVIDER) {
      await ensureDeliveryPartnerProfile(profile.id, {
        phone,
      });
    }

    return buildAuthPayload(profile);
  });
}
