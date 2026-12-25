import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "crypto";
import { createRequire } from "module";
import QRCode from "qrcode";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { withTransaction } from "../db/transaction.js";
import {
  getPlatformConfigRows,
  updatePlatformConfig,
} from "../services/platform-config-service.js";
import { previewPricing } from "../services/pricing-service.js";
import { resolveDispute } from "../services/dispute-service.js";
import {
  blocklistEntity,
  unblocklistEntity,
} from "../services/blocklist-service.js";
import { sendNotification } from "../services/notification-service.js";
import { sendSupportReply } from "../services/whatsapp-service.js";
import { AppError } from "../utils/app-error.js";
import { auditLog } from "../middleware/audit-log.js";

const router = Router();
const sessions = new Map();
const loginAttempts = new Map();
const ADMIN_SESSION_TTL_SECONDS = 8 * 3600;
const ADMIN_IP_ALLOWLIST_KEY = "admin:ip_allowlist";
const {
  generateSecret: generateTotpSecret,
  generateURI: generateTotpUri,
  verifySync: verifyTotpToken,
} = createRequire(import.meta.url)("otplib");

function adminSessionKey(token) {
  return `${env.redisPrefix}:admin_session:${token}`;
}

async function setAdminSession(token, data) {
  const redis = await ensureRedisConnection().catch(() => null);
  if (redis) {
    await redis.set(adminSessionKey(token), JSON.stringify(data), "EX", ADMIN_SESSION_TTL_SECONDS);
    return;
  }
  sessions.set(token, { ...data, _exp: Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000 });
}

async function getAdminSession(token) {
  const redis = await ensureRedisConnection().catch(() => null);
  if (redis) {
    const raw = await redis.get(adminSessionKey(token));
    return raw ? JSON.parse(raw) : null;
  }
  const session = sessions.get(token);
  if (!session) return null;
  if (session._exp <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

async function deleteAdminSession(token) {
  const redis = await ensureRedisConnection().catch(() => null);
  if (redis) {
    await redis.del(adminSessionKey(token));
    return;
  }
  sessions.delete(token);
}

function wrapAdminHandler(handler) {
  if (typeof handler !== "function" || handler.length === 4) {
    return handler;
  }

  return function adminHandler(req, res, next) {
    return Promise.resolve(handler(req, res, next)).catch(next);
  };
}

for (const method of ["get", "post", "patch", "delete"]) {
  const original = router[method].bind(router);
  router[method] = (path, ...handlers) => original(path, ...handlers.map(wrapAdminHandler));
}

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
  notifications: "Notifications",
  platform_config: "Platform config",
  config_audit_logs: "Config audit logs",
  blocklist_entries: "Blocklist entries",
  vendor_photos: "Vendor photos",
  financial_ledger: "Financial ledger",
  settlements: "Settlements",
  admin_audit_log: "Admin audit log",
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

function getRequestIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return forwarded[0] || req.ip || req.socket?.remoteAddress || "";
}

async function readAdminIpAllowlist() {
  const redis = await ensureRedisConnection().catch(() => null);
  if (!redis) {
    return null;
  }
  return redis.smembers(ADMIN_IP_ALLOWLIST_KEY);
}

async function addAdminIpAllowlistEntry(ipAddress) {
  const redis = await ensureRedisConnection().catch(() => null);
  if (!redis) {
    throw new AppError("Redis is required to manage the admin IP allowlist.", 503, "ADMIN_ALLOWLIST_REDIS_REQUIRED");
  }
  await redis.sadd(ADMIN_IP_ALLOWLIST_KEY, ipAddress);
}

async function removeAdminIpAllowlistEntry(ipAddress) {
  const redis = await ensureRedisConnection().catch(() => null);
  if (!redis) {
    throw new AppError("Redis is required to manage the admin IP allowlist.", 503, "ADMIN_ALLOWLIST_REDIS_REQUIRED");
  }
  await redis.srem(ADMIN_IP_ALLOWLIST_KEY, ipAddress);
}

async function requireAdminIpAllowlist(req, res, next) {
  try {
    const allowlist = await readAdminIpAllowlist();
    if (allowlist === null) {
      res.status(503).json({ success: false, error: "Admin panel unavailable: cannot verify IP allowlist." });
      return;
    }
    if (!allowlist.length || allowlist.includes(getRequestIp(req))) {
      next();
      return;
    }
    res.status(403).json({ success: false, error: "Admin access is not allowed from this IP." });
  } catch (error) {
    next(error);
  }
}

function requireSession(req, res, next) {
  const token = req.cookies?.blipout_admin || req.headers["x-admin-token"];
  Promise.resolve(token ? getAdminSession(token) : null)
    .then((session) => {
      if (!session) {
        if (!req.originalUrl.startsWith("/blipout-admin/api") && req.accepts("html")) {
          return res.redirect("/blipout-admin/panel");
        }
        return res.status(401).json({ success: false, error: "Unauthorized" });
      }
      req.adminSession = session;
      return next();
    })
    .catch(next);
}

function verifyAdminTotp(req) {
  if (!env.adminTotpSecret) {
    return true;
  }
  const token = String(req.body?.totp || req.body?.code || "").replace(/\s+/g, "");
  return Boolean(token && verifyTotpToken({ token, secret: env.adminTotpSecret })?.valid);
}

async function consumeAdminRecoveryCode(code) {
  const cleanCode = String(code || "").replace(/\s+/g, "");
  if (!cleanCode) return false;

  const { rows } = await query(
    `
      select id, code_hash
      from admin_recovery_codes
      where used_at is null
      order by created_at asc
      limit 50
    `,
  );

  for (const row of rows) {
    const matches = await bcrypt.compare(cleanCode, row.code_hash);
    if (!matches) continue;

    await query(
      "update admin_recovery_codes set used_at = now() where id = $1 and used_at is null",
      [row.id],
    );
    return true;
  }

  return false;
}

async function createAdminSession(res) {
  const token = randomUUID();
  await setAdminSession(token, { at: Date.now(), username: env.adminPanelUsername });
  res.cookie("blipout_admin", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: ADMIN_SESSION_TTL_SECONDS * 1000,
  });
  return token;
}

async function sendLoginSuccess(req, res) {
  const token = await createAdminSession(res);
  if (wantsHtml(req)) {
    return res.redirect(303, "/blipout-admin/panel?signedIn=1");
  }
  return res.json({ success: true, token });
}

async function requireTotpEnrollment(req, res) {
  if (!env.adminTotpSecret || verifyAdminTotp(req)) {
    return null;
  }

  if (await consumeAdminRecoveryCode(req.body?.recoveryCode || req.body?.code)) {
    return null;
  }

  if (env.adminTotpSecret) {
    return res.status(401).json({
      success: false,
      error: "Two-factor authentication code required.",
      requiresTotp: true,
    });
  }
  return null;
}

function normalizeTags(tags) {
  if (Array.isArray(tags)) return tags.map(String).map((tag) => tag.trim()).filter(Boolean);
  return String(tags || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function couponPayload(body = {}) {
  return {
    code: String(body.code || "").trim().toUpperCase(),
    discountType: body.discountType || body.discount_type || "fixed",
    discountValue: Number(body.discountValue ?? body.discount_value ?? 0),
    minOrderAmount: Number(body.minOrderAmount ?? body.min_order_amount ?? 0),
    maxDiscountAmount:
      body.maxDiscountAmount || body.max_discount_amount
        ? Number(body.maxDiscountAmount ?? body.max_discount_amount)
        : null,
    maxUses: body.maxUses ?? body.max_uses ?? null,
    validFrom: body.validFrom ?? body.valid_from ?? null,
    validUntil: body.validUntil ?? body.valid_until ?? null,
    applicableTo: body.applicableTo ?? body.applicable_to ?? "all",
    storeId: body.storeId ?? body.store_id ?? null,
    isActive: body.isActive ?? body.is_active ?? true,
  };
}

function assertCouponPayload(payload, partial = false) {
  if (!partial && !payload.code) {
    throw new AppError("Coupon code is required.", 400, "COUPON_CODE_REQUIRED");
  }
  if (!partial && !["percentage", "fixed"].includes(payload.discountType)) {
    throw new AppError("discountType must be percentage or fixed.", 400, "COUPON_TYPE_INVALID");
  }
  if (!partial && (!Number.isFinite(payload.discountValue) || payload.discountValue <= 0)) {
    throw new AppError("discountValue must be greater than 0.", 400, "COUPON_VALUE_INVALID");
  }
}

function wantsHtml(req) {
  return !req.is("application/json") && req.accepts("html");
}

router.use(requireConfigured);
router.use(requireAdminIpAllowlist);

router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const attempt = loginAttempts.get(ip);
  if (attempt?.lockedUntil && attempt.lockedUntil > Date.now()) {
    return res.status(429).json({ success: false, error: "Too many attempts. Try again later." });
  }
  function recordFailedAttempt() {
    const current = loginAttempts.get(ip) || { count: 0, firstAt: Date.now(), lockedUntil: 0 };
    const withinWindow = Date.now() - current.firstAt < 15 * 60 * 1000;
    const next = withinWindow
      ? { ...current, count: current.count + 1 }
      : { count: 1, firstAt: Date.now(), lockedUntil: 0 };
    if (next.count >= 5) {
      next.lockedUntil = Date.now() + 30 * 60 * 1000;
    }
    loginAttempts.set(ip, next);
  }
  if (username !== env.adminPanelUsername) {
    recordFailedAttempt();
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }
  const valid = await bcrypt.compare(String(password || ""), env.adminPanelPasswordHash);
  if (!valid) {
    recordFailedAttempt();
    return res.status(401).json({ success: false, error: "Invalid credentials" });
  }
  const totpGate = await requireTotpEnrollment(req, res);
  if (totpGate) {
    recordFailedAttempt();
    return totpGate;
  }
  loginAttempts.delete(ip);
  return sendLoginSuccess(req, res);
});

router.post("/logout", async (req, res) => {
  const token = req.cookies?.blipout_admin;
  if (token) await deleteAdminSession(token);
  res.clearCookie("blipout_admin");
  res.json({ success: true });
});

router.use(requireSession);

router.get("/security/ip-allowlist", async (req, res) => {
  const entries = await readAdminIpAllowlist();
  res.json({
    success: true,
    data: {
      entries: entries ?? [],
      currentIp: getRequestIp(req),
      failOpen: entries !== null && entries.length === 0,
      redisUnavailable: entries === null,
    },
  });
});

router.get("/security/recovery-codes", async (req, res) => {
  const { rows } = await query(
    "select count(*)::int as remaining from admin_recovery_codes where used_at is null",
  );
  res.json({ success: true, data: { remaining: rows[0]?.remaining || 0 } });
});

router.post("/security/recovery-codes", async (req, res) => {
  const codes = Array.from({ length: 8 }, () => randomBytes(6).toString("hex").toUpperCase());
  const hashes = await Promise.all(codes.map((code) => bcrypt.hash(code, 12)));

  await query("delete from admin_recovery_codes where used_at is null");
  for (const hash of hashes) {
    await query("insert into admin_recovery_codes (code_hash) values ($1)", [hash]);
  }

  res.status(201).json({
    success: true,
    data: {
      codes,
      remaining: codes.length,
    },
  });
});

router.post("/security/ip-allowlist", async (req, res) => {
  const ipAddress = String(req.body?.ipAddress || req.body?.ip || "").trim();
  if (!ipAddress) {
    throw new AppError("ipAddress is required.", 400, "ADMIN_IP_REQUIRED");
  }
  await addAdminIpAllowlistEntry(ipAddress);
  res.status(201).json({ success: true, data: { ipAddress } });
});

router.delete("/security/ip-allowlist", async (req, res) => {
  const ipAddress = String(req.body?.ipAddress || req.body?.ip || "").trim();
  if (!ipAddress) {
    throw new AppError("ipAddress is required.", 400, "ADMIN_IP_REQUIRED");
  }
  await removeAdminIpAllowlistEntry(ipAddress);
  res.json({ success: true, data: { ipAddress } });
});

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
    query("select count(*)::int as n from profiles where deleted_at is null"),
    query("select count(*)::int as n from stores where deleted_at is null"),
    query("select count(*)::int as n from orders where created_at > now() - interval '24 hours'"),
    query("select coalesce(sum(grand_total),0) as n from orders where status!='cancelled' and created_at > now() - interval '24 hours'"),
    query("select count(*)::int as n from profiles where default_role='thela_vendor' and is_broadcasting=true"),
    query("select count(*)::int as n from disputes where status in ('open','opened')"),
    query("select count(*)::int as n from stores where deleted_at is null and lower(coalesce(onboarding_status,'')) in ('pending','submitted','under_review')"),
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

router.get("/analytics/overview", async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days || 30), 1), 90);
  const [
    dailyOrders,
    dailyRevenue,
    statusBreakdown,
    topStores,
    dailySignups,
  ] = await Promise.all([
    query(
      `
        select d::date as date, count(o.id)::int as orders
        from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
        left join orders o on o.created_at::date=d::date
        group by d
        order by d
      `,
      [days],
    ),
    query(
      `
        select d::date as date, coalesce(sum(o.grand_total),0)::numeric as revenue
        from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
        left join orders o on o.created_at::date=d::date and o.status!='cancelled'
        group by d
        order by d
      `,
      [days],
    ),
    query("select status, count(*)::int as count from orders where created_at::date=current_date group by status"),
    query(
      `
        select s.business_name, count(o.id)::int as orders
        from stores s
        join orders o on o.store_id=s.id
        where s.deleted_at is null
          and o.created_at >= now() - ($1::int || ' days')::interval
        group by s.id, s.business_name
        order by orders desc
        limit 5
      `,
      [days],
    ),
    query(
      `
        select d::date as date, count(p.id)::int as signups
        from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
        left join profiles p on p.created_at::date=d::date and p.deleted_at is null
        group by d
        order by d
      `,
      [days],
    ),
  ]);
  res.json({
    success: true,
    data: {
      dailyOrders: dailyOrders.rows,
      dailyRevenue: dailyRevenue.rows,
      statusBreakdown: statusBreakdown.rows,
      topStores: topStores.rows,
      dailySignups: dailySignups.rows,
    },
  });
});

router.get("/2fa/setup", async (req, res) => {
  const secret = env.adminTotpSecret || generateTotpSecret();
  const otpauth = generateTotpUri({
    issuer: "BlipOut Admin",
    label: env.adminPanelUsername,
    secret,
  });
  const qrDataUrl = await QRCode.toDataURL(otpauth);
  res.json({
    success: true,
    data: {
      enrolled: Boolean(env.adminTotpSecret),
      secret: env.adminTotpSecret ? null : secret,
      otpauth,
      qrDataUrl,
    },
  });
});

router.post("/2fa/enroll", auditLog("create_2fa_enroll"), async (req, res) => {
  if (!env.adminTotpSecret) {
    return res.status(400).json({
      success: false,
      error: "Set ADMIN_TOTP_SECRET in server/.env, restart, then verify enrollment.",
    });
  }
  if (!verifyAdminTotp(req)) {
    return res.status(400).json({ success: false, error: "Invalid TOTP code." });
  }
  res.json({ success: true, data: { enrolled: true } });
});

router.get("/support/tickets", async (req, res) => {
  const { rows } = await query(
    `
      select t.*, p.full_name as customer_name, p.phone as customer_phone
      from support_tickets t
      left join profiles p on p.id=t.requester_user_id
      where ($1::text is null or t.status=$1)
      order by
        case t.status when 'open' then 1 when 'in_progress' then 2 when 'waiting_customer' then 3 else 4 end,
        t.created_at desc
      limit 100
    `,
    [req.query.status || null],
  );
  res.json({ success: true, data: rows });
});

router.get("/support/:ticketId", async (req, res) => {
  const [ticket, messages] = await Promise.all([
    query(
      "select t.*, p.full_name as customer_name, p.phone as customer_phone from support_tickets t left join profiles p on p.id=t.requester_user_id where t.id=$1",
      [req.params.ticketId],
    ),
    query("select * from support_ticket_messages where ticket_id=$1 order by created_at asc", [
      req.params.ticketId,
    ]),
  ]);
  res.json({ success: true, data: { ticket: ticket.rows[0] || null, messages: messages.rows } });
});

router.post("/support/:ticketId/reply", auditLog("create_support_ticketid_reply"), async (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) return res.status(400).json({ success: false, error: "message required" });
  const ticketResult = await query(
    "select t.*, p.phone as customer_phone from support_tickets t left join profiles p on p.id=t.requester_user_id where t.id=$1",
    [req.params.ticketId],
  );
  if (!ticketResult.rows.length) {
    return res.status(404).json({ success: false, error: "Ticket not found" });
  }
  const { rows } = await query(
    `
      insert into support_ticket_messages (ticket_id, author_type, author_name, message, is_internal)
      values ($1,'agent',$2,$3,false)
      returning *
    `,
    [req.params.ticketId, env.adminPanelUsername, message],
  );
  await query(
    "update support_tickets set status='waiting_customer', last_activity_at=now(), updated_at=now() where id=$1",
    [req.params.ticketId],
  );
  await sendSupportReply({
    phone: ticketResult.rows[0].customer_phone,
    ticketId: req.params.ticketId,
    message,
  }).catch((error) => console.warn("[admin:support-whatsapp]", error.message));
  res.status(201).json({ success: true, data: rows[0] });
});

router.patch("/support/:ticketId/status", auditLog("update_support_ticketid_status"), async (req, res) => {
  const allowed = new Set(["open", "in_progress", "waiting_customer", "resolved", "closed"]);
  const status = String(req.body?.status || "").trim().toLowerCase();
  if (!allowed.has(status)) return res.status(400).json({ success: false, error: "Invalid status" });
  const { rows } = await query(
    "update support_tickets set status=$2, updated_at=now() where id=$1 returning *",
    [req.params.ticketId, status],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.get("/coupons", async (req, res) => {
  const { rows } = await query("select * from coupons order by created_at desc limit 100");
  res.json({ success: true, data: rows });
});

router.post("/coupons", auditLog("create_coupons"), async (req, res) => {
  const payload = couponPayload(req.body);
  assertCouponPayload(payload);
  const { rows } = await query(
    `
      insert into coupons (
        code, discount_type, discount_value, min_order_amount, max_discount_amount, max_uses,
        valid_from, valid_until, applicable_to, store_id, is_active
      )
      values ($1,$2,$3,$4,$5,$6,coalesce($7::timestamptz, now()),coalesce($8::timestamptz, now() + interval '30 days'),$9,$10,$11)
      returning *
    `,
    [
      payload.code,
      payload.discountType,
      payload.discountValue,
      payload.minOrderAmount,
      payload.maxDiscountAmount,
      payload.maxUses,
      payload.validFrom,
      payload.validUntil,
      payload.applicableTo,
      payload.storeId,
      payload.isActive,
    ],
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.patch("/coupons/:id", auditLog("update_coupons_id"), async (req, res) => {
  const payload = couponPayload(req.body);
  const { rows } = await query(
    `
      update coupons
      set code=coalesce($2, code),
          discount_type=coalesce($3, discount_type),
          discount_value=coalesce($4, discount_value),
          min_order_amount=coalesce($5, min_order_amount),
          max_discount_amount=$6,
          max_uses=$7,
          valid_from=coalesce($8::timestamptz, valid_from),
          valid_until=coalesce($9::timestamptz, valid_until),
          applicable_to=coalesce($10, applicable_to),
          store_id=$11,
          is_active=coalesce($12, is_active),
          updated_at=now()
      where id=$1
      returning *
    `,
    [
      req.params.id,
      payload.code || null,
      payload.discountType || null,
      Number.isFinite(payload.discountValue) && payload.discountValue > 0 ? payload.discountValue : null,
      Number.isFinite(payload.minOrderAmount) ? payload.minOrderAmount : null,
      Number.isFinite(payload.maxDiscountAmount) ? payload.maxDiscountAmount : null,
      payload.maxUses,
      payload.validFrom,
      payload.validUntil,
      payload.applicableTo || null,
      payload.storeId,
      payload.isActive,
    ],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.delete("/coupons/:id", auditLog("delete_coupons_id"), async (req, res) => {
  const { rows } = await query(
    "delete from coupons where id=$1 and coalesce(uses_count,0)=0 returning id",
    [req.params.id],
  );
  if (!rows.length) {
    throw new AppError(
      "Coupons that have already been used can only be paused, not deleted.",
      409,
      "COUPON_ALREADY_USED",
    );
  }
  res.json({ success: true });
});

router.get("/community/posts", async (req, res) => {
  const { rows } = await query("select * from community_posts order by created_at desc limit 100");
  res.json({ success: true, data: rows });
});

router.post("/community/posts", auditLog("create_community_posts"), async (req, res) => {
  const { rows } = await query(
    `
      insert into community_posts (title, body, author_name, tags, image_url, is_published, moderation_status)
      values ($1,$2,$3,$4::text[],$5,$6,$7)
      returning *
    `,
    [
      req.body?.title,
      req.body?.body,
      req.body?.authorName || "BlipOut Team",
      normalizeTags(req.body?.tags),
      req.body?.imageUrl || null,
      req.body?.isPublished === true,
      req.body?.moderationStatus || (req.body?.isPublished === true ? "approved" : "pending"),
    ],
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.patch("/community/posts/:id", auditLog("update_community_posts_id"), async (req, res) => {
  const { rows } = await query(
    `
      update community_posts
      set title=coalesce($2,title),
          body=coalesce($3,body),
          author_name=coalesce($4,author_name),
          tags=coalesce($5::text[],tags),
          image_url=coalesce($6,image_url),
          is_published=coalesce($7,is_published),
          moderation_status=coalesce($8,moderation_status),
          updated_at=now()
      where id=$1
      returning *
    `,
    [
      req.params.id,
      req.body?.title || null,
      req.body?.body || null,
      req.body?.authorName || null,
      typeof req.body?.tags === "undefined" ? null : normalizeTags(req.body.tags),
      req.body?.imageUrl || null,
      typeof req.body?.isPublished === "undefined" ? null : req.body.isPublished === true,
      req.body?.moderationStatus || null,
    ],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.get("/config", async (req, res) => {
  const data = await getPlatformConfigRows();
  res.json({ success: true, data });
});

router.get("/config/:category", async (req, res) => {
  const data = await getPlatformConfigRows(String(req.params.category || "").toUpperCase());
  res.json({ success: true, data });
});

router.patch("/config/:key", auditLog("update_config_key"), async (req, res) => {
  const data = await updatePlatformConfig({
    key: req.params.key,
    value: req.body?.value,
    valueJson: req.body?.valueJson,
    comment: req.body?.comment,
  });
  res.json({ success: true, data });
});

router.get("/pricing", async (req, res) => {
  const rows = await getPlatformConfigRows("PRICING");
  res.json({ success: true, data: rows });
});

router.patch("/pricing", auditLog("update_pricing"), async (req, res) => {
  const updates = Object.entries(req.body || {});
  const data = [];
  for (const [key, value] of updates) {
    data.push(await updatePlatformConfig({ key, value, comment: "Pricing control update" }));
  }
  res.json({ success: true, data });
});

router.post("/pricing/preview", async (req, res) => {
  const data = await previewPricing(Number(req.body?.distanceMeters || 0), Number(req.body?.itemsTotal || 0));
  res.json({ success: true, data });
});

router.get("/vendors", async (req, res) => {
  const { rows } = await query(
    `
      select
        s.*,
        p.full_name as owner_name,
        p.email as owner_email
      from stores s
      left join profiles p on p.id=s.owner_user_id and p.deleted_at is null
      where s.deleted_at is null
      order by s.created_at desc
      limit 100
    `,
  );
  res.json({ success: true, data: rows });
});

router.get("/vendors/:id", async (req, res) => {
  const { rows } = await query(
    `select s.*, p.full_name as owner_name, p.email as owner_email, p.phone as owner_phone
     from stores s
     left join profiles p on p.id = s.owner_user_id
     where s.id = $1`,
    [req.params.id]
  );
  res.json({ success: true, data: rows[0] || null });
});

router.get("/vendors/:id/products", async (req, res) => {
  const { rows } = await query(
    `select p.id, p.name, p.description, p.price, c.name as category, p.unit,
            p.stock_qty, p.is_active, p.image_url, p.gst_rate, p.visibility_status, p.created_at
     from products p
     left join categories c on c.id = p.category_id
     where p.store_id = $1 and p.deleted_at is null
     order by p.created_at desc
     limit 100`,
    [req.params.id]
  );
  res.json({ success: true, data: rows });
});

router.get("/vendors/:id/photos", async (req, res) => {
  const { rows } = await query(
    `select id, photo_type, url, status, uploaded_at, rejection_reason as admin_note
     from vendor_photos
     where vendor_id = $1
     order by uploaded_at desc`,
    [req.params.id]
  );
  res.json({ success: true, data: rows });
});

router.patch("/vendors/:id", auditLog("update_vendors_id"), async (req, res) => {
  const body = req.body || {};
  const { rows } = await query(
    `
      update stores
      set vendor_type=coalesce($2, vendor_type),
          status=coalesce($3, status),
          profile_complete=coalesce($4, profile_complete),
          updated_at=now()
      where id=$1
      returning *
    `,
    [req.params.id, body.vendorType || null, body.status || null, body.profileComplete],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.patch("/vendors/:id/approval", auditLog("update_vendors_id_approval"), async (req, res) => {
  const approved = req.body?.approved === true || req.body?.status === "approved";
  const { rows } = await query(
    `
      update stores
      set onboarding_status=$2,
          is_active=$3,
          status=$4,
          updated_at=now()
      where id=$1
      returning *
    `,
    [req.params.id, approved ? "approved" : "rejected", approved, approved ? "APPROVED" : "SUSPENDED"],
  );
  if (rows[0]?.owner_user_id) {
    await sendNotification("VENDOR", rows[0].owner_user_id, {
      title: approved ? "Vendor approved" : "Vendor rejected",
      body: approved ? "Your BlipOut vendor profile is approved." : "Your BlipOut vendor profile needs review.",
      type: approved ? "vendor_approved" : "vendor_rejected",
      data: { event: approved ? "vendor_approved" : "vendor_rejected", vendorId: req.params.id },
    });
  }
  res.json({ success: true, data: rows[0] || null });
});

router.patch("/vendors/:id/visibility", auditLog("update_vendors_id_visibility"), async (req, res) => {
  const { rows } = await query(
    "update stores set visibility_active=$2, updated_at=now() where id=$1 returning *",
    [req.params.id, req.body?.visible === true],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.patch("/vendors/:id/blocklist", auditLog("update_vendors_id_blocklist"), async (req, res) => {
  const blocklisted = req.body?.blocklisted !== false;
  let entry = null;
  if (blocklisted) {
    entry = await blocklistEntity({
      entityType: "VENDOR",
      entityId: req.params.id,
      reason: req.body?.reason || "Admin blocklist",
      internalNotes: req.body?.internalNotes,
    });
  }
  const { rows } = await query(
    "update stores set is_blocklisted=$2, status=case when $2 then 'BLOCKLISTED' else status end, updated_at=now() where id=$1 returning *",
    [req.params.id, blocklisted],
  );
  res.json({ success: true, data: { vendor: rows[0] || null, blocklist: entry } });
});

router.get("/thela", async (req, res) => {
  const { rows } = await query(
    "select * from profiles where default_role='thela_vendor' order by created_at desc limit 50",
  );
  res.json({ success: true, data: rows });
});

router.patch("/thela/:id/first-working-month", auditLog("update_thela_id_first_working_month"), async (req, res) => {
  const { rows } = await query(
    "update profiles set subscription_status='active', subscription_expires_at=now() + interval '30 days' where id=$1 returning *",
    [req.params.id],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.patch("/thela/:id/visibility", auditLog("update_thela_id_visibility"), async (req, res) => {
  const { rows } = await query(
    "update profiles set is_broadcasting=$2 where id=$1 returning *",
    [req.params.id, req.body?.visible === true],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.delete("/thela/:id", auditLog("delete_thela_id"), async (req, res) => {
  const data = await withTransaction(async (client) => {
    const profile = await client.query(
      "select id, email, full_name, default_role from profiles where id=$1 and default_role='thela_vendor' for update",
      [req.params.id],
    );
    if (!profile.rows.length) return null;

    const activeOrders = await client.query(
      `select count(*)::int as n from orders where user_id=$1
       and lower(status) not in ('delivered','completed','cancelled','failed') and deleted_at is null`,
      [req.params.id],
    );
    if (activeOrders.rows[0]?.n > 0) {
      throw new AppError("Thela vendor has active orders. Close or cancel them first.", 409, "USER_HAS_ACTIVE_ORDERS");
    }

    const orders = await client.query("select id from orders where user_id=$1", [req.params.id]);
    const orderIds = orders.rows.map((r) => r.id);

    await client.query("delete from thela_subscriptions where user_id=$1", [req.params.id]);
    await client.query("delete from thela_followers where vendor_id=$1", [req.params.id]);
    await client.query("delete from thela_stop_requests where vendor_id=$1", [req.params.id]);
    if (orderIds.length) {
      await client.query("delete from order_status_history where order_id=any($1::uuid[])", [orderIds]);
      await client.query("delete from order_comments where order_id=any($1::uuid[])", [orderIds]);
      await client.query("delete from order_proofs where order_id=any($1::uuid[])", [orderIds]);
      await client.query("delete from order_items where order_id=any($1::uuid[])", [orderIds]);
      await client.query("delete from orders where id=any($1::uuid[])", [orderIds]);
    }
    await client.query("delete from wallet_transactions where user_id=$1", [req.params.id]);
    await client.query("delete from user_roles where user_id=$1", [req.params.id]);
    await client.query("delete from profiles where id=$1", [req.params.id]);
    return { deleted: true, name: profile.rows[0].full_name };
  });

  if (!data) return res.status(404).json({ success: false, error: "Thela vendor not found" });
  res.json({ success: true, data });
});

router.get("/vendor-photos/pending", async (req, res) => {
  const { rows } = await query(
    "select vp.*, s.business_name from vendor_photos vp join stores s on s.id=vp.vendor_id where vp.status='PENDING' order by vp.uploaded_at asc limit 100",
  );
  res.json({ success: true, data: rows });
});

router.patch("/vendor-photos/:photoId/approve", auditLog("update_vendor_photos_photoid_approve"), async (req, res) => {
  const { rows } = await query(
    "update vendor_photos set status='APPROVED', reviewed_by='Saif', reviewed_at=now() where id=$1 returning *",
    [req.params.photoId],
  );
  if (rows[0]?.vendor_id) {
    await query("update stores set photos_approved=true, updated_at=now() where id=$1", [rows[0].vendor_id]);
  }
  res.json({ success: true, data: rows[0] || null });
});

router.patch("/vendor-photos/:photoId/reject", auditLog("update_vendor_photos_photoid_reject"), async (req, res) => {
  const { rows } = await query(
    "update vendor_photos set status='REJECTED', rejection_reason=$2, reviewed_by='Saif', reviewed_at=now() where id=$1 returning *",
    [req.params.photoId, req.body?.reason || "Photo rejected by admin"],
  );
  if (rows[0]?.vendor_id) {
    await query("update stores set photos_approved=false, status='SUSPENDED', updated_at=now() where id=$1", [rows[0].vendor_id]);
  }
  res.json({ success: true, data: rows[0] || null });
});

router.get("/blocklist", async (req, res) => {
  const { rows } = await query("select * from blocklist_entries order by blocklisted_at desc limit 100");
  res.json({ success: true, data: rows });
});

router.post("/blocklist", auditLog("create_blocklist"), async (req, res) => {
  const data = await blocklistEntity({
    entityType: req.body?.entityType,
    entityId: req.body?.entityId,
    reason: req.body?.reason || "Admin blocklist",
    internalNotes: req.body?.internalNotes,
  });
  res.status(201).json({ success: true, data });
});

router.patch("/blocklist/:id/unblock", auditLog("update_blocklist_id_unblock"), async (req, res) => {
  const data = await unblocklistEntity(req.params.id);
  res.json({ success: true, data });
});

router.get("/finance/overview", async (req, res) => {
  const [ledger, settlements] = await Promise.all([
    query("select coalesce(sum(amount) filter (where direction='CREDIT'),0) as credits, coalesce(sum(amount) filter (where direction='DEBIT'),0) as debits from financial_ledger"),
    query("select coalesce(sum(amount),0) as pending from settlements where status='PENDING'"),
  ]);
  res.json({
    success: true,
    data: {
      credits: Number(ledger.rows[0]?.credits || 0),
      debits: Number(ledger.rows[0]?.debits || 0),
      pendingSettlements: Number(settlements.rows[0]?.pending || 0),
    },
  });
});

router.get("/finance/vendors/:vendorId", async (req, res) => {
  const { rows } = await query(
    "select * from financial_ledger where vendor_id=$1 order by created_at desc limit 100",
    [req.params.vendorId],
  );
  res.json({ success: true, data: rows });
});

router.get("/finance/settlements", async (req, res) => {
  const { rows } = await query(
    "select st.*, s.business_name from settlements st join stores s on s.id=st.vendor_id order by st.created_at desc limit 100",
  );
  res.json({ success: true, data: rows });
});

router.patch("/finance/settlements/:id/paid", auditLog("update_finance_settlements_id_paid"), async (req, res) => {
  const { rows } = await query(
    "update settlements set status='PAID', paid_at=now(), notes=coalesce($2, notes) where id=$1 returning *",
    [req.params.id, req.body?.notes || null],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.patch("/disputes/:id/resolve", auditLog("update_disputes_id_resolve"), async (req, res) => {
  if (!req.body?.reason) {
    return res.status(400).json({ success: false, error: "Resolution reason required" });
  }
  const statusMap = {
    resolved_customer: "resolved_for_user",
    resolved_for_user: "resolved_for_user",
    resolved_store: "resolved_for_store",
    resolved_for_store: "resolved_for_store",
    rejected: "rejected",
    under_review: "under_review",
  };
  const resolved = await withTransaction((client) =>
    resolveDispute(client, {
      actor: req.auth || { profile: { id: null, default_role: "admin" } },
      disputeId: req.params.id,
      input: {
        status: statusMap[req.body.status] || "resolved_for_user",
        refundAmount: Number(req.body.refundAmount || 0),
        resolutionSummary: String(req.body.reason),
        adminNotes: req.body.adminNotes || req.body.reason,
      },
    }),
  );
  res.json({ success: true, data: resolved });
});

router.get("/delivery-partners", async (req, res) => {
  const { rows } = await query(
    `
      select
        dp.*,
        p.full_name,
        p.email,
        coalesce(active_orders.count, 0)::int as active_order_count,
        coalesce(completed_orders.count, 0)::int as completed_order_count
      from delivery_partners dp
      join profiles p on p.id=dp.user_id
      left join lateral (
        select count(*)::int as count
        from orders o
        where o.delivery_partner_id = dp.id
          and o.deleted_at is null
          and lower(o.status) not in ('delivered', 'completed', 'cancelled', 'canceled', 'failed')
      ) active_orders on true
      left join lateral (
        select count(*)::int as count
        from orders o
        where o.delivery_partner_id = dp.id
          and o.deleted_at is null
          and lower(o.status) in ('delivered', 'completed')
          and o.updated_at >= now() - interval '30 days'
      ) completed_orders on true
      order by dp.created_at desc
      limit 100
    `,
  );
  res.json({ success: true, data: rows });
});

router.patch("/delivery-partners/:id/reset-credentials", auditLog("update_delivery_partners_id_reset_credentials"), async (req, res) => {
  const password = req.body?.password;
  if (!password || String(password).length < 8) {
    return res.status(400).json({ success: false, error: "Temporary password must be at least 8 characters" });
  }
  const hash = await bcrypt.hash(String(password), 12);
  const { rows } = await query(
    `
      update profiles
      set password_hash=$2,
          updated_at=now()
      where id=(select user_id from delivery_partners where id=$1)
      returning id, full_name, email
    `,
    [req.params.id, hash],
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Delivery partner not found" });
  }
  await query("update delivery_partners set must_change_password=true where id=$1", [req.params.id]);
  res.json({ success: true, data: rows[0] || null });
});

router.delete("/delivery-partners/:id", auditLog("delete_delivery_partners_id"), async (req, res) => {
  const data = await withTransaction(async (client) => {
    const partner = await client.query(
      `
        select dp.id, dp.user_id, p.full_name, p.email
        from delivery_partners dp
        join profiles p on p.id = dp.user_id
        where dp.id = $1
        for update of dp
      `,
      [req.params.id],
    );

    if (!partner.rows.length) {
      return null;
    }

    const activeOrders = await client.query(
      `
        select count(*)::int as count
        from orders
        where delivery_partner_id = $1
          and deleted_at is null
          and lower(status) not in ('delivered', 'completed', 'cancelled', 'canceled', 'failed')
      `,
      [req.params.id],
    );

    const activeCount = Number(activeOrders.rows[0]?.count || 0);
    if (activeCount > 0) {
      throw new AppError(
        "Close or reassign this delivery partner's active orders before deleting credentials.",
        409,
        "DELIVERY_PARTNER_HAS_ACTIVE_ORDERS",
        { activeOrders: activeCount },
      );
    }

    const row = partner.rows[0];
    await client.query(
      `
        update orders
        set delivery_partner_id = null,
            updated_at = now()
        where delivery_partner_id = $1
          and deleted_at is null
          and lower(status) in ('delivered', 'completed', 'cancelled', 'canceled', 'failed')
      `,
      [req.params.id],
    );
    await client.query("delete from delivery_partners where id = $1", [req.params.id]);
    await client.query("delete from user_roles where user_id = $1", [row.user_id]);
    await client.query("delete from profiles where id = $1", [row.user_id]);
    return {
      id: row.id,
      userId: row.user_id,
      fullName: row.full_name,
      email: row.email,
    };
  });

  if (!data) {
    return res.status(404).json({ success: false, error: "Delivery partner not found" });
  }

  return res.json({ success: true, data });
});

router.get("/locations", async (req, res) => {
  const { rows } = await query("select * from approved_locations order by active desc, city asc");
  res.json({ success: true, data: rows });
});

router.post("/locations", auditLog("create_locations"), async (req, res) => {
  const body = req.body || {};
  const id = body.id || `${String(body.city || "").toLowerCase().replace(/[^a-z0-9]+/g, "_")}_01`;
  const { rows } = await query(
    `
      insert into approved_locations (id, city, state, country, center_lat, center_lng, radius_km, active)
      values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (id) do update
      set city=excluded.city,
          state=excluded.state,
          country=excluded.country,
          center_lat=excluded.center_lat,
          center_lng=excluded.center_lng,
          radius_km=excluded.radius_km,
          active=excluded.active,
          updated_at=now()
      returning *
    `,
    [id, body.city, body.state, body.country || "India", body.centerLat, body.centerLng, body.radiusKm || 15, body.active !== false],
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.patch("/locations/:id", auditLog("update_locations_id"), async (req, res) => {
  const { rows } = await query(
    "update approved_locations set active=coalesce($2, active), radius_km=coalesce($3, radius_km), updated_at=now() where id=$1 returning *",
    [req.params.id, req.body?.active, req.body?.radiusKm || null],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.delete("/locations/:id", auditLog("delete_locations_id"), async (req, res) => {
  const { rows } = await query("delete from approved_locations where id=$1 returning id", [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, error: "Location not found" });
  res.json({ success: true, data: { deleted: true } });
});

router.post("/locations/override", auditLog("create_locations_override"), async (req, res) => {
  const { rows } = await query(
    `
      insert into location_overrides (entity_type, entity_id, reason)
      values ($1,$2,$3)
      on conflict (entity_type, entity_id) do update
      set reason=excluded.reason,
          granted_at=now()
      returning *
    `,
    [req.body?.entityType, req.body?.entityId, req.body?.reason || "Admin override"],
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.get("/ai-scan/usage", async (req, res) => {
  const { rows } = await query(
    "select * from vendor_scan_log order by scanned_at desc limit 100",
  );
  res.json({ success: true, data: rows });
});

router.patch("/ai-scan/vendor-override/:vendorId", auditLog("update_ai_scan_vendor_override_vendorid"), async (req, res) => {
  const { rows } = await query(
    "update stores set ai_scan_override_json=$2::jsonb, updated_at=now() where id=$1 returning *",
    [req.params.vendorId, JSON.stringify(req.body || {})],
  );
  res.json({ success: true, data: rows[0] || null });
});

router.get("/audit-log", async (req, res) => {
  const { rows } = await query(
    `
      select action, 'admin_action' as entity_type, target_id as entity_id, admin_profile_id::text as actor_name, created_at from admin_audit_log
      union all
      select action, entity_type, entity_id::text as entity_id, 'Saif' as actor_name, created_at from audit_logs
      order by created_at desc
      limit 100
    `,
  );
  res.json({ success: true, data: rows });
});

router.post("/notifications/broadcast", auditLog("create_notifications_broadcast"), async (req, res) => {
  const entityType = req.body?.entityType || "USER";
  const title = req.body?.title;
  if (!title) return res.status(400).json({ success: false, error: "title required" });
  const roleByEntity = {
    USER: "customer",
    VENDOR: "store_owner",
    DELIVERY_PARTNER: "local_mobility_provider",
  };
  const { rows } = await query(
    "select id from profiles where default_role=$1 and deleted_at is null limit 500",
    [roleByEntity[entityType] || "customer"],
  );
  for (const row of rows) {
    await sendNotification(entityType, row.id, {
      title,
      body: req.body?.body || "",
      type: "admin_broadcast",
      data: { event: "admin_broadcast" },
    });
  }
  res.status(201).json({ success: true, data: { sent: rows.length } });
});

router.get("/staff", async (req, res) => {
  const { rows } = await query(
    `select id, panel, username, display_name, is_active, last_login_at, created_at
     from portal_staff
     order by panel asc, created_at desc`,
  );
  res.json({ success: true, data: rows });
});

router.post("/staff", auditLog("create_staff"), async (req, res) => {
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

router.patch("/staff/:staffId", auditLog("update_staff_staffid"), async (req, res) => {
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

router.delete("/staff/:staffId", auditLog("delete_staff_staffid"), async (req, res) => {
  const { rows } = await query(
    `update portal_staff
     set is_active=false,
         updated_at=now()
     where id=$1
     returning id, panel, username, display_name, is_active, last_login_at, created_at`,
    [req.params.staffId],
  );
  if (!rows.length) {
    return res.status(404).json({ success: false, error: "Staff account not found" });
  }
  res.json({ success: true, data: rows[0] });
});

router.get("/developer-updates", async (req, res) => {
  const { rows } = await query(
    `select du.*, ps.display_name as assigned_display_name
     from developer_updates du
     left join portal_staff ps on ps.id=du.assigned_staff_id
     order by
       case du.status when 'open' then 1 when 'in_progress' then 2 when 'done' then 3 else 4 end,
       du.due_date nulls last,
       du.created_at desc
     limit 100`,
  );
  res.json({ success: true, data: rows });
});

router.post("/developer-updates", auditLog("create_developer_updates"), async (req, res) => {
  const body = req.body || {};
  if (!body.title || !body.body) {
    return res.status(400).json({ success: false, error: "title and body required" });
  }
  const priority = ["low", "normal", "high", "critical"].includes(String(body.priority || "").toLowerCase())
    ? String(body.priority).toLowerCase()
    : "normal";
  let assignedStaff = null;
  if (body.assignedStaffId) {
    const staff = await query(
      "select id, username from portal_staff where id=$1 and panel='developer' and is_active=true",
      [body.assignedStaffId],
    );
    if (!staff.rows.length) {
      return res.status(400).json({ success: false, error: "Assigned developer is not active" });
    }
    assignedStaff = staff.rows[0];
  }
  const { rows } = await query(
    `insert into developer_updates (
       title,
       body,
       priority,
       published_by,
       assigned_staff_id,
       assigned_username,
       due_date,
       status
     )
     values ($1,$2,$3,$4,$5,$6,$7,'open')
     returning *`,
    [
      body.title,
      body.body,
      priority,
      body.publishedBy || "BlipOut Admin",
      assignedStaff?.id || null,
      assignedStaff?.username || null,
      body.dueDate || null,
    ],
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.get("/users", async (req, res) => {
  const params = [];
  const conds = ["deleted_at is null"];
  if (req.query.search) {
    params.push(`%${req.query.search}%`);
    conds.push(`(full_name ilike $${params.length} or email::text ilike $${params.length})`);
  }
  if (req.query.role) {
    params.push(req.query.role);
    conds.push(`default_role=$${params.length}`);
  }
  const where = `where ${conds.join(" and ")}`;
  params.push(100, (Number(req.query.page || 1) - 1) * 100);
  const { rows } = await query(
    `select
       id,
       full_name,
       email::text as email,
       phone,
       default_role,
       email_verified,
       is_active,
       created_at,
       subscription_status,
       is_broadcasting
     from profiles ${where}
     order by created_at desc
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
    `select s.id,s.business_name,s.onboarding_status,s.is_active,p.full_name as owner_name,p.email as owner_email,count(distinct o.id)::int as total_orders,coalesce(sum(o.grand_total),0) as total_revenue from stores s join profiles p on p.id=s.owner_user_id left join orders o on o.store_id=s.id and o.status!='cancelled' where s.deleted_at is null ${where ? 'and ' + where.replace('where ','') : ''} group by s.id,p.id order by s.created_at desc`,
    params,
  );
  res.json({ success: true, data: rows });
});

router.patch("/stores/:storeId/status", auditLog("update_stores_storeid_status"), async (req, res) => {
  const { status } = req.body;
  await query(
    `
      update stores
      set
        onboarding_status = $1,
        is_active = $2,
        required_photos_uploaded = case when $1 = 'approved' then true else required_photos_uploaded end,
        photos_approved = case when $1 = 'approved' then true else photos_approved end,
        status = case
          when $1 = 'approved' and visibility_active = true then 'LIVE'
          when $1 = 'approved' then 'APPROVED'
          else status
        end,
        updated_at = now()
      where id = $3
    `,
    [
    status,
    status === "approved",
    req.params.storeId,
    ],
  );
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
    "select d.*,p.full_name as reporter_name,o.order_number from disputes d join profiles p on p.id=d.raised_by_user_id join orders o on o.id=d.order_id order by d.created_at desc limit 100",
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
  const SENSITIVE_COLUMNS = new Set(["password_hash", "auth_subject"]);
  const columns = columnsResult.rows.map((row) => row.column_name);
  const safeColumns = columns.filter((col) => !SENSITIVE_COLUMNS.has(col));
  const columnList = safeColumns.map((col) => quoteIdentifier(col)).join(", ");
  const orderBy = columns.includes("id")
    ? " order by id desc"
    : columns.includes("created_at")
      ? " order by created_at desc"
      : "";
  const [{ rows }, countResult] = await Promise.all([
    query(`select ${columnList} from ${tableIdentifier}${orderBy} limit $1 offset $2`, [limit, offset]),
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
      columns: safeColumns,
      rows,
    },
  });
});

router.patch("/database/:table/:id", auditLog("update_database_table_id"), async (req, res) => {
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

router.post("/delivery-partners", auditLog("create_delivery_partners"), async (req, res) => {
  const { fullName, email, password, phone } = req.body || {};
  if (!fullName || !email || !password || !phone) {
    return res.status(400).json({ success: false, error: "fullName, email, phone, password required" });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const normalizedPhone = String(phone).trim();
  const exists = await query("select id from profiles where email=$1", [
    normalizedEmail,
  ]);
  if (exists.rows.length) {
    return res.status(409).json({ success: false, error: "Email already registered" });
  }
  const hash = await bcrypt.hash(String(password), 12);
  const data = await withTransaction(async (client) => {
    const authSubject = `local:${randomUUID()}`;
    const profile = await client.query(
      "insert into profiles (auth_subject,full_name,email,password_hash,default_role,auth_provider,email_verified,phone,phone_verified) values ($1,$2,$3,$4,'local_mobility_provider','local',true,$5,true) returning id,full_name,email,default_role,phone",
      [authSubject, String(fullName).trim(), normalizedEmail, hash, normalizedPhone],
    );
    await client.query(
      `
        insert into user_roles (user_id, role_id)
        select $1, roles.id
        from roles
        where roles.key='local_mobility_provider'
        on conflict (user_id, role_id) do nothing
      `,
      [profile.rows[0].id],
    );
    const partner = await client.query(
      `
        insert into delivery_partners (user_id, phone, vehicle_type, status, payout_mode, payout_rate, is_available)
        values ($1, $2, 'Scooter', 'approved', 'fixed', 35, true)
        returning id, status, is_available
      `,
      [profile.rows[0].id, normalizedPhone],
    );
    return { ...profile.rows[0], partnerId: partner.rows[0].id, partnerStatus: partner.rows[0].status };
  });
  return res.status(201).json({ success: true, data });
});

router.patch("/users/:userId/suspend", auditLog("update_users_userid_suspend"), async (req, res) => {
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

router.delete("/users/:userId", auditLog("delete_users_userid"), async (req, res) => {
  const data = await withTransaction(async (client) => {
    const profile = await client.query(
      "select id, email, full_name, default_role from profiles where id=$1 for update",
      [req.params.userId],
    );
    if (!profile.rows.length) {
      return null;
    }

    const stores = await client.query("select id from stores where owner_user_id=$1", [req.params.userId]);
    const partners = await client.query("select id from delivery_partners where user_id=$1", [req.params.userId]);
    const storeIds = stores.rows.map((row) => row.id);
    const partnerIds = partners.rows.map((row) => row.id);

    const activeOrders = await client.query(
      `
        select count(*)::int as n
        from orders
        where (
          user_id=$1
          or store_id=any($2::uuid[])
          or delivery_partner_id=any($3::uuid[])
        )
          and lower(status) not in ('delivered','completed','cancelled','failed')
          and deleted_at is null
      `,
      [req.params.userId, storeIds, partnerIds],
    );

    if (activeOrders.rows[0]?.n > 0) {
      throw new AppError(
        "User has active orders. Close or cancel those orders before obliterating the account.",
        409,
        "USER_HAS_ACTIVE_ORDERS",
      );
    }

    const orders = await client.query(
      `
        select id
        from orders
        where user_id=$1
           or store_id=any($2::uuid[])
           or delivery_partner_id=any($3::uuid[])
      `,
      [req.params.userId, storeIds, partnerIds],
    );
    const orderIds = orders.rows.map((row) => row.id);

    // order children (must precede orders)
    await client.query("delete from financial_ledger where order_id=any($1::uuid[]) or customer_id=$2 or vendor_id=any($3::uuid[])", [orderIds, req.params.userId, storeIds]);
    await client.query("delete from order_status_history where order_id=any($1::uuid[])", [orderIds]);
    await client.query("delete from order_comments where order_id=any($1::uuid[])", [orderIds]);
    await client.query("delete from order_proofs where order_id=any($1::uuid[])", [orderIds]);
    await client.query("delete from order_items where order_id=any($1::uuid[])", [orderIds]);
    // dispute messages before disputes
    await client.query("delete from dispute_messages where dispute_id in (select id from disputes where raised_by_user_id=$1 or vendor_id=any($2::uuid[]) or order_id=any($3::uuid[]))", [req.params.userId, storeIds, orderIds]);
    await client.query("delete from disputes where raised_by_user_id=$1 or vendor_id=any($2::uuid[]) or order_id=any($3::uuid[])", [req.params.userId, storeIds, orderIds]);
    // support ticket messages before tickets
    await client.query("delete from support_ticket_messages where ticket_id in (select id from support_tickets where requester_user_id=$1 or store_id=any($2::uuid[]) or order_id=any($3::uuid[]))", [req.params.userId, storeIds, orderIds]);
    await client.query("delete from support_tickets where requester_user_id=$1 or store_id=any($2::uuid[]) or order_id=any($3::uuid[])", [req.params.userId, storeIds, orderIds]);
    // payments, reviews, then orders
    await client.query("delete from payments where user_id=$1 or order_id=any($2::uuid[]) or store_id=any($3::uuid[])", [req.params.userId, orderIds, storeIds]);
    await client.query("delete from reviews where user_id=$1 or store_id=any($2::uuid[]) or order_id=any($3::uuid[])", [req.params.userId, storeIds, orderIds]);
    await client.query("delete from orders where id=any($1::uuid[])", [orderIds]);
    // store children before stores
    await client.query("delete from vendor_photos where vendor_id=any($1::uuid[])", [storeIds]);
    await client.query("delete from store_documents where store_id=any($1::uuid[])", [storeIds]);
    await client.query("delete from store_memberships where store_id=any($1::uuid[]) or user_id=$2", [storeIds, req.params.userId]);
    await client.query("delete from store_onboarding_payments where store_id=any($1::uuid[]) or user_id=$2", [storeIds, req.params.userId]);
    await client.query("delete from settlements where vendor_id=any($1::uuid[])", [storeIds]);
    await client.query("delete from coupons where store_id=any($1::uuid[])", [storeIds]);
    await client.query("delete from product_reservations where store_id=any($1::uuid[]) or user_id=$2", [storeIds, req.params.userId]);
    await client.query("delete from products where store_id=any($1::uuid[])", [storeIds]);
    await client.query("delete from vendor_scan_log where vendor_id=any($1::uuid[])", [storeIds]);
    await client.query("delete from stores where id=any($1::uuid[])", [storeIds]);
    // delivery partners
    await client.query("delete from delivery_partners where user_id=$1", [req.params.userId]);
    // profile children before profile
    await client.query("delete from wallet_transactions where user_id=$1", [req.params.userId]);
    await client.query("delete from wallets where user_id=$1", [req.params.userId]);
    await client.query("delete from push_subscriptions where user_id=$1", [req.params.userId]);
    await client.query("delete from tnc_acceptances where user_id=$1", [req.params.userId]);
    await client.query("delete from password_reset_tokens where profile_id=$1", [req.params.userId]);
    await client.query("delete from user_addresses where user_id=$1", [req.params.userId]);
    await client.query("delete from favorites where user_id=$1", [req.params.userId]);
    await client.query("delete from notification_log where user_id=$1", [req.params.userId]);
    await client.query("delete from notifications where entity_id=$1 or entity_id=any($2::uuid[]) or entity_id=any($3::uuid[])", [req.params.userId, storeIds, partnerIds]);
    await client.query("delete from thela_stop_requests where thela_user_id=$1 or customer_user_id=$1", [req.params.userId]);
    await client.query("delete from thela_followers where thela_user_id=$1 or follower_user_id=$1", [req.params.userId]);
    await client.query("delete from thela_subscriptions where user_id=$1", [req.params.userId]);
    await client.query("delete from blocklist_entries where entity_id=$1 or entity_id=any($2::uuid[]) or entity_id=any($3::uuid[])", [req.params.userId, storeIds, partnerIds]);
    await client.query("delete from location_overrides where entity_id=$1 or entity_id=any($2::uuid[])", [req.params.userId, storeIds]);
    await client.query("delete from user_roles where user_id=$1", [req.params.userId]);
    await client.query("delete from profiles where id=$1", [req.params.userId]);

    return {
      id: profile.rows[0].id,
      email: profile.rows[0].email,
      defaultRole: profile.rows[0].default_role,
      deletedOrders: orderIds.length,
      deletedStores: storeIds.length,
      deletedDeliveryPartners: partnerIds.length,
    };
  });

  if (!data) {
    return res.status(404).json({ success: false, error: "User not found" });
  }
  res.json({ success: true, data });
});

// Withdrawal request management
router.get("/withdrawal-requests", async (req, res) => {
  const { rows } = await query(
    `select wt.id as txn_id, wt.amount, wt.note, wt.created_at, wt.status,
            p.full_name as user_name, p.email, p.phone, p.default_role,
            w.user_id,
            wwr.method, wwr.account_detail, wwr.status as request_status, wwr.created_at as requested_at
     from wallet_transactions wt
     join wallets w on w.id = wt.wallet_id
     join profiles p on p.id = w.user_id
     left join wallet_withdrawal_requests wwr on wwr.wallet_txn_id = wt.id
     where wt.transaction_type = 'withdrawal'
     order by wt.created_at desc
     limit 100`,
  );
  res.json({ success: true, data: rows });
});

// Return requests — admin view and processing
router.get("/return-requests", async (req, res) => {
  const { rows } = await query(
    `select rr.id, rr.reason, rr.details, rr.status, rr.admin_note,
            rr.refund_amount, rr.created_at, rr.processed_at,
            o.order_number, o.grand_total, o.delivered_at,
            p.full_name as customer_name, p.email as customer_email, p.phone as customer_phone,
            s.business_name as store_name,
            vp.full_name as vendor_name
     from return_requests rr
     join orders o on o.id = rr.order_id
     join profiles p on p.id = rr.customer_user_id
     left join stores s on s.id = rr.store_id
     left join profiles vp on vp.id = s.owner_user_id
     order by rr.created_at desc
     limit 100`
  );
  res.json({ success: true, data: rows });
});

router.patch("/return-requests/:id/approve", auditLog("update_return_requests_id_approve"), async (req, res) => {
  const adminNote = String(req.body?.note || "Return approved by admin.").trim();
  const approved = await withTransaction(async (client) => {
    const rr = await client.query(
      `select rr.*,
              o.user_id, o.store_id, o.order_number, o.grand_total, o.convenience_fee, o.platform_fee,
              o.paid_via_wallet_amount, o.paid_via_gateway_amount, o.store_payout_amount,
              o.gateway_metadata_json
       from return_requests rr
       join orders o on o.id = rr.order_id
       where rr.id = $1 and rr.status = 'pending'
       for update of rr`,
      [req.params.id],
    );
    if (!rr.rowCount) return false;
    const r = rr.rows[0];

    const order = {
      id: r.order_id,
      user_id: r.user_id,
      store_id: r.store_id,
      order_number: r.order_number,
      grand_total: r.grand_total,
      convenience_fee: r.convenience_fee,
      platform_fee: r.platform_fee,
      paid_via_wallet_amount: r.paid_via_wallet_amount,
      paid_via_gateway_amount: r.paid_via_gateway_amount,
      store_payout_amount: r.store_payout_amount,
      gateway_metadata_json: r.gateway_metadata_json,
    };

    // Refund via original payment method: Razorpay for card-paid orders,
    // wallet for wallet-paid orders. Falls back to wallet if Razorpay API fails.
    if (Number(r.refund_amount) > 0) {
      const { refundCustomerAndReversePayout } = await import("../services/order-service.js");
      await refundCustomerAndReversePayout(
        client,
        order,
        `Return approved by admin — return request ${r.id}`,
        `return_${r.id}`,
      );
    }

    const updated = await client.query(
      `update return_requests
       set status='approved', admin_note=$2, processed_by=$3, processed_at=now(), updated_at=now()
       where id=$1 and status='pending'
       returning id`,
      [r.id, adminNote, req.adminSession?.userId]
    );
    if (!updated.rowCount) return false;
    await client.query(
      `update orders set status='returned', updated_at=now() where id=$1`,
      [r.order_id]
    );
    return true;
  });

  if (!approved) return res.status(404).json({ success: false, error: "Return request not found or already processed." });
  res.json({ success: true });
});

router.patch("/return-requests/:id/reject", auditLog("update_return_requests_id_reject"), async (req, res) => {
  const adminNote = String(req.body?.note || "Return request rejected.").trim();
  const result = await query(
    `update return_requests
     set status='rejected', admin_note=$2, processed_by=$3, processed_at=now(), updated_at=now()
     where id=$1 and status='pending'
     returning id`,
    [req.params.id, adminNote, req.adminSession?.userId]
  );
  if (!result.rowCount) return res.status(404).json({ success: false, error: "Return request not found or already processed." });
  res.json({ success: true });
});

router.patch("/withdrawal-requests/:txnId/mark-processed", auditLog("update_withdrawal_requests_txnid_processed"), async (req, res) => {
  const note = String(req.body?.note || "Processed by admin").trim();
  const data = await withTransaction(async (client) => {
    const withdrawalResult = await client.query(
      `
        select wt.id, wt.amount, wt.status, wwr.status as request_status, wwr.account_detail
        from wallet_transactions wt
        join wallet_withdrawal_requests wwr on wwr.wallet_txn_id = wt.id
        where wt.id = $1
          and wt.transaction_type = 'withdrawal'
        for update of wt
      `,
      [req.params.txnId],
    );
    const withdrawal = withdrawalResult.rows[0];
    if (!withdrawal || withdrawal.request_status !== "pending") {
      throw new AppError("Withdrawal not found or already processed.", 404, "WITHDRAWAL_NOT_PENDING");
    }
    if (!String(withdrawal.account_detail || "").trim()) {
      throw new AppError("This withdrawal has no payout account detail.", 400, "WITHDRAWAL_ACCOUNT_MISSING");
    }

    const txnResult = await client.query(
      `update wallet_transactions
       set status='completed'
       where id=$1 and transaction_type='withdrawal'
       returning id, amount, status`,
      [req.params.txnId],
    );
    await client.query(
      `update wallet_withdrawal_requests
       set status='processed', processed_at=now(), processed_by=$2, admin_note=$3
       where wallet_txn_id=$1`,
      [req.params.txnId, req.adminSession?.userId, note],
    );
    return txnResult.rows[0];
  });
  res.json({ success: true, data });
});

router.patch("/withdrawal-requests/:txnId/reject", auditLog("update_withdrawal_requests_txnid_reject"), async (req, res) => {
  const note = String(req.body?.note || "Withdrawal rejected by admin").trim();
  const { refundToWallet } = await import("../services/wallet-service.js");

  const data = await withTransaction(async (client) => {
    const withdrawalResult = await client.query(
      `
        select wt.id, wt.user_id, wt.amount, wwr.status as request_status
        from wallet_transactions wt
        left join wallet_withdrawal_requests wwr on wwr.wallet_txn_id = wt.id
        where wt.id = $1
          and wt.transaction_type = 'withdrawal'
        for update of wt
      `,
      [req.params.txnId],
    );

    const withdrawal = withdrawalResult.rows[0];
    if (!withdrawal || withdrawal.request_status !== "pending") {
      throw new AppError("Withdrawal not found or already processed.", 404, "WITHDRAWAL_NOT_PENDING");
    }

    await client.query(
      `
        update wallet_withdrawal_requests
        set status='rejected', processed_at=now(), processed_by=$2, admin_note=$3
        where wallet_txn_id=$1
      `,
      [req.params.txnId, req.adminSession?.userId, note],
    );

    await refundToWallet(client, {
      userId: withdrawal.user_id,
      amount: Number(withdrawal.amount),
      referenceType: "withdrawal",
      referenceId: withdrawal.id,
      note: `Withdrawal reversed — ${note}`,
    });

    return { id: withdrawal.id, amount: withdrawal.amount, status: "rejected" };
  });

  res.json({ success: true, data });
});

router.patch(
  "/withdrawal-requests/:txnId/reverse-processed",
  auditLog("update_withdrawal_requests_txnid_reverse_processed"),
  async (req, res) => {
    const note = String(req.body?.note || "Processed withdrawal reversed by admin").trim();
    const { refundToWallet } = await import("../services/wallet-service.js");

    const data = await withTransaction(async (client) => {
      const withdrawalResult = await client.query(
        `
          select wt.id, wt.user_id, wt.amount, wt.status,
                 wwr.status as request_status, wwr.account_detail
          from wallet_transactions wt
          left join wallet_withdrawal_requests wwr on wwr.wallet_txn_id = wt.id
          where wt.id = $1
            and wt.transaction_type = 'withdrawal'
          for update of wt
        `,
        [req.params.txnId],
      );

      const withdrawal = withdrawalResult.rows[0];
      if (!withdrawal) {
        throw new AppError("Withdrawal not found.", 404, "WITHDRAWAL_NOT_FOUND");
      }
      if (["failed", "reversed", "refunded"].includes(String(withdrawal.status || "").toLowerCase())) {
        throw new AppError("Withdrawal has already been reversed.", 409, "WITHDRAWAL_ALREADY_REVERSED");
      }
      if (
        withdrawal.request_status &&
        !["processed", "paid", "completed"].includes(String(withdrawal.request_status).toLowerCase())
      ) {
        throw new AppError("Only processed withdrawals can be reversed here.", 409, "WITHDRAWAL_NOT_PROCESSED");
      }

      await client.query(
        `
          update wallet_transactions
          set status='failed', note = concat(coalesce(note, ''), $2::text)
          where id=$1 and transaction_type='withdrawal'
        `,
        [withdrawal.id, `\nReversed by admin: ${note}`],
      );
      await client.query(
        `
          update wallet_withdrawal_requests
          set status='rejected', processed_at=now(), processed_by=$2, admin_note=$3
          where wallet_txn_id=$1
        `,
        [withdrawal.id, req.adminSession?.userId, note],
      );

      await refundToWallet(client, {
        userId: withdrawal.user_id,
        amount: Number(withdrawal.amount),
        referenceType: "withdrawal",
        referenceId: withdrawal.id,
        note: `Withdrawal reversed — ${note}`,
      });

      return { id: withdrawal.id, amount: withdrawal.amount, status: "reversed" };
    });

    res.json({ success: true, data });
  },
);

export default router;
