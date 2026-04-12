export async function writeAuditLog(
  client,
  { actorUserId = null, entityType, entityId = null, action, before = null, after = null }
) {
  await client.query(
    `
      insert into audit_logs (
        actor_user_id,
        entity_type,
        entity_id,
        action,
        before_json,
        after_json
      )
      values ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
    `,
    [
      actorUserId,
      entityType,
      entityId,
      action,
      JSON.stringify(before ?? {}),
      JSON.stringify(after ?? {}),
    ]
  );
}
