import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";

const router = Router();
const sessions = new Map();
const loginAttempts = new Map();
const SESSION_TTL_MS = 8 * 3600 * 1000;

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
  const session = sessions.get(token);
  if (session._exp <= Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ success: false, error: "Session expired" });
  }
  req.careSession = session;
  return next();
}

function recordLoginFailure(ip) {
  const current = loginAttempts.get(ip) || { count: 0, firstAt: Date.now(), lockedUntil: 0 };
  const withinWindow = Date.now() - current.firstAt < 15 * 60 * 1000;
  const next = withinWindow
    ? { ...current, count: current.count + 1 }
    : { count: 1, firstAt: Date.now(), lockedUntil: 0 };
  if (next.count >= 10) {
    next.lockedUntil = Date.now() + 30 * 60 * 1000;
  }
  loginAttempts.set(ip, next);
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
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const attempt = loginAttempts.get(ip);
  if (attempt?.lockedUntil && attempt.lockedUntil > Date.now()) {
    return res.status(429).json({ success: false, error: "Too many failed attempts. Try again later." });
  }

  const { username, password } = req.body || {};
  const normalizedUsername = String(username || "").trim().toLowerCase();
  const staff = await query(
    `select id, username, display_name, password_hash
     from portal_staff
     where panel='customer_care' and username=$1 and is_active=true`,
    [normalizedUsername],
  );

  let sessionUser = null;
  if (staff.rows.length) {
    const row = staff.rows[0];
    const valid = await bcrypt.compare(String(password || ""), row.password_hash);
    if (valid) {
      sessionUser = {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        panel: "customer_care",
      };
      await query("update portal_staff set last_login_at=now(), updated_at=now() where id=$1", [row.id]);
    }
  }

  if (!sessionUser && normalizedUsername === env.customerCareUsername) {
    const valid = await bcrypt.compare(String(password || ""), env.customerCarePasswordHash);
    if (valid) {
      sessionUser = {
        username: env.customerCareUsername,
        displayName: "Legacy Care Admin",
        panel: "customer_care",
      };
    }
  }

  if (!sessionUser) {
    recordLoginFailure(ip);
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }
  loginAttempts.delete(ip);
  const token = randomUUID();
  sessions.set(token, { ...sessionUser, at: Date.now(), _exp: Date.now() + SESSION_TTL_MS });
  res.cookie("blipout_care", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 8 * 3600 * 1000,
  });
  if (wantsHtml(req)) {
    return res.redirect(303, "/customer-care/panel?signedIn=1");
  }
  return res.json({ success: true, data: { token, phone: env.customerCarePhone, user: sessionUser } });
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
      user: req.careSession,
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
    [req.params.ticketId, req.careSession.displayName || req.careSession.username, message, Boolean(isInternal)],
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

router.get("/customers/:userId/orders", async (req, res) => {
  const { rows } = await query(
    `select o.id, o.order_number, o.status, o.payment_status,
            o.grand_total as total_amount, o.created_at,
            s.business_name as store_name
     from orders o
     join stores s on s.id = o.store_id
     where o.user_id = $1
     order by o.created_at desc
     limit 30`,
    [req.params.userId],
  );
  res.json({ success: true, data: rows });
});

router.get("/disputes", async (req, res) => {
  const { rows } = await query(
    `select
       d.id,
       d.order_id,
       d.dispute_type,
       coalesce(d.reason, d.dispute_type) as reason,
       d.description,
       d.status,
       d.refund_amount,
       d.resolution_summary,
       d.admin_notes,
       d.resolved_at,
       d.created_at,
       o.order_number,
       o.grand_total,
       p.full_name as customer_name,
       p.email as customer_email,
       s.business_name as store_name
     from disputes d
     join orders o on o.id=d.order_id
     join profiles p on p.id=d.raised_by_user_id
     left join stores s on s.id=o.store_id
     where d.deleted_at is null
     order by
       case lower(d.status) when 'opened' then 1 when 'open' then 1 when 'under_review' then 2 else 3 end,
       d.created_at desc
     limit 100`,
  );
  res.json({ success: true, data: rows });
});

router.patch("/disputes/:disputeId", async (req, res) => {
  const status = String(req.body?.status || "under_review").trim().toLowerCase();
  const allowed = new Set(["opened", "open", "under_review", "resolved_customer", "resolved_vendor", "refunded", "closed"]);
  if (!allowed.has(status)) {
    return res.status(400).json({ success: false, error: "Invalid dispute status" });
  }
  const { rows } = await query(
    `update disputes
     set status=$2,
         admin_notes=coalesce($3, admin_notes),
         resolution_summary=coalesce($4, resolution_summary),
         resolved_at=case when $2 in ('resolved_customer','resolved_vendor','refunded','closed') then coalesce(resolved_at, now()) else resolved_at end,
         updated_at=now()
     where id=$1 and deleted_at is null
     returning *`,
    [
      req.params.disputeId,
      status,
      req.body?.adminNotes || null,
      req.body?.resolutionSummary || null,
    ],
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Dispute not found" });
  }
  res.json({ success: true, data: rows[0] });
});

export default router;
