# BlipOut Deployment Runbook

Production serves the frontend and API from the current Hostinger VPS. The frontend is served by Caddy at `https://blipout.com`; the API is at `https://api.blipout.tech`.

Connect using the VPS SSH host and credentials already configured on the operator machine. Do not put host addresses, usernames, or credentials in this repository.

## 1. Get Latest Code

```bash
cd /path/to/BlipOut
git fetch origin
git checkout main
git pull --ff-only origin main
```

## 2. Install Dependencies

```bash
npm ci
```

## 3. Check Environment

Frontend production build variables should include:

```bash
VITE_API_URL=https://api.blipout.tech
VITE_ENABLE_DEV_AUTH_BYPASS=false
VITE_RAZORPAY_KEY_ID=replace
VITE_GOOGLE_MAPS_API_KEY=replace
```

The backend serves its VAPID public key from `/api/v1/public/push/vapid-key`; keep the matching public and private VAPID keys configured on the current VPS. Backend environment variables should include real production values:

```bash
NODE_ENV=production
HOST=0.0.0.0
CORS_ORIGINS=https://blipout.com,https://www.blipout.com
AUTH_PROVIDER=local
DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/DB
LOCAL_AUTH_JWT_SECRET=replace-with-long-random-secret
LOCAL_AUTH_JWT_EXPIRES_IN=14d
ENABLE_DEV_AUTH_BYPASS=false
REDIS_URL=
REDIS_PREFIX=blipout
RAZORPAY_KEY_ID=replace
RAZORPAY_KEY_SECRET=replace
RAZORPAY_WEBHOOK_SECRET=replace
GOOGLE_MAPS_API_KEY=replace
```

Do not commit `.env` files.

## 4. Prepare Upload Storage

```bash
mkdir -p server/uploads/order-proofs server/uploads/vendor-photos server/uploads/proofs-of-provision server/uploads/review-photos server/uploads/products server/uploads/stores
chmod -R 755 server/uploads
```

## 5. Run Migrations

```bash
npm run server:migrate
```

## 6. Build Frontend

```bash
npm run build
```

## 7. Start Or Restart Services

The production backend uses systemd:

```bash
systemctl restart blipout-backend
```

## 8. Health Checks

```bash
curl -fsS https://api.blipout.tech/api/health
curl -fsS https://api.blipout.tech/api/readiness
```

Expected: JSON with `success: true` or healthy readiness details.

## 9. Smoke Test Critical Flows

1. Open `https://blipout.com`.
2. Customer login works and stays logged in after refresh.
3. Store owner login opens dashboard, not onboarding, when store setup exists.
4. Store logo and banner upload accepts JPEG/PNG/WebP under 2MB.
5. Store visibility toggle saves and survives refresh.
6. Payout setup saves the Razorpay Route account ID and status.
7. Customer product/store listing loads.
8. Order placement uses paise-backed totals and creates backend orders.

## 10. Troubleshooting

If frontend is blank:

```bash
npm run build
```

Then check browser console and server logs.

If the API returns 401 after login:

```bash
journalctl -u blipout-backend -n 80 --no-pager
```

Confirm `LOCAL_AUTH_JWT_SECRET`, domain cookies, and `CORS_ORIGINS`.

If uploads fail:

```bash
ls -la server/uploads/stores
```

Confirm the Node process can write to `server/uploads/stores` and the reverse proxy serves `/uploads/*` from the API host.

If onboarding keeps appearing for a completed store, check the store row:

```sql
select id, business_name, onboarding_status, deleted_at
from stores
where owner_user_id = '<owner-profile-id>';
```

The dashboard treats any existing store as usable unless `onboarding_status` is explicitly `rejected`, `blocked`, `suspended`, or `deleted`. Pending or under-review stores should open the dashboard instead of forcing setup again.
