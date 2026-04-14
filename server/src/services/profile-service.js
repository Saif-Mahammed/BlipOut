import { query } from "../db/pool.js";
import { ROLES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";
import { getWalletSummary } from "./wallet-service.js";

export async function ensureDeliveryPartnerProfile(userId, input = {}) {
  const existing = await query(
    `
      select *
      from delivery_partners
      where user_id = $1
      limit 1
    `,
    [userId]
  );

  if (existing.rowCount) {
    return existing.rows[0];
  }

  const created = await query(
    `
      insert into delivery_partners (
        user_id,
        phone,
        vehicle_type,
        status,
        payout_mode,
        payout_rate,
        is_available
      )
      values ($1, $2, $3, 'approved', 'fixed', 35, true)
      returning *
    `,
    [userId, input.phone || "+91 9876500003", input.vehicleType || "Scooter"]
  );

  return created.rows[0];
}

export async function ensureProfileFromClaims(claims) {
  const resolvedRole = claims.role || ROLES.CUSTOMER;
  const fullName =
    claims.name ||
    [claims.given_name, claims.family_name].filter(Boolean).join(" ").trim() ||
    claims.email ||
    "BlipOut User";

  const result = await query(
    `
      insert into profiles (
        kinde_user_id,
        email,
        full_name,
        default_role
      )
      values ($1, $2, $3, $4)
      on conflict (kinde_user_id)
      do update set
        email = excluded.email,
        full_name = excluded.full_name,
        updated_at = now()
      returning *
    `,
    [claims.sub, claims.email, fullName, resolvedRole]
  );

  const profile = result.rows[0];

  await query(
    `
      insert into user_roles (user_id, role_id)
      select $1, r.id
      from roles r
      where r.key = $2
      on conflict (user_id, role_id) do nothing
    `,
    [profile.id, resolvedRole]
  );

  const rolesResult = await query(
    `
      select r.key
      from user_roles ur
      join roles r on r.id = ur.role_id
      where ur.user_id = $1
      order by r.key asc
    `,
    [profile.id]
  );

  if (resolvedRole === ROLES.LOCAL_MOBILITY_PROVIDER) {
    await ensureDeliveryPartnerProfile(profile.id);
  }

  return {
    ...profile,
    roles: rolesResult.rows.map((row) => row.key),
  };
}

export async function getSessionBootstrapData(profile) {
  const [addressesResult, wallet, storesResult] = await Promise.all([
    query(
      `
        select *
        from user_addresses
        where user_id = $1
          and deleted_at is null
        order by is_default desc, created_at asc
      `,
      [profile.id]
    ),
    getWalletSummary({ query }, profile.id),
    query(
      `
        select s.*
        from stores s
        join store_memberships sm on sm.store_id = s.id
        where sm.user_id = $1
          and s.deleted_at is null
        order by s.created_at asc
      `,
      [profile.id]
    ),
  ]);

  let deliveryPartner = null;
  if (profile.default_role === ROLES.LOCAL_MOBILITY_PROVIDER) {
    deliveryPartner = await ensureDeliveryPartnerProfile(profile.id, {
      phone: profile.phone,
    });
  }

  return {
    profile,
    addresses: addressesResult.rows,
    wallet,
    stores: storesResult.rows,
    deliveryPartner,
  };
}

export async function updateProfile(profileId, input) {
  const fields = [];
  const values = [];

  if (typeof input.fullName !== "undefined") {
    values.push(input.fullName);
    fields.push(`full_name = $${values.length}`);
  }

  if (typeof input.email !== "undefined") {
    values.push(input.email);
    fields.push(`email = $${values.length}`);
  }

  if (typeof input.phone !== "undefined") {
    values.push(input.phone);
    fields.push(`phone = $${values.length}`);
  }

  if (!fields.length) {
    const existing = await query(
      `
        select p.*, coalesce(array_agg(r.key) filter (where r.key is not null), '{}') as roles
        from profiles p
        left join user_roles ur on ur.user_id = p.id
        left join roles r on r.id = ur.role_id
        where p.id = $1
        group by p.id
      `,
      [profileId]
    );
    return existing.rows[0];
  }

  values.push(profileId);

  try {
    const result = await query(
      `
        update profiles
        set ${fields.join(", ")}, updated_at = now()
        where id = $${values.length}
        returning *
      `,
      values
    );

    const profile = result.rows[0];
    const rolesResult = await query(
      `
        select r.key
        from user_roles ur
        join roles r on r.id = ur.role_id
        where ur.user_id = $1
        order by r.key asc
      `,
      [profileId]
    );

    return {
      ...profile,
      roles: rolesResult.rows.map((row) => row.key),
    };
  } catch (error) {
    if (error?.code === "23505") {
      throw new AppError(
        "That email address is already in use.",
        409,
        "PROFILE_EMAIL_TAKEN"
      );
    }

    throw error;
  }
}
