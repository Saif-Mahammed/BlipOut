import { FEATURE_FLAGS } from "../config/constants.js";
import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

async function assertSessionsEnabled() {
  const { rows } = await query("select is_enabled from feature_flags where key=$1", [
    FEATURE_FLAGS.ACTIVE_DEVICES_ENABLED,
  ]);
  if (!rows[0]?.is_enabled) {
    throw new AppError("Session management is not enabled yet.", 404, "SESSION_MANAGEMENT_DISABLED");
  }
}

export async function listUserSessions(userId) {
  await assertSessionsEnabled();
  const { rows } = await query(
    `
      select id, device_hint, ip_address::text as ip_address, last_used_at, created_at
      from user_sessions
      where user_id=$1
      order by last_used_at desc
      limit 20
    `,
    [userId],
  );
  return rows;
}

export async function revokeUserSession(userId, sessionId) {
  await assertSessionsEnabled();
  await query("delete from user_sessions where id=$1 and user_id=$2", [sessionId, userId]);
  return { id: sessionId };
}
