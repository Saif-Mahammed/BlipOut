import { Router } from "express";
import { query } from "../db/pool.js";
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

  return res.status(201).json({ success: true, data: rows[0] });
}));

router.post("/account-deletion", asyncHandler(async (req, res) => {
  const profile = req.auth.profile;
  const role = profile.default_role || "customer";
  const reason = String(req.body?.reason || "").trim();
  const coolingOffUntil = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const subject = "Account deletion request";
  const description = [
    "The signed-in user requested account deletion from the BlipOut delete account page.",
    "Deletion is scheduled after a 48-hour cooling-off period unless the user cancels the request.",
    `Cooling-off ends at: ${coolingOffUntil.toISOString()}`,
    `Account role: ${role}`,
    `User email: ${profile.email || "not provided"}`,
    `User phone: ${profile.phone || "not provided"}`,
    reason ? `User note: ${reason}` : null,
    "Customer care must verify identity and process deletion according to BlipOut retention, payment, dispute, tax, safety, and legal obligations.",
  ].filter(Boolean).join("\n");

  const existing = await query(
    `select *
     from support_tickets
     where requester_user_id=$1
       and category='account_deletion'
       and deletion_cancelled_at is null
       and status not in ('resolved','closed')
     order by created_at desc
     limit 1`,
    [profile.id],
  );

  if (existing.rowCount) {
    return res.json({ success: true, data: existing.rows[0] });
  }

  const walletResult = await query(
    "select current_balance from wallets where user_id = $1 limit 1",
    [profile.id],
  );
  if (Number(walletResult.rows[0]?.current_balance || 0) > 0) {
    return res.status(409).json({
      success: false,
      error: "Wallet balance must be refunded or spent before account deletion can be scheduled.",
    });
  }

  const { rows } = await query(
    `insert into support_tickets (
       requester_user_id, requester_name, requester_email, requester_phone,
       category, priority, status, subject, description, assigned_to,
       scheduled_deletion_at, deletion_cooling_off_until
     )
     values ($1,$2,$3,$4,'account_deletion','high','open',$5,$6,'customer-care',$7,$8)
     returning *`,
    [
      profile.id,
      profile.full_name || null,
      profile.email || null,
      profile.phone || null,
      subject,
      description,
      coolingOffUntil,
      coolingOffUntil,
    ],
  );

  await query(
    `insert into support_ticket_messages
      (ticket_id, author_type, author_name, message, is_internal)
     values ($1,'user',$2,$3,false)`,
    [rows[0].id, profile.full_name || profile.email || "BlipOut user", description],
  );

  return res.status(201).json({ success: true, data: rows[0] });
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
