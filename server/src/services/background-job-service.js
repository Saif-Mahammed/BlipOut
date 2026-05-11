import { query } from "../db/pool.js";
import { FEATURE_FLAGS } from "../config/constants.js";

const JOB_INTERVAL_MS = 60 * 60 * 1000;
let jobTimer = null;

async function isFeatureEnabled(key) {
  const { rows } = await query("select is_enabled from feature_flags where key = $1", [key]);
  return rows[0]?.is_enabled === true;
}

async function processExpiredAccountDeletionRequests() {
  if (!(await isFeatureEnabled(FEATURE_FLAGS.ACCOUNT_DELETION_JOB_ENABLED))) {
    return { processed: 0, skipped: "disabled" };
  }

  const { rows } = await query(
    `
      select st.id, st.requester_user_id
      from support_tickets st
      left join wallets w on w.user_id = st.requester_user_id
      where st.category = 'account_deletion'
        and st.status = 'open'
        and st.deletion_cancelled_at is null
        and st.scheduled_deletion_at <= now()
        and coalesce(w.current_balance, 0) <= 0
      limit 20
    `,
  );

  for (const row of rows) {
    await query("delete from profiles where id = $1", [row.requester_user_id]);
    await query(
      `
        update support_tickets
        set status = 'resolved',
            resolution_note = 'Account deleted after the 48-hour cooling-off period.',
            resolved_at = now(),
            updated_at = now(),
            last_activity_at = now()
        where id = $1
      `,
      [row.id],
    );
  }

  return { processed: rows.length };
}

export async function runBackgroundJobsOnce() {
  const results = await Promise.allSettled([
    processExpiredAccountDeletionRequests(),
  ]);

  results.forEach((result) => {
    if (result.status === "rejected") {
      console.error("[background-job:error]", result.reason?.message || result.reason);
    }
  });
}

export function startBackgroundJobRunner() {
  if (jobTimer) return;
  jobTimer = setInterval(() => {
    runBackgroundJobsOnce().catch((error) => {
      console.error("[background-job:error]", error?.message || error);
    });
  }, JOB_INTERVAL_MS);
  jobTimer.unref?.();
  runBackgroundJobsOnce().catch((error) => {
    console.error("[background-job:error]", error?.message || error);
  });
}

export function stopBackgroundJobRunner() {
  if (!jobTimer) return;
  clearInterval(jobTimer);
  jobTimer = null;
}
