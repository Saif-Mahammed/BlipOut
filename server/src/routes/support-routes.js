import { Router } from "express";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { anonymizeUserProfile } from "../services/profile-service.js";
import {
  notifySupportMessageToTelegram,
  notifyTicketCreatedToTelegram,
} from "../services/telegram-support-service.js";
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();

const PRIORITIES = new Set(["low", "normal", "high", "urgent"]);

function normalizePriority(value) {
  const next = String(value || "normal").trim().toLowerCase();
  return PRIORITIES.has(next) ? next : "normal";
}

router.get("/tickets", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `select id, ticket_number, category, priority, status, subject, description,
      resolution_note, last_activity_at, created_at, updated_at
     from support_tickets
     where requester_user_id=$1
     order by last_activity_at desc
     limit 50`,
    [req.auth.profile.id],
  );

  res.json({ success: true, data: rows });
}));

router.post("/tickets", asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (!body.subject || !body.description) {
    return res.status(400).json({
      success: false,
      error: "subject and description required",
    });
  }

  const profile = req.auth.profile;
  const { rows } = await query(
    `insert into support_tickets (
       requester_user_id, requester_name, requester_email, requester_phone,
       order_id, store_id, category, priority, status, subject, description
     )
     values ($1,$2,$3,$4,$5,$6,$7,$8,'open',$9,$10)
     returning *`,
    [
      profile.id,
      profile.full_name || null,
      profile.email || null,
      profile.phone || null,
      body.orderId || null,
      body.storeId || null,
      body.category || profile.default_role || "general",
      normalizePriority(body.priority),
      body.subject,
      body.description,
    ],
  );

  await query(
    `insert into support_ticket_messages
      (ticket_id, author_type, author_name, message, is_internal)
     values ($1,'user',$2,$3,false)`,
    [rows[0].id, profile.full_name || profile.email || "BlipOut user", body.description],
  );

  notifyTicketCreatedToTelegram(rows[0].id).catch(() => {});

  return res.status(201).json({ success: true, data: rows[0] });
}));

router.get("/tickets/:ticketId/messages", asyncHandler(async (req, res) => {
  const { rows: ticketRows } = await query(
    `select id from support_tickets
      where id = $1 and (requester_user_id = $2 or buyer_id = $2)
      limit 1`,
    [req.params.ticketId, req.auth.profile.id],
  );
  if (!ticketRows.length) {
    return res.status(404).json({ success: false, error: "Support ticket not found." });
  }
  const { rows } = await query(
    `select id, author_type, author_name, message, created_at
       from support_ticket_messages
      where ticket_id = $1 and is_internal = false
      order by created_at asc`,
    [req.params.ticketId],
  );
  return res.json({ success: true, data: rows });
}));

router.post("/tickets/:ticketId/messages", asyncHandler(async (req, res) => {
  const msg = String(req.body?.message || "").trim();
  if (msg.length < 1 || msg.length > 4000) {
    return res.status(400).json({ success: false, error: "Message must be between 1 and 4000 characters." });
  }
  const { rows: ticketRows } = await query(
    `select id from support_tickets
      where id = $1 and (requester_user_id = $2 or buyer_id = $2)
      limit 1`,
    [req.params.ticketId, req.auth.profile.id],
  );
  if (!ticketRows.length) {
    return res.status(404).json({ success: false, error: "Support ticket not found." });
  }
  const profile = req.auth.profile;
  const { rows } = await query(
    `insert into support_ticket_messages (ticket_id, author_type, author_name, message, is_internal)
     values ($1, 'user', $2, $3, false)
     returning id, author_type, author_name, message, created_at`,
    [req.params.ticketId, profile.full_name || profile.email || "Customer", msg],
  );
  await query(
    `update support_tickets
        set status = case when status in ('resolved', 'closed') then 'open' else status end,
            last_activity_at = now(),
            updated_at = now()
      where id = $1`,
    [req.params.ticketId],
  );
  notifySupportMessageToTelegram({
    kind: "T",
    id: req.params.ticketId,
    senderLabel: profile.full_name || profile.phone || "Customer",
    message: msg,
  }).catch(() => {});
  return res.status(201).json({ success: true, data: rows[0] });
}));

router.post("/account-deletion", asyncHandler(async (req, res) => {
  const profile = req.auth.profile;
  const reason = String(req.body?.reason || "").trim();
  const subject = "Account deletion request";
  const description = [
    "The signed-in user requested immediate account deactivation and personal-profile anonymization.",
    "Access was disabled immediately. Required order, payment, tax, dispute, and support records remain available for legal and reconciliation purposes.",
    `User email: ${profile.email || "not provided"}`,
    `User phone: ${profile.phone || "not provided"}`,
    reason ? `User note: ${reason}` : null,
    "Any remaining wallet or settlement balance must be resolved by customer care; the balance and ledger were not removed.",
  ].filter(Boolean).join("\n");

  const result = await withTransaction(async (client) => {
    const wallet = await client.query(
      "select current_balance from wallets where user_id=$1 limit 1 for update",
      [profile.id],
    );
    const followUpRequired = Number(wallet.rows[0]?.current_balance || 0) > 0;
    const ticketStatus = followUpRequired ? "open" : "resolved";
    const { rows: openTickets } = await client.query(
      `select id, ticket_number from support_tickets
       where requester_user_id=$1 and category='account_deletion'
         and status not in ('resolved','closed')
       order by created_at desc limit 1 for update`,
      [profile.id],
    );
    let ticket = openTickets[0];
    if (ticket) {
      const updated = await client.query(
        `update support_tickets
         set status=$2,
             resolution_note=case when $2='resolved' then 'Account access disabled and profile anonymized immediately.' else null end,
             resolved_at=case when $2='resolved' then now() else null end,
             scheduled_deletion_at=null, deletion_cooling_off_until=null,
             updated_at=now(), last_activity_at=now()
         where id=$1 returning id, ticket_number`,
        [ticket.id, ticketStatus],
      );
      ticket = updated.rows[0];
    } else {
      const inserted = await client.query(
        `insert into support_tickets (
           requester_user_id, requester_name, requester_email, requester_phone,
           category, priority, status, subject, description, assigned_to,
           resolved_at, resolution_note
         )
         values ($1,$2,$3,$4,'account_deletion','high',$5,$6,$7,'customer-care',
           case when $5='resolved' then now() else null end,
           case when $5='resolved' then 'Account access disabled and profile anonymized immediately.' else null end)
         returning id, ticket_number`,
        [profile.id, profile.full_name || null, profile.email || null, profile.phone || null, ticketStatus, subject, description],
      );
      ticket = inserted.rows[0];
    }

    await client.query(
      `insert into support_ticket_messages
        (ticket_id, author_type, author_name, message, is_internal)
       values ($1,'user',$2,$3,false)`,
      [ticket.id, profile.full_name || profile.email || "BlipOut user", description],
    );
    await anonymizeUserProfile(client, profile.id);
    return {
      deleted: true,
      deletedAt: new Date().toISOString(),
      ticketNumber: ticket.ticket_number,
      followUpRequired,
    };
  });

  return res.json({ success: true, data: result });
}));

router.post("/account-deletion/cancel", asyncHandler(async (req, res) => {
  const profile = req.auth.profile;
  const { rows } = await query(
    `
      update support_tickets
      set status = 'closed',
          resolution_note = 'Cancelled by the signed-in user during the 48-hour cooling-off window.',
          deletion_cancelled_at = now(),
          scheduled_deletion_at = null,
          updated_at = now(),
          last_activity_at = now()
      where requester_user_id = $1
        and category = 'account_deletion'
        and deletion_cancelled_at is null
        and coalesce(deletion_cooling_off_until, now()) >= now()
        and status not in ('resolved','closed')
      returning *
    `,
    [profile.id],
  );

  if (!rows.length) {
    return res.status(404).json({
      success: false,
      error: "No cancellable deletion request was found.",
    });
  }

  await query(
    `insert into support_ticket_messages
      (ticket_id, author_type, author_name, message, is_internal)
     values ($1,'user',$2,$3,false)`,
    [
      rows[0].id,
      profile.full_name || profile.email || "BlipOut user",
      "The user cancelled this account deletion request during the cooling-off window.",
    ],
  );

  return res.json({ success: true, data: rows[0] });
}));

export default router;
