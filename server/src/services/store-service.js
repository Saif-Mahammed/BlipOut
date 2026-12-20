import {
  APP_SETTINGS,
  FEE_CODES,
  FEATURE_FLAGS,
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
  ROLES,
} from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { calculateOperationalFee } from "./fee-service.js";
import { createPaymentRecord } from "./payment-service.js";
import { writeAuditLog } from "../utils/audit-log.js";
import { AppError } from "../utils/app-error.js";
import { paginationEnvelope, parsePagination, sanitizeSearchTerm } from "../utils/pagination.js";
import { assertSellerStoreVerified, sanitizeStoreForClient } from "./seller-kyc-service.js";

export async function createStore(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  const autoApproval = false;
  const vendorType = input.vendorType === "BIG_STORE" ? "BIG_STORE" : "KIRANA";
  const gstRegistered = vendorType === "BIG_STORE" ? Boolean(input.gstRegistered) : false;
  const gstin = gstRegistered ? input.gstin ?? null : null;

  const storeResult = await client.query(
    `
      insert into stores (
        owner_user_id,
        business_name,
        legal_name,
        description,
        phone,
        email,
        locality_id,
        address_line_1,
        address_line_2,
        locality_name,
        city,
        state,
        pincode,
        latitude,
        longitude,
        gst_registered,
        gstin,
        billing_address,
        vendor_type,
        is_active,
        visibility_active,
        onboarding_status
      )
      values (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18,
        $19, true, false, $20
      )
      returning *
    `,
    [
      actor.profile.id,
      input.businessName,
      input.legalName,
      input.description ?? null,
      input.phone,
      input.email,
      input.localityId ?? null,
      input.addressLine1,
      input.addressLine2 ?? null,
      input.locality,
      input.city,
      input.state,
      input.pincode,
      input.latitude ?? null,
      input.longitude ?? null,
      gstRegistered,
      gstin,
      input.billingAddress,
      vendorType,
      autoApproval ? "approved" : "pending",
    ]
  );

  const store = storeResult.rows[0];

  await client.query(
    `
      insert into store_memberships (store_id, user_id, membership_role)
      values ($1, $2, 'owner')
    `,
    [store.id, actor.profile.id]
  );

  await client.query(
    `update profiles
     set default_role = case when default_role = any($2::text[]) then default_role else $3 end,
         updated_at = now()
     where id = $1`,
    [actor.profile.id, [ROLES.ADMIN, ROLES.THELA_VENDOR], ROLES.STORE_OWNER],
  );

  await client.query(
    `
      insert into user_roles (user_id, role_id)
      select $1, roles.id
      from roles
      where roles.key = $2
      on conflict (user_id, role_id) do nothing
    `,
    [actor.profile.id, actor.profile.default_role === ROLES.THELA_VENDOR ? ROLES.THELA_VENDOR : ROLES.STORE_OWNER]
  );

  const onboardingFee = calculateOperationalFee({
    businessConfig,
    code: FEE_CODES.STORE_ONBOARDING,
  });

  let payment = null;

  if (onboardingFee > 0) {
    payment = await createPaymentRecord(client, {
      userId: actor.profile.id,
      storeId: store.id,
      paymentPurpose: PAYMENT_PURPOSE.STORE_ONBOARDING_FEE,
      gatewayProvider: "manual",
      amount: onboardingFee,
      taxAmount: 0,
      totalAmount: onboardingFee,
      status: PAYMENT_STATUS.PENDING,
      referenceType: "store",
      referenceId: store.id,
      metadataJson: { autoApproval },
    });
  }

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "store",
    entityId: store.id,
    action: "store.created",
    before: null,
    after: store,
  });

  return { store: sanitizeStoreForClient(store), onboardingPayment: payment };
}

export async function listPublicStores(client, filters = {}) {
  const businessConfig = await loadBusinessConfig(client);
  const lat = filters.lat == null ? null : Number(filters.lat);
  const lon = filters.lon == null ? null : Number(filters.lon);
  const radiusKm = Math.min(Number(filters.radiusKm || 10), 10);
  const radiusMeters = radiusKm * 1000;
  const { page, limit, offset } = parsePagination(filters, { defaultLimit: 20, maxLimit: 50 });
  const search = sanitizeSearchTerm(filters.search);
  const publicVisibilityEnabled = businessConfig.featureFlags[FEATURE_FLAGS.PUBLIC_STORE_VISIBILITY] === true;
  const visibilityFeeRequired = businessConfig.featureFlags[FEATURE_FLAGS.STORE_VISIBILITY_FEE_ENABLED] === true;
  const params = [
    filters.localityId ?? null,
    Number.isFinite(lat) ? lat : null,
    Number.isFinite(lon) ? lon : null,
    radiusMeters,
    search ? `%${search}%` : null,
    publicVisibilityEnabled,
    visibilityFeeRequired,
    limit,
    offset,
  ];
  const whereClause = `
      where s.deleted_at is null
      and $6::boolean = true
      and s.kyc_status = 'VERIFIED'
      and s.onboarding_status = 'approved'
      and s.is_active = true
      and coalesce(s.is_blocklisted, false) = false
      and not (s.required_photos_uploaded is true and s.photos_approved is false)
      and (
        not $7::boolean
        or (
          s.visibility_active = true
          and (s.visibility_start_at is null or s.visibility_start_at <= now())
          and (s.visibility_end_at is null or s.visibility_end_at > now())
        )
      )
      and ($1::uuid is null or s.locality_id = $1)
      and ($5::text is null or s.business_name ilike $5 or s.description ilike $5)
      and (
        $2::numeric is null
        or $3::numeric is null
        or (
          6371000 * 2 * asin(
            sqrt(
              power(sin(radians((s.latitude::numeric - $2::numeric) / 2)), 2) +
              cos(radians($2::numeric)) *
              cos(radians(s.latitude::numeric)) *
              power(sin(radians((s.longitude::numeric - $3::numeric) / 2)), 2)
            )
          )
        ) <= $4::numeric
      )
  `;
  const [result, totalResult] = await Promise.all([
    client.query(
    `
      select
        s.*,
        owner_profile.call_number as owner_call_number,
        case when owner_profile.default_role = 'thela_vendor' then 'THELA' else s.vendor_type end as public_vendor_type,
        case
          when $2::numeric is null or $3::numeric is null or s.latitude is null or s.longitude is null
          then null
          else (
            6371000 * 2 * asin(
              sqrt(
                power(sin(radians((s.latitude::numeric - $2::numeric) / 2)), 2) +
                cos(radians($2::numeric)) *
                cos(radians(s.latitude::numeric)) *
                power(sin(radians((s.longitude::numeric - $3::numeric) / 2)), 2)
              )
            )
          )
        end as distance_meters
      from stores s
      left join profiles owner_profile on owner_profile.id = s.owner_user_id
      ${whereClause}
      order by
        case when $2::numeric is null or $3::numeric is null or s.latitude is null or s.longitude is null then 0
          else floor((6371000 * 2 * asin(sqrt(
            power(sin(radians((s.latitude::numeric-$2::numeric)/2)),2)+cos(radians($2::numeric))*cos(radians(s.latitude::numeric))*power(sin(radians((s.longitude::numeric-$3::numeric)/2)),2)
          ))) / 1000) end,
        case when s.listing_tier='PRO_DISCOVERY' and s.subscription_expires_at > now() then 0 else 1 end,
        distance_meters nulls last, s.created_at desc
      limit $8 offset $9
    `,
      params,
    ),
    client.query(`select count(*)::int as total from stores s ${whereClause}`, params.slice(0, 7)),
  ]);

  const data = result.rows.map((store) => ({
    id: store.id,
    business_name: store.business_name,
    description: store.description,
    locality_name: store.locality_name,
    city: store.city,
    state: store.state,
    address_line_1: store.address_line_1,
    latitude: store.latitude,
    longitude: store.longitude,
    distance_km: store.distance_meters == null ? null : Number(store.distance_meters) / 1000,
    logo_url: store.logo_url,
    banner_url: store.banner_url,
    is_open: store.is_open,
    visibility_active: store.visibility_active,
    delivery_enabled: store.delivery_enabled,
    self_delivery_enabled: store.self_delivery_enabled,
    pickup_enabled: store.pickup_enabled,
    vendor_type: store.public_vendor_type || store.vendor_type,
    // Keep permanent store BlipOut numbers strictly server-side (never exposed publicly)
    call_number: String(store.public_vendor_type || store.vendor_type || "").toUpperCase() === "THELA"
      ? (store.owner_call_number || null)
      : null,
    store_hours: store.store_hours,
    specials: store.specials,
    specials_updated_at: store.specials_updated_at,
    route_today: store.route_today,
    rating_avg: store.rating_avg,
    rating_count: store.rating_count,
    approximate_area: store.locality_name || store.city,
    is_sponsored: isSponsoredStore(store),
    legalDisclosure: {
      legalBusinessName: store.business_name,
      registeredAddress: [store.address_line_1, store.locality_name, store.city, store.state].filter(Boolean).join(", "),
      customerCarePhone: store.support_phone || null,
      customerCareEmail: store.support_email || null,
      returnPolicy: store.return_policy || "Return and cancellation terms can be confirmed with the store once your order is placed.",
      fulfillmentTerms: "The independent store is responsible for order preparation and any pickup or delivery it chooses to offer.",
    },
  }));

  return paginationEnvelope({
    data,
    page,
    limit,
    total: Number(totalResult.rows[0]?.total || 0),
  });
}

export function isSponsoredStore(store, now = new Date()) {
  return store?.listing_tier === "PRO_DISCOVERY"
    && Boolean(store.subscription_expires_at)
    && new Date(store.subscription_expires_at) > now;
}

export async function updateStoreVisibility(client, { actor, storeId, visibilityActive, startsAt, endsAt }) {
  if (visibilityActive) await assertSellerStoreVerified(client, { actor, storeId });
  const existing = await client.query("select * from stores where id = $1", [storeId]);

  if (!existing.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const result = await client.query(
    `
      update stores
      set
        visibility_active = $2,
        visibility_start_at = $3,
        visibility_end_at = $4,
        updated_at = now()
      where id = $1
      returning *
    `,
    [storeId, visibilityActive, startsAt ?? null, endsAt ?? null]
  );

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "store",
    entityId: storeId,
    action: "store.visibility_updated",
    before: existing.rows[0],
    after: result.rows[0],
  });

  return sanitizeStoreForClient(result.rows[0]);
}

export async function activateStoreVisibility(client, { actor, storeId }) {
  await assertSellerStoreVerified(client, { actor, storeId });
  const businessConfig = await loadBusinessConfig(client);
  const durationDays = Number(
    businessConfig.appSettings[APP_SETTINGS.STORE_VISIBILITY_DURATION_DAYS] || 30
  );
  const amount = calculateOperationalFee({
    businessConfig,
    code: FEE_CODES.STORE_VISIBILITY,
  });

  const payment = await createPaymentRecord(client, {
    userId: actor.profile.id,
    storeId,
    paymentPurpose: PAYMENT_PURPOSE.STORE_VISIBILITY_FEE,
    gatewayProvider: "manual",
    amount,
    taxAmount: 0,
    totalAmount: amount,
    status: PAYMENT_STATUS.PAID,
    paidAt: new Date(),
    referenceType: "store",
    referenceId: storeId,
  });

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + durationDays * 86400000);

  const store = await updateStoreVisibility(client, {
    actor,
    storeId,
    visibilityActive: true,
    startsAt,
    endsAt,
  });

  return { payment, store: sanitizeStoreForClient(store) };
}

export async function updateStoreDetails(client, { actor, storeId, input }) {
  const existing = await client.query("select * from stores where id = $1", [storeId]);

  if (!existing.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }
  if (input.visibilityActive === true || input.isOpen === true) {
    await assertSellerStoreVerified(client, { actor, storeId });
  }

  const currentStore = existing.rows[0];
  const canUseGst = currentStore.vendor_type === "BIG_STORE";
  const gstRegistered = canUseGst
    ? (typeof input.gstRegistered === "boolean" ? input.gstRegistered : null)
    : false;
  const gstin = canUseGst && gstRegistered !== false ? input.gstin ?? null : null;

  let routeToday = null;
  if (input.routePoint) {
    const pointTime = input.routePoint.at || input.locationUpdatedAt || new Date().toISOString();
    const pointDay = pointTime.slice(0, 10);
    const existingPoints = Array.isArray(currentStore.route_today) ? currentStore.route_today : [];
    routeToday = existingPoints
      .filter((point) => String(point.at || "").slice(0, 10) === pointDay)
      .concat([{ lat: input.routePoint.lat, lng: input.routePoint.lng, at: pointTime }])
      .slice(-200);
  }

  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(currentStore.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError("You do not have access to update this store.", 403, "STORE_FORBIDDEN");
  }

  const result = await client.query(
    `
      update stores
      set
        business_name = coalesce($2, business_name),
        phone = coalesce($3, phone),
        email = coalesce($4, email),
        address_line_1 = coalesce($5, address_line_1),
        description = coalesce($6, description),
        visibility_active = coalesce($7, visibility_active),
        gst_registered = coalesce($8, gst_registered),
        gstin = case when $8 = false then null else coalesce($9, gstin) end,
        billing_address = coalesce($10, billing_address),
        self_delivery_enabled = coalesce($11, self_delivery_enabled),
        latitude = coalesce($12, latitude),
        longitude = coalesce($13, longitude),
        location_updated_at = coalesce($14, location_updated_at),
        specials_json = coalesce($15::jsonb, specials_json),
        specials_updated_at = case
          when $15::jsonb is null then specials_updated_at
          else coalesce($16::timestamptz, now())
        end,
        is_open = coalesce($17, is_open),
        delivery_enabled = coalesce($18, delivery_enabled),
        pickup_enabled = coalesce($19, pickup_enabled),
        specials = coalesce($20::jsonb, specials),
        route_today = coalesce($21::jsonb, route_today),
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      storeId,
      input.businessName ?? null,
      input.phone ?? null,
      input.email ?? null,
      input.addressLine1 ?? null,
      input.description ?? null,
      typeof input.visibilityActive === "boolean" ? input.visibilityActive : null,
      gstRegistered,
      gstin,
      input.billingAddress ?? null,
      typeof input.selfDeliveryEnabled === "boolean" ? input.selfDeliveryEnabled : null,
      input.latitude ?? null,
      input.longitude ?? null,
      input.locationUpdatedAt ?? null,
      input.specials === undefined ? null : JSON.stringify(input.specials),
      input.specialsUpdatedAt ?? null,
      typeof input.isOpen === "boolean" ? input.isOpen : null,
      typeof input.deliveryEnabled === "boolean" ? input.deliveryEnabled : null,
      typeof input.pickupEnabled === "boolean" ? input.pickupEnabled : null,
      input.specials === undefined ? null : JSON.stringify(input.specials),
      routeToday === null ? null : JSON.stringify(routeToday),
    ]
  );

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "store",
    entityId: storeId,
    action: "store.details_updated",
    before: currentStore,
    after: result.rows[0],
  });

  return sanitizeStoreForClient(result.rows[0]);
}

export async function updateStoreBrandAsset(client, { actor, storeId, assetType, assetUrl }) {
  const existing = await client.query("select * from stores where id = $1", [storeId]);

  if (!existing.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const currentStore = existing.rows[0];
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(currentStore.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError("You do not have access to update this store.", 403, "STORE_FORBIDDEN");
  }

  const column = assetType === "banner" ? "banner_url" : "logo_url";
  const result = await client.query(
    `
      update stores
      set ${column} = $2,
          updated_at = now()
      where id = $1
      returning *
    `,
    [storeId, assetUrl],
  );

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "store",
    entityId: storeId,
    action: `store.${assetType}_updated`,
    before: currentStore,
    after: result.rows[0],
  });

  return sanitizeStoreForClient(result.rows[0]);
}

export async function getStoreMenuShareTarget(client, { actor, storeId, appUrl }) {
  const businessConfig = await loadBusinessConfig(client);
  if (!businessConfig.featureFlags[FEATURE_FLAGS.STORE_MENU_QR_ENABLED]) {
    throw new AppError("Store menu QR codes are not enabled.", 409, "STORE_MENU_QR_DISABLED");
  }

  const result = await client.query(
    `
      select id, business_name, owner_user_id
      from stores
      where id = $1
        and deleted_at is null
      limit 1
    `,
    [storeId],
  );

  if (!result.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const store = result.rows[0];
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(store.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError("You do not have access to this store.", 403, "STORE_FORBIDDEN");
  }

  return {
    store,
    url: `${String(appUrl || "").replace(/\/$/, "")}/?store=${encodeURIComponent(store.id)}`,
  };
}
