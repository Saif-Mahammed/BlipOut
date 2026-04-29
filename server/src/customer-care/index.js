import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";

const router = Router();
const sessions = new Map();

const TICKET_STATUSES = new Set(["open", "pending", "waiting_customer", "resolved", "closed"]);
const TICKET_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);

function requireConfigured(req, res, next) {
  if (!env.customerCarePasswordHash) {
    return res.status(503).json({
      success: false,
      error: "Customer care panel not configured",
    });
  }
  return next();
}

function requireSession(req, res, next) {
  const token = req.cookies?.blipout_care || req.headers["x-care-token"];
  if (!token || !sessions.has(token)) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }
  req.careSession = sessions.get(token);
  return next();
}

function wantsHtml(req) {
  return !req.is("application/json") && req.accepts("html");
}

function normalizeStatus(value, fallback = "open") {
  const next = String(value || fallback).trim().toLowerCase();
  return TICKET_STATUSES.has(next) ? next : fallback;
}

function normalizePriority(value, fallback = "normal") {
  const next = String(value || fallback).trim().toLowerCase();
  return TICKET_PRIORITIES.has(next) ? next : fallback;
}

function getPage(value) {
  const parsed = Number(value || 1);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 1;
}

router.use(requireConfigured);

router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (username !== env.customerCareUsername) {
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }

  const valid = await bcrypt.compare(String(password || ""), env.customerCarePasswordHash);
  if (!valid) {
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }

  const token = randomUUID();
  sessions.set(token, { username, at: Date.now() });
  res.cookie("blipout_care", token, {
    httpOnly: true,
    sameSite: "strict",
    maxAge: 8 * 3600 * 1000,
  });
  if (wantsHtml(req)) {
    return res.redirect(303, "/customer-care/panel?signedIn=1");
  }
  return res.json({ success: true, data: { token, phone: env.customerCarePhone } });
});

router.post("/logout", (req, res) => {
  const token = req.cookies?.blipout_care;
  if (token) sessions.delete(token);
  res.clearCookie("blipout_care");
  res.json({ success: true });
});

router.use(requireSession);

router.get("/config", (req, res) => {
  res.json({
    success: true,
    data: {
      phone: env.customerCarePhone,
      statuses: [...TICKET_STATUSES],
      priorities: [...TICKET_PRIORITIES],
    },
  });
});

router.get("/stats", async (req, res) => {
  const [counts, urgent, today, waiting] = await Promise.all([
    query("select status, count(*)::int as n from support_tickets group by status"),
    query("select count(*)::int as n from support_tickets where priority='urgent' and status not in ('resolved','closed')"),
    query("select count(*)::int as n from support_tickets where created_at::date=now()::date"),
    query("select count(*)::int as n from support_tickets where status='waiting_customer'"),
  ]);

  res.json({
    success: true,
    data: {
      byStatus: Object.fromEntries(counts.rows.map((row) => [row.status, row.n])),
      urgentOpen: urgent.rows[0]?.n || 0,
      createdToday: today.rows[0]?.n || 0,
      waitingCustomer: waiting.rows[0]?.n || 0,
      phone: env.customerCarePhone,
    },
  });
});

router.get("/tickets", async (req, res) => {
  const params = [];
  const conds = [];
  const page = getPage(req.query.page);
  const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);

  if (req.query.status && req.query.status !== "all") {
    params.push(normalizeStatus(req.query.status));
    conds.push(`t.status=$${params.length}`);
  }

  if (req.query.priority && req.query.priority !== "all") {
    params.push(normalizePriority(req.query.priority));
    conds.push(`t.priority=$${params.length}`);
  }

  if (req.query.search) {
    params.push(`%${req.query.search}%`);
    conds.push(`(
      t.ticket_number ilike $${params.length} or
      t.subject ilike $${params.length} or
      t.requester_name ilike $${params.length} or
      t.requester_email ilike $${params.length} or
      t.requester_phone ilike $${params.length}
    )`);
  }

  const where = conds.length ? `where ${conds.join(" and ")}` : "";
  params.push(limit, (page - 1) * limit);

  const { rows } = await query(
    `select
       t.*,
       p.full_name as profile_name,
       p.email as profile_email,
       d.status as dispute_status,
       o.order_number,
       s.business_name as store_name
     from support_tickets t
     left join profiles p on p.id=t.requester_user_id
     left join disputes d on d.id=t.dispute_id
     left join orders o on o.id=t.order_id
     left join stores s on s.id=t.store_id
     ${where}
     order by
       case t.priority when 'urgent' then 1 when 'high' then 2 when 'normal' then 3 else 4 end,
       t.last_activity_at desc
     limit $${params.length - 1} offset $${params.length}`,
    params,
  );

  res.json({ success: true, data: rows });
});

router.post("/tickets", async (req, res) => {
  const body = req.body || {};
  if (!body.subject || !body.description) {
    return res.status(400).json({
      success: false,
      error: "subject and description required",
    });
  }

  const { rows } = await query(
    `insert into support_tickets (
       requester_user_id, requester_name, requester_email, requester_phone,
       dispute_id, order_id, store_id, category, priority, status, subject, description,
       assigned_to
     )
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     returning *`,
    [
      body.requesterUserId || null,
      body.requesterName || null,
      body.requesterEmail || null,
      body.requesterPhone || null,
      body.disputeId || null,
      body.orderId || null,
      body.storeId || null,
      body.category || "general",
      normalizePriority(body.priority),
      normalizeStatus(body.status),
      body.subject,
      body.description,
      body.assignedTo || req.careSession.username,
    ],
  );

  await query(
    "insert into support_ticket_messages (ticket_id, author_type, author_name, message, is_internal) values ($1,'agent',$2,$3,true)",
    [rows[0].id, req.careSession.username, `Ticket created: ${body.description}`],
  );

  res.status(201).json({ success: true, data: rows[0] });
});

router.get("/tickets/:ticketId", async (req, res) => {
  const [ticket, messages] = await Promise.all([
    query(
      `select t.*, p.full_name as profile_name, p.email as profile_email,
        d.status as dispute_status, o.order_number, s.business_name as store_name
       from support_tickets t
       left join profiles p on p.id=t.requester_user_id
       left join disputes d on d.id=t.dispute_id
       left join orders o on o.id=t.order_id
       left join stores s on s.id=t.store_id
       where t.id=$1`,
      [req.params.ticketId],
    ),
    query(
      "select * from support_ticket_messages where ticket_id=$1 order by created_at asc",
      [req.params.ticketId],
    ),
  ]);

  if (!ticket.rows.length) {
    return res.status(404).json({ success: false, error: "Ticket not found" });
  }

  res.json({
    success: true,
    data: {
      ticket: ticket.rows[0],
      messages: messages.rows,
    },
  });
});

router.patch("/tickets/:ticketId", async (req, res) => {
  const body = req.body || {};
  const fields = [];
  const values = [];

  if (typeof body.status !== "undefined") {
    values.push(normalizeStatus(body.status));
    fields.push(`status=$${values.length}`);
    if (["resolved", "closed"].includes(normalizeStatus(body.status))) {
      fields.push("resolved_at=coalesce(resolved_at, now())");
    }
  }
  if (typeof body.priority !== "undefined") {
    values.push(normalizePriority(body.priority));
    fields.push(`priority=$${values.length}`);
  }
  if (typeof body.assignedTo !== "undefined") {
    values.push(body.assignedTo || null);
    fields.push(`assigned_to=$${values.length}`);
  }
  if (typeof body.resolutionNote !== "undefined") {
    values.push(body.resolutionNote || null);
    fields.push(`resolution_note=$${values.length}`);
  }

  if (!fields.length) {
    return res.status(400).json({ success: false, error: "No ticket fields supplied" });
  }

  fields.push("updated_at=now()", "last_activity_at=now()");
  values.push(req.params.ticketId);

  const { rows } = await query(
    `update support_tickets set ${fields.join(", ")} where id=$${values.length} returning *`,
    values,
  );

  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Ticket not found" });
  }

  res.json({ success: true, data: rows[0] });
});

router.post("/tickets/:ticketId/messages", async (req, res) => {
  const { message, isInternal } = req.body || {};
  if (!message) {
    return res.status(400).json({ success: false, error: "message required" });
  }

  const ticket = await query("select id from support_tickets where id=$1", [req.params.ticketId]);
  if (!ticket.rowCount) {
    return res.status(404).json({ success: false, error: "Ticket not found" });
  }

  const { rows } = await query(
    "insert into support_ticket_messages (ticket_id, author_type, author_name, message, is_internal) values ($1,'agent',$2,$3,$4) returning *",
    [req.params.ticketId, req.careSession.username, message, Boolean(isInternal)],
  );

  await query(
    "update support_tickets set last_activity_at=now(), updated_at=now() where id=$1",
    [req.params.ticketId],
  );

  res.status(201).json({ success: true, data: rows[0] });
});

router.get("/customers/search", async (req, res) => {
  const search = String(req.query.q || "").trim();
  if (search.length < 2) {
    return res.json({ success: true, data: [] });
  }

  const { rows } = await query(
    `select id, full_name, email, phone, default_role, created_at
     from profiles
     where full_name ilike $1 or email ilike $1 or phone ilike $1
     order by created_at desc
     limit 20`,
    [`%${search}%`],
  );

  res.json({ success: true, data: rows });
});

export default router;
