import {
  DISPUTE_STATUS,
  FEATURE_FLAGS,
  ORDER_STATUS,
  WALLET_TRANSACTION_TYPE,
} from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { creditWallet, refundToWallet } from "./wallet-service.js";
import { calculateRefundableOrderAmount, restoreOrderStock } from "./order-service.js";
import { setRazorpayTransferHold } from "./razorpay-service.js";
import { writeAuditLog } from "../utils/audit-log.js";
import { AppError, assertCondition } from "../utils/app-error.js";
import { sendNotification } from "./notification-service.js";

const ELIGIBLE_DISPUTE_STATUSES = new Set([
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.CANCELLED,
  ORDER_STATUS.STORE_HANDOFF,
  ORDER_STATUS.DISPUTED,
]);

export async function createDispute(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertCondition(
    businessConfig.featureFlags[FEATURE_FLAGS.DISPUTES_ENABLED],
    "Disputes are currently disabled.",
    409,
    "DISPUTES_DISABLED"
  );

  const orderResult = await client.query("select * from orders where id = $1", [input.orderId]);
  if (!orderResult.rowCount) {
    throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
  }

  const order = orderResult.rows[0];
  assertCondition(
    ELIGIBLE_DISPUTE_STATUSES.has(order.status),
    "This order is not currently eligible for a dispute.",
    409,
    "DISPUTE_NOT_ALLOWED"
  );

  // Return existing active dispute instead of creating duplicates
  const existingOpen = await client.query(
    `select * from disputes
     where order_id = $1 and raised_by_user_id = $2
       and deleted_at is null
       and status in ('open', 'opened', 'under_review')
     order by created_at desc limit 1`,
    [input.orderId, actor.profile.id],
  );
  if (existingOpen.rowCount) {
    return existingOpen.rows[0];
  }

  const disputeResult = await client.query(
    `
      insert into disputes (
        order_id,
        raised_by_user_id,
        dispute_type,
        description,
        status,
        ai_questions_json,
        affected_items_json,
        evidence_json,
        seller_notified_at,
        seller_deadline_at
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, now(), now() + interval '15 minutes')
      returning *
    `,
    [
      input.orderId,
      actor.profile.id,
      input.disputeType,
      input.description,
      DISPUTE_STATUS.OPENED,
      input.aiQuestions ? JSON.stringify(input.aiQuestions) : null,
      input.affectedItems?.length ? JSON.stringify(input.affectedItems) : null,
      input.evidence?.length ? JSON.stringify(input.evidence) : null,
    ]
  );

  const dispute = disputeResult.rows[0];

  await client.query(
    `
      insert into dispute_messages (
        dispute_id,
        sender_user_id,
        message,
        attachment_url
      )
      values ($1, $2, $3, $4)
    `,
    [dispute.id, actor.profile.id, input.description, input.attachmentUrl ?? null]
  );

  await client.query(
    `
      insert into support_tickets (
        requester_user_id,
        requester_name,
        requester_email,
        requester_phone,
        dispute_id,
        order_id,
        store_id,
        category,
        priority,
        status,
        subject,
        description,
        assigned_to
      )
      values ($1,$2,$3,$4,$5,$6,$7,'dispute','high','open',$8,$9,'customer-care')
    `,
    [
      actor.profile.id,
      actor.profile.full_name ?? null,
      actor.profile.email ?? null,
      actor.profile.phone ?? null,
      dispute.id,
      input.orderId,
      order.store_id,
      `Dispute for order ${order.order_number || String(order.id).slice(0, 8)}`,
      input.description,
    ]
  );

  await client.query(
    "update orders set status = $2, updated_at = now() where id = $1",
    [input.orderId, ORDER_STATUS.DISPUTED]
  );

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "dispute",
    entityId: dispute.id,
    action: "dispute.created",
    before: null,
    after: dispute,
  });

  const storeRes = await client.query(
    "select owner_user_id, business_name from stores where id = $1",
    [order.store_id],
  );
  const ownerUserId = storeRes.rows[0]?.owner_user_id;
  if (ownerUserId) {
    void sendNotification("VENDOR", ownerUserId, {
      title: "New Order Dispute (15m to Resolve)",
      body: `Order #${order.order_number || String(order.id).slice(0, 8)}: ${String(input.description || "").slice(0, 140)}`,
      type: "dispute_seller_action_needed",
      storeId: order.store_id,
      data: { event: "dispute_seller_action_needed", disputeId: dispute.id, orderId: order.id },
    }).catch(() => null);
  }

  return dispute;
}

export async function addDisputeMessage(client, { actor, disputeId, message, attachmentUrl }) {
  const dispute = await client.query("select * from disputes where id = $1", [disputeId]);
  if (!dispute.rowCount) {
    throw new AppError("Dispute not found.", 404, "DISPUTE_NOT_FOUND");
  }

  const result = await client.query(
    `
      insert into dispute_messages (
        dispute_id,
        sender_user_id,
        message,
        attachment_url
      )
      values ($1, $2, $3, $4)
      returning *
    `,
    [disputeId, actor.profile.id, message, attachmentUrl ?? null]
  );

  await client.query(
    "update disputes set status = $2, updated_at = now() where id = $1",
    [disputeId, DISPUTE_STATUS.UNDER_REVIEW]
  );

  return result.rows[0];
}

export async function resolveDispute(client, { actor, disputeId, input }) {
  const disputeResult = await client.query("select * from disputes where id = $1 for update", [disputeId]);
  if (!disputeResult.rowCount) {
    throw new AppError("Dispute not found.", 404, "DISPUTE_NOT_FOUND");
  }

  const dispute = disputeResult.rows[0];
  if ([DISPUTE_STATUS.RESOLVED_FOR_USER, DISPUTE_STATUS.RESOLVED_FOR_STORE, DISPUTE_STATUS.REJECTED].includes(dispute.status)) {
    throw new AppError("This dispute has already been resolved.", 409, "DISPUTE_ALREADY_RESOLVED");
  }

  const refundAmount = Math.round(Number(input.refundAmount || 0) * 100) / 100;
  let order = null;
  if (refundAmount > 0) {
    if (input.status !== DISPUTE_STATUS.RESOLVED_FOR_USER || !dispute.order_id) {
      throw new AppError("A refund requires a dispute resolution for the customer.", 400, "DISPUTE_REFUND_STATUS_INVALID");
    }
    const orderResult = await client.query("select * from orders where id = $1 for update", [dispute.order_id]);
    order = orderResult.rows[0];
    if (!order) throw new AppError("The dispute order was not found.", 404, "ORDER_NOT_FOUND");

    const priorRefunds = await client.query(
      `select coalesce(sum(total_amount), 0) as refunded
       from payments
       where order_id = $1
         and payment_purpose in ($2, $3)
         and status in ($4, $5)`,
      [dispute.order_id, "order_refund", "wallet_refund", "paid", "refunded"],
    );
    const remainingRefundable = Math.round(
      Math.max(0, calculateRefundableOrderAmount(order) - Number(priorRefunds.rows[0]?.refunded || 0)) * 100,
    ) / 100;
    if (refundAmount > remainingRefundable) {
      throw new AppError(
        "The requested refund exceeds the remaining refundable order amount.",
        400,
        "DISPUTE_REFUND_AMOUNT_EXCEEDED",
        { remainingRefundable },
      );
    }
  }

  const result = await client.query(
    `
      update disputes
      set
        status = $2,
        refund_amount = $3,
        resolution_summary = $4,
        admin_notes = $5,
        resolved_by = $6,
        resolved_at = now(),
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      disputeId,
      input.status,
      refundAmount,
      input.resolutionSummary,
      input.adminNotes ?? null,
      actor.profile.id,
    ]
  );

  if (refundAmount > 0 && order) {
    await refundToWallet(client, {
      orderId: order.id,
      userId: order.user_id,
      storeId: order.store_id,
      amount: refundAmount,
      referenceType: "dispute",
      referenceId: disputeId,
      note: `Refund issued for dispute ${disputeId}`,
    });

    const refundableCap = calculateRefundableOrderAmount(order);
    const remainingStorePayout = Math.round(Math.max(0, Number(order.store_payout_amount || 0) - refundAmount) * 100) / 100;
    const isFullRefund = refundAmount >= refundableCap || remainingStorePayout <= 0;

    if (!isFullRefund && order.protection_state !== "SETTLED") {
      if (order.gateway_transfer_id) {
        await setRazorpayTransferHold(order.gateway_transfer_id, false);
      } else {
        const owner = await client.query("select owner_user_id from stores where id = $1", [order.store_id]);
        if (owner.rows[0]?.owner_user_id) {
          await creditWallet(client, {
            userId: owner.rows[0].owner_user_id,
            amount: remainingStorePayout,
            transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
            referenceType: "order",
            referenceId: order.id,
            note: `Remaining seller payout after partial refund for dispute ${disputeId}`,
          });
        }
      }
      await client.query(
        "update orders set status = 'delivered', protection_state = 'SETTLED', settlement_release_at = now(), updated_at = now() where id = $1",
        [order.id],
      );
    } else if (isFullRefund) {
      if (!order.delivered_at && order.status !== ORDER_STATUS.CANCELLED) {
        await restoreOrderStock(client, order.id);
      }
      await client.query(
        "update orders set status = $2, protection_state = 'REFUNDED', updated_at = now() where id = $1",
        [order.id, ORDER_STATUS.CANCELLED],
      );
    }
  } else if (dispute.order_id && [DISPUTE_STATUS.RESOLVED_FOR_STORE, DISPUTE_STATUS.REJECTED].includes(input.status)) {
    const orderRes = await client.query("select * from orders where id = $1 for update", [dispute.order_id]);
    const o = orderRes.rows[0];
    if (o && o.protection_state === "DELIVERED") {
      if (o.gateway_transfer_id) {
        await setRazorpayTransferHold(o.gateway_transfer_id, false);
      } else if (Number(o.store_payout_amount || 0) > 0) {
        const owner = await client.query("select owner_user_id from stores where id = $1", [o.store_id]);
        if (owner.rows[0]?.owner_user_id) {
          await creditWallet(client, {
            userId: owner.rows[0].owner_user_id,
            amount: Number(o.store_payout_amount),
            transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
            referenceType: "order",
            referenceId: o.id,
            note: `Seller payout released after dispute ${disputeId} resolved in store's favor`,
          });
        }
      }
      await client.query(
        "update orders set status = 'delivered', protection_state = 'SETTLED', settlement_release_at = now(), updated_at = now() where id = $1",
        [o.id],
      );
    }
  }

  // Keep linked support ticket in sync
  const ticketStatus = refundAmount > 0
    ? "resolved_refunded"
    : [DISPUTE_STATUS.RESOLVED_FOR_STORE, DISPUTE_STATUS.REJECTED].includes(input.status)
      ? "resolved_released"
      : "resolved";
  await client.query(
    `update support_tickets
     set status = $2, resolution_note = $3, resolved_by = $4, resolved_at = coalesce(resolved_at, now()), updated_at = now(), last_activity_at = now()
     where dispute_id = $1`,
    [disputeId, ticketStatus, input.resolutionSummary, actor.profile.id],
  );

  // Notify buyer and store owner
  if (dispute.raised_by_user_id) {
    void sendNotification("USER", dispute.raised_by_user_id, {
      title: refundAmount > 0 ? "Dispute resolved · Refund issued" : "Dispute resolved",
      body: refundAmount > 0
        ? `₹${refundAmount.toFixed(2)} refunded to your wallet. ${String(input.resolutionSummary || "").slice(0, 140)}`
        : String(input.resolutionSummary || "Your dispute has been reviewed and closed.").slice(0, 160),
      type: "dispute_resolved",
      data: { event: "dispute_resolved", disputeId, orderId: dispute.order_id, refundAmount },
    }).catch(() => null);
  }
  if (dispute.order_id) {
    const storeRow = await client.query(
      "select s.owner_user_id, o.order_number from orders o join stores s on s.id = o.store_id where o.id = $1",
      [dispute.order_id],
    );
    const ownerId = storeRow.rows[0]?.owner_user_id;
    if (ownerId) {
      void sendNotification("VENDOR", ownerId, {
        title: "Dispute resolved",
        body: `Order #${storeRow.rows[0]?.order_number || ""}: ${String(input.resolutionSummary || input.status).slice(0, 140)}`,
        type: "dispute_resolved",
        data: { event: "dispute_resolved", disputeId, orderId: dispute.order_id, refundAmount },
      }).catch(() => null);
    }
  }

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "dispute",
    entityId: disputeId,
    action: "dispute.resolved",
    before: dispute,
    after: result.rows[0],
  });

  return result.rows[0];
}
