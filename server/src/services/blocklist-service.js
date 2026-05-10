import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

const BLOCK_MESSAGES = {
  USER: "Your account has been blocklisted. Please contact BlipOut support.",
  VENDOR: "Your vendor account has been blocklisted. Please contact BlipOut support.",
  DELIVERY_PARTNER: "Your delivery account has been blocklisted. Please contact BlipOut support.",
};

export async function isBlocklisted(entityType, entityId) {
  const { rows } = await query(
    `
      select id
      from blocklist_entries
      where entity_type = $1
        and entity_id = $2
        and is_active = true
      limit 1
    `,
    [entityType, entityId],
  );
  return Boolean(rows.length);
}

export async function assertNotBlocklisted(entityType, entityId) {
  if (await isBlocklisted(entityType, entityId)) {
    throw new AppError(
      BLOCK_MESSAGES[entityType] || "This account has been blocklisted.",
      403,
      "BLOCKLISTED",
    );
  }
}

export async function blocklistEntity({ entityType, entityId, reason, internalNotes }) {
  const { rows } = await query(
    `
      insert into blocklist_entries (entity_type, entity_id, reason, internal_notes)
      values ($1,$2,$3,$4)
      returning *
    `,
    [entityType, entityId, reason, internalNotes || null],
  );
  return rows[0];
}

export async function unblocklistEntity(id) {
  const { rows } = await query(
    `
      update blocklist_entries
      set is_active = false,
          unblocked_by = 'super_admin',
          unblocked_at = now()
      where id = $1
      returning *
    `,
    [id],
  );
  return rows[0] || null;
}
