import fs from "node:fs/promises";
import path from "node:path";
import { query } from "../db/pool.js";
import { FEATURE_FLAGS, WALLET_TRANSACTION_TYPE } from "../config/constants.js";
import { sendNotification } from "./notification-service.js";
import { sendSupportReply } from "./whatsapp-service.js";
import { runOperationsWatchdogOnce } from "./operations-watchdog-service.js";
import { withTransaction } from "../db/transaction.js";
import { refundCustomerAndReversePayout, restoreOrderStock } from "./order-service.js";
import { getConfigBoolean, getConfigNumber } from "./platform-config-service.js";
import { ORDER_STATUS, PAYMENT_STATUS } from "../config/constants.js";
import { notifyOrderStatus } from "./notification-service.js";
import { recordOperationsIncident } from "./operations-incident-service.js";
import { creditWallet } from "./wallet-service.js";
import { setRazorpayTransferHold } from "./razorpay-service.js";
import { processAiTicketResolutions } from "./ai-ticket-resolution-service.js";
import { anonymizeUserProfile } from "./profile-service.js";
import { sendOperationsAlert } from "./alert-service.js";
import { notifyDisputeCreatedToTelegram } from "./telegram-support-service.js";
import { processExpiredThelaReservations } from "./thela-inventory-service.js";

const JOB_INTERVAL_MS = 30 * 60 * 1000;
const WATCHDOG_INTERVAL_MS = 10 * 60 * 1000;
const AUTO_CANCEL_INTERVAL_MS = 2 * 60 * 1000;
const PROTECTION_INTERVAL_MS = 2 * 60 * 1000;
const THELA_RESERVATION_EXPIRY_INTERVAL_MS = 60 * 1000;
let jobTimer = null;
let watchdogTimer = null;
let autoCancelTimer = null;
let protectionTimer = null;
let thelaReservationTimer = null;

function envMinutes(name, fallback, { min = 1, max = 1440 } = {}) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

const ACCEPTANCE_SLA_MINUTES = envMinutes("ORDER_ACCEPTANCE_SLA_MINUTES", 30);
const HANDOVER_SLA_MINUTES = envMinutes("ORDER_HANDOVER_SLA_MINUTES", 30);
const DELIVERY_SLA_MINUTES = envMinutes("ORDER_DELIVERY_SLA_MINUTES", 120);

export const UNRESOLVED_ORDER_TICKET_GUARD_SQL = `not exists (
  select 1 from support_tickets st where st.order_id=o.id
    and st.resolved_at is null and st.status not in ('resolved','closed','resolved_refunded','resolved_released')
)`;

function runWatchdogSafely() {
  runOperationsWatchdogOnce().catch((error) => {
    console.error("[operations-watchdog:error]", error?.code || "WATCHDOG_FAILED", error?.message || "Watchdog failed.");
  });
}

function runThelaReservationExpirySafely() {
  processExpiredThelaReservations().then((result) => {
    if (result.reservations) console.info("[thela-inventory] expired reservations released", result);
  }).catch((error) => {
    console.error("[thela-inventory:error]", error?.code || "THELA_EXPIRY_FAILED", error?.message || error);
    recordOperationsIncident({
      source: "thela_inventory",
      severity: "high",
      code: error?.code || "THELA_EXPIRY_FAILED",
      title: "Expired street cart reservations could not release stock",
      summary: error?.message || "The street cart reservation expiry job failed.",
      details: {},
    }).catch(() => {});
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
    await withTransaction(async (client) => {
      await anonymizeUserProfile(client, row.requester_user_id);
      await client.query(
        `update support_tickets
         set status='resolved',
             resolution_note='Account access disabled and profile anonymized after the requested cooling-off period.',
             resolved_at=now(), updated_at=now(), last_activity_at=now()
         where id=$1`,
        [row.id],
      );
    });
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
  const minutes = Math.max(5, Math.min(360, await getConfigNumber("auto_cancel_unaccepted_order_minutes", 30)));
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

      await restoreOrderStock(client, order.id);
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
      sendOperationsAlert(
        `⏱ Order #${cancelled.order_number} auto-cancelled (store acceptance timeout ${minutes}m).`,
        { eventKey: `auto-cancel:${cancelled.id}`, severity: "warning" },
      ),
    ];
    const results = await Promise.allSettled(notifications);
    for (const result of results) {
      if (result.status === "rejected") console.error("[auto-cancel:notification-error]", result.reason?.message || result.reason);
    }
  }

  return { processed, timeoutMinutes: minutes };
}

async function defaultOrderOnce(candidateId, { reason, source, timeoutMinutes, expectedState }) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `select o.*, s.owner_user_id
       from orders o join stores s on s.id = o.store_id
       where o.id = $1 and o.protection_state = $2
       for update of o skip locked`,
      [candidateId, expectedState],
    );
    if (!result.rowCount) return null;
    const order = result.rows[0];
    await refundCustomerAndReversePayout(client, order, reason, `${source}_${order.id}`, {
      reverseAllTransfers: true,
      fullRefund: true,
    });
    const storeUpdate = await client.query(
      `update stores
       set seller_default_strikes = seller_default_strikes + 1,
           is_blocklisted = (seller_default_strikes + 1) >= 2,
           is_active = case when (seller_default_strikes + 1) >= 2 then false else is_active end,
           visibility_active = case when (seller_default_strikes + 1) >= 2 then false else visibility_active end,
           kyc_status = case when (seller_default_strikes + 1) >= 2 then 'SUSPENDED' else kyc_status end,
           onboarding_status = case when (seller_default_strikes + 1) >= 2 then 'suspended' else onboarding_status end,
           updated_at = now()
       where id = $1
       returning owner_user_id, seller_default_strikes, kyc_status`,
      [order.store_id],
    );
    if (!order.delivered_at) {
      await restoreOrderStock(client, order.id);
    }
    const updated = await client.query(
      `update orders
       set status = $2, payment_status = $3,
           protection_state = case when $4 = 'acceptance_timeout' then 'CANCELLED_TIMEOUT' else 'SELLER_DEFAULT' end,
           seller_defaulted_at = now(), cancellation_source = 'system',
           cancellation_reason = $4, updated_at = now()
       where id = $1
       returning *`,
      [order.id, ORDER_STATUS.CANCELLED, PAYMENT_STATUS.REFUNDED, source],
    );
    await client.query(
      `insert into order_status_history (order_id, status, note, changed_by)
       values ($1, $2, $3, null)`,
      [order.id, ORDER_STATUS.CANCELLED, `${reason}. Seller defaults: ${storeUpdate.rows[0]?.seller_default_strikes || 0}.`],
    );
    return { ...updated.rows[0], owner_user_id: order.owner_user_id, timeoutMinutes };
  });
}

async function processSellerSlaDefaults() {
  const candidates = await query(
    `select id, protection_state, fulfillment_type
     from orders
     where payment_status = $1 and (
       (protection_state = 'PAID_HELD' and status = $2
         and created_at <= now() - ($3 * interval '1 minute'))
       or (protection_state = 'SELLER_ACCEPTED'
         and seller_accepted_at <= now() - ($4 * interval '1 minute'))
       or (protection_state = 'OUT_FOR_DELIVERY'
         and dispatched_at <= now() - ($5 * interval '1 minute'))
     )
     order by created_at asc limit 50`,
    [PAYMENT_STATUS.PAID, ORDER_STATUS.PENDING, ACCEPTANCE_SLA_MINUTES, HANDOVER_SLA_MINUTES, DELIVERY_SLA_MINUTES],
  );
  let processed = 0;
  for (const candidate of candidates.rows) {
    const acceptance = candidate.protection_state === "PAID_HELD";
    const dispatch = candidate.protection_state === "SELLER_ACCEPTED";
    const timeoutMinutes = acceptance ? ACCEPTANCE_SLA_MINUTES : dispatch ? HANDOVER_SLA_MINUTES : DELIVERY_SLA_MINUTES;
    const reason = acceptance
      ? "The store did not accept the paid order within the acceptance window"
      : dispatch
        ? "The store did not hand over the order within the dispatch window"
        : "The store did not complete the order within the delivery window";
    const cancelled = await defaultOrderOnce(candidate.id, {
      reason,
      source: acceptance ? "acceptance_timeout" : dispatch ? "dispatch_timeout" : "delivery_timeout",
      timeoutMinutes,
      expectedState: candidate.protection_state,
    });
    if (!cancelled) continue;
    processed += 1;
    const tasks = [
      notifyOrderStatus({ order: cancelled, customerId: cancelled.user_id, status: ORDER_STATUS.CANCELLED }),
      cancelled.owner_user_id ? sendNotification("VENDOR", cancelled.owner_user_id, {
        title: "Order cancelled and refunded",
        body: `Order #${cancelled.order_number} missed its ${timeoutMinutes}-minute seller service window.`,
        type: "seller_sla_default",
        data: { event: "seller_sla_default", orderId: cancelled.id },
      }) : Promise.resolve(),
    ];
    const results = await Promise.allSettled(tasks);
    for (const result of results) {
      if (result.status === "rejected") console.error("[seller-sla:notification-error]", result.reason?.message || result.reason);
    }
  }
  return { processed };
}

async function releaseDueSellerSettlements() {
  const { rows } = await query(
    `select o.id from orders o
     where o.protection_state = 'DELIVERED'
       and o.settlement_release_at <= now()
       and not exists (
         select 1 from disputes d where d.order_id = o.id
           and d.status in ('opened', 'under_review') and d.deleted_at is null
       )
       and ${UNRESOLVED_ORDER_TICKET_GUARD_SQL}
     order by o.settlement_release_at asc limit 50`,
  );
  let processed = 0;
  for (const { id } of rows) {
    const result = await withTransaction(async (client) => {
      const locked = await client.query(
        `select o.*, s.owner_user_id
         from orders o join stores s on s.id=o.store_id
         where o.id=$1 and o.protection_state='DELIVERED'
           and o.settlement_release_at <= now()
           and not exists (select 1 from disputes d where d.order_id=o.id
             and d.status in ('opened','under_review') and d.deleted_at is null)
           and ${UNRESOLVED_ORDER_TICKET_GUARD_SQL}
         for update of o skip locked`,
        [id],
      );
      if (!locked.rowCount) return false;
      const order = locked.rows[0];
      if (order.gateway_transfer_id) {
        await setRazorpayTransferHold(order.gateway_transfer_id, false);
      } else if (Number(order.store_payout_amount) > 0) {
        await creditWallet(client, {
          userId: order.owner_user_id,
          amount: order.store_payout_amount,
          transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
          referenceType: "order",
          referenceId: order.id,
          note: `Protected seller payout for order ${order.order_number}`,
        });
      }
      await client.query(
        `update orders set protection_state='SETTLED', updated_at=now() where id=$1`,
        [order.id],
      );
      return true;
    });
    if (result) processed += 1;
  }
  return { processed };
}

export async function runAutoRefundUndeliveredOrdersOnce() {
  if (!(await getConfigBoolean("auto_refund_undelivered_orders_enabled", true))) {
    return { processed: 0, skipped: "disabled" };
  }
  const minutes = Math.max(
    15,
    Math.min(1440, await getConfigNumber("auto_refund_undelivered_minutes", 120)),
  );
  const terminalStatuses = [
    ORDER_STATUS.DELIVERED,
    ORDER_STATUS.CANCELLED,
    ORDER_STATUS.RETURNED,
    ORDER_STATUS.DISPUTED,
  ];
  const inMotionStatuses = [
    ORDER_STATUS.CONFIRMED,
    ORDER_STATUS.ACCEPTED,
    ORDER_STATUS.PREPARING,
    ORDER_STATUS.READY_FOR_PICKUP,
    ORDER_STATUS.STORE_HANDOFF,
    ORDER_STATUS.OUT_FOR_DELIVERY,
  ];
  const { rows } = await query(
    `select id from orders
     where status <> all($1::text[])
       and status = any($2::text[])
       and delivered_at is null
       and coalesce(fulfillment_type, 'delivery') = 'delivery'
       and coalesce(seller_accepted_at, dispatched_at, created_at) <= now() - ($3 * interval '1 minute')
     order by created_at asc
     limit 50`,
    [terminalStatuses, inMotionStatuses, minutes],
  );

  let processed = 0;
  for (const candidate of rows) {
    const refundedOrder = await withTransaction(async (client) => {
      const locked = await client.query(
        `select o.*, s.owner_user_id
         from orders o join stores s on s.id = o.store_id
         where o.id = $1
           and o.status <> all($2::text[])
           and o.status = any($3::text[])
           and o.delivered_at is null
           and coalesce(o.fulfillment_type, 'delivery') = 'delivery'
           and coalesce(o.seller_accepted_at, o.dispatched_at, o.created_at) <= now() - ($4 * interval '1 minute')
         for update of o skip locked`,
        [candidate.id, terminalStatuses, inMotionStatuses, minutes],
      );
      if (!locked.rowCount) return null;
      const order = locked.rows[0];
      const isPaid = order.payment_status === PAYMENT_STATUS.PAID;

      if (isPaid) {
        await refundCustomerAndReversePayout(
          client,
          order,
          `Automatic refund because the order was not delivered within ${minutes} minutes`,
          `auto_refund_undelivered_${order.id}`,
          { reverseAllTransfers: true, fullRefund: true },
        );
      }

      await restoreOrderStock(client, order.id);
      const updated = await client.query(
        `update orders
         set status = $2,
             payment_status = $3,
             protection_state = case
               when protection_state in ('CREATED', 'PAID_HELD', 'SELLER_ACCEPTED', 'OUT_FOR_DELIVERY')
                 then 'CANCELLED_TIMEOUT'
               else protection_state
             end,
             cancellation_source = 'system',
             cancellation_reason = 'undelivered_within_2_hours',
             auto_cancelled_at = now(),
             updated_at = now()
         where id = $1
         returning *`,
        [order.id, ORDER_STATUS.CANCELLED, isPaid ? PAYMENT_STATUS.REFUNDED : order.payment_status],
      );
      await client.query(
        `insert into order_status_history (order_id, status, note, changed_by)
         values ($1, $2, $3, null)`,
        [
          order.id,
          ORDER_STATUS.CANCELLED,
          `Automatically cancelled and refunded because the order was not delivered within ${minutes} minutes.`,
        ],
      );
      return { ...updated.rows[0], owner_user_id: order.owner_user_id };
    });

    if (!refundedOrder) continue;
    processed += 1;
    const notifications = [
      notifyOrderStatus({
        order: refundedOrder,
        customerId: refundedOrder.user_id,
        status: ORDER_STATUS.CANCELLED,
      }),
      refundedOrder.owner_user_id
        ? sendNotification("VENDOR", refundedOrder.owner_user_id, {
            title: "Order auto-refunded (2h SLA)",
            body: `Order #${refundedOrder.order_number} was automatically cancelled and refunded because it was not delivered within ${minutes} minutes.`,
            type: "order_auto_refunded_undelivered",
            data: { event: "order_auto_refunded_undelivered", orderId: refundedOrder.id },
          })
        : Promise.resolve(),
      sendOperationsAlert(
        `🚨 Order #${refundedOrder.order_number} auto-cancelled & refunded (undelivered within ${minutes}m SLA).`,
        { eventKey: `auto-refund-2h:${refundedOrder.id}`, severity: "critical" },
      ),
    ];
    const results = await Promise.allSettled(notifications);
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("[auto-refund-undelivered:notification-error]", result.reason?.message || result.reason);
      }
    }
  }

  return { processed, timeoutMinutes: minutes };
}

async function processDisputeSellerSla() {
  const callDue = await query(
    `select d.id, d.order_id, o.order_number, o.store_id, s.owner_user_id
     from disputes d
     join orders o on o.id = d.order_id
     join stores s on s.id = o.store_id
     where d.status in ('opened', 'open')
       and d.deleted_at is null
       and d.seller_call_triggered_at is null
       and d.escalated_to_telegram_at is null
       and d.created_at <= now() - interval '10 minutes'
     limit 25`,
  );

  for (const row of callDue.rows) {
    await query("update disputes set seller_call_triggered_at = now(), updated_at = now() where id = $1", [row.id]);
    if (row.owner_user_id) {
      await sendNotification("VENDOR", row.owner_user_id, {
        title: "Incoming Call: 5 mins left on dispute",
        body: `Order #${row.order_number || String(row.order_id).slice(0, 8)} dispute will escalate to BlipOut support in 5 minutes.`,
        type: "dispute_seller_call_reminder",
        storeId: row.store_id,
        data: { event: "dispute_seller_call_reminder", call: true, url: "/store?tab=settlements&answerCall=1", disputeId: row.id, orderId: row.order_id },
      }).catch(() => null);
    }
  }

  const escDue = await query(
    `select d.id, d.order_id, d.dispute_type, d.description, d.ai_call_summary, o.order_number
     from disputes d
     join orders o on o.id = d.order_id
     where d.status in ('opened', 'open')
       and d.deleted_at is null
       and d.escalated_to_telegram_at is null
       and coalesce(d.seller_deadline_at, d.created_at + interval '15 minutes') <= now()
     limit 25`,
  );

  for (const row of escDue.rows) {
    await query(
      `update disputes
       set status = 'under_review',
           escalated_to_telegram_at = now(),
           updated_at = now()
       where id = $1`,
      [row.id],
    );
    await notifyDisputeCreatedToTelegram(row.id).catch(() => null);
    await sendOperationsAlert(
      `⚖️ Dispute escalated to BlipOut (15m seller SLA expired) — Order #${row.order_number || String(row.order_id).slice(0, 8)}\nSummary: ${String(row.ai_call_summary || row.description || "").slice(0, 200)}`,
      { eventKey: `dispute-esc:${row.id}`, severity: "critical" },
    ).catch(() => null);
  }

  return { sellerCallsTriggered: callDue.rowCount, escalatedToTelegram: escDue.rowCount };
}

export async function runSellerOrderProtectionOnce() {
  const aiTickets = await processAiTicketResolutions();
  const disputeSla = await processDisputeSellerSla();
  const undeliveredRefunds = await runAutoRefundUndeliveredOrdersOnce();
  const defaults = await processSellerSlaDefaults();
  const settlements = await releaseDueSellerSettlements();
  return {
    aiTickets,
    disputeSla,
    undeliveredRefunds: undeliveredRefunds.processed,
    defaults: defaults.processed,
    settlements: settlements.processed,
  };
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
  if (!thelaReservationTimer) {
    thelaReservationTimer = setInterval(runThelaReservationExpirySafely, THELA_RESERVATION_EXPIRY_INTERVAL_MS);
    thelaReservationTimer.unref?.();
    runThelaReservationExpirySafely();
  }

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

  if (!protectionTimer) {
    const runProtectionSafely = () => runSellerOrderProtectionOnce().catch((error) => {
      console.error("[seller-order-protection:error]", error?.code || "SELLER_PROTECTION_FAILED", error?.message || error);
      recordOperationsIncident({ source: "seller_order_protection", severity: "critical", code: error?.code || "SELLER_PROTECTION_FAILED", title: "Seller order protection failed", summary: error?.message || "Seller order protection failed.", details: {} }).catch(() => {});
    });
    protectionTimer = setInterval(runProtectionSafely, PROTECTION_INTERVAL_MS);
    protectionTimer.unref?.();
    runProtectionSafely();
  }
}

export function stopBackgroundJobRunner() {
  if (thelaReservationTimer) {
    clearInterval(thelaReservationTimer);
    thelaReservationTimer = null;
  }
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
  if (protectionTimer) {
    clearInterval(protectionTimer);
    protectionTimer = null;
  }
}
