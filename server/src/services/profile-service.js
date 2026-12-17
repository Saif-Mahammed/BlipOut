import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { ROLES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";
import { getWalletSummary } from "./wallet-service.js";

const DEFAULT_ADDRESS_PARTS = {
  locality: "Tirupati",
  city: "Tirupati",
  state: "Andhra Pradesh",
  pincode: "517501",
};

function parseAddressString(address) {
  const raw = String(address || "").trim();
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const pincodeMatch = raw.match(/\b\d{6}\b/);

  return {
    addressLine1: parts[0] || raw || "Primary saved address",
    locality: parts[1] || DEFAULT_ADDRESS_PARTS.locality,
    city: parts[2] || parts[1] || DEFAULT_ADDRESS_PARTS.city,
    state: parts[3] || DEFAULT_ADDRESS_PARTS.state,
    pincode: pincodeMatch?.[0] || DEFAULT_ADDRESS_PARTS.pincode,
  };
}

function normalizeSavedLocations(savedLocations, address) {
  if (Array.isArray(savedLocations) && savedLocations.length) {
    return savedLocations
      .map((location, index) => {
        const parsed = parseAddressString(location?.address);
        return {
          name: String(location?.name || `Saved Place ${index + 1}`).trim(),
          address: String(location?.address || "").trim() || parsed.addressLine1,
          coords:
            location?.coords &&
            Number.isFinite(Number(location.coords.lat)) &&
            Number.isFinite(Number(location.coords.lng))
              ? {
                  lat: Number(location.coords.lat),
                  lng: Number(location.coords.lng),
                }
              : null,
          parsed,
        };
      })
      .filter((location) => location.name && location.address);
  }

  if (typeof address !== "undefined") {
    const parsed = parseAddressString(address);
    return [
      {
        name: "Home",
        address: String(address || "").trim() || parsed.addressLine1,
        coords: null,
        parsed,
      },
    ];
  }

  return null;
}

async function getProfileWithRoles(client, profileId) {
  const existing = await client.query(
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

async function replaceUserAddresses(client, userId, savedLocations, address) {
  const nextLocations = normalizeSavedLocations(savedLocations, address);
  if (!nextLocations) {
    return;
  }

  await client.query(
    `
      update user_addresses
      set deleted_at = now(),
          updated_at = now(),
          is_default = false
      where user_id = $1
        and deleted_at is null
    `,
    [userId]
  );

  for (const [index, location] of nextLocations.entries()) {
    await client.query(
      `
        insert into user_addresses (
          user_id,
          label,
          address_line_1,
          address_line_2,
          locality,
          city,
          state,
          pincode,
          latitude,
          longitude,
          is_default
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      `,
      [
        userId,
        location.name,
        location.parsed.addressLine1,
        null,
        location.parsed.locality,
        location.parsed.city,
        location.parsed.state,
        location.parsed.pincode,
        location.coords?.lat ?? null,
        location.coords?.lng ?? null,
        index === 0,
      ]
    );
  }
}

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
        auth_subject,
        email,
        full_name,
        default_role
      )
      values ($1, $2, $3, $4)
      on conflict (auth_subject)
      do update set
        email = coalesce(nullif(profiles.email, ''), excluded.email),
        full_name = coalesce(
          nullif(nullif(regexp_replace(coalesce(profiles.full_name, ''), '^User #[0-9A-Za-z]+$', ''), ''), 'BlipOut User'),
          excluded.full_name
        )
      where profiles.deleted_at is null
        and coalesce(profiles.is_active, true) = true
      returning *
    `,
    [claims.sub, claims.email, fullName, resolvedRole]
  );

  if (!result.rowCount) {
    const existing = await query(
      "select * from profiles where auth_subject = $1 limit 1",
      [claims.sub],
    );
    if (existing.rowCount) {
      return { ...existing.rows[0], roles: [] };
    }
    throw new AppError("Could not create your account profile.", 500, "AUTH_PROFILE_CREATE_FAILED");
  }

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

export async function anonymizeUserProfile(client, userId) {
  const profile = await client.query(
    `update profiles
     set deleted_at=coalesce(deleted_at, now()), is_active=false, wallet_enabled=false,
         full_name='Deleted user',
         email=('deleted+' || id::text || '@deleted.blipout.local')::citext,
         phone=null, avatar_url=null, password_hash=null,
         is_broadcasting=false, broadcast_lat=null, broadcast_lon=null,
         broadcast_at=null, broadcast_started_at=null,
         thela_area=null, thela_address=null,
         last_latitude=null, last_longitude=null, last_location_at=null,
         updated_at=now()
     where id=$1 and deleted_at is null
     returning id`,
    [userId],
  );
  if (!profile.rowCount) return false;

  await client.query(
    `update products
     set is_active=false, deleted_at=coalesce(deleted_at, now()), updated_at=now()
     where store_id in (select id from stores where owner_user_id=$1)
       and deleted_at is null`,
    [userId],
  );
  await client.query(
    `update stores
     set is_active=false, visibility_active=false, deleted_at=coalesce(deleted_at, now()), updated_at=now()
     where owner_user_id=$1 and deleted_at is null`,
    [userId],
  );
  await client.query(
    `update thela_items
     set is_active=false, deleted_at=coalesce(deleted_at, now()), updated_at=now()
     where thela_user_id=$1 and deleted_at is null`,
    [userId],
  );
  await client.query("delete from thela_followers where thela_user_id=$1 or follower_user_id=$1", [userId]);
  await client.query("delete from user_carts where user_id=$1", [userId]);
  await client.query(
    `update user_addresses
     set deleted_at=coalesce(deleted_at, now()), is_default=false,
         label='Deleted', address_line_1='Deleted', address_line_2=null,
         locality='Deleted', city='Deleted', state='Deleted', pincode='000000',
         latitude=null, longitude=null, updated_at=now()
     where user_id=$1 and deleted_at is null`,
    [userId],
  );
  await client.query("delete from push_subscriptions where user_id=$1", [userId]);
  return true;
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
  try {
    return await withTransaction(async (client) => {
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

      if (typeof input.preferredPayment !== "undefined") {
        values.push(input.preferredPayment);
        fields.push(`preferred_payment = $${values.length}`);
      }

      if (typeof input.preferredLanguage !== "undefined") {
        values.push(input.preferredLanguage);
        fields.push(`preferred_language = $${values.length}`);
      }

      if (typeof input.whatsappNotificationsEnabled !== "undefined") {
        values.push(input.whatsappNotificationsEnabled);
        fields.push(`whatsapp_notifications_enabled = $${values.length}`);
      }

      if (
        typeof input.lastLatitude !== "undefined" &&
        typeof input.lastLongitude !== "undefined"
      ) {
        values.push(input.lastLatitude);
        fields.push(`last_latitude = $${values.length}`);
        values.push(input.lastLongitude);
        fields.push(`last_longitude = $${values.length}`);
        fields.push("last_location_at = now()");
      }

      if (fields.length) {
        values.push(profileId);
        await client.query(
          `
            update profiles
            set ${fields.join(", ")}, updated_at = now()
            where id = $${values.length}
          `,
          values
        );
      }

      if (typeof input.fullName !== "undefined") {
        await client.query(
          `
            update stores
            set business_name = $1, updated_at = now()
            where owner_user_id = $2
              and exists (
                select 1 from profiles p
                where p.id = $2 and p.default_role = 'thela_vendor'
              )
          `,
          [input.fullName, profileId],
        );
      }

      if (
        typeof input.address !== "undefined" ||
        typeof input.savedLocations !== "undefined"
      ) {
        await replaceUserAddresses(
          client,
          profileId,
          input.savedLocations,
          input.address
        );
      }

      return getProfileWithRoles(client, profileId);
    });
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

export async function acceptDpdpNotice(profileId) {
  const result = await query(
    `
      update profiles
      set dpdp_notice_accepted_at = coalesce(dpdp_notice_accepted_at, now()),
          updated_at = now()
      where id = $1
      returning *
    `,
    [profileId],
  );

  if (!result.rowCount) {
    throw new AppError("Profile not found.", 404, "PROFILE_NOT_FOUND");
  }

  return result.rows[0];
}
