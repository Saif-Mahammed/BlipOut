import fs from "node:fs/promises";
import path from "node:path";
import { query } from "../db/pool.js";
import { FEATURE_FLAGS } from "../config/constants.js";
import { sendNotification } from "./notification-service.js";
import { sendSupportReply } from "./whatsapp-service.js";
import { runOperationsWatchdogOnce } from "./operations-watchdog-service.js";
import { withTransaction } from "../db/transaction.js";
import { refundCustomerAndReversePayout } from "./order-service.js";
import { getConfigBoolean, getConfigNumber } from "./platform-config-service.js";
import { ORDER_STATUS, PAYMENT_STATUS } from "../config/constants.js";
import { notifyOrderStatus } from "./notification-service.js";
import { recordOperationsIncident } from "./operations-incident-service.js";

const JOB_INTERVAL_MS = 30 * 60 * 1000;
const WATCHDOG_INTERVAL_MS = 2 * 60 * 1000;
const AUTO_CANCEL_INTERVAL_MS = 2 * 60 * 1000;
let jobTimer = null;
let watchdogTimer = null;
let autoCancelTimer = null;

function runWatchdogSafely() {
  runOperationsWatchdogOnce().catch((error) => {
    console.error("[operations-watchdog:error]", error?.code || "WATCHDOG_FAILED", error?.message || "Watchdog failed.");
  });
}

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

export async function runAutoCancelUnacceptedOrdersOnce() {
  if (!(await getConfigBoolean("auto_cancel_unaccepted_orders_enabled", true))) {
    return { processed: 0, skipped: "disabled" };
  }
  const minutes = Math.max(5, Math.min(360, await getConfigNumber("auto_cancel_unaccepted_order_minutes", 15)));
  const { rows } = await query(
    `select id from orders
     where status = $1
       and created_at <= now() - ($2 * interval '1 minute')
     order by created_at asc
     limit 50`,
    [ORDER_STATUS.PENDING, minutes],
  );

  let processed = 0;
  for (const candidate of rows) {
    const cancelled = await withTransaction(async (client) => {
      const locked = await client.query(
        `select o.*, s.owner_user_id
         from orders o join stores s on s.id=o.store_id
         where o.id=$1 and o.status=$2
           and o.created_at <= now() - ($3 * interval '1 minute')
         for update of o skip locked`,
        [candidate.id, ORDER_STATUS.PENDING, minutes],
      );
      if (!locked.rowCount) return null;
      const order = locked.rows[0];

      if (order.payment_status === PAYMENT_STATUS.PAID) {
        await refundCustomerAndReversePayout(
          client,
          order,
          "Automatic refund because the store did not accept the order in time",
          `auto_cancel_${order.id}`,
        );
      }

      const result = await client.query(
        `update orders
         set status=$2,
             payment_status=case when payment_status=$3 then $4 else payment_status end,
             cancellation_source='system',
             cancellation_reason='store_acceptance_timeout',
             auto_cancelled_at=now(),
             updated_at=now()
         where id=$1 and status=$5
         returning *`,
        [order.id, ORDER_STATUS.CANCELLED, PAYMENT_STATUS.PAID, PAYMENT_STATUS.REFUNDED, ORDER_STATUS.PENDING],
      );
      await client.query(
        `insert into order_status_history (order_id, status, note, changed_by)
         values ($1, $2, $3, null)`,
        [order.id, ORDER_STATUS.CANCELLED, `Automatically cancelled after ${minutes} minutes without store acceptance.`],
      );
      return { ...result.rows[0], owner_user_id: order.owner_user_id };
    });

    if (!cancelled) continue;
    processed += 1;
    const notifications = [
      notifyOrderStatus({ order: cancelled, customerId: cancelled.user_id, status: ORDER_STATUS.CANCELLED }),
      cancelled.owner_user_id ? sendNotification("VENDOR", cancelled.owner_user_id, {
        title: "Order automatically cancelled",
        body: `Order #${cancelled.order_number} was cancelled because it was not accepted within ${minutes} minutes.`,
        type: "order_auto_cancelled",
        data: { event: "order_auto_cancelled", orderId: cancelled.id },
      }) : Promise.resolve(),
    ];
    const results = await Promise.allSettled(notifications);
    for (const result of results) {
      if (result.status === "rejected") console.error("[auto-cancel:notification-error]", result.reason?.message || result.reason);
    }
  }

  return { processed, timeoutMinutes: minutes };
}

export async function runBackgroundJobsOnce() {
  const jobs = [
    ["expired_account_deletions", processExpiredAccountDeletionRequests],
    ["abandoned_cart_reminders", processAbandonedCartReminders],
    ["thela_expiry_reminders", processThelaExpiryReminders],
    ["notify_me_fulfillment", processNotifyMeFulfillment],
    ["orphaned_upload_cleanup", cleanupOrphanedUploads],
  ];
  const results = await Promise.allSettled(jobs.map(([, run]) => run()));

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const [name] = jobs[index];
      console.error("[background-job:error]", name, result.reason?.message || result.reason);
      recordOperationsIncident({
        source: "background_job",
        severity: "critical",
        code: result.reason?.code || "BACKGROUND_JOB_FAILED",
        title: `Background job failed: ${name}`,
        summary: result.reason?.message || "The background job failed.",
        details: { job: name },
      }).catch(() => {});
    }
  });
}

export function getWatchdogStatus() {
  return {
    running: Boolean(watchdogTimer),
    intervalMs: WATCHDOG_INTERVAL_MS,
  };
}

export function startBackgroundJobRunner() {
  if (!jobTimer) {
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

  if (!autoCancelTimer) {
    autoCancelTimer = setInterval(() => {
      runAutoCancelUnacceptedOrdersOnce().catch((error) => {
        console.error("[auto-cancel:error]", error?.code || "AUTO_CANCEL_FAILED", error?.message || error);
        recordOperationsIncident({ source: "auto_cancel", severity: "critical", code: error?.code || "AUTO_CANCEL_FAILED", title: "Automatic cancellation failed", summary: error?.message, details: {} }).catch(() => {});
      });
    }, AUTO_CANCEL_INTERVAL_MS);
    autoCancelTimer.unref?.();
    runAutoCancelUnacceptedOrdersOnce().catch((error) => {
      console.error("[auto-cancel:error]", error?.code || "AUTO_CANCEL_FAILED", error?.message || error);
      recordOperationsIncident({ source: "auto_cancel", severity: "critical", code: error?.code || "AUTO_CANCEL_FAILED", title: "Automatic cancellation failed", summary: error?.message, details: {} }).catch(() => {});
    });
  }

  if (!watchdogTimer) {
    watchdogTimer = setInterval(runWatchdogSafely, WATCHDOG_INTERVAL_MS);
    watchdogTimer.unref?.();
    runWatchdogSafely();
  }
}

export function stopBackgroundJobRunner() {
  if (jobTimer) {
    clearInterval(jobTimer);
    jobTimer = null;
  }
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
  if (autoCancelTimer) {
    clearInterval(autoCancelTimer);
    autoCancelTimer = null;
  }
}
