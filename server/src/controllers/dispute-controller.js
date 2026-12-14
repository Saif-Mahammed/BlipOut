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

export async function openDispute(req, res) {
  const input = {
    ...req.body,
    disputeType: sanitizeText(req.body.disputeType),
    description: sanitizeText(req.body.description),
  };
  const data = await withTransaction((client) =>
    createDispute(client, { actor: req.auth, input })
  );

  notifyDisputeCreatedToTelegram(data.id).catch(() => {});

  res.status(201).json({ success: true, data });
}

export async function getDisputes(req, res) {
  const isAdmin = req.auth.profile.default_role === "admin";
  const isStoreOwner = req.auth.profile.default_role === "store_owner";
  const result = await query(
    `
      select d.*
      from disputes d
      join orders o on o.id = d.order_id
      left join stores s on s.id = o.store_id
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
  const [disputeResult, messagesResult, proofsResult] = await Promise.all([
    query("select * from disputes where id = $1", [req.params.disputeId]),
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
      dispute: disputeResult.rows[0] ?? null,
      messages: messagesResult.rows,
      proofs: proofsResult.rows,
    },
  });
}

export async function postDisputeMessage(req, res) {
  const cleanMessage = sanitizeText(req.body.message);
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
