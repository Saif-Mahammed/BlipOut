import crypto from "node:crypto";
import { env } from "../config/env.js";
import { withTransaction } from "../db/transaction.js";
import { refundCustomerAndReversePayout } from "./order-service.js";
import { AppError } from "../utils/app-error.js";

const APPROVAL_TTL_HOURS = 24;

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export async function createOperationsAction({ incidentId = null, actionCode, resourceType, resourceId }) {
  const token = crypto.randomBytes(20).toString("base64url");
  await withTransaction((client) => client.query(
    `insert into operations_action_approvals (
       incident_id, action_code, resource_type, resource_id, token_hash,
       requested_by_chat_id, expires_at
     ) values ($1,$2,$3,$4,$5,$6,now() + ($7 * interval '1 hour'))`,
    [incidentId, actionCode, resourceType, String(resourceId), hashToken(token), env.telegramAdminChatId, APPROVAL_TTL_HOURS],
  ));
  return `op:${token}`;
}

async function processReturnDecision(client, { approval }) {
  const result = await client.query(
    `select rr.*, o.user_id as customer_user_id, o.store_id, o.order_number, o.grand_total,
            o.convenience_fee, o.platform_fee, o.paid_via_wallet_amount,
            o.paid_via_gateway_amount, o.store_payout_amount, o.gateway_metadata_json
     from return_requests rr
     join orders o on o.id=rr.order_id
     where rr.id=$1 and rr.status='pending'
     for update of rr`,
    [approval.resource_id],
  );
  if (!result.rowCount) throw new AppError("This refund request was already handled.", 409, "REFUND_REQUEST_ALREADY_PROCESSED");
  const request = result.rows[0];
  if (approval.action_code === "reject_return_refund") {
    await client.query(
      `update return_requests
       set status='rejected', admin_note=$2, processed_at=now(), updated_at=now()
       where id=$1 and status='pending'`,
      [request.id, "Rejected by the authorized Telegram operations admin."],
    );
    return { action: "refund_rejected", requestId: request.id, userId: request.customer_user_id };
  }

  if (Number(request.refund_amount) > 0) {
    await refundCustomerAndReversePayout(client, {
      id: request.order_id,
      user_id: request.user_id,
      store_id: request.store_id,
      order_number: request.order_number,
      grand_total: request.grand_total,
      convenience_fee: request.convenience_fee,
      platform_fee: request.platform_fee,
      paid_via_wallet_amount: request.paid_via_wallet_amount,
      paid_via_gateway_amount: request.paid_via_gateway_amount,
      store_payout_amount: request.store_payout_amount,
      gateway_metadata_json: request.gateway_metadata_json,
    }, `Return approved in Telegram: ${request.id}`, `return_${request.id}`);
  }
  await client.query(
    `update return_requests
     set status='approved', admin_note=$2, processed_at=now(), updated_at=now()
     where id=$1 and status='pending'`,
    [request.id, "Approved and processed by the authorized Telegram operations admin."],
  );
  await client.query("update orders set status='returned', updated_at=now() where id=$1", [request.order_id]);
  return { action: "refund_approved", requestId: request.id, orderNumber: request.order_number, amount: Number(request.refund_amount), userId: request.customer_user_id };
}

export async function executeOperationsAction({ callbackData, chatId }) {
  const token = String(callbackData || "").replace(/^op:/, "");
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) {
    throw new AppError("This operations action is invalid.", 400, "OPERATIONS_ACTION_INVALID");
  }

  const outcome = await withTransaction(async (client) => {
    const result = await client.query(
      `select * from operations_action_approvals
       where token_hash=$1 and requested_by_chat_id=$2 and status='pending'
       for update`,
      [hashToken(token), String(chatId)],
    );
    if (!result.rowCount) throw new AppError("This action is invalid, expired, or already used.", 409, "OPERATIONS_ACTION_UNAVAILABLE");
    const approval = result.rows[0];
    if (String(chatId) !== String(env.telegramAdminChatId)) {
      throw new AppError("This Telegram account is not authorized.", 403, "OPERATIONS_ACTION_FORBIDDEN");
    }
    if (new Date(approval.expires_at).getTime() <= Date.now()) {
      await client.query("update operations_action_approvals set status='expired' where id=$1", [approval.id]);
      return { expired: true };
    }

    let actionResult;
    if (approval.action_code === "resolve_incident") {
      const incident = await client.query(
        `update operations_incidents
         set status='resolved', resolved_at=now(), resolution_note=$2, updated_at=now()
         where id=$1 and status <> 'resolved'
         returning id`,
        [approval.resource_id, "Marked handled by the authorized Telegram operations admin."],
      );
      if (!incident.rowCount) throw new AppError("This incident was already resolved or is missing.", 409, "INCIDENT_ALREADY_RESOLVED");
      actionResult = { action: "incident_marked_resolved", incidentId: approval.resource_id };
    } else if (["approve_return_refund", "reject_return_refund"].includes(approval.action_code)) {
      actionResult = await processReturnDecision(client, { approval });
    } else {
      throw new AppError("This operations action is not supported.", 400, "OPERATIONS_ACTION_UNSUPPORTED");
    }

    await client.query(
      `update operations_action_approvals
       set status='executed', decided_by_chat_id=$2, decided_at=now(), executed_at=now(), result_json=$3::jsonb
       where id=$1`,
      [approval.id, String(chatId), JSON.stringify(actionResult)],
    );
    return { result: actionResult };
  });
  if (outcome.expired) {
    throw new AppError("This action has expired.", 410, "OPERATIONS_ACTION_EXPIRED");
  }
  return outcome.result;
}
