import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import {
  addDisputeMessage,
  createDispute,
  resolveDispute,
} from "../services/dispute-service.js";
import { sanitizeText } from "../lib/sanitize.js";
import {
  notifyDisputeCreatedToTelegram,
  notifySupportMessageToTelegram,
} from "../services/telegram-support-service.js";

import {
  generateDisputeCallTurn,
  generateDisputeQuestions,
  synthesizeOpenAiSpeech,
} from "../services/dispute-ai-service.js";
import { refundCustomerAndReversePayout, calculateRefundableOrderAmount, restoreOrderStock } from "../services/order-service.js";
import { sendNotification } from "../services/notification-service.js";
import { creditWallet } from "../services/wallet-service.js";
import { setRazorpayTransferHold } from "../services/razorpay-service.js";
import { ROLES, WALLET_TRANSACTION_TYPE } from "../config/constants.js";
import { alertTelegramModeration, moderateMessageText } from "../services/moderation-service.js";
import { AppError } from "../utils/app-error.js";

export async function postDisputeEvidence(req, res) {
  const files = req.uploadedEvidence || [];
  if (!files.length) {
    throw new AppError("Please select at least one photo or video.", 400, "NO_FILES_UPLOADED");
  }
  res.status(201).json({ success: true, data: { files } });
}

export async function openDispute(req, res) {
  const input = {
    ...req.body,
    disputeType: sanitizeText(req.body.disputeType),
    description: sanitizeText(req.body.description),
  };
  const data = await withTransaction((client) =>
    createDispute(client, { actor: req.auth, input })
  );

  notifyDisputeCreatedToTelegram(data.id).catch(() => null);

  res.status(201).json({ success: true, data });
}

export async function postDisputeAiQuestions(req, res) {
  const { orderId, whatHappened } = req.body || {};
  let orderNumber = "";
  let itemsSummary = "";
  if (orderId) {
    const orderRes = await query("select id, order_number from orders where id = $1", [orderId]);
    orderNumber = orderRes.rows[0]?.order_number || "";
    const itemsRes = await query("select product_name_snapshot as product_name, quantity from order_items where order_id = $1", [orderId]);
    itemsSummary = itemsRes.rows.map((r) => `${r.quantity}x ${r.product_name}`).join(", ");
  }
  const data = await generateDisputeQuestions({ whatHappened, orderNumber, itemsSummary });
  res.json({ success: true, data });
}

export async function postDisputeAiTts(req, res) {
  const audioBuffer = await synthesizeOpenAiSpeech({
    text: req.body?.text,
    voice: req.body?.voice || "coral",
    lang: req.body?.lang || req.body?.language || "",
  });
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "no-store");
  res.send(audioBuffer);
}

export async function postDisputeAiCallTurn(req, res) {
  const { disputeId } = req.params;
  const disputeRes = await query(
    `select d.*, o.order_number
     from disputes d
     join orders o on o.id = d.order_id
     where d.id = $1 and d.deleted_at is null`,
    [disputeId],
  );
  const dispute = disputeRes.rows[0];
  if (!dispute) throw new AppError("Dispute not found.", 404, "DISPUTE_NOT_FOUND");
  if (req.auth.profile.default_role !== ROLES.ADMIN && String(dispute.raised_by_user_id) !== String(req.auth.profile.id)) {
    throw new AppError("Forbidden.", 403, "FORBIDDEN");
  }

  const history = Array.isArray(dispute.ai_call_transcript_json) ? dispute.ai_call_transcript_json : [];
  const userReply = req.body?.userReply ? sanitizeText(req.body.userReply) : "";
  const updatedHistory = userReply ? [...history, { role: "user", text: userReply }] : history;

  const turn = await generateDisputeCallTurn({
    whatHappened: dispute.description,
    answers: dispute.ai_questions_json || [],
    history: updatedHistory,
    userReply,
    orderNumber: dispute.order_number,
    userName: req.auth.profile.full_name || "",
    language: req.body?.language || "en",
  });

  const finalHistory = [...updatedHistory, { role: "assistant", text: turn.assistantText }];
  await query(
    `update disputes
     set ai_call_transcript_json = $2::jsonb,
         ai_call_summary = coalesce(nullif($3, ''), ai_call_summary),
         updated_at = now()
     where id = $1`,
    [dispute.id, JSON.stringify(finalHistory), turn.summary || ""],
  );

  res.json({
    success: true,
    data: {
      assistantText: turn.assistantText,
      done: turn.done,
      summary: turn.summary,
      transcript: finalHistory,
    },
  });
}

export async function postSellerResolveDispute(req, res) {
  const { disputeId } = req.params;
  const { action, refundAmount = 0, resolutionSummary } = req.body;
  const cleanSummary = sanitizeText(resolutionSummary);

  const disputeRes = await query(
    `select d.*, o.store_id, o.order_number, o.grand_total, o.payment_status, o.payment_method, o.user_id as customer_user_id, s.owner_user_id
     from disputes d
     join orders o on o.id = d.order_id
     join stores s on s.id = o.store_id
     where d.id = $1 and d.deleted_at is null`,
    [disputeId],
  );
  const dispute = disputeRes.rows[0];
  if (!dispute) throw new AppError("Dispute not found.", 404, "DISPUTE_NOT_FOUND");
  if (req.auth.profile.default_role !== ROLES.ADMIN && String(dispute.owner_user_id) !== String(req.auth.profile.id)) {
    throw new AppError("Only the store owner can resolve this dispute.", 403, "STORE_FORBIDDEN");
  }

  if (action === "escalate") {
    await query(
      `update disputes
       set status = 'under_review',
           escalated_to_telegram_at = coalesce(escalated_to_telegram_at, now()),
           resolution_summary = $2,
           updated_at = now()
       where id = $1`,
      [dispute.id, cleanSummary],
    );
    await notifyDisputeCreatedToTelegram(dispute.id).catch(() => null);
    return res.json({ success: true, data: { escalated: true } });
  }

  if (action === "resolve_replacement") {
    const resolved = await withTransaction(async (client) => {
      const upd = await client.query(
        `update disputes
         set status = 'resolved_for_user',
             refund_amount = 0,
             resolution_summary = $2,
             resolved_by = $3,
             resolved_at = now(),
             updated_at = now()
         where id = $1
         returning *`,
        [dispute.id, cleanSummary || "Store approved and dispatched a replacement.", req.auth.profile.id],
      );
      await client.query(
        `update support_tickets set status = 'resolved', resolved_at = now(), updated_at = now() where dispute_id = $1`,
        [dispute.id],
      );
      await client.query(
        `insert into order_status_history (order_id, status, note, changed_by) values ($1, 'confirmed', $2, $3)`,
        [dispute.order_id, `Replacement arranged by store: ${cleanSummary}`, req.auth.profile.id],
      );
      return upd.rows[0];
    });
    if (dispute.customer_user_id) {
      await sendNotification("USER", dispute.customer_user_id, {
        title: "Replacement arranged by store",
        body: `Order #${dispute.order_number || String(dispute.order_id).slice(0, 8)}: ${cleanSummary}`,
        type: "dispute_resolved_replacement",
        data: { event: "dispute_resolved_replacement", orderId: dispute.order_id, disputeId: dispute.id },
      }).catch(() => null);
    }
    return res.json({ success: true, data: resolved });
  }

  // action === "resolve_refund" -> safe partial/half/full refund (BlipOut fee stays protected) + remainder to store
  const requestedAmt = Number(refundAmount || 0);

  const resolved = await withTransaction(async (client) => {
    const orderRes = await client.query("select * from orders where id = $1 for update", [dispute.order_id]);
    const order = orderRes.rows[0];
    let refundOutcome = null;
    let appliedRefund = 0;
    let remainingStorePayout = 0;

    if (order && order.payment_status === "paid") {
      const refundableCap = calculateRefundableOrderAmount(order);
      appliedRefund = requestedAmt > 0 ? Math.min(requestedAmt, refundableCap) : refundableCap;
      if (appliedRefund > 0) {
        const isFullRefund = appliedRefund >= refundableCap;
        refundOutcome = await refundCustomerAndReversePayout(
          client,
          order,
          cleanSummary || "Store approved dispute refund",
          `dispute_auto_refund_${dispute.id}`,
          { reverseAllTransfers: isFullRefund, fullRefund: isFullRefund, refundAmount: appliedRefund },
        );
        const refunded = Math.round(Number(refundOutcome?.refundedAmount || appliedRefund) * 100) / 100;
        appliedRefund = refunded;
        remainingStorePayout = Math.round(Math.max(0, Number(order.store_payout_amount || 0) - refunded) * 100) / 100;

        if (!isFullRefund && remainingStorePayout > 0 && order.protection_state !== "SETTLED") {
          if (order.gateway_transfer_id) {
            await setRazorpayTransferHold(order.gateway_transfer_id, false);
          } else {
            await creditWallet(client, {
              userId: dispute.owner_user_id,
              amount: remainingStorePayout,
              transactionType: WALLET_TRANSACTION_TYPE.PAYMENT,
              referenceType: "order",
              referenceId: order.id,
              note: `Remaining seller payout after partial dispute refund (#${order.order_number})`,
            });
          }
          await client.query(
            `update orders set status = 'delivered', protection_state = 'SETTLED', settlement_release_at = now(), updated_at = now() where id = $1`,
            [order.id],
          );
        } else {
          if (!order.delivered_at && order.status !== "cancelled") {
            await restoreOrderStock(client, order.id);
          }
          await client.query(
            `update orders set status = 'cancelled', payment_status = 'refunded', protection_state = 'REFUNDED', updated_at = now() where id = $1`,
            [order.id],
          );
        }
      }
    }

    const upd = await client.query(
      `update disputes
       set status = 'resolved_for_user',
           refund_amount = $2,
           resolution_summary = $3,
           resolved_by = $4,
           resolved_at = now(),
           updated_at = now()
       where id = $1
       returning *`,
      [dispute.id, appliedRefund, cleanSummary || "Automatic refund issued by store.", req.auth.profile.id],
    );
    await client.query(
      `update support_tickets set status = 'resolved_refunded', resolved_at = now(), updated_at = now() where dispute_id = $1`,
      [dispute.id],
    );
    return { dispute: upd.rows[0], refund: refundOutcome, appliedRefund, remainingStorePayout };
  });

  if (dispute.customer_user_id) {
    await sendNotification("USER", dispute.customer_user_id, {
      title: resolved.appliedRefund > 0 ? "Refund approved by store" : "Dispute resolved by store",
      body: `Order #${dispute.order_number || String(dispute.order_id).slice(0, 8)}: ${cleanSummary}`,
      type: "dispute_resolved_refund",
      data: { event: "dispute_resolved_refund", orderId: dispute.order_id, disputeId: dispute.id, refundAmount: resolved.appliedRefund },
    }).catch(() => null);
  }

  res.json({ success: true, data: resolved });
}

export async function getDisputes(req, res) {
  const isAdmin = req.auth.profile.default_role === "admin";
  const isStoreOwner = req.auth.profile.default_role === "store_owner";
  const result = await query(
    `
      select d.*, o.order_number, o.grand_total, o.subtotal, o.convenience_fee, o.platform_fee,
             o.store_payout_amount, o.protection_state, o.payment_status, o.status as order_status,
             o.fulfillment_type, o.delivered_at, s.business_name as store_name, p.full_name as customer_name
      from disputes d
      join orders o on o.id = d.order_id
      left join stores s on s.id = o.store_id
      left join profiles p on p.id = d.raised_by_user_id
      where d.deleted_at is null
        and (
          $1::boolean = true
          or d.raised_by_user_id = $2
          or ($3::boolean = true and s.owner_user_id = $2)
        )
      order by d.created_at desc
    `,
    [isAdmin, req.auth.profile.id, isStoreOwner]
  );

  res.json({ success: true, data: result.rows });
}

export async function getDisputeDetails(req, res) {
  const disputeResult = await query(
    `select d.*, s.owner_user_id as store_owner_user_id
       from disputes d
       join orders o on o.id = d.order_id
       left join stores s on s.id = o.store_id
      where d.id = $1 and d.deleted_at is null`,
    [req.params.disputeId],
  );
  const dispute = disputeResult.rows[0] ?? null;
  if (!dispute) throw new AppError("Dispute not found.", 404, "DISPUTE_NOT_FOUND");

  const isAdmin = req.auth.profile.default_role === ROLES.ADMIN;
  const isOwner = String(dispute.raised_by_user_id) === String(req.auth.profile.id);
  const isStoreOwner = Boolean(dispute.store_owner_user_id) && String(dispute.store_owner_user_id) === String(req.auth.profile.id);
  if (!isAdmin && !isOwner && !isStoreOwner) {
    throw new AppError("Forbidden.", 403, "FORBIDDEN");
  }

  const [messagesResult, proofsResult] = await Promise.all([
    query(
      "select * from dispute_messages where dispute_id = $1 order by created_at asc",
      [req.params.disputeId]
    ),
    query(
      `
        select op.*
        from order_proofs op
        join disputes d on d.order_id = op.order_id
        where d.id = $1
        order by op.created_at asc
      `,
      [req.params.disputeId]
    ),
  ]);

  res.json({
    success: true,
    data: {
      dispute,
      messages: messagesResult.rows,
      proofs: proofsResult.rows,
    },
  });
}

export async function postDisputeMessage(req, res) {
  const cleanMessage = sanitizeText(req.body.message);
  const mod = moderateMessageText(cleanMessage);
  if (mod.status === "blocked") {
    alertTelegramModeration({
      surface: "dispute_chat",
      actorName: req.auth?.profile?.full_name,
      role: req.auth?.profile?.default_role,
      category: mod.category,
      snippet: cleanMessage,
    });
    throw new AppError(mod.note, 400, "MESSAGE_BLOCKED_BY_MODERATION");
  }
  const data = await withTransaction((client) =>
    addDisputeMessage(client, {
      actor: req.auth,
      disputeId: req.params.disputeId,
      message: cleanMessage,
      attachmentUrl: req.body.attachmentUrl,
    })
  );

  notifySupportMessageToTelegram({
    kind: "D",
    id: req.params.disputeId,
    senderLabel: req.auth?.profile?.full_name || req.auth?.profile?.default_role || "User",
    message: cleanMessage,
  }).catch(() => {});

  res.status(201).json({ success: true, data });
}

export async function closeDispute(req, res) {
  const input = {
    ...req.body,
    resolutionSummary: sanitizeText(req.body.resolutionSummary),
    adminNotes: sanitizeText(req.body.adminNotes),
  };
  const data = await withTransaction((client) =>
    resolveDispute(client, {
      actor: req.auth,
      disputeId: req.params.disputeId,
      input,
    })
  );

  res.json({ success: true, data });
}
