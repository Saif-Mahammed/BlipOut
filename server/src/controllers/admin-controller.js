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
