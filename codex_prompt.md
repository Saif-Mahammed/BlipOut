# BlipOut coding brief

Read `AGENTS.md` before changing the application. It is the source of truth for product architecture, security, UI, payment, and deployment rules. Read `VPS.md` for production operations.

BlipOut is a live React/Vite frontend and Express API backed by self-hosted PostgreSQL and Redis. The Android apps are in `blipout_app/`.

## Production

- Frontend: `https://blipout.com`
- API: `https://api.blipout.tech`
- Backend service: `blipout-backend` under systemd on the current VPS
- Use the VPS SSH target configured on the operator machine. Never guess the host or store credentials in this repository.

## Working rules

- Keep backend state authoritative and report backend failures clearly.
- Preserve integer-paise payment totals and verified wallet-credit flows.
- Keep Razorpay lazy-loaded and outside service-worker interception.
- Use backend routes for AI, and keep the interface light-mode-first, purple-first, and mobile-safe.
- Before changing auth, payments, admin access, migrations, or deployment, inspect the existing implementation and current production config.
- Preserve user changes and compatibility paths until their consumers are confirmed gone.

Use the repository scripts in `package.json`; do not rely on old audit snapshots or feature backlogs as current requirements.
