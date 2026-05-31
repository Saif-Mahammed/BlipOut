import { FEATURE_FLAGS } from "../config/constants.js";
import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

async function assertFeature(flagKey, code) {
  const { rows } = await query("select is_enabled from feature_flags where key=$1", [flagKey]);
  if (!rows[0]?.is_enabled) {
    throw new AppError("This feature is not enabled yet.", 404, code);
  }
}

export async function getNeighborhoodActivity({ locality }) {
  await assertFeature("neighborhood_activity_enabled", "NEIGHBORHOOD_ACTIVITY_DISABLED");
  const localityText = String(locality || "").trim();
  const { rows } = await query(
    `
      select *
      from (
        select
          'store_live' as type,
          s.business_name as title,
          s.locality_name as locality,
          s.updated_at as happened_at
        from stores s
        where s.deleted_at is null
          and s.is_active = true
          and ($1::text = '' or s.locality_name ilike $1)
        union all
        select
          'orders_recent' as type,
          count(*)::text || ' local orders in the last hour' as title,
          coalesce(max(s.locality_name), $1::text) as locality,
          max(o.created_at) as happened_at
        from orders o
        join stores s on s.id = o.store_id
        where o.deleted_at is null
          and o.created_at >= now() - interval '1 hour'
          and ($1::text = '' or s.locality_name ilike $1)
      ) activity
      where happened_at is not null
      order by happened_at desc
      limit 8
    `,
    [localityText ? `%${localityText}%` : ""],
  );
  return rows;
}

export async function getLocalityBlipScore({ locality }) {
  await assertFeature("blipscore_enabled", "BLIPSCORE_DISABLED");
  const localityText = String(locality || "").trim();
  const { rows } = await query(
    `
      select id, name, blipscore
      from localities
      where $1::text = '' or name ilike $1
      order by blipscore desc, name asc
      limit 1
    `,
    [localityText ? `%${localityText}%` : ""],
  );
  return rows[0] || null;
}

export async function listActiveStoreEvents({ locality }) {
  await assertFeature("store_events_enabled", "STORE_EVENTS_DISABLED");
  const localityText = String(locality || "").trim();
  const { rows } = await query(
    `
      select
        se.id,
        se.title,
        se.description,
        se.event_at,
        se.expires_at,
        se.radius_km,
        s.id as store_id,
        s.business_name as store_name,
        s.locality_name
      from store_events se
      join stores s on s.id = se.store_id and s.deleted_at is null
      where se.is_active = true
        and se.expires_at >= now()
        and ($1::text = '' or s.locality_name ilike $1)
      order by se.event_at asc
      limit 20
    `,
    [localityText ? `%${localityText}%` : ""],
  );
  return rows;
}

export async function listActiveGroupBuys() {
  await assertFeature("group_buy_enabled", "GROUP_BUY_DISABLED");
  const { rows } = await query(
    `
      select
        gbc.*,
        p.name as product_name,
        p.image_url,
        p.price,
        s.business_name as store_name
      from group_buy_campaigns gbc
      join products p on p.id = gbc.product_id and p.deleted_at is null
      join stores s on s.id = gbc.store_id and s.deleted_at is null
      where gbc.status = 'active'
        and gbc.expires_at >= now()
      order by gbc.expires_at asc
      limit 20
    `,
  );
  return rows;
}

export async function getCommunityDonationSummary() {
  await assertFeature(FEATURE_FLAGS.COMMUNITY_DONATIONS_ENABLED, "COMMUNITY_DONATIONS_DISABLED");
  const { rows } = await query(
    `
      select
        coalesce(sum(amount_paise), 0)::bigint as total_amount_paise,
        count(*)::int as donation_count
      from community_donations
    `,
  );
  return rows[0] || { total_amount_paise: 0, donation_count: 0 };
}

export async function confirmPartnerSafetyCheckin({ userId, checkinId }) {
  await assertFeature(FEATURE_FLAGS.RIDER_SAFETY_CHECKIN_ENABLED, "RIDER_SAFETY_DISABLED");
  const { rows } = await query(
    `
      update partner_safety_checkins psc
      set confirmed_at = now()
      from delivery_partners dp
      where psc.id = $1
        and psc.partner_id = dp.id
        and dp.user_id = $2
      returning psc.*
    `,
    [checkinId, userId],
  );
  return rows[0] || null;
}
