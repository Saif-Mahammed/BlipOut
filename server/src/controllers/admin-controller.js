import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import {
  loadBusinessConfig,
  updateAppSettings,
  updateFeatureFlags,
  updateFeeConfigurations,
  updateTaxConfigurations,
} from "../services/config-service.js";
import { getAdminSummary } from "../services/report-service.js";
import { updateStoreVisibility } from "../services/store-service.js";
import { paginationEnvelope, parsePagination, sanitizeSearchTerm } from "../utils/pagination.js";
import { getWatchdogStatus } from "../services/background-job-service.js";

export async function getBusinessConfiguration(req, res) {
  const config = await withTransaction((client) => loadBusinessConfig(client));
  res.json({ success: true, data: config });
}

export async function patchFeatureFlags(req, res) {
  const result = await withTransaction((client) =>
    updateFeatureFlags(client, {
      changes: req.body.changes,
      actorUserId: req.auth.profile.id,
    })
  );

  res.json({ success: true, data: result });
}

export async function patchAppSettings(req, res) {
  const result = await withTransaction((client) =>
    updateAppSettings(client, {
      changes: req.body.changes,
      actorUserId: req.auth.profile.id,
    })
  );

  res.json({ success: true, data: result });
}

export async function patchFeeConfigurations(req, res) {
  const result = await withTransaction((client) =>
    updateFeeConfigurations(client, {
      changes: req.body.changes,
      actorUserId: req.auth.profile.id,
    })
  );

  res.json({ success: true, data: result });
}

export async function patchTaxConfigurations(req, res) {
  const result = await withTransaction((client) =>
    updateTaxConfigurations(client, {
      changes: req.body.changes,
      actorUserId: req.auth.profile.id,
    })
  );

  res.json({ success: true, data: result });
}

export async function getSummary(req, res) {
  const data = await withTransaction((client) => getAdminSummary(client));
  res.json({ success: true, data });
}

export async function getStats(req, res) {
  const data = await withTransaction((client) => getAdminSummary(client));
  res.json({ success: true, data });
}

export async function getAdminOverview(req, res) {
  const [orders, disputes] = await Promise.all([
    query(
      `select
         count(*) filter (where status = any($1::text[]))::int as active_orders,
         coalesce(sum(grand_total) filter (where created_at >= date_trunc('day', now())), 0) as gmv_today
       from orders
       where deleted_at is null`,
      [["pending", "confirmed", "preparing", "ready_for_pickup", "assigned_to_partner", "out_for_delivery", "picked_up", "in_transit"]],
    ),
    query(
      `select count(*)::int as open_disputes
       from disputes
       where deleted_at is null
         and status not in ('resolved_for_user', 'resolved_for_store', 'rejected')`,
    ),
  ]);

  res.json({
    success: true,
    data: {
      active_orders: orders.rows[0]?.active_orders || 0,
      gmv_today: Number(orders.rows[0]?.gmv_today || 0),
      open_disputes: disputes.rows[0]?.open_disputes || 0,
      watchdog_status: getWatchdogStatus(),
    },
  });
}

export async function setStoreVisibility(req, res) {
  const data = await withTransaction((client) =>
    updateStoreVisibility(client, {
      actor: req.auth,
      storeId: req.params.storeId,
      ...req.body,
    })
  );

  res.json({ success: true, data });
}

export async function listLocalities(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 50 });
  const search = sanitizeSearchTerm(req.query.search);
  const params = [search ? `%${search}%` : null, limit, offset];
  const [result, totalResult] = await Promise.all([
    query(
      `
        select *
        from localities
        where deleted_at is null
          and ($1::text is null or name ilike $1 or city ilike $1 or state ilike $1)
        order by name asc
        limit $2 offset $3
      `,
      params,
    ),
    query(
      `
        select count(*)::int as total
        from localities
        where deleted_at is null
          and ($1::text is null or name ilike $1 or city ilike $1 or state ilike $1)
      `,
      [params[0]],
    ),
  ]);
  res.json({ success: true, data: paginationEnvelope({ data: result.rows, page, limit, total: Number(totalResult.rows[0]?.total || 0) }) });
}

export async function createLocality(req, res) {
  const result = await withTransaction(async (client) => {
    const insert = await client.query(
      `
        insert into localities (name, city, state, pincode, is_active)
        values ($1, $2, $3, $4, $5)
        returning *
      `,
      [
        req.body.name,
        req.body.city,
        req.body.state,
        req.body.pincode,
        req.body.isActive,
      ]
    );

    return insert.rows[0];
  });

  res.status(201).json({ success: true, data: result });
}

export async function listPendingStores(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 50 });
  const search = sanitizeSearchTerm(req.query.search);
  const params = [search ? `%${search}%` : null, limit, offset];
  const [result, totalResult] = await Promise.all([
    query(
    `
      select id, business_name, city, state, locality_name, onboarding_status,
             logo_url, banner_url, phone, email, address_line_1, created_at
      from stores
      where deleted_at is null
        and onboarding_status = 'pending'
        and ($1::text is null or business_name ilike $1 or city ilike $1 or state ilike $1)
      order by created_at asc
      limit $2 offset $3
    `,
      params,
    ),
    query(
      `
        select count(*)::int as total
        from stores
        where deleted_at is null
          and onboarding_status = 'pending'
          and ($1::text is null or business_name ilike $1 or city ilike $1 or state ilike $1)
      `,
      [params[0]],
    ),
  ]);

  res.json({ success: true, data: paginationEnvelope({ data: result.rows, page, limit, total: Number(totalResult.rows[0]?.total || 0) }) });
}

export async function listUsers(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 50 });
  const search = sanitizeSearchTerm(req.query.search);
  const params = [search ? `%${search}%` : null, limit, offset];
  const [result, totalResult] = await Promise.all([
    query(
    `
      select id, full_name, email, default_role
      from profiles
      where deleted_at is null
        and ($1::text is null or full_name ilike $1 or email::text ilike $1 or default_role ilike $1)
      order by created_at desc
      limit $2 offset $3
    `,
      params,
    ),
    query(
      `
        select count(*)::int as total
        from profiles
        where deleted_at is null
          and ($1::text is null or full_name ilike $1 or email::text ilike $1 or default_role ilike $1)
      `,
      [params[0]],
    ),
  ]);

  res.json({ success: true, data: paginationEnvelope({ data: result.rows, page, limit, total: Number(totalResult.rows[0]?.total || 0) }) });
}

export async function updateStoreOnboarding(req, res) {
  const status = String(req.body?.onboardingStatus || "").trim();
  if (!["pending", "approved", "rejected", "suspended"].includes(status)) {
    res.status(400).json({ success: false, error: "Invalid onboarding status" });
    return;
  }

  const result = await query(
    `
      update stores
      set onboarding_status = $2,
          is_active = case when $2 = 'approved' then true when $2 = 'suspended' then false else is_active end,
          required_photos_uploaded = case when $2 = 'approved' then true else required_photos_uploaded end,
          photos_approved = case when $2 = 'approved' then true else photos_approved end,
          status = case
            when $2 = 'approved' and visibility_active = true then 'LIVE'
            when $2 = 'approved' then 'APPROVED'
            else status
          end,
          updated_at = now()
      where id = $1
      returning id, business_name, onboarding_status, is_active, photos_approved, visibility_active, status
    `,
    [req.params.storeId, status]
  );

  res.json({ success: true, data: result.rows[0] || null });
}

export async function listAllStores(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 100 });
  const search = sanitizeSearchTerm(req.query.search);
  const status = req.query.status || null;
  const params = [search ? `%${search}%` : null, status, limit, offset];

  const [result, totalResult] = await Promise.all([
    query(
      `select id, business_name, city, locality_name, onboarding_status, is_active, visibility_active,
              vendor_type, created_at, logo_url, banner_url, phone, email, address_line_1
       from stores
       where deleted_at is null
         and ($1::text is null or business_name ilike $1 or city ilike $1)
         and ($2::text is null or onboarding_status = $2)
       order by created_at desc
       limit $3 offset $4`,
      params
    ),
    query(
      `select count(*)::int as total from stores
       where deleted_at is null
         and ($1::text is null or business_name ilike $1 or city ilike $1)
         and ($2::text is null or onboarding_status = $2)`,
      [params[0], params[1]]
    ),
  ]);

  res.json({ success: true, data: paginationEnvelope({ data: result.rows, page, limit, total: Number(totalResult.rows[0]?.total || 0) }) });
}

export async function getStoreProducts(req, res) {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 100 });
  const result = await query(
    `select id, name, description, price, category, unit, stock_quantity, is_available
     from product_sessions
     where store_id = $1 and deleted_at is null
     order by created_at desc
     limit $2 offset $3`,
    [req.params.storeId, limit, offset]
  );
  res.json({ success: true, data: result.rows });
}
