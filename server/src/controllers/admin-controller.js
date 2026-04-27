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
  const result = await query(
    "select * from localities where deleted_at is null order by name asc"
  );
  res.json({ success: true, data: result.rows });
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
  const result = await query(
    `
      select id, business_name, city, state, locality, onboarding_status
      from stores
      where deleted_at is null
        and onboarding_status = 'pending'
      order by created_at asc
    `
  );

  res.json({ success: true, data: result.rows });
}

export async function listUsers(req, res) {
  const result = await query(
    `
      select id, full_name, email, default_role
      from profiles
      where deleted_at is null
      order by created_at desc
    `
  );

  res.json({ success: true, data: result.rows });
}

export async function updateStoreOnboarding(req, res) {
  const status = String(req.body?.onboardingStatus || "").trim();
  if (!["pending", "approved", "rejected"].includes(status)) {
    res.status(400).json({ success: false, error: "Invalid onboarding status" });
    return;
  }

  const result = await query(
    `
      update stores
      set onboarding_status = $2,
          updated_at = now()
      where id = $1
      returning id, business_name, onboarding_status
    `,
    [req.params.storeId, status]
  );

  res.json({ success: true, data: result.rows[0] || null });
}
