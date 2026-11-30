---
name: blipout-deploy
description: >
  BlipOut VPS deployment and production operations skill. Use this skill whenever the user
  wants to deploy BlipOut to the VPS, restart the backend, run database migrations, check
  server health, tail systemd logs, update dependencies, or do any production server operation.
  Trigger on phrases like "deploy", "restart", "push to prod", "run migrations", "check
  health", "check logs", "update server", "production deploy", or any mention of the VPS or
  blipout-backend service. Also use when the user asks if the API is up or wants to verify
  a production change is live.
---

# BlipOut Deploy Skill

## Connection

VPS: use the current SSH host alias configured on the operator machine. Do not store a raw IP, username, or credential here.
Service: `blipout-backend` (systemd — NOT PM2)
Working dir: `/root/BlipOut`
API: `https://api.blipout.tech`
Frontend: `https://blipout.com`

Set `BLIPOUT_VPS_SSH_TARGET` to the already configured SSH host alias before running a production command. Never guess a host or store its credentials here.

## Step 1 — Understand scope

Before doing anything, read what the user asked and determine which of these they need:

| User intent | Steps to run |
|---|---|
| Full deploy (new code) | pull → deps → migrate → build → restart → health |
| Restart only | restart → health |
| Migrations only | migrate (warn first if destructive) |
| Build only | build |
| Health check | health |
| Logs | tail systemd logs |
| Just check status | systemctl status + health |

If it is ambiguous, ask one short question before proceeding.

## Step 2 — For any migration run, inspect first

Before running `npm run server:migrate`, SSH in and list the pending migration files:

```bash
ssh "$BLIPOUT_VPS_SSH_TARGET" "ls /root/BlipOut/db/migrations/ | tail -10"
```

If any file name contains `drop`, `truncate`, `delete`, or `rename`, **stop and warn the user**:
> "⚠️ Migration `<filename>` looks potentially destructive. Want me to open it first so you can confirm it's safe?"

Only proceed after the user confirms.

## Step 3 — Run the deploy

Execute steps the user needs as a single SSH command chain where possible (faster, fewer round-trips):

### Full deploy
```bash
ssh "$BLIPOUT_VPS_SSH_TARGET" "
  set -e
  cd /root/BlipOut
  git pull --ff-only origin main
  npm ci
  npm run server:migrate
  npm run build
  systemctl restart blipout-backend
"
```

### Then health check (separate so output is clear)
```bash
ssh "$BLIPOUT_VPS_SSH_TARGET" "curl -fsS https://api.blipout.tech/api/health && curl -fsS https://api.blipout.tech/api/readiness"
```

### Logs (when requested)
```bash
ssh "$BLIPOUT_VPS_SSH_TARGET" "journalctl -u blipout-backend -n 80 --no-pager"
```

## Step 4 — Report back

Tell the user:
- What succeeded
- What failed (paste the error; don't paraphrase)
- The health check JSON response
- If there were errors: suggest the most likely fix (check journalctl, check env vars, check disk space)

## Common issues and fixes

| Symptom | Fix |
|---|---|
| API returns 401 after login | Check `LOCAL_AUTH_JWT_SECRET` in `server/.env`, check `CORS_ORIGINS` |
| Frontend blank after build | Check `VITE_API_URL` in `.env`, check browser console |
| Uploads fail | `ls -la server/uploads/stores` — confirm write permissions |
| Service won't start | `systemctl status blipout-backend` then `journalctl -u blipout-backend -n 50 --no-pager` |
| Migration fails | Check `DATABASE_URL` in `server/.env`, check migration file for syntax |
| `git pull` fails (non-fast-forward) | Do NOT force — tell user and ask how to proceed |

## Important rules

- Never force-push, hard-reset, or delete anything on the VPS without explicit user approval
- Never modify `.env` files on the VPS without being asked — only read them for debugging
- If `set -e` causes the chain to abort, paste the failing line's output so the user can act
- VPS working directory is `/root/BlipOut`
