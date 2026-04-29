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
  const subject = "Account deletion request";
  const description = [
    "The signed-in user requested account deletion from the BlipOut delete account page.",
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
       and status not in ('resolved','closed')
     order by created_at desc
     limit 1`,
    [profile.id],
  );

  if (existing.rowCount) {
    return res.json({ success: true, data: existing.rows[0] });
  }

  const { rows } = await query(
    `insert into support_tickets (
       requester_user_id, requester_name, requester_email, requester_phone,
       category, priority, status, subject, description, assigned_to
     )
     values ($1,$2,$3,$4,'account_deletion','high','open',$5,$6,'customer-care')
     returning *`,
    [
      profile.id,
      profile.full_name || null,
      profile.email || null,
      profile.phone || null,
      subject,
      description,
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

export default router;
