import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";

const router = Router();
const sessions = new Map();

const DATABASE_TABLES = {
  profiles: "Profiles",
  user_roles: "User roles",
  stores: "Stores",
  store_memberships: "Store memberships",
  products: "Products",
  orders: "Orders",
  order_items: "Order items",
  order_status_history: "Order status history",
  order_comments: "Order comments",
  order_proofs: "Order proofs",
  wallets: "Wallets",
  wallet_transactions: "Wallet transactions",
  payments: "Payments",
  disputes: "Disputes",
  dispute_messages: "Dispute messages",
  support_tickets: "Support tickets",
  support_ticket_messages: "Support ticket messages",
  portal_staff: "Portal staff",
  developer_updates: "Developer updates",
  developer_incidents: "Developer incidents",
  app_error_events: "Backend error events",
  reviews: "Reviews",
  favorites: "Favorites",
  delivery_partners: "Delivery partners",
  feature_flags: "Feature flags",
  app_settings: "App settings",
  fee_configurations: "Fee configurations",
  tax_configurations: "Tax configurations",
  thela_subscriptions: "Small Vendor access",
  thela_followers: "Small Vendor followers",
  thela_stop_requests: "Small Vendor stop requests",
  notification_log: "Notification log",
  push_subscriptions: "Push subscriptions",
  tnc_acceptances: "Terms acceptances",
  waitlist: "Waitlist",
};

const IMMUTABLE_DATABASE_COLUMNS = new Set([
  "id",
  "created_at",
  "password_hash",
  "gateway_txn_id",
  "razorpay_payment_id",
]);

function quoteIdentifier(identifier) {
  if (!/^[a-z_][a-z0-9_]*$/.test(identifier)) {
    throw new Error("Invalid database identifier");
  }
  return `"${identifier}"`;
}

function getDatabaseTable(tableName) {
  const normalized = String(tableName || "").trim();
  if (!Object.hasOwn(DATABASE_TABLES, normalized)) {
    return null;
  }
  return normalized;
}

function getSafeLimit(value, fallback = 50) {
  const parsed = Number(value || fallback);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.trunc(parsed), 1), 100);
}

function sanitizePatch(payload) {
  const source = payload && typeof payload === "object" && !Array.isArray(payload)
    ? payload
    : {};
  return Object.fromEntries(
    Object.entries(source).filter(([key]) => !IMMUTABLE_DATABASE_COLUMNS.has(key)),
  );
}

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

function wantsHtml(req) {
  return !req.is("application/json") && req.accepts("html");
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
  if (wantsHtml(req)) {
    return res.redirect(303, "/blipout-admin/panel?signedIn=1");
  }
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
  const [
    u,
    s,
    o,
    rev,
    t,
    d,
    pendingStores,
    activeOrders,
    deliveryPartners,
    supportTickets,
    urgentSupport,
    activeDeveloperIncidents,
    errors24h,
    staff,
  ] = await Promise.all([
    query("select count(*)::int as n from profiles"),
    query("select count(*)::int as n from stores"),
    query("select count(*)::int as n from orders where created_at > now() - interval '24 hours'"),
    query("select coalesce(sum(grand_total),0) as n from orders where status!='cancelled' and created_at > now() - interval '24 hours'"),
    query("select count(*)::int as n from profiles where default_role='thela_vendor' and is_broadcasting=true"),
    query("select count(*)::int as n from disputes where status in ('open','opened')"),
    query("select count(*)::int as n from stores where lower(coalesce(onboarding_status,'')) in ('pending','submitted','under_review')"),
    query("select count(*)::int as n from orders where lower(coalesce(status,'')) not in ('delivered','completed','cancelled')"),
    query("select count(*)::int as n from profiles where default_role='local_mobility_provider'"),
    query("select count(*)::int as n from support_tickets where status not in ('resolved','closed')"),
    query("select count(*)::int as n from support_tickets where priority='urgent' and status not in ('resolved','closed')"),
    query("select count(*)::int as n from developer_incidents where status!='resolved'"),
    query("select count(*)::int as n from app_error_events where created_at > now() - interval '24 hours'"),
    query("select count(*)::int as n from portal_staff where is_active=true"),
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
      pendingStores: pendingStores.rows[0].n,
      activeOrders: activeOrders.rows[0].n,
      deliveryPartners: deliveryPartners.rows[0].n,
      supportTickets: supportTickets.rows[0].n,
      urgentSupport: urgentSupport.rows[0].n,
      activeDeveloperIncidents: activeDeveloperIncidents.rows[0].n,
      errors24h: errors24h.rows[0].n,
      activeStaff: staff.rows[0].n,
    },
  });
});

router.get("/staff", async (req, res) => {
  const { rows } = await query(
    `select id, panel, username, display_name, is_active, last_login_at, created_at
     from portal_staff
     order by panel asc, created_at desc`,
  );
  res.json({ success: true, data: rows });
});

router.post("/staff", async (req, res) => {
  const { panel, username, displayName, password } = req.body || {};
  const normalizedPanel = String(panel || "").trim();
  const normalizedUsername = String(username || "").trim().toLowerCase();
  if (!["customer_care", "developer"].includes(normalizedPanel)) {
    return res.status(400).json({ success: false, error: "panel must be customer_care or developer" });
  }
  if (!normalizedUsername || !displayName || !password) {
    return res.status(400).json({ success: false, error: "username, displayName, and password required" });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ success: false, error: "password must be at least 8 characters" });
  }
  const hash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await query(
      `insert into portal_staff (panel, username, display_name, password_hash, created_by)
       values ($1,$2,$3,$4,$5)
       returning id, panel, username, display_name, is_active, created_at`,
      [normalizedPanel, normalizedUsername, displayName, hash, env.adminPanelUsername],
    );
    return res.status(201).json({ success: true, data: rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ success: false, error: "username already exists" });
    }
    throw error;
  }
});

router.patch("/staff/:staffId", async (req, res) => {
  const body = req.body || {};
  const fields = [];
  const values = [];
  if (typeof body.isActive !== "undefined") {
    values.push(Boolean(body.isActive));
    fields.push(`is_active=$${values.length}`);
  }
  if (typeof body.password !== "undefined" && body.password) {
    if (String(body.password).length < 8) {
      return res.status(400).json({ success: false, error: "password must be at least 8 characters" });
    }
    values.push(await bcrypt.hash(String(body.password), 12));
    fields.push(`password_hash=$${values.length}`);
  }
  if (!fields.length) {
    return res.status(400).json({ success: false, error: "No staff fields supplied" });
  }
  fields.push("updated_at=now()");
  values.push(req.params.staffId);
  const { rows } = await query(
    `update portal_staff set ${fields.join(", ")}
     where id=$${values.length}
     returning id, panel, username, display_name, is_active, last_login_at, created_at`,
    values,
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Staff account not found" });
  }
  res.json({ success: true, data: rows[0] });
});

router.post("/developer-updates", async (req, res) => {
  const body = req.body || {};
  if (!body.title || !body.body) {
    return res.status(400).json({ success: false, error: "title and body required" });
  }
  const priority = ["low", "normal", "high", "critical"].includes(String(body.priority || "").toLowerCase())
    ? String(body.priority).toLowerCase()
    : "normal";
  const { rows } = await query(
    `insert into developer_updates (title, body, priority, published_by)
     values ($1,$2,$3,$4)
     returning *`,
    [body.title, body.body, priority, body.publishedBy || "BlipOut Admin"],
  );
  res.status(201).json({ success: true, data: rows[0] });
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
    `select
       id,
       case when deleted_at is null then full_name else 'Deleted user' end as full_name,
       case when deleted_at is null then email::text else 'deleted+' || id::text || '@deleted.blipout.local' end as email,
       case when deleted_at is null then phone else null end as phone,
       default_role,
       email_verified,
       is_active,
       deleted_at,
       created_at,
       subscription_status,
       is_broadcasting
     from profiles ${where}
     order by deleted_at nulls first, created_at desc
     limit $${params.length - 1} offset $${params.length}`,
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

router.get("/database/tables", async (req, res) => {
  res.json({
    success: true,
    data: Object.entries(DATABASE_TABLES).map(([name, label]) => ({ name, label })),
  });
});

router.get("/database/:table", async (req, res) => {
  const table = getDatabaseTable(req.params.table);
  if (!table) {
    return res.status(404).json({ success: false, error: "Table is not available" });
  }

  const limit = getSafeLimit(req.query.limit);
  const page = Math.max(Number(req.query.page || 1), 1);
  const offset = (page - 1) * limit;
  const tableIdentifier = quoteIdentifier(table);
  const columnsResult = await query(
    "select column_name from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position",
    [table],
  );
  if (!columnsResult.rows.length) {
    return res.status(404).json({ success: false, error: "Table does not exist" });
  }
  const columns = columnsResult.rows.map((row) => row.column_name);
  const orderBy = columns.includes("id")
    ? " order by id desc"
    : columns.includes("created_at")
      ? " order by created_at desc"
      : "";
  const [{ rows }, countResult] = await Promise.all([
    query(`select * from ${tableIdentifier}${orderBy} limit $1 offset $2`, [limit, offset]),
    query(`select count(*)::int as n from ${tableIdentifier}`),
  ]);

  return res.json({
    success: true,
    data: {
      table,
      label: DATABASE_TABLES[table],
      page,
      limit,
      total: countResult.rows[0]?.n || 0,
      columns,
      rows,
    },
  });
});

router.patch("/database/:table/:id", async (req, res) => {
  const table = getDatabaseTable(req.params.table);
  if (!table) {
    return res.status(404).json({ success: false, error: "Table is not available" });
  }

  const patch = sanitizePatch(req.body?.fields);
  const entries = Object.entries(patch);
  if (!entries.length) {
    return res.status(400).json({
      success: false,
      error: "No editable fields supplied",
    });
  }

  const tableIdentifier = quoteIdentifier(table);
  const assignments = entries.map(([key], index) => (
    `${quoteIdentifier(key)}=$${index + 1}`
  ));
  const values = entries.map(([, value]) => value);
  values.push(req.params.id);

  const { rows } = await query(
    `update ${tableIdentifier} set ${assignments.join(", ")} where id=$${values.length} returning *`,
    values,
  );

  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Row not found" });
  }

  return res.json({ success: true, data: rows[0] });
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
  const { rows } = await query(
    `update profiles
     set is_active=false, updated_at=now()
     where id=$1 and deleted_at is null
     returning id, full_name, email, default_role, is_active, deleted_at`,
    [req.params.userId],
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Active user not found" });
  }
  res.json({ success: true, data: rows[0] });
});

router.delete("/users/:userId", async (req, res) => {
  const { rows } = await query(
    `update profiles
     set
       is_active=false,
       wallet_enabled=false,
       deleted_at=coalesce(deleted_at, now()),
       updated_at=now(),
       full_name='Deleted user',
       email=('deleted+' || id::text || '@deleted.blipout.local')::citext,
       phone=null,
       avatar_url=null,
       password_hash=null
     where id=$1
     returning id, full_name, email, default_role, is_active, deleted_at`,
    [req.params.userId],
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "User not found" });
  }
  res.json({ success: true, data: rows[0] });
});

export default router;
