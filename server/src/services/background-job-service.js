import fs from "node:fs/promises";
import path from "node:path";
import { query } from "../db/pool.js";
import { FEATURE_FLAGS } from "../config/constants.js";
import { sendNotification } from "./notification-service.js";
import { sendSupportReply } from "./whatsapp-service.js";
import { recordCriticalError, runAlertWatchdog } from "./alert-service.js";

const JOB_INTERVAL_MS = 30 * 60 * 1000;
const WATCHDOG_INTERVAL_MS = 2 * 60 * 1000;
let jobTimer = null;
let watchdogTimer = null;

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

async function processAbandonedCartReminders() {
  if (!(await isFeatureEnabled("abandoned_cart_recovery_enabled"))) {
    return { processed: 0, skipped: "disabled" };
  }

  const { rows } = await query(
    `
      select uc.id, uc.user_id, p.phone, p.full_name
      from user_carts uc
      join profiles p on p.id = uc.user_id
      where uc.status = 'active'
        and uc.last_activity_at <= now() - interval '90 minutes'
        and uc.cart_reminder_sent_at is null
        and uc.abandoned_reminder_sent_at is null
        and exists (select 1 from user_cart_items uci where uci.cart_id = uc.id)
      limit 25
    `,
  );

  for (const row of rows) {
    await sendNotification("USER", row.user_id, {
      title: "Your BlipOut cart is waiting",
      body: "You still have local items saved in your cart.",
      type: "cart_recovery",
      data: { event: "cart_recovery", cartId: row.id },
    });
    if (row.phone) {
      await sendSupportReply({
        phone: row.phone,
        ticketId: row.id,
        message: `Hi ${row.full_name || "there"}, your BlipOut cart is still saved. Open the app to finish your local order.`,
      }).catch(() => null);
    }
    await query(
      "update user_carts set cart_reminder_sent_at=now(), abandoned_reminder_sent_at=now(), updated_at=now() where id=$1",
      [row.id],
    );
  }

  return { processed: rows.length };
}

async function processThelaExpiryReminders() {
  if (!(await isFeatureEnabled("thela_expiry_reminders_enabled"))) {
    return { processed: 0, skipped: "disabled" };
  }

  const { rows } = await query(
    `
      select ts.id, ts.user_id, ts.period_end, p.phone, p.full_name
      from thela_subscriptions ts
      join profiles p on p.id = ts.user_id
      where ts.status = 'active'
        and ts.period_end between now() and now() + interval '7 days'
        and ts.expiry_reminder_sent_at is null
      limit 25
    `,
  );

  for (const row of rows) {
    await sendNotification("USER", row.user_id, {
      title: "Thela subscription ending soon",
      body: "Renew to keep broadcasting live on BlipOut.",
      type: "thela_expiry",
      data: { event: "thela_expiry", subscriptionId: row.id, periodEnd: row.period_end },
    });
    if (row.phone) {
      await sendSupportReply({
        phone: row.phone,
        ticketId: row.id,
        message: `Hi ${row.full_name || "there"}, your BlipOut thela subscription expires soon. Renew in the app to keep broadcasting live.`,
      }).catch(() => null);
    }
    await query("update thela_subscriptions set expiry_reminder_sent_at=now() where id=$1", [row.id]);
  }

  return { processed: rows.length };
}

async function processNotifyMeFulfillment() {
  if (!(await isFeatureEnabled(FEATURE_FLAGS.NOTIFY_ME_ENABLED))) {
    return { processed: 0, skipped: "disabled" };
  }

  const { rows } = await query(
    `
      select bis.id, bis.user_id, bis.product_id, bis.store_id, p.name as product_name
      from back_in_stock_alerts bis
      left join products p on p.id = bis.product_id
      left join stores s on s.id = bis.store_id
      where bis.notified_at is null
        and (
          (bis.product_id is not null and p.stock_qty > 0 and p.is_active = true and p.deleted_at is null)
          or (bis.store_id is not null and s.is_active = true and s.deleted_at is null)
        )
      limit 50
    `,
  );

  for (const row of rows) {
    await sendNotification("USER", row.user_id, {
      title: row.product_id ? "Back in stock" : "Store is open",
      body: row.product_id ? `${row.product_name || "Your item"} is available now.` : "A store you follow is accepting orders now.",
      type: "notify_me",
      data: { event: "notify_me", alertId: row.id, productId: row.product_id, storeId: row.store_id },
    });
    await query("update back_in_stock_alerts set notified_at=now() where id=$1", [row.id]);
  }

  return { processed: rows.length };
}

async function cleanupOrphanedUploads() {
  const uploadRoot = path.resolve(process.cwd(), "server/uploads/tmp");
  let entries = [];
  try {
    entries = await fs.readdir(uploadRoot, { withFileTypes: true });
  } catch {
    return { processed: 0, skipped: "no_tmp_upload_dir" };
  }

  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  let processed = 0;
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const filePath = path.join(uploadRoot, entry.name);
    const stat = await fs.stat(filePath).catch(() => null);
    if (stat && stat.mtimeMs < cutoff) {
      await fs.unlink(filePath).catch(() => null);
      processed += 1;
    }
  }
  return { processed };
}

export async function runBackgroundJobsOnce() {
  const results = await Promise.allSettled([
    processExpiredAccountDeletionRequests(),
    processAbandonedCartReminders(),
    processThelaExpiryReminders(),
    processNotifyMeFulfillment(),
    cleanupOrphanedUploads(),
  ]);

  await Promise.all(results.map(async (result) => {
    if (result.status !== "rejected") return;
    const error = result.reason;
    console.error("[background-job:error]", error?.message || error);
    await recordCriticalError({
      source: "background-job-runner",
      code: "BACKGROUND_JOB_FAILED",
      message: error?.message || error,
      stack: error?.stack,
    }).catch(() => {});
  }));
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
  watchdogTimer = setInterval(() => {
    runAlertWatchdog().catch((error) => {
      console.error("[watchdog:error]", error?.message || error);
    });
  }, WATCHDOG_INTERVAL_MS);
  watchdogTimer.unref?.();
  runAlertWatchdog().catch((error) => {
    console.error("[watchdog:error]", error?.message || error);
  });
}

export function stopBackgroundJobRunner() {
  if (jobTimer) clearInterval(jobTimer);
  if (watchdogTimer) clearInterval(watchdogTimer);
  jobTimer = null;
  watchdogTimer = null;
}

export function getWatchdogStatus() {
  return watchdogTimer ? "running" : "stopped";
}
