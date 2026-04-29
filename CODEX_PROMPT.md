# BlipOut — Full Production Build

## Project Context

BlipOut is a live production hyperlocal commerce platform.
- Frontend: React 19 + Vite + Tailwind 4 at `https://blipout.com` (GoDaddy/Apache)
- Backend: Express + Node 22 + Supabase Postgres at `https://api.blipout.com` (VPS, Caddy)
- Auth: local JWT stored in `localStorage`
- Payments: Razorpay (live keys already configured in `server/.env`)

## Absolute Rules

1. `npm run lint` and `npm run build` must pass with zero errors when you are done. Run them after every major section.
2. Do NOT break the backend API contract. All frontend API calls go through `src/lib/api.js`.
3. Do NOT remove dev auth bypass. It is gated by `VITE_ENABLE_DEV_AUTH_BYPASS=true`.
4. Do NOT commit, push, or deploy.
5. Do NOT add or keep dark mode. Remove every `dark:` Tailwind class you encounter.
6. Every new page must be mobile-first. Minimum tap target: 48px. Minimum input font-size: 16px.
7. Font everywhere: Inter from Google Fonts.
8. All HTML rendered from server data must escape user-controlled strings using a sanitize helper. Never use `innerHTML` with raw server values — use `textContent` or an escape function.

---

## PART 1 — Environment Variables

Append to `server/.env` (do NOT overwrite existing values):

```
GOOGLE_MAPS_API_KEY=AIzaSyCMcoUBCSCFGCLKN0QfXFgSxPvKKUY8fiE
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=BlipOut <noreply@blipout.com>
OTP_EXPIRY_MINUTES=10
ADMIN_PANEL_USERNAME=blipout
ADMIN_PANEL_PASSWORD_HASH=
THELA_SUBSCRIPTION_AMOUNT_PAISE=9900
STORE_ONBOARDING_AMOUNT_PAISE=49900
```

To generate the admin password hash, run once:
```bash
node -e "import('bcryptjs').then(b=>b.default.hash('Hajara@290311',12)).then(h=>{console.log(h);process.exit()})"
```
Copy the output into `ADMIN_PANEL_PASSWORD_HASH=` in `server/.env`.

Append to frontend `.env`:
```
VITE_GOOGLE_MAPS_API_KEY=AIzaSyCMcoUBCSCFGCLKN0QfXFgSxPvKKUY8fiE
VITE_AUTH_PROVIDER=local
```

Update `server/.env.example` with the same keys but empty values.

Update `server/src/config/env.js` — add to the `env` export object:
```js
googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || "",
smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
smtpPort: Number(process.env.SMTP_PORT || 587),
smtpUser: process.env.SMTP_USER || "",
smtpPass: process.env.SMTP_PASS || "",
smtpFrom: process.env.SMTP_FROM || "BlipOut <noreply@blipout.com>",
otpExpiryMinutes: Number(process.env.OTP_EXPIRY_MINUTES || 10),
adminPanelUsername: process.env.ADMIN_PANEL_USERNAME || "blipout",
adminPanelPasswordHash: process.env.ADMIN_PANEL_PASSWORD_HASH || "",
thelaSubscriptionAmountPaise: Number(process.env.THELA_SUBSCRIPTION_AMOUNT_PAISE || 9900),
storeOnboardingAmountPaise: Number(process.env.STORE_ONBOARDING_AMOUNT_PAISE || 49900),
```

---

## PART 2 — Database Migration

Create `supabase/migrations/20260428_01_otp_and_thela.sql`:

```sql
create table if not exists email_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  otp_hash text not null,
  purpose text not null default 'signup',
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_email_otps_email on email_otps(email);

alter table profiles
  add column if not exists email_verified boolean not null default false,
  add column if not exists phone text,
  add column if not exists subscription_status text,
  add column if not exists subscription_expires_at timestamptz,
  add column if not exists is_broadcasting boolean not null default false,
  add column if not exists broadcast_lat numeric(10,7),
  add column if not exists broadcast_lon numeric(10,7),
  add column if not exists broadcast_started_at timestamptz;

create table if not exists thela_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  razorpay_payment_id text unique,
  amount_paise integer not null,
  gst_paise integer not null,
  status text not null default 'pending',
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists store_onboarding_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id),
  user_id uuid not null references profiles(id),
  razorpay_payment_id text unique,
  amount_paise integer not null,
  gst_paise integer not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists thela_followers (
  id uuid primary key default gen_random_uuid(),
  thela_user_id uuid not null references profiles(id),
  follower_user_id uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique(thela_user_id, follower_user_id)
);

create table if not exists thela_stop_requests (
  id uuid primary key default gen_random_uuid(),
  thela_user_id uuid not null references profiles(id),
  customer_user_id uuid not null references profiles(id),
  status text not null default 'pending',
  customer_lat numeric(10,7),
  customer_lon numeric(10,7),
  created_at timestamptz not null default now()
);

create table if not exists notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  event_type text not null,
  title text not null,
  body text,
  data_json jsonb default '{}',
  sent_at timestamptz not null default now(),
  delivered boolean default false
);

alter table orders
  add column if not exists pickup_photo_url text,
  add column if not exists dropoff_photo_url text,
  add column if not exists pickup_photo_at timestamptz,
  add column if not exists dropoff_photo_at timestamptz;

create table if not exists tnc_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  role text not null,
  version text not null default '1.0',
  accepted_at timestamptz not null default now(),
  ip_address text,
  user_agent text
);
```

Register this migration in `server/scripts/run-migrations.js` alongside the existing entries so it runs on `npm run server:migrate`.

---

## PART 3 — Email OTP Service

Create `server/src/services/email-service.js`:

```js
import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let _transporter = null;

function getTransporter() {
  if (!_transporter) {
    _transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: false,
      auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
    });
  }
  return _transporter;
}

export async function sendOtpEmail({ to, otp, purpose = "signup" }) {
  if (!env.smtpUser) {
    console.warn("[email-otp] SMTP not configured. OTP for dev:", otp);
    return;
  }
  const subject = purpose === "signup" ? "Verify your BlipOut account" : "Your BlipOut OTP";
  await getTransporter().sendMail({
    from: env.smtpFrom,
    to,
    subject,
    text: `Your BlipOut OTP is: ${otp}. It expires in ${env.otpExpiryMinutes} minutes.`,
    html: [
      '<div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">',
      '<h2 style="color:#1e1633;margin:0 0 8px">Your BlipOut OTP</h2>',
      '<p style="color:#6f7291;margin:0 0 24px">',
      "Use this code to verify your account. It expires in ",
      env.otpExpiryMinutes,
      " minutes.</p>",
      '<div style="background:#f5f6fa;border-radius:16px;padding:24px;text-align:center">',
      '<span style="font-size:40px;font-weight:700;color:#6c5ce7;letter-spacing:0.2em">',
      otp,
      "</span></div>",
      '<p style="color:#8a8fab;font-size:13px;margin:24px 0 0">',
      "If you did not request this, you can ignore this email.",
      "</p></div>",
    ].join(""),
  });
}
```

Create `server/src/services/otp-service.js`:

```js
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { sendOtpEmail } from "./email-service.js";

function generateOtp() {
  return String(crypto.randomInt(100000, 999999));
}

export async function createAndSendOtp({ email, purpose = "signup" }) {
  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + env.otpExpiryMinutes * 60 * 1000);
  await query(
    "insert into email_otps (email, otp_hash, purpose, expires_at) values ($1, $2, $3, $4)",
    [email.toLowerCase(), otpHash, purpose, expiresAt]
  );
  await sendOtpEmail({ to: email, otp, purpose });
  return { sent: true };
}

export async function verifyOtp({ email, otp, purpose = "signup" }) {
  const { rows } = await query(
    `select id, otp_hash from email_otps
     where email = $1 and purpose = $2 and used_at is null and expires_at > now()
     order by created_at desc limit 1`,
    [email.toLowerCase(), purpose]
  );
  if (!rows.length) return { valid: false, reason: "OTP expired or not found" };
  const match = await bcrypt.compare(String(otp), rows[0].otp_hash);
  if (!match) return { valid: false, reason: "Invalid OTP" };
  await query("update email_otps set used_at = now() where id = $1", [rows[0].id]);
  await query("update profiles set email_verified = true where email = $1", [email.toLowerCase()]);
  return { valid: true };
}
```

---

## PART 4 — Auth Controller & Routes

Replace `server/src/controllers/auth-controller.js`:

```js
import { loginWithLocalAuth, registerWithLocalAuth } from "../services/local-auth-service.js";
import { createAndSendOtp, verifyOtp } from "../services/otp-service.js";
import { query } from "../db/pool.js";

export async function registerLocalAccount(req, res) {
  const data = await registerWithLocalAuth(req.body);
  await createAndSendOtp({ email: req.body.email, purpose: "signup" });
  res.status(201).json({ success: true, data: { ...data, emailVerificationRequired: true } });
}

export async function loginLocalAccount(req, res) {
  const data = await loginWithLocalAuth(req.body);
  res.json({ success: true, data });
}

export async function sendOtp(req, res) {
  const { email, purpose } = req.body;
  if (!email) return res.status(400).json({ success: false, error: "Email required" });
  await createAndSendOtp({ email, purpose: purpose || "signup" });
  res.json({ success: true });
}

export async function confirmOtp(req, res) {
  const { email, otp, purpose } = req.body;
  const result = await verifyOtp({ email, otp: String(otp), purpose: purpose || "signup" });
  if (!result.valid) return res.status(400).json({ success: false, error: result.reason });
  res.json({ success: true });
}

export async function acceptTnc(req, res) {
  const userId = req.auth?.userId || req.body.userId;
  const { role, version } = req.body;
  if (!userId || !role) return res.status(400).json({ success: false, error: "userId and role required" });
  await query(
    "insert into tnc_acceptances (user_id, role, version, ip_address, user_agent) values ($1,$2,$3,$4,$5) on conflict do nothing",
    [userId, role, version || "1.0", req.ip, req.headers["user-agent"] || ""]
  );
  res.json({ success: true });
}
```

Replace `server/src/routes/auth-routes.js`:

```js
import { Router } from "express";
import { loginLocalAccount, registerLocalAccount, sendOtp, confirmOtp, acceptTnc } from "../controllers/auth-controller.js";
import { asyncHandler } from "../utils/async-handler.js";
import { validate } from "../middleware/validate.js";
import { loginSchema, registerSchema } from "../validators/auth.js";

const router = Router();
router.post("/register", validate({ body: registerSchema }), asyncHandler(registerLocalAccount));
router.post("/login", validate({ body: loginSchema }), asyncHandler(loginLocalAccount));
router.post("/otp/send", asyncHandler(sendOtp));
router.post("/otp/verify", asyncHandler(confirmOtp));
router.post("/tnc/accept", asyncHandler(acceptTnc));
export default router;
```

---

## PART 5 — App Config (Full Replacement)

Replace `src/lib/app-config.js` entirely:

```js
export const APP_NAME = "BlipOut";

export const USER_ROLES = {
  CUSTOMER: "customer",
  STORE_OWNER: "store_owner",
  ADMIN: "admin",
  LOCAL_MOBILITY_PROVIDER: "local_mobility_provider",
  THELA_VENDOR: "thela_vendor",
};

export const STORAGE_KEYS = {
  USER_ROLE: "blipout_user_role",
  ROLE_LOCK: "blipout_role_lock",
  USER_LOCATION: "blipout_user_location",
  USER_PREFERENCES: "blipout_user_preferences",
  AUTH_TOKEN: "blipout_auth_token",
  AUTH_SNAPSHOT: "blipout_auth_snapshot",
  FAVORITE_STORES: "blipout_favorite_stores",
  STORE_REVIEWS: "blipout_store_reviews",
  USER_PROFILE_CACHE: "blipout_user_profile_cache",
  CART: "blipout_cart",
  ONBOARDING_DONE: "blipout_onboarding_done",
  PUSH_PROMPT_SHOWN: "push_prompt_shown",
  TNC_ACCEPTED: "blipout_tnc_accepted",
};

export const ROUTES = {
  HOME: "/",
  CALLBACK: "/callback",
  LOGIN_CUSTOMER: "/login-customer",
  LOGIN_STORE: "/login-store",
  LOGIN_PARTNER: "/login-partner",
  LOGIN_THELA: "/login-thela",
  SIGNUP: "/signup",
  CUSTOMER_ONBOARDING: "/onboarding",
  STORE_OWNER_ONBOARDING: "/store-onboarding",
  THELA_ONBOARDING: "/thela-onboarding",
  USER_DASHBOARD: "/user-dashboard",
  STORE_DASHBOARD: "/store-dashboard",
  DELIVERY_DASHBOARD: "/delivery-dashboard",
  THELA_DASHBOARD: "/thela-dashboard",
  ADMIN_DASHBOARD: "/admin-dashboard",
  ADMIN: "/admin",
  DASHBOARD: "/dashboard",
  LOGIN: "/login",
  PROFILE: "/profile",
  SETTINGS: "/settings",
  SUPPORT: "/support",
  TERMS_CUSTOMER: "/terms/customer",
  TERMS_STORE: "/terms/store-owner",
  TERMS_PARTNER: "/terms/delivery-partner",
  TERMS_THELA: "/terms/thela-vendor",
  PRIVACY: "/privacy",
};

export function normalizeRole(role) {
  if (!role) return USER_ROLES.CUSTOMER;
  const v = String(role).trim().toLowerCase();
  if (v === "user" || v === "customer") return USER_ROLES.CUSTOMER;
  if (v === "store_owner" || v === "storeowner" || v === "store owner") return USER_ROLES.STORE_OWNER;
  if (v === "admin") return USER_ROLES.ADMIN;
  if (v === "local_mobility_provider" || v === "delivery_partner" || v === "delivery person") return USER_ROLES.LOCAL_MOBILITY_PROVIDER;
  if (v === "thela_vendor" || v === "thela" || v === "thelavendor") return USER_ROLES.THELA_VENDOR;
  return v;
}

export function getDashboardRoute(role) {
  switch (normalizeRole(role)) {
    case USER_ROLES.STORE_OWNER: return ROUTES.STORE_DASHBOARD;
    case USER_ROLES.LOCAL_MOBILITY_PROVIDER: return ROUTES.DELIVERY_DASHBOARD;
    case USER_ROLES.ADMIN: return ROUTES.ADMIN_DASHBOARD;
    case USER_ROLES.THELA_VENDOR: return ROUTES.THELA_DASHBOARD;
    case USER_ROLES.CUSTOMER:
    default: return ROUTES.USER_DASHBOARD;
  }
}
```

---

## PART 6 — Routes Index Fix

Replace `server/src/routes/index.js`:

```js
import { Router } from "express";
import adminRoutes from "./admin-routes.js";
import aiRoutes from "./ai-routes.js";
import disputeRoutes from "./dispute-routes.js";
import engagementRoutes from "./engagement-routes.js";
import orderRoutes from "./order-routes.js";
import productRoutes from "./product-routes.js";
import profileRoutes from "./profile-routes.js";
import razorpayRoutes from "./razorpay-routes.js";
import storeRoutes from "./store-routes.js";
import walletRoutes from "./wallet-routes.js";
import pushRoutes from "./push-routes.js";
import thelaRoutes from "./thela-routes.js";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();
router.use("/admin", adminRoutes);
router.use("/ai", aiRoutes);
router.use("/stores", storeRoutes);
router.use("/products", productRoutes);
router.use("/orders", orderRoutes);
router.use("/wallet", walletRoutes);
router.use("/payments/razorpay", razorpayRoutes);
router.use("/disputes", disputeRoutes);
router.use("/engagement", engagementRoutes);
router.use("/profile", profileRoutes);
router.use("/push", pushRoutes);
router.use("/thela", thelaRoutes);

if (process.env.ENABLE_DEV_AUTH_BYPASS === "true") {
  router.post("/dev/reset-seed-data", asyncHandler(async (req, res) => {
    await query("delete from order_items where order_id in (select id from orders where created_at < now() - interval '1 hour')");
    await query("delete from wallet_transactions where created_at < now() - interval '1 hour' and transaction_type != 'topup'");
    await query("delete from orders where created_at < now() - interval '1 hour'");
    res.json({ success: true, message: "Demo data cleared." });
  }));
}
export default router;
```

---

## PART 7 — Thela Routes

Create `server/src/routes/thela-routes.js`:

```js
import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/require-role.js";
import { asyncHandler } from "../utils/async-handler.js";
import { query } from "../db/pool.js";
import { ROLES } from "../config/constants.js";

const router = Router();
router.use(requireAuth);
router.use(requireRole(ROLES.THELA_VENDOR));

router.post("/broadcast/start", asyncHandler(async (req, res) => {
  const { lat, lon } = req.body;
  if (!lat || !lon) return res.status(400).json({ success: false, error: "lat and lon required" });
  await query(
    "update profiles set is_broadcasting=true, broadcast_lat=$1, broadcast_lon=$2, broadcast_started_at=now() where id=$3",
    [lat, lon, req.auth.userId]
  );
  res.json({ success: true });
}));

router.post("/broadcast/stop", asyncHandler(async (req, res) => {
  await query("update profiles set is_broadcasting=false, broadcast_lat=null, broadcast_lon=null where id=$1", [req.auth.userId]);
  res.json({ success: true });
}));

router.get("/followers", asyncHandler(async (req, res) => {
  const { rows } = await query(
    "select p.id, p.full_name from thela_followers tf join profiles p on p.id=tf.follower_user_id where tf.thela_user_id=$1",
    [req.auth.userId]
  );
  res.json({ success: true, data: rows });
}));

router.get("/stop-requests", asyncHandler(async (req, res) => {
  const { rows } = await query(
    "select sr.*, p.full_name as customer_name from thela_stop_requests sr join profiles p on p.id=sr.customer_user_id where sr.thela_user_id=$1 and sr.status='pending' order by sr.created_at desc",
    [req.auth.userId]
  );
  res.json({ success: true, data: rows });
}));

router.patch("/stop-requests/:id", asyncHandler(async (req, res) => {
  const { status } = req.body;
  await query("update thela_stop_requests set status=$1 where id=$2 and thela_user_id=$3", [status, req.params.id, req.auth.userId]);
  res.json({ success: true });
}));

router.post("/subscription/renew", asyncHandler(async (req, res) => {
  const { razorpay_payment_id } = req.body;
  if (!razorpay_payment_id) return res.status(400).json({ success: false, error: "payment_id required" });
  const newEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await query("update profiles set subscription_status='active', subscription_expires_at=$1 where id=$2", [newEnd, req.auth.userId]);
  await query(
    "insert into thela_subscriptions (user_id, razorpay_payment_id, amount_paise, gst_paise, status, period_start, period_end) values ($1,$2,9900,1508,'active',now(),$3) on conflict (razorpay_payment_id) do nothing",
    [req.auth.userId, razorpay_payment_id, newEnd]
  );
  res.json({ success: true, data: { expiresAt: newEnd } });
}));

export default router;
```

Also add to `server/src/routes/public-routes.js` (before `export default router`):

```js
router.get("/thela/nearby", asyncHandler(async (req, res) => {
  const lat = parseFloat(req.query.lat);
  const lon = parseFloat(req.query.lon);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return res.status(400).json({ success: false, error: "lat and lon required" });
  const { rows } = await query(
    "select id, full_name, broadcast_lat, broadcast_lon from profiles where default_role='thela_vendor' and is_broadcasting=true",
    []
  );
  const nearby = rows.filter(r => {
    const dLat = (r.broadcast_lat - lat) * 111000;
    const dLon = (r.broadcast_lon - lon) * 111000 * Math.cos(lat * Math.PI / 180);
    return Math.sqrt(dLat * dLat + dLon * dLon) <= 75;
  });
  res.json({ success: true, data: nearby });
}));

router.post("/thela/:thelaUserId/follow", asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ success: false, error: "Auth required" });
  res.status(501).json({ success: false, error: "Use authenticated /api/v1/thela endpoint" });
}));
```

---

## PART 8 — Backend Admin Panel

Install `cookie-parser`: add `"cookie-parser": "^1.4.6"` to `package.json` dependencies.

Create `server/src/admin/index.js`:

```js
import { Router } from "express";
import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";

const router = Router();
const SESSIONS = new Map();

function esc(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function requireSession(req, res, next) {
  const token = req.cookies?.blipout_admin || req.headers["x-admin-token"];
  if (!token || !SESSIONS.has(token)) {
    if (req.accepts("html")) return res.redirect("/blipout-admin/panel");
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }
  next();
}

router.post("/api/login", async (req, res) => {
  if (!env.adminPanelPasswordHash) return res.status(503).json({ success: false, error: "Admin panel not configured — set ADMIN_PANEL_PASSWORD_HASH" });
  const { username, password } = req.body || {};
  if (username !== env.adminPanelUsername) return res.status(401).json({ success: false, error: "Invalid credentials" });
  const valid = await bcrypt.compare(String(password || ""), env.adminPanelPasswordHash);
  if (!valid) return res.status(401).json({ success: false, error: "Invalid credentials" });
  const token = randomUUID();
  SESSIONS.set(token, { at: Date.now() });
  res.cookie("blipout_admin", token, { httpOnly: true, sameSite: "strict", maxAge: 8 * 3600 * 1000 });
  res.json({ success: true, token });
});

router.post("/api/logout", (req, res) => {
  const token = req.cookies?.blipout_admin;
  if (token) SESSIONS.delete(token);
  res.clearCookie("blipout_admin");
  res.json({ success: true });
});

router.use(requireSession);

router.get("/api/stats", async (req, res) => {
  const [u, s, o, rev, t, d] = await Promise.all([
    query("select count(*)::int as n from profiles"),
    query("select count(*)::int as n from stores"),
    query("select count(*)::int as n from orders where created_at > now() - interval '24 hours'"),
    query("select coalesce(sum(grand_total),0) as n from orders where status!='cancelled' and created_at > now() - interval '24 hours'"),
    query("select count(*)::int as n from profiles where default_role='thela_vendor' and is_broadcasting=true"),
    query("select count(*)::int as n from disputes where status='open'"),
  ]);
  res.json({ success: true, data: { totalUsers: u.rows[0].n, totalStores: s.rows[0].n, ordersToday: o.rows[0].n, revenueToday: Number(rev.rows[0].n), activeThelasNow: t.rows[0].n, openDisputes: d.rows[0].n } });
});

router.get("/api/users", async (req, res) => {
  const params = [];
  const conds = [];
  if (req.query.search) { params.push("%" + req.query.search + "%"); conds.push("(full_name ilike $" + params.length + " or email ilike $" + params.length + ")"); }
  if (req.query.role) { params.push(req.query.role); conds.push("default_role=$" + params.length); }
  const where = conds.length ? "where " + conds.join(" and ") : "";
  params.push(50, (Number(req.query.page || 1) - 1) * 50);
  const { rows } = await query("select id,full_name,email,default_role,email_verified,created_at,subscription_status,is_broadcasting from profiles " + where + " order by created_at desc limit $" + (params.length - 1) + " offset $" + params.length, params);
  res.json({ success: true, data: rows });
});

router.get("/api/stores", async (req, res) => {
  const params = [];
  const where = req.query.status ? (params.push(req.query.status), "where s.onboarding_status=$1") : "";
  const { rows } = await query("select s.id,s.business_name,s.onboarding_status,s.is_active,p.full_name as owner_name,p.email as owner_email,count(distinct o.id)::int as total_orders,coalesce(sum(o.grand_total),0) as total_revenue from stores s join profiles p on p.id=s.owner_id left join orders o on o.store_id=s.id and o.status!='cancelled' " + where + " group by s.id,p.full_name,p.email order by s.created_at desc", params);
  res.json({ success: true, data: rows });
});

router.patch("/api/stores/:storeId/status", async (req, res) => {
  const { status } = req.body;
  await query("update stores set onboarding_status=$1, is_active=$2 where id=$3", [status, status === "approved", req.params.storeId]);
  res.json({ success: true });
});

router.get("/api/orders", async (req, res) => {
  const params = [];
  const conds = [];
  if (req.query.status) { params.push(req.query.status); conds.push("o.status=$" + params.length); }
  if (req.query.date) { params.push(req.query.date); conds.push("o.created_at::date=$" + params.length + "::date"); }
  const where = conds.length ? "where " + conds.join(" and ") : "";
  params.push(50, (Number(req.query.page || 1) - 1) * 50);
  const { rows } = await query("select o.id,o.order_number,o.status,o.grand_total,o.created_at,o.pickup_photo_url,o.dropoff_photo_url,s.business_name as store_name,p.full_name as customer_name from orders o join stores s on s.id=o.store_id join profiles p on p.id=o.customer_id " + where + " order by o.created_at desc limit $" + (params.length - 1) + " offset $" + params.length, params);
  res.json({ success: true, data: rows });
});

router.get("/api/transactions", async (req, res) => {
  const offset = (Number(req.query.page || 1) - 1) * 50;
  const { rows } = await query("select wt.*,p.full_name,p.email from wallet_transactions wt join profiles p on p.id=wt.user_id order by wt.created_at desc limit 50 offset $1", [offset]);
  res.json({ success: true, data: rows });
});

router.get("/api/disputes", async (req, res) => {
  const { rows } = await query("select d.*,p.full_name as reporter_name,o.order_number from disputes d join profiles p on p.id=d.reporter_id join orders o on o.id=d.order_id order by d.created_at desc limit 100");
  res.json({ success: true, data: rows });
});

router.get("/api/subscriptions", async (req, res) => {
  const { rows } = await query("select ts.*,p.full_name,p.email from thela_subscriptions ts join profiles p on p.id=ts.user_id order by ts.created_at desc limit 100");
  res.json({ success: true, data: rows });
});

router.post("/api/delivery-partners", async (req, res) => {
  const { fullName, email, password, phone } = req.body || {};
  if (!fullName || !email || !password) return res.status(400).json({ success: false, error: "fullName, email, password required" });
  const exists = await query("select id from profiles where email=$1", [email.toLowerCase()]);
  if (exists.rows.length) return res.status(409).json({ success: false, error: "Email already registered" });
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await query(
    "insert into profiles (full_name,email,password_hash,default_role,auth_provider,email_verified,phone) values ($1,$2,$3,'local_mobility_provider','local',true,$4) returning id,full_name,email,default_role",
    [fullName, email.toLowerCase(), hash, phone || null]
  );
  res.status(201).json({ success: true, data: rows[0] });
});

router.patch("/api/users/:userId/suspend", async (req, res) => {
  await query("update profiles set is_active=false where id=$1", [req.params.userId]);
  res.json({ success: true });
});

export { esc };
export default router;
```

Create `server/src/admin/panel.html` — a complete self-contained HTML admin panel with Bootstrap 5 CDN, vanilla JS, and proper escaping of all user-controlled data via a client-side `esc()` function. The panel must:

1. Show a full-page login form first. On login success (POST to `/blipout-admin/api/login`), show the main layout.
2. Main layout: fixed sidebar (dark purple `#1e1633`) with nav links for: Dashboard, Users, Stores, Orders, Transactions, Disputes, Subscriptions, Create Delivery Partner. Content area on the right.
3. Each tab fetches data from the API endpoints and renders it into a Bootstrap table.
4. All dynamic content rendered into the DOM must use `textContent` assignment, or if using `innerHTML` for structural HTML, all user-supplied string values must be passed through an `esc(str)` function that escapes `&`, `<`, `>`, `"`, `'`.
5. The `esc` function:
   ```js
   function esc(s) {
     if (s == null) return '';
     return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
   }
   ```
6. Stat cards on Dashboard with live numbers from `/api/stats`.
7. Users table: ID (first 8 chars), Name, Email, Role badge, Verified, Joined date, Suspend button.
8. Stores table: Name, Owner, Status badge, Orders, Revenue, Approve/Reject buttons.
9. Orders table: Order#, Customer, Store, Status, Total, Pickup Photo (✓/✗), Dropoff Photo (✓/✗), Date.
10. Transactions table: User, Type, Amount, Description, Date.
11. Disputes table: Order#, Reporter, Reason, Status, Date.
12. Subscriptions table: Vendor, Amount, Status, Expires, Date.
13. Create Delivery Partner: form with fullName, email, phone, password. POST to `/api/delivery-partners`.
14. Logout button calls `/api/logout` then reloads.
15. Use Inter font from Google Fonts.
16. Primary accent: `#6c5ce7`. Background: `#f8f9fa`.

Write the complete HTML to this file. Do not use placeholders — write the entire working file.

Mount in `server/src/app.js`. After the existing imports, add:

```js
import cookieParser from "cookie-parser";
import adminPanel from "./admin/index.js";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
```

After `app.use(express.json(...))` add:
```js
app.use(cookieParser());
```

After the `/api/readiness` route add:
```js
const adminPanelHtml = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "admin/panel.html"), "utf-8");
app.use("/blipout-admin/api", adminPanel);
app.get(["/blipout-admin", "/blipout-admin/panel"], (req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(adminPanelHtml);
});
```

---

## PART 9 — Fee Service Update

In `server/src/services/fee-service.js`, add:

```js
export function calculateDeliveryFeeByDistance({ distanceMeters = 0 }) {
  const units = Math.max(1, Math.ceil(distanceMeters / 100));
  return roundMoney(units * 2);
}

export const CONVENIENCE_FEE_BASE = 8;
export const CONVENIENCE_FEE_GST_RATE = 0.18;
export const CONVENIENCE_FEE_TOTAL = roundMoney(CONVENIENCE_FEE_BASE * (1 + CONVENIENCE_FEE_GST_RATE));
```

In `server/src/services/order-service.js`, update `placeOrder()`:
- Replace the existing delivery fee calculation with `calculateDeliveryFeeByDistance({ distanceMeters: req.distanceMeters || distanceKm * 1000 })`
- Add convenience fee: `CONVENIENCE_FEE_TOTAL` (₹9.44) charged to customer on top of subtotal
- The delivery fee is paid by the store owner: subtract it from store payout, do NOT add to customer total
- Store both `delivery_fee` and `convenience_fee` on the order record
- GST on delivery: 5% (logistics rate). GST on convenience fee: 18% (platform service rate).

---

## PART 10 — Razorpay Routes Addition

In `server/src/routes/razorpay-routes.js`, add these two routes:

```js
router.post("/create-order", requireAuth, asyncHandler(async (req, res) => {
  const { type } = req.body;
  const amounts = { thela: env.thelaSubscriptionAmountPaise, store: env.storeOnboardingAmountPaise };
  const amountPaise = amounts[type];
  if (!amountPaise) return res.status(400).json({ success: false, error: "Invalid type" });
  const Razorpay = (await import("razorpay")).default;
  const rzp = new Razorpay({ key_id: env.razorpayKeyId, key_secret: env.razorpayKeySecret });
  const order = await rzp.orders.create({ amount: amountPaise, currency: "INR", receipt: [type, req.auth.userId.slice(0, 8), Date.now()].join("_") });
  res.json({ success: true, data: { orderId: order.id, amountPaise, keyId: env.razorpayKeyId, currency: "INR" } });
}));

router.post("/verify-onboarding", requireAuth, asyncHandler(async (req, res) => {
  const { razorpay_payment_id, razorpay_order_id, razorpay_signature, storeData } = req.body;
  const expectedSig = require("crypto").createHmac("sha256", env.razorpayKeySecret).update(razorpay_order_id + "|" + razorpay_payment_id).digest("hex");
  if (expectedSig !== razorpay_signature) return res.status(400).json({ success: false, error: "Invalid payment signature" });
  const { rows } = await query(
    "insert into stores (business_name, description, owner_id, onboarding_status, is_active, address_line, lat, lon, phone) values ($1,$2,$3,'approved',true,$4,$5,$6,$7) returning *",
    [storeData.businessName, storeData.description || "", req.auth.userId, storeData.address || "", storeData.lat || null, storeData.lon || null, storeData.phone || null]
  );
  const store = rows[0];
  await query(
    "insert into store_onboarding_payments (store_id,user_id,razorpay_payment_id,amount_paise,gst_paise,status) values ($1,$2,$3,49900,7611,'paid') on conflict (razorpay_payment_id) do nothing",
    [store.id, req.auth.userId, razorpay_payment_id]
  );
  res.json({ success: true, data: { store } });
}));
```

Note: replace `require("crypto")` with `import { createHmac } from "crypto"` at the top of the file if the file uses ESM.

---

## PART 11 — Delivery Photo Endpoints

In `server/src/routes/order-routes.js`, import multer (it should already be imported — verify). Add:

```js
router.post("/:orderId/pickup-photo", requireAuth, upload.single("photo"), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
  const url = "/uploads/" + req.file.filename;
  await query(
    "update orders set pickup_photo_url=$1, pickup_photo_at=now(), status='in_transit' where id=$2 and delivery_partner_id=$3",
    [url, req.params.orderId, req.auth.userId]
  );
  res.json({ success: true, data: { photoUrl: url } });
}));

router.post("/:orderId/dropoff-photo", requireAuth, upload.single("photo"), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: "Photo required" });
  const url = "/uploads/" + req.file.filename;
  await query(
    "update orders set dropoff_photo_url=$1, dropoff_photo_at=now(), status='delivered' where id=$2 and delivery_partner_id=$3",
    [url, req.params.orderId, req.auth.userId]
  );
  res.json({ success: true, data: { photoUrl: url } });
}));
```

---

## PART 12 — Notification Service

Create `server/src/services/notification-service.js`:

```js
import { query } from "../db/pool.js";
import { env } from "../config/env.js";

async function getWebPush() {
  const wp = await import("web-push");
  if (env.vapidPublicKey && env.vapidPrivateKey) {
    wp.default.setVapidDetails(env.vapidEmail, env.vapidPublicKey, env.vapidPrivateKey);
  }
  return wp.default;
}

export async function sendPushToUser(userId, payload) {
  if (!env.vapidPublicKey) return;
  const webpush = await getWebPush();
  const { rows } = await query("select endpoint, subscription_json from push_subscriptions where user_id=$1 and is_active=true", [userId]);
  for (const row of rows) {
    try {
      await webpush.sendNotification(row.subscription_json, JSON.stringify(payload));
    } catch (e) {
      if (e.statusCode === 410 || e.statusCode === 404) {
        await query("update push_subscriptions set is_active=false where endpoint=$1", [row.endpoint]);
      }
    }
  }
  await query(
    "insert into notification_log (user_id, event_type, title, body, data_json) values ($1,$2,$3,$4,$5)",
    [userId, payload.data?.event || "generic", payload.title, payload.body || null, payload.data || {}]
  );
}

export async function notifyOrderPlaced({ order, storeOwnerId }) {
  await sendPushToUser(storeOwnerId, { title: "New Order! 🛒", body: "Order #" + order.order_number + " — ₹" + order.grand_total, data: { event: "order_placed", orderId: order.id }, actions: [{ action: "accept", title: "Accept" }] });
}

export async function notifyOrderStatus({ order, customerId, status }) {
  const map = {
    confirmed: { title: "Order Confirmed ✅", body: "Your order #" + order.order_number + " was confirmed by the store." },
    in_transit: { title: "On the Way 🛵", body: "Your order is out for delivery." },
    delivered: { title: "Delivered! 🎉", body: "Order #" + order.order_number + " delivered. Tap to rate.", actions: [{ action: "rate", title: "Rate Experience" }] },
    cancelled: { title: "Order Cancelled", body: "Order #" + order.order_number + " was cancelled." },
  };
  const msg = map[status];
  if (msg) await sendPushToUser(customerId, { ...msg, data: { event: "order_" + status, orderId: order.id } });
}

export async function notifyRiderAvailable({ riderId, order }) {
  await sendPushToUser(riderId, { title: "Delivery Available 🛵", body: "Pickup from " + (order.store_name || "store"), data: { event: "pickup_available", orderId: order.id }, actions: [{ action: "accept", title: "Accept" }, { action: "decline", title: "Decline" }] });
}

export async function notifyNearbyThela({ thelaUserId, thelaName, customerIds }) {
  for (const cid of customerIds) {
    await sendPushToUser(cid, { title: "🛺 " + thelaName + " is nearby!", body: "Tap to stop them before they pass.", data: { event: "thela_nearby", thelaUserId }, actions: [{ action: "stop", title: "Stop Him!" }, { action: "dismiss", title: "No Thanks" }] });
  }
}

export async function notifyThelaStop({ thelaUserId, customerName }) {
  await sendPushToUser(thelaUserId, { title: customerName + " wants you to stop! 🛑", body: "A nearby customer wants to buy from you.", data: { event: "thela_stop_request" } });
}

export async function notifyWalletCredit({ userId, amount }) {
  await sendPushToUser(userId, { title: "Wallet Credited 💰", body: "₹" + amount + " added to your BlipOut wallet.", data: { event: "wallet_credit" } });
}
```

Wire `notifyOrderPlaced` into `order-service.js` after successful order insert.
Wire `notifyOrderStatus` into order status update in order-routes or order-service when status changes.
Wire `notifyRiderAvailable` when order status becomes `ready_for_pickup`.
Wire `notifyNearbyThela` in `thela-routes.js` `broadcast/start` handler — after updating the profile, query followers with push subscriptions within 75m and call `notifyNearbyThela`.

---

## PART 13 — Google Maps Component

Run: `npm install @react-google-maps/api`

Create `src/components/GoogleMap.jsx`:

```jsx
import { GoogleMap as GMap, Marker, useJsApiLoader } from "@react-google-maps/api";

const LIBRARIES = ["places"];

export default function GoogleMap({
  center,
  markers = [],
  draggableMarker = false,
  onMarkerDrag,
  zoom = 15,
  className = "w-full h-64 rounded-2xl",
}) {
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries: LIBRARIES,
  });

  if (!isLoaded) {
    return <div className={"bg-gray-100 animate-pulse rounded-2xl " + className} />;
  }

  return (
    <GMap
      mapContainerClassName={className}
      center={center}
      zoom={zoom}
      options={{
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
        styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
      }}
    >
      {markers.map((m, i) => (
        <Marker
          key={i}
          position={m.position}
          label={m.label}
          draggable={draggableMarker && i === 0}
          onDragEnd={
            draggableMarker && i === 0 && onMarkerDrag
              ? (e) => onMarkerDrag({ lat: e.latLng.lat(), lon: e.latLng.lng() })
              : undefined
          }
        />
      ))}
    </GMap>
  );
}
```

Replace usages of `react-leaflet` and `MapView.jsx` in all pages with this component. Pass `center={{ lat, lng }}` and `markers={[{ position: { lat, lng }, label: "You" }]}`.

---

## PART 14 — Login Page: Delivery Partner, Thela

In `src/pages/Login.jsx`:

1. Import `ShoppingCart` from lucide-react (for Small vendor role icon).
2. Add `USER_ROLES.THELA_VENDOR` to `roleMeta`:
```js
[USER_ROLES.THELA_VENDOR]: {
  eyebrow: "Small vendor sign in",
  title: "Back to your mobile store.",
  description: "Go live on the map. Your customers are waiting nearby.",
  panelLabel: "Small vendor access",
  panelTitle: "Your neighbourhood knows you.",
  panelBody: "Start broadcasting your location and let nearby subscribers know you are here.",
  icon: ShoppingCart,
  bullets: ["Go live on map", "Manage inventory", "Subscription status"],
  alternateRoute: ROUTES.LOGIN_CUSTOMER,
  alternateCta: "Customer access?",
  primaryCta: "Continue as Small vendor",
},
```

3. For the `LOCAL_MOBILITY_PROVIDER` role: hide "Don't have an account?" / sign-up link. Show instead:
```jsx
{role === USER_ROLES.LOCAL_MOBILITY_PROVIDER && (
  <p className="mt-4 text-center text-sm text-[#8a8fab]">
    Credentials are issued by BlipOut.<br />
    Contact your supervisor if you need access.
  </p>
)}
```

4. Add `/login-thela` route in `src/main.jsx`:
```jsx
<Route
  path={ROUTES.LOGIN_THELA}
  element={<AuthRoute element={<Login role={USER_ROLES.THELA_VENDOR} />} />}
/>
```

In `src/pages/Signup.jsx`: remove `LOCAL_MOBILITY_PROVIDER` / "Delivery Partner" from any role selector dropdown or radio group.

---

## PART 15 — Terms & Conditions Pages

Create `src/pages/TermsAndConditions.jsx`. It receives a `role` prop. It renders:
- A scrollable content area with the full T&C text for the role (see text below)
- A progress indicator at the bottom: "Scroll to the bottom to accept"
- An "I Have Read and Accept the Terms" button that is **disabled** until the user has scrolled to within 50px of the bottom of the content
- On click: calls `POST /api/v1/public/auth/tnc/accept` with `{ userId, role, version: "1.0" }`, sets `localStorage.setItem("blipout_tnc_accepted_" + role, "true")`, then navigates to `getDashboardRoute(role)`

Use an `onScroll` handler on the scrollable div to detect when user reaches the bottom.

Create `src/pages/PrivacyPolicy.jsx` — renders the privacy policy text (see below) in a clean readable layout. Add a "Back" button. No accept required for this page.

Add routes in `src/main.jsx`:
```jsx
<Route path={ROUTES.TERMS_CUSTOMER} element={<TermsAndConditions role={USER_ROLES.CUSTOMER} />} />
<Route path={ROUTES.TERMS_STORE} element={<TermsAndConditions role={USER_ROLES.STORE_OWNER} />} />
<Route path={ROUTES.TERMS_PARTNER} element={<TermsAndConditions role={USER_ROLES.LOCAL_MOBILITY_PROVIDER} />} />
<Route path={ROUTES.TERMS_THELA} element={<TermsAndConditions role={USER_ROLES.THELA_VENDOR} />} />
<Route path={ROUTES.PRIVACY} element={<PrivacyPolicy />} />
```

Wire T&C into signup flow: After OTP verification in `src/pages/Signup.jsx`, before redirecting to dashboard, navigate to the T&C route for the user's role. Only after T&C acceptance does the user land on the dashboard.

The TermsAndConditions component should render the following text for each role. Store the text in a `const TERMS` object keyed by role:

### CUSTOMER TERMS (version 1.0, effective 28 April 2026)

```
TERMS OF USE — CUSTOMER

1. ACCEPTANCE
By creating a BlipOut account as a customer, you agree to these Terms in full. If you do not agree, do not use the platform.

2. NATURE OF PLATFORM
BlipOut is a technology intermediary connecting customers with local stores and independent delivery partners. BlipOut is not a retailer, delivery operator, or food service provider. BlipOut does not own or sell any products listed on the platform. Your purchase is a contract between you and the store.

3. FEES AND PAYMENTS
3.1 A platform convenience fee of ₹8 plus GST at 18% (total ₹9.44) applies to every order placed through BlipOut. This fee is non-refundable once an order is placed.
3.2 Payments are processed by Razorpay Payment Solutions Pvt. Ltd. BlipOut does not store your card, UPI, or bank credentials.
3.3 Wallet top-ups are non-refundable but your wallet balance carries forward indefinitely and may be used on future orders.
3.4 All prices displayed on the platform are inclusive of the store's listed price. Delivery fees are not shown to customers and are borne by the store.

4. ORDERS, CANCELLATIONS, AND REFUNDS
4.1 Orders may be cancelled before a store confirms acceptance.
4.2 Once confirmed, cancellations are subject to the store's cancellation policy.
4.3 Refunds for valid cancellations are credited to your BlipOut wallet within 2 business days.
4.4 BlipOut does not guarantee refunds for product quality issues. Such matters are between you and the store.

5. DELIVERY
5.1 Deliveries are performed by independent partners, not BlipOut employees.
5.2 Delivery ETAs are estimates only.
5.3 You are responsible for ensuring someone is available at the delivery address.

6. PROHIBITED CONDUCT
You may not place fraudulent orders, abuse the refund process, harass store owners or delivery partners, or attempt to circumvent platform fees.

7. LIMITATION OF LIABILITY
To the maximum extent permitted by Indian law, BlipOut's liability for any claim arising from your use of the platform is limited to the value of the convenience fee paid on the relevant transaction.

8. GOVERNING LAW
These Terms are governed by the laws of India. Disputes are subject to the exclusive jurisdiction of competent courts in India.

9. UPDATES
BlipOut may update these Terms. Continued use after notification constitutes acceptance of the revised Terms.
```

### STORE OWNER TERMS (version 1.0, effective 28 April 2026)

```
TERMS OF USE — STORE OWNER

1. ACCEPTANCE
By registering a store on BlipOut, you agree to these Terms in full.

2. ONBOARDING FEE
2.1 A one-time, non-refundable platform activation fee of ₹499 (GST inclusive at 18%; base price ₹423.73 + GST ₹76.27) is required to activate your store. Payment of this fee does not guarantee any minimum order volume.
2.2 This fee is strictly non-refundable under any circumstances including store suspension, voluntary closure, or non-use.

3. DELIVERY FEE
3.1 A per-order delivery fee of ₹2 per 100 metres (minimum ₹2) is charged to you as the store owner. GST at 5% (logistics rate) applies on this fee.
3.2 This fee is deducted from your order payout before crediting to your store wallet. It is not passed on to or visible to customers.

4. PAYOUTS
4.1 Net order value (after delivery fee and applicable platform deductions) is credited to your BlipOut store wallet.
4.2 Wallet withdrawal to a bank account is processed manually by BlipOut at agreed intervals.

5. YOUR RESPONSIBILITIES
5.1 You are solely responsible for accuracy of product listings (name, price, description, quantity, expiry date).
5.2 You must fulfil all accepted orders promptly. Repeated non-fulfilment results in store suspension without refund of the onboarding fee.
5.3 You must hold all required local business registrations, FSSAI licences (where applicable), and GST registration if your turnover exceeds the applicable threshold under Indian GST law.
5.4 BlipOut is not responsible for disputes arising from product quality, incorrect items, or store-side failures.

6. SUSPENSION
BlipOut may suspend or permanently remove a store for high dispute rates, fraudulent activity, or breach of these Terms. The onboarding fee is not refunded upon suspension or removal.

7. GOVERNING LAW
These Terms are governed by the laws of India.
```

### DELIVERY PARTNER TERMS (version 1.0, effective 28 April 2026)

```
TERMS OF USE — DELIVERY PARTNER

1. INDEPENDENT CONTRACTOR
You are an independent contractor, not an employee, agent, or representative of BlipOut. BlipOut does not provide employment benefits, statutory entitlements, insurance, or equipment.

2. ACCOUNT ACCESS
Delivery partner accounts are created exclusively by BlipOut. You may not self-register. Sharing your credentials is a breach of these Terms and results in immediate termination.

3. MANDATORY PHOTO PROOF
3.1 At Pickup: Before departing any pickup location, you must photograph the package and/or products using the BlipOut app and upload the image. The order status cannot advance to "In Transit" until this photograph is uploaded.
3.2 At Drop-off: Before marking any order as "Delivered," you must photograph the delivered items at the customer's location and upload the image.
3.3 Both photographs are legally binding records of the condition of goods at each handover point. Failure to upload either photograph is a material breach of these Terms and grounds for immediate suspension.

4. LIABILITY FOR DAMAGE
4.1 From the moment you take custody of goods at pickup until delivery confirmation, you are fully and exclusively accountable for any damage, loss, spoilage, spillage, theft, or tampering.
4.2 In any damage claim, the pickup and drop-off photographs serve as the primary evidence. If goods appear undamaged at pickup and damaged at drop-off, you are liable for the full replacement value as assessed by BlipOut.
4.3 BlipOut and the store owner are not liable for damage occurring during the delivery period.

5. CONDUCT
Professional conduct with customers and store owners is mandatory. Harassment, violence, intoxication while on duty, or fraudulent behaviour results in immediate and permanent termination.

6. EARNINGS
Delivery earnings are recorded in the BlipOut system and paid externally (cash or UPI) by BlipOut at agreed intervals. BlipOut may withhold payment for deliveries where these Terms were violated.

7. GOVERNING LAW
These Terms are governed by the laws of India.
```

### SMALL VENDOR TERMS (version 1.0, effective 28 April 2026)

```
TERMS OF USE — SMALL VENDOR

1. SUBSCRIPTION
1.1 Access to the Small Vendor platform requires a monthly subscription of ₹99 (GST inclusive at 18%; base ₹83.90 + GST ₹15.10).
1.2 Subscriptions are strictly non-refundable, including for partial months, voluntary cancellation, or account suspension.
1.3 If your subscription lapses, your profile is hidden from customers and location broadcasting is disabled until renewal.

2. LOCATION BROADCASTING
2.1 The "Go Live" feature broadcasts your GPS location to customers within approximately 75 metres.
2.2 Location data is used only during active broadcasts and is purged from customer-visible surfaces within 30 days.
2.3 You may end your broadcast at any time.

3. STOP REQUESTS
3.1 Nearby subscribed customers may send a "Stop" request when they see your broadcast notification. This is a customer request, not a legal obligation.
3.2 BlipOut is not liable for any financial impact resulting from stop requests or the absence thereof.

4. COMPLIANCE
4.1 You are solely responsible for compliance with all applicable municipal, health, and food safety regulations governing mobile street vendors in your operating area.
4.2 BlipOut does not verify your permits, licences, or certifications. All regulatory liability rests with you.
4.3 BlipOut is not liable for action taken by local authorities, health inspectors, or any third party against you.

5. CONTENT
Product listings must be accurate and not misleading. False advertising results in account termination without refund of any subscription fees paid.

6. GOVERNING LAW
These Terms are governed by the laws of India.
```

### PRIVACY POLICY (version 1.0, effective 28 April 2026)

```
PRIVACY POLICY

BlipOut ("we," "us," "our") is committed to protecting your personal data. This Policy is published in accordance with the Information Technology Act, 2000, the Information Technology (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011, and the Digital Personal Data Protection Act, 2023.

1. DATA WE COLLECT
• Account data: full name, email address, phone number, account role.
• Location data: GPS coordinates collected during customer store browsing (with permission), Small vendor live broadcasts, and delivery partner active assignments.
• Payment data: Razorpay processes all payments. We store only the Razorpay order ID and payment ID. We never store card numbers, CVV codes, or bank credentials.
• Device data: device type, operating system, browser, IP address, and push notification endpoint.
• Proof photographs: images uploaded by delivery partners at pickup and drop-off, retained for 12 months.
• Communications: in-app messages, dispute records, and AI assistant conversations retained for dispute resolution and service improvement.

2. HOW WE USE YOUR DATA
• To operate the platform: fulfil orders, process payments, assign deliveries, resolve disputes.
• To send notifications: order updates, Small vendor location alerts, system messages.
• To improve the service: aggregated, anonymised usage analytics only.
• To comply with law: we may disclose data if required by a valid court order or government direction under applicable Indian law.

3. DATA SHARING
We do not sell your personal data. We share data only with:
• Razorpay Payment Solutions Pvt. Ltd. — payment processing
• Google LLC — maps and geocoding services
• Supabase Inc. — database infrastructure
• Google DeepMind / Groq Inc. — AI assistant (your chat messages are processed by these APIs; do not include sensitive personal information in AI chat)

4. DATA RETENTION
Active account data is retained while your account is active. Location broadcast data is purged after 30 days. Proof photographs are retained for 12 months. You may request account deletion and data erasure by emailing privacy@blipout.com. Requests are processed within 30 days.

5. SECURITY
We use HTTPS/TLS for all data in transit, bcrypt password hashing, signed JWT session tokens, parameterised SQL queries to prevent injection, and rate limiting on all sensitive endpoints.

6. YOUR RIGHTS
Under applicable Indian data protection law, you have the right to access, correct, and request deletion of your personal data. Contact: privacy@blipout.com.

7. CHANGES
We will notify registered users by email for material changes to this Policy.

8. CONTACT
privacy@blipout.com
```

---

## PART 16 — UI/UX: Font, Global Styles, No Dark Mode

In `index.html`, inside `<head>`, add:
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,300..700;1,14..32,300..700&display=swap" rel="stylesheet">
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#6c5ce7">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="BlipOut">
```

In `src/index.css`, at the very top, add:
```css
*, *::before, *::after { box-sizing: border-box; }
:root {
  --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --color-primary: #6c5ce7;
  --color-bg: #f5f6fa;
  --color-surface: #ffffff;
  --color-text: #1e1633;
  --color-muted: #6f7291;
  --color-border: rgba(30,22,51,0.08);
}
body { font-family: var(--font-sans); background: var(--color-bg); color: var(--color-text); -webkit-font-smoothing: antialiased; }
input, textarea, select, button { font-family: var(--font-sans); }
input, textarea, select { font-size: 16px !important; }
```

In `tailwind.config.js`, update:
```js
theme: {
  extend: {
    fontFamily: {
      sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
    },
  },
},
```

Search all files in `src/` for `dark:` and remove every Tailwind dark mode class. Do NOT add dark mode variants to any new code.

---

## PART 17 — Homepage Overhaul

Replace `src/App.jsx` (the homepage / landing page component) with a warm, commercial Indian app landing page:

Structure:
1. **Navbar**: BlipOut text logo (left, `#6c5ce7` color, Inter bold), "Sign In" dropdown (Customer / Store Owner / Small Vendor), no other nav items.
2. **Hero**: Full-width section, gradient background (`linear-gradient(135deg, #6c5ce7 0%, #a29bfe 50%, #f39c12 100%)`), white text. Headline: "Your neighbourhood, at your door." Subheadline: "Shop from local stores near you. Real people. Real products. Delivered in minutes." Two buttons: "Start Shopping →" (white bg, purple text, → `/login-customer`) and "List Your Store" (outline white, → `/login-store`).
3. **How it works**: 3-column grid (stacks to 1 on mobile). Cards: "📍 Find nearby stores", "🛒 Add to cart", "⚡ Get it delivered". Clean white cards, subtle shadow, short copy under each.
4. **Role strip**: "What brings you here?" — 4 cards: Customer, Store Owner, Small Vendor, Delivery Partner. Each has emoji, title, 1-line description, and CTA button. Delivery Partner card says "Join as Rider — apply through our team."
5. **Trust bar**: Strip of 3 items: "🔒 Secured by Razorpay", "📦 Transparent delivery fees for stores", "🛺 Live small vendor tracking nearby".
6. **Footer**: Links to: Privacy Policy, Customer T&C, Store Owner T&C, Small Vendor T&C, Delivery Partner T&C. Copyright "© 2026 BlipOut".

Use Tailwind only, no extra CSS. No dark mode. Mobile-first.

---

## PART 18 — Demo Residue Removal

In `src/pages/UserDashboard.jsx`:
- Remove `const LINKED_STORE_ID = 1` if it exists
- Remove any `store.id === 1` or `store.name === "Fresh Basket Market"` special-case logic
- Replace hardcoded fallback coordinates `13.6288, 79.4192` with `null`. When location is unavailable, show: `<div>Enable location to see stores near you.</div>` and a "Share Location" button

In `src/pages/StoreOwnerDashboard.jsx`:
- Remove `const LINKED_STORE_ID = 1`
- Remove any `store.id === 1` checks

In `src/lib/api.js`, in `buildDevAuthHeaders`:
- Replace `"Saif Mohammed"`, `"Fresh Basket Owner"`, `"BlipOut Rider"` with generic fallbacks: `"BlipOut Customer"`, `"BlipOut Store Owner"`, `"BlipOut Rider"` — only ever shown in dev mode, never in production

---

## PART 19 — Store Owner Onboarding: Payment Step

In `src/pages/StoreOwnerOnboarding.jsx`, after all existing steps, add a final step:

**Payment step UI:**
- Title: "Activate Your Store"
- Subtitle: "One-time, non-refundable platform access fee"
- Fee breakdown card (white, rounded, bordered):
  ```
  Platform access fee     ₹423.73
  GST @ 18%               ₹76.27
  ─────────────────────────────────
  Total                   ₹499.00
  ```
- Note: "All subscriptions and onboarding fees are non-refundable. Your store goes live immediately after payment."
- "Pay ₹499 & Go Live" button (purple, full-width)

Flow on button click:
1. Call `POST /api/v1/payments/razorpay/create-order` with `{ type: "store" }`
2. Open Razorpay with `{ key, amount, currency, order_id, name: "BlipOut", description: "Store Activation" }`
3. On payment handler success: call `POST /api/v1/payments/razorpay/verify-onboarding` with payment details + all store data collected in previous steps
4. On success: navigate to `ROUTES.STORE_DASHBOARD`
5. On failure: show error toast, allow retry

---

## PART 20 — Small Vendor Dashboard

Create `src/pages/ThelaDashboard.jsx` — full Small vendor dashboard with these sections (tabs):

**Go Live (default tab):**
- Subscription status badge at top: "Active until DD/MM/YYYY" (green) or "Subscription Expired" (red) with "Renew Now" button
- Central card: if subscription active, show big "🛺 Go Live" button (green). When live: show "🔴 Stop Broadcasting" (red) + pulsing "Live — customers within 75m can see you"
- Subscriber count: "X people follow your small vendor profile"
- On Go Live: `navigator.geolocation.getCurrentPosition` → `POST /api/v1/thela/broadcast/start`
- On Stop: `POST /api/v1/thela/broadcast/stop`

**Stop Requests tab:**
- Poll `GET /api/v1/thela/stop-requests` every 30 seconds while mounted
- Show each request: customer name, time, "On My Way" button (calls `PATCH /api/v1/thela/stop-requests/:id` with `{ status: "acknowledged" }`)

**Inventory tab:**
- List of today's products with price and stock
- "Add Item" button → modal

**Earnings tab:**
- Simple summary: this month, this week, today
- Last 10 wallet transactions from `GET /api/v1/wallet/transactions`

**Subscription tab:**
- Current status, expiry date
- "Renew — ₹99" button → Razorpay flow → `POST /api/v1/thela/subscription/renew`
- Fee breakdown: "₹83.90 + ₹15.10 GST = ₹99.00"

Mount at `ROUTES.THELA_DASHBOARD` in `src/main.jsx` wrapped in `ProtectedRoute` with `requiredRole={USER_ROLES.THELA_VENDOR}`.

---

## PART 21 — Delivery Partner: Photo Proof in Dashboard

In `src/pages/DeliveryPartnerDashboard.jsx`:

When rider taps "Mark as Picked Up":
1. Do NOT immediately call the API
2. Show a modal/overlay: "Take a photo of the package before you leave"
3. Render: `<input type="file" accept="image/*" capture="environment" />` (opens camera on mobile)
4. "Upload & Mark Picked Up" button (disabled until file selected)
5. On submit: POST multipart form to `/api/v1/orders/:orderId/pickup-photo`
6. On success: update local order state to `in_transit`

Same pattern for "Mark as Delivered" → `/api/v1/orders/:orderId/dropoff-photo` → `delivered`

---

## PART 22 — PWA Manifest

Create `public/manifest.json`:
```json
{
  "name": "BlipOut",
  "short_name": "BlipOut",
  "description": "Hyperlocal commerce. Stores near you, delivered fast.",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#f5f6fa",
  "theme_color": "#6c5ce7",
  "orientation": "portrait-primary",
  "lang": "en-IN",
  "categories": ["shopping", "lifestyle"],
  "icons": [
    { "src": "/favicon.jpg", "sizes": "192x192", "type": "image/jpeg", "purpose": "any maskable" },
    { "src": "/favicon.jpg", "sizes": "512x512", "type": "image/jpeg", "purpose": "any maskable" }
  ]
}
```

Create `public/.htaccess` (for GoDaddy SPA routing):
```
Options -MultiViews
RewriteEngine On
RewriteCond %{REQUEST_FILENAME} !-f
RewriteRule ^ index.html [QL]
```

---

## PART 23 — Security Hardening

1. Scan every file in `server/src/services/` and `server/src/controllers/` for SQL queries. Verify every variable passed to `query()` uses `$1, $2` parameterisation. If any query uses template literal string interpolation with request data, rewrite it with parameterised form.

2. In `server/src/middleware/rate-limit.js`, verify these limits exist (add if missing):
   - Auth routes: 10 requests per minute per IP
   - OTP send: 3 requests per 10 minutes per IP
   - Payment/Razorpay routes: 5 requests per minute per IP

3. Multer config: verify MIME type filtering allows only `image/jpeg`, `image/png`, `image/webp`. Max 8MB.

4. In `server/src/app.js`, verify `app.use(helmet())` is present.

5. Admin panel: if `env.adminPanelPasswordHash` is falsy, all `/blipout-admin/api/*` routes return `503 { error: "Admin panel not configured" }`.

---

## PART 24 — Final Verification

```bash
npm install
npm run lint
npm run build
```

All three must exit with code 0, zero errors.

After build, verify `dist/` contains: `index.html`, `sw.js`, `manifest.json`, `.htaccess`, `assets/`.

If any of those are missing from `dist/`, they need to exist in `public/` — Vite copies everything from `public/` automatically.

---

## New Files Summary

Create: `supabase/migrations/20260428_01_otp_and_thela.sql`, `server/src/services/email-service.js`, `server/src/services/otp-service.js`, `server/src/services/notification-service.js`, `server/src/routes/thela-routes.js`, `server/src/admin/index.js`, `server/src/admin/panel.html`, `src/components/GoogleMap.jsx`, `src/pages/ThelaDashboard.jsx`, `src/pages/TermsAndConditions.jsx`, `src/pages/PrivacyPolicy.jsx`, `public/manifest.json`, `public/.htaccess`

Modify: `server/src/routes/index.js`, `server/src/routes/auth-routes.js`, `server/src/routes/order-routes.js`, `server/src/routes/razorpay-routes.js`, `server/src/routes/thela-routes.js`, `server/src/routes/public-routes.js`, `server/src/controllers/auth-controller.js`, `server/src/config/env.js`, `server/src/app.js`, `server/src/services/fee-service.js`, `server/src/services/order-service.js`, `src/lib/app-config.js`, `src/lib/env.js`, `src/lib/api.js`, `src/main.jsx`, `src/index.css`, `src/App.jsx`, `src/pages/Login.jsx`, `src/pages/Signup.jsx`, `src/pages/DeliveryPartnerDashboard.jsx`, `src/pages/StoreOwnerOnboarding.jsx`, `src/pages/CustomerOnboarding.jsx`, `src/pages/UserDashboard.jsx`, `src/pages/StoreOwnerDashboard.jsx`, `index.html`, `tailwind.config.js`, `package.json`
