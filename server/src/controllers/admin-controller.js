import { query } from "../db/pool.js";
import { createRouteAccountForSeller, getAdminKycDetails } from "../services/seller-kyc-service.js";
import { fetchRazorpayRouteAccount } from "../services/razorpay-service.js";
import { sendNotification } from "../services/notification-service.js";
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

export async function listAdminOrderTickets(_req, res) {
  const { rows } = await query(
    `select st.id,st.ticket_number,st.order_id,st.buyer_id,st.store_id,st.category,st.priority,st.status,
       st.description,st.ai_triage_summary,st.ai_recommended_action,st.sla_deadline,st.created_at,
       o.order_number,o.grand_total,o.protection_state,s.business_name as store_name
     from support_tickets st join orders o on o.id=st.order_id join stores s on s.id=st.store_id
     where st.order_id is not null and st.resolved_at is null
     order by case st.priority when 'urgent' then 0 when 'high' then 1 else 2 end,st.created_at asc limit 100`,
  );
  res.json({ success: true, data: rows });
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

export async function updateStoreKycVerification(req, res) {
  const requested = String(req.body?.status || "").trim().toUpperCase();
  if (!["VERIFIED", "REJECTED", "SUSPENDED"].includes(requested)) {
    res.status(400).json({ success: false, error: "Status must be VERIFIED, REJECTED, or SUSPENDED." });
    return;
  }
  const rejectionReason = String(req.body?.reason || "").trim().slice(0, 500);
  if (requested === "REJECTED" && !rejectionReason) {
    res.status(400).json({ success: false, error: "A rejection reason is required." });
    return;
  }
  const routeAccountId = String(req.body?.razorpayRouteAccountId || "").trim();
  let linkedAccountId = routeAccountId;
  let linkedAccountStatus = "active";
  if (requested === "VERIFIED" && routeAccountId && !/^acc_[A-Za-z0-9]{8,}$/.test(routeAccountId)) {
    res.status(400).json({
      success: false,
      error: "Link an approved Razorpay Route account before verifying this seller.",
      code: "RAZORPAY_ROUTE_ACCOUNT_REQUIRED",
    });
    return;
  }
  if (requested === "VERIFIED") {
    if (process.env.RAZORPAY_ROUTE_TRANSFERS_ENABLED !== "true") {
      return res.status(503).json({ success: false, error: "Razorpay Route transfers are not enabled for this environment." });
    }
    const applicant = await query(
      `select id, email, legal_name, business_name, business_type, phone,
              address_line_1, address_line_2, city, state, pincode,
              gst_registered, gstin, pan_number_encrypted, bank_account_number_encrypted,
              bank_account_name, bank_ifsc
       from stores where id=$1 and deleted_at is null`,
      [req.params.storeId],
    );
    if (!applicant.rowCount) return res.status(404).json({ success: false, error: "Seller application not found." });
    if (linkedAccountId) {
      const account = await fetchRazorpayRouteAccount(linkedAccountId, {
        expectedEmail: applicant.rows[0].email,
        expectedLegalBusinessName: applicant.rows[0].legal_name,
      });
      linkedAccountStatus = String(account.status || "created").toLowerCase();
    } else if (process.env.RAZORPAY_ROUTE_AUTO_ONBOARD === "true") {
      const account = await createRouteAccountForSeller(applicant.rows[0]);
      linkedAccountId = account.accountId;
      linkedAccountStatus = account.status;
    } else {
      return res.status(400).json({ success: false, error: "Provide a verified Razorpay Route account ID or enable automatic onboarding." });
    }
  }
  const result = await query(
    `update stores
     set kyc_status=$2,
         kyc_reviewed_by=$3,
         kyc_reviewed_at=now(),
         kyc_rejection_reason=case when $2='REJECTED' then $4 else null end,
         onboarding_status=case when $2='VERIFIED' then 'approved' when $2='REJECTED' then 'rejected' else 'suspended' end,
         razorpay_route_account_id=case when $2='VERIFIED' then $5 else razorpay_route_account_id end,
         payout_setup_status=case when $2='VERIFIED' and $6 in ('active','activated') then 'active' when $2='VERIFIED' then 'pending' when $2='SUSPENDED' then 'suspended' else payout_setup_status end,
         razorpay_onboarding_status=case when $2='VERIFIED' then $6 when $2='REJECTED' then 'rejected' when $2='SUSPENDED' then 'suspended' else razorpay_onboarding_status end,
         is_active=case when $2='VERIFIED' then true else false end,
         visibility_active=case when $2='VERIFIED' then visibility_active else false end,
         status=case when $2='VERIFIED' then 'APPROVED' when $2='REJECTED' then 'REJECTED' else 'SUSPENDED' end,
         updated_at=now()
     where id=$1 and ($2 in ('REJECTED','SUSPENDED') or (
       pan_number_encrypted is not null
       and bank_account_number_encrypted is not null
       and bank_ifsc is not null and latitude is not null and longitude is not null
       and razorpay_terms_accepted = true
     ))
     returning id, business_name, kyc_status, onboarding_status, payout_setup_status,
               razorpay_route_account_id, razorpay_onboarding_status, is_active, visibility_active, kyc_reviewed_at, owner_user_id`,
    [req.params.storeId, requested, req.auth.profile.id, rejectionReason || null, linkedAccountId || null, linkedAccountStatus],
  );
  if (!result.rowCount) {
    res.status(404).json({ success: false, error: "Seller application not found or required KYC fields are incomplete." });
    return;
  }
  const event = requested === "VERIFIED" ? "STORE_APPROVED" : requested === "REJECTED" ? "STORE_REJECTED" : "STORE_SUSPENDED";
  await sendNotification("VENDOR", result.rows[0].owner_user_id || req.auth.profile.id, {
    title: event.replaceAll("_", " "),
    body: requested === "VERIFIED" ? "Your seller verification is approved." : rejectionReason || `Your store was ${requested.toLowerCase()}.`,
    type: event,
    data: { event, storeId: result.rows[0].id },
  }).catch(() => null);
  res.json({ success: true, data: result.rows[0] });
}

export async function getStoreKycDetails(req, res) {
  const result = await query(
    `select id, business_name, legal_name, email, phone, gst_registered, gstin,
            pan_number_encrypted, bank_account_number_encrypted, bank_account_name,
            bank_ifsc, address_line_1, address_line_2, locality_name, city, state,
            pincode, latitude, longitude, kyc_status, razorpay_route_account_id,
            payout_setup_status, razorpay_terms_accepted, razorpay_terms_accepted_at,
            business_type, ai_risk_level, ai_risk_flags, ai_review_summary,
            pan_lookup_hash, bank_account_lookup_hash, razorpay_onboarding_status,
            owner_user_id
     from stores where id=$1 and deleted_at is null limit 1`,
    [req.params.storeId],
  );
  if (!result.rowCount) return res.status(404).json({ success: false, error: "Store not found." });
  return res.json({ success: true, data: getAdminKycDetails(result.rows[0]) });
}

export async function listAllStores(req, res) {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 100 });
  const search = sanitizeSearchTerm(req.query.search);
  const status = req.query.status || null;
  const params = [search ? `%${search}%` : null, status, limit, offset];

  const [result, totalResult] = await Promise.all([
    query(
    `select id, business_name, city, locality_name, onboarding_status, kyc_status, is_active, visibility_active,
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
