import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";

const router = Router();
const sessions = new Map();

export function esc(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function requireConfigured(req, res, next) {
  if (!env.adminPanelPasswordHash) {
    return res.status(503).json({
      success: false,
      error: "Admin panel not configured",
    });
  }
  return next();
}

function requireSession(req, res, next) {
  const token = req.cookies?.blipout_admin || req.headers["x-admin-token"];
  if (!token || !sessions.has(token)) {
    if (!req.originalUrl.startsWith("/blipout-admin/api") && req.accepts("html")) {
      return res.redirect("/blipout-admin/panel");
    }
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }
  return next();
}

router.use(requireConfigured);

router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (username !== env.adminPanelUsername) {
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }
  const valid = await bcrypt.compare(String(password || ""), env.adminPanelPasswordHash);
  if (!valid) {
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }
  const token = randomUUID();
  sessions.set(token, { at: Date.now() });
  res.cookie("blipout_admin", token, {
    httpOnly: true,
    sameSite: "strict",
    maxAge: 8 * 3600 * 1000,
  });
  return res.json({ success: true, token });
});

router.post("/logout", (req, res) => {
  const token = req.cookies?.blipout_admin;
  if (token) sessions.delete(token);
  res.clearCookie("blipout_admin");
  res.json({ success: true });
});

router.use(requireSession);

router.get("/stats", async (req, res) => {
  const [u, s, o, rev, t, d] = await Promise.all([
    query("select count(*)::int as n from profiles"),
    query("select count(*)::int as n from stores"),
    query("select count(*)::int as n from orders where created_at > now() - interval '24 hours'"),
    query("select coalesce(sum(grand_total),0) as n from orders where status!='cancelled' and created_at > now() - interval '24 hours'"),
    query("select count(*)::int as n from profiles where default_role='thela_vendor' and is_broadcasting=true"),
    query("select count(*)::int as n from disputes where status in ('open','opened')"),
  ]);
  res.json({
    success: true,
    data: {
      totalUsers: u.rows[0].n,
      totalStores: s.rows[0].n,
      ordersToday: o.rows[0].n,
      revenueToday: Number(rev.rows[0].n),
      activeThelasNow: t.rows[0].n,
      openDisputes: d.rows[0].n,
    },
  });
});

router.get("/users", async (req, res) => {
  const params = [];
  const conds = [];
  if (req.query.search) {
    params.push(`%${req.query.search}%`);
    conds.push(`(full_name ilike $${params.length} or email ilike $${params.length})`);
  }
  if (req.query.role) {
    params.push(req.query.role);
    conds.push(`default_role=$${params.length}`);
  }
  const where = conds.length ? `where ${conds.join(" and ")}` : "";
  params.push(50, (Number(req.query.page || 1) - 1) * 50);
  const { rows } = await query(
    `select id,full_name,email,default_role,email_verified,created_at,subscription_status,is_broadcasting from profiles ${where} order by created_at desc limit $${params.length - 1} offset $${params.length}`,
    params,
  );
  res.json({ success: true, data: rows });
});

router.get("/stores", async (req, res) => {
  const params = [];
  const where = req.query.status
    ? (params.push(req.query.status), "where s.onboarding_status=$1")
    : "";
  const { rows } = await query(
    `select s.id,s.business_name,s.onboarding_status,s.is_active,p.full_name as owner_name,p.email as owner_email,count(distinct o.id)::int as total_orders,coalesce(sum(o.grand_total),0) as total_revenue from stores s join profiles p on p.id=s.owner_user_id left join orders o on o.store_id=s.id and o.status!='cancelled' ${where} group by s.id,p.full_name,p.email order by s.created_at desc`,
    params,
  );
  res.json({ success: true, data: rows });
});

router.patch("/stores/:storeId/status", async (req, res) => {
  const { status } = req.body;
  await query("update stores set onboarding_status=$1, is_active=$2 where id=$3", [
    status,
    status === "approved",
    req.params.storeId,
  ]);
  res.json({ success: true });
});

router.get("/orders", async (req, res) => {
  const params = [];
  const conds = [];
  if (req.query.status) {
    params.push(req.query.status);
    conds.push(`o.status=$${params.length}`);
  }
  if (req.query.date) {
    params.push(req.query.date);
    conds.push(`o.created_at::date=$${params.length}::date`);
  }
  const where = conds.length ? `where ${conds.join(" and ")}` : "";
  params.push(50, (Number(req.query.page || 1) - 1) * 50);
  const { rows } = await query(
    `select o.id,o.order_number,o.status,o.grand_total,o.created_at,o.pickup_photo_url,o.dropoff_photo_url,s.business_name as store_name,p.full_name as customer_name from orders o join stores s on s.id=o.store_id join profiles p on p.id=o.user_id ${where} order by o.created_at desc limit $${params.length - 1} offset $${params.length}`,
    params,
  );
  res.json({ success: true, data: rows });
});

router.get("/transactions", async (req, res) => {
  const offset = (Number(req.query.page || 1) - 1) * 50;
  const { rows } = await query(
    "select wt.*,p.full_name,p.email from wallet_transactions wt join profiles p on p.id=wt.user_id order by wt.created_at desc limit 50 offset $1",
    [offset],
  );
  res.json({ success: true, data: rows });
});

router.get("/disputes", async (req, res) => {
  const { rows } = await query(
    "select d.*,p.full_name as reporter_name,o.order_number from disputes d join profiles p on p.id=d.reporter_id join orders o on o.id=d.order_id order by d.created_at desc limit 100",
  );
  res.json({ success: true, data: rows });
});

router.get("/subscriptions", async (req, res) => {
  const { rows } = await query(
    "select ts.*,p.full_name,p.email from thela_subscriptions ts join profiles p on p.id=ts.user_id order by ts.created_at desc limit 100",
  );
  res.json({ success: true, data: rows });
});

router.post("/delivery-partners", async (req, res) => {
  const { fullName, email, password, phone } = req.body || {};
  if (!fullName || !email || !password) {
    return res.status(400).json({ success: false, error: "fullName, email, password required" });
  }
  const exists = await query("select id from profiles where email=$1", [
    email.toLowerCase(),
  ]);
  if (exists.rows.length) {
    return res.status(409).json({ success: false, error: "Email already registered" });
  }
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await query(
    "insert into profiles (full_name,email,password_hash,default_role,auth_provider,email_verified,phone) values ($1,$2,$3,'local_mobility_provider','local',true,$4) returning id,full_name,email,default_role",
    [fullName, email.toLowerCase(), hash, phone || null],
  );
  return res.status(201).json({ success: true, data: rows[0] });
});

router.patch("/users/:userId/suspend", async (req, res) => {
  await query("update profiles set is_active=false where id=$1", [req.params.userId]);
  res.json({ success: true });
});

export default router;
