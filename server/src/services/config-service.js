import { AppError } from "../utils/app-error.js";
import { writeAuditLog } from "../utils/audit-log.js";

function mapRows(rows) {
  return rows.reduce((accumulator, row) => {
    accumulator[row.key || row.code] = row;
    return accumulator;
  }, {});
}

function parseSettingValue(row) {
  if (!row) {
    return null;
  }

  if (row.value_type === "boolean") {
    return row.value === "true";
  }

  if (row.value_type === "number") {
    return Number(row.value);
  }

  if (row.value_type === "json") {
    return row.value_json ?? {};
  }

  return row.value;
}

export async function loadBusinessConfig(client) {
  const featureResult = await client.query("select * from feature_flags order by key asc");
  const settingResult = await client.query("select * from app_settings order by key asc");
  const feeResult = await client.query("select * from fee_configurations order by code asc");
  const taxResult = await client.query("select * from tax_configurations order by code asc");

  const featureFlags = featureResult.rows.reduce((accumulator, row) => {
    accumulator[row.key] = row.is_enabled;
    return accumulator;
  }, {});

  const appSettings = settingResult.rows.reduce((accumulator, row) => {
    accumulator[row.key] = parseSettingValue(row);
    return accumulator;
  }, {});

  return {
    featureFlags,
    appSettings,
    feeConfigurations: mapRows(feeResult.rows),
    taxConfigurations: mapRows(taxResult.rows),
  };
}

export async function updateFeatureFlags(client, { changes, actorUserId }) {
  const updated = [];

  for (const change of changes) {
    const existing = await client.query(
      "select * from feature_flags where key = $1",
      [change.key]
    );

    const result = await client.query(
      `
        update feature_flags
        set
          is_enabled = $2,
          description = coalesce($3, description),
          updated_by = $4,
          updated_at = now()
        where key = $1
        returning *
      `,
      [change.key, change.isEnabled, change.description ?? null, actorUserId]
    );

    if (!result.rowCount) {
      throw new AppError(`Feature flag ${change.key} does not exist.`, 404, "FLAG_NOT_FOUND");
    }

    await writeAuditLog(client, {
      actorUserId,
      entityType: "feature_flag",
      entityId: result.rows[0].id,
      action: "feature_flag.updated",
      before: existing.rows[0],
      after: result.rows[0],
    });

    updated.push(result.rows[0]);
  }

  return updated;
}

export async function updateAppSettings(client, { changes, actorUserId }) {
  const updated = [];

  for (const change of changes) {
    const existing = await client.query(
      "select * from app_settings where key = $1",
      [change.key]
    );

    const result = await client.query(
      `
        update app_settings
        set
          value = $2,
          value_json = $3::jsonb,
          description = coalesce($4, description),
          updated_by = $5,
          updated_at = now()
        where key = $1
        returning *
      `,
      [
        change.key,
        change.value ?? null,
        JSON.stringify(change.valueJson ?? null),
        change.description ?? null,
        actorUserId,
      ]
    );

    if (!result.rowCount) {
      throw new AppError(`App setting ${change.key} does not exist.`, 404, "SETTING_NOT_FOUND");
    }

    await writeAuditLog(client, {
      actorUserId,
      entityType: "app_setting",
      entityId: result.rows[0].id,
      action: "app_setting.updated",
      before: existing.rows[0],
      after: result.rows[0],
    });

    updated.push(result.rows[0]);
  }

  return updated;
}

export async function updateFeeConfigurations(client, { changes, actorUserId }) {
  const updated = [];

  for (const change of changes) {
    const existing = await client.query(
      "select * from fee_configurations where code = $1",
      [change.code]
    );

    const result = await client.query(
      `
        update fee_configurations
        set
          fee_type = $2,
          amount = $3,
          percentage = $4,
          tax_applicable = $5,
          tax_rate = $6,
          is_active = $7,
          metadata_json = $8::jsonb,
          updated_by = $9,
          updated_at = now()
        where code = $1
        returning *
      `,
      [
        change.code,
        change.feeType,
        change.amount ?? null,
        change.percentage ?? null,
        change.taxApplicable,
        change.taxRate ?? null,
        change.isActive,
        JSON.stringify(change.metadataJson ?? {}),
        actorUserId,
      ]
    );

    if (!result.rowCount) {
      throw new AppError(`Fee configuration ${change.code} does not exist.`, 404, "FEE_CONFIG_NOT_FOUND");
    }

    await writeAuditLog(client, {
      actorUserId,
      entityType: "fee_configuration",
      entityId: result.rows[0].id,
      action: "fee_configuration.updated",
      before: existing.rows[0],
      after: result.rows[0],
    });

    updated.push(result.rows[0]);
  }

  return updated;
}

export async function updateTaxConfigurations(client, { changes, actorUserId }) {
  const updated = [];

  for (const change of changes) {
    const existing = await client.query(
      "select * from tax_configurations where code = $1",
      [change.code]
    );

    const result = await client.query(
      `
        update tax_configurations
        set
          is_enabled = $2,
          rate = $3,
          metadata_json = $4::jsonb,
          updated_by = $5,
          updated_at = now()
        where code = $1
        returning *
      `,
      [
        change.code,
        change.isEnabled,
        change.rate ?? 0,
        JSON.stringify(change.metadataJson ?? {}),
        actorUserId,
      ]
    );

    if (!result.rowCount) {
      throw new AppError(`Tax configuration ${change.code} does not exist.`, 404, "TAX_CONFIG_NOT_FOUND");
    }

    await writeAuditLog(client, {
      actorUserId,
      entityType: "tax_configuration",
      entityId: result.rows[0].id,
      action: "tax_configuration.updated",
      before: existing.rows[0],
      after: result.rows[0],
    });

    updated.push(result.rows[0]);
  }

  return updated;
}
