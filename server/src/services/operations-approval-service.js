import crypto from "node:crypto";
import { env } from "../config/env.js";
import { withTransaction } from "../db/transaction.js";
import { refundCustomerAndReversePayout } from "./order-service.js";
import { AppError } from "../utils/app-error.js";
import { createRouteAccountForSeller } from "./seller-kyc-service.js";
import { sendOperationsAlert } from "./alert-service.js";
import { fetchRazorpayRouteAccount } from "./razorpay-service.js";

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

export async function processSellerKycDecision(client, { approval }) {
  const result = await client.query(
    `select id, owner_user_id, business_name, legal_name, business_type, email, phone,
            address_line_1, address_line_2, city, state, pincode, gst_registered, gstin,
            pan_number_encrypted, bank_account_number_encrypted, bank_account_name, bank_ifsc,
            razorpay_terms_accepted, latitude, longitude, razorpay_route_account_id, kyc_status
     from stores where id=$1 and deleted_at is null and kyc_status='PENDING_VERIFICATION'
     for update`,
    [approval.resource_id],
  );
  if (!result.rowCount) throw new AppError("This seller application was already handled.", 409, "SELLER_KYC_ALREADY_PROCESSED");
  const store = result.rows[0];

  if (approval.action_code === "reject_seller_kyc") {
    await client.query(
      `update stores set kyc_status='REJECTED', onboarding_status='rejected',
         kyc_rejection_reason='Declined by the authorized Telegram operations admin.',
         is_active=false, visibility_active=false, status='REJECTED',
         kyc_reviewed_at=now(), updated_at=now()
       where id=$1 and kyc_status='PENDING_VERIFICATION'`,
      [store.id],
    );
    return { action: "seller_kyc_rejected", storeId: store.id, businessName: store.business_name, userId: store.owner_user_id };
  }

  if (approval.action_code !== "approve_seller_kyc") {
    throw new AppError("This seller review action is not supported.", 400, "OPERATIONS_ACTION_UNSUPPORTED");
  }
  if (!store.pan_number_encrypted || !store.bank_account_number_encrypted || !store.bank_ifsc
      || !store.razorpay_terms_accepted || store.latitude == null || store.longitude == null) {
    throw new AppError("The seller application is missing required KYC details.", 409, "SELLER_KYC_INCOMPLETE");
  }

  let routeAccountId = store.razorpay_route_account_id || null;
  let routeStatus = "missing";
  if (routeAccountId) {
    const account = await fetchRazorpayRouteAccount(routeAccountId, {
      expectedEmail: store.email,
      expectedLegalBusinessName: store.legal_name,
    });
    routeStatus = String(account.status || "created").toLowerCase();
  } else if (env.razorpayRouteAutoOnboard) {
    const account = await createRouteAccountForSeller(store);
    routeAccountId = account.accountId;
    routeStatus = account.status;
  }
  await client.query(
    `update stores set kyc_status='VERIFIED', onboarding_status='approved',
       kyc_reviewed_at=now(), kyc_rejection_reason=null,
       razorpay_route_account_id=coalesce($2, razorpay_route_account_id),
       payout_setup_status=case when $3 in ('active','activated') then 'active' else 'pending' end,
       razorpay_onboarding_status=case when $3='missing' then razorpay_onboarding_status else $3 end,
       is_active=true, status='APPROVED', updated_at=now()
     where id=$1 and kyc_status='PENDING_VERIFICATION'`,
    [store.id, routeAccountId, routeStatus],
  );
  return {
    action: "seller_kyc_approved",
    storeId: store.id,
    businessName: store.business_name,
    userId: store.owner_user_id,
    payoutSetupStatus: routeStatus === "active" || routeStatus === "activated" ? "active" : "pending",
  };
}

export async function notifySellerKycNeedsReview({ storeId, businessName, reason = "AI checks require a human review." }) {
  const approve = await createOperationsAction({ actionCode: "approve_seller_kyc", resourceType: "store_kyc", resourceId: storeId });
  const reject = await createOperationsAction({ actionCode: "reject_seller_kyc", resourceType: "store_kyc", resourceId: storeId });
  await sendOperationsAlert(
    `🧾 Seller application needs review\nStore: ${String(businessName || storeId).slice(0, 120)}\nReason: ${String(reason).slice(0, 240)}\nReview the submitted documents before deciding.`,
    { replyMarkup: { inline_keyboard: [[
      { text: "Approve seller", callback_data: approve },
      { text: "Reject", callback_data: reject },
    ]] } },
  );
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
    } else if (["approve_seller_kyc", "reject_seller_kyc"].includes(approval.action_code)) {
      actionResult = await processSellerKycDecision(client, { approval });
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
