# BlipOut VPS Deployment Checklist

Use this after uploading the latest frontend `dist/` and pulling the latest backend code on the VPS.

## 1. Pull Latest Code

```bash
cd /var/www/blipout
git pull
npm install --omit=dev
```

## 2. Backend Environment

Confirm `server/.env` has production values:

```bash
NODE_ENV=production
PORT=4000
HOST=127.0.0.1
APP_URL=https://blipout.com
CORS_ORIGINS=https://blipout.com,https://www.blipout.com,https://api.blipout.com
AUTH_PROVIDER=local
ENABLE_DEV_AUTH_BYPASS=false
DATABASE_URL=...
LOCAL_AUTH_JWT_SECRET=...
ADMIN_PANEL_USERNAME=blipout
ADMIN_PANEL_PASSWORD_HASH=...
RAZORPAY_KEY_ID=...
RAZORPAY_KEY_SECRET=...
```

Generate the admin password hash locally or on the VPS if it is missing:

```bash
node -e "import('bcryptjs').then(b=>b.default.hash('YOUR_ADMIN_PASSWORD',12)).then(h=>{console.log('ADMIN_PANEL_PASSWORD_HASH='+h);process.exit()})"
```

Put only the generated `ADMIN_PANEL_PASSWORD_HASH=...` line in `server/.env`.

## 3. Database

Run migrations after pulling:

```bash
npm run server:migrate
```

## 4. Restart Backend

Use whichever process manager is installed:

```bash
pm2 restart blipout-api
```

or:

```bash
systemctl restart blipout-api
```

## 5. Upload Frontend

Upload the contents of local `dist/` into the public web root for `blipout.com`.

Important:
- Replace old files completely.
- Keep `dist/.htaccess` in the upload.
- Do not mix files from older builds.

## 6. Verify

Run these checks from the VPS:

```bash
curl -i https://api.blipout.com/api/health
curl -i https://api.blipout.com/api/readiness
curl -I https://blipout.com/
curl -I https://blipout.com/user-dashboard
```

Open these in a browser:

- `https://blipout.com/`
- `https://blipout.com/signup`
- `https://blipout.com/user-dashboard`
- `https://blipout.com/login-store`
- `https://blipout.com/login-thela`
- `https://api.blipout.com/blipout-admin`

## 7. Production Rules

- `VITE_API_URL` must not point to localhost for production builds.
- `ENABLE_DEV_AUTH_BYPASS` must be `false` in production.
- The backend admin panel is API-driven; it should show empty states if no live records exist.
- Small Vendor is the customer-facing label. Backend role IDs still use `thela_vendor` for compatibility.
- If Safari still shows old UI, clear cache or use a private window after uploading the new `dist/`.

## 8. Production Polish Note `2026-04-29`

- Frontend builds should lazy-load Razorpay checkout from payment flows; `index.html` should not eagerly include the checkout script.
- Customer dashboard QA should start with search, location permission, nearby map rendering, store previews, cart, notifications, and one Razorpay payment open attempt.
- Admin panel QA should confirm priority lanes, refresh, database table browsing/editing, store approval actions, and delivery partner creation after backend deploy.
- Backend deploy must run migrations before restart so `support_tickets`, `support_ticket_messages`, `developer_updates`, `developer_incidents`, and `app_error_events` exist before admin stats load.
- Configure separate backend hashes for `CUSTOMER_CARE_PASSWORD_HASH` and `DEVELOPER_PORTAL_PASSWORD_HASH`; `/customer-care` and `/developer-portal` intentionally return 503 until their hashes are present.
- `/blipout-admin` remains the control center and should show lanes into customer care and developer operations after deploy.
