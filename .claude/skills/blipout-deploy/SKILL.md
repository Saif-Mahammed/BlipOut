---
name: blipout-deploy
description: >
  BlipOut VPS deployment and production operations skill. Use this skill whenever the user
  wants to deploy BlipOut to the VPS, restart the backend, run database migrations, check
  server health, tail PM2 logs, update dependencies, or do any production server operation.
  Trigger on phrases like "deploy", "restart", "push to prod", "run migrations", "check
  health", "check logs", "update server", "production deploy", or any mention of the VPS or
  blipout-api process. Also use when the user asks if the API is up or wants to verify
  a production change is live.
---

# BlipOut Deploy Skill

## Connection

VPS: `ssh root@82.25.104.87`
Process: `blipout-api` (PM2)
API: `https://api.blipout.com`
Frontend: `https://blipout.com`

## Step 1 — Understand scope

Before doing anything, read what the user asked and determine which of these they need:

| User intent | Steps to run |
|---|---|
| Full deploy (new code) | pull → deps → migrate → build → restart → health |
| Restart only | restart → health |
| Migrations only | migrate (warn first if destructive) |
| Build only | build |
| Health check | health |
| Logs | tail logs |
| Just check status | pm2 status + health |

If it is ambiguous, ask one short question before proceeding.

## Step 2 — For any migration run, inspect first

Before running `npm run server:migrate`, SSH in and list the pending migration files:

```bash
ssh root@82.25.104.87 "ls /path/to/BlipOut/db/migrations/ | tail -10"
```

If any file name contains `drop`, `truncate`, `delete`, or `rename`, **stop and warn the user**:
> "⚠️ Migration `<filename>` looks potentially destructive. Want me to open it first so you can confirm it's safe?"

Only proceed after the user confirms.

## Step 3 — Run the deploy

Execute steps the user needs as a single SSH command chain where possible (faster, fewer round-trips):

### Full deploy
```bash
ssh root@82.25.104.87 "
  set -e
  cd /path/to/BlipOut
  git pull --ff-only origin main
  npm ci
  npm run server:migrate
  npm run build
  pm2 restart blipout-api
  pm2 save
"
```

### Then health check (separate so output is clear)
```bash
ssh root@82.25.104.87 "curl -fsS https://api.blipout.com/api/health && curl -fsS https://api.blipout.com/api/readiness"
```

### Logs (when requested)
```bash
ssh root@82.25.104.87 "pm2 logs blipout-api --lines 80 --nostream"
```

## Step 4 — Report back

Tell the user:
- ✅ What succeeded
- ❌ What failed (paste the error; don't paraphrase)
- The health check JSON response
- If there were errors: suggest the most likely fix (check pm2 logs, check env vars, check disk space)

## Common issues and fixes

| Symptom | Fix |
|---|---|
| API returns 401 after login | Check `LOCAL_AUTH_JWT_SECRET` in `server/.env`, check `CORS_ORIGINS` |
| Frontend blank after build | Check `VITE_API_URL` in `.env`, check browser console |
| Uploads fail | `ls -la server/uploads/stores` — confirm write permissions |
| PM2 process missing | `pm2 start npm --name blipout-api -- run server && pm2 save` |
| Migration fails | Check `DATABASE_URL` in `server/.env`, check migration file for syntax |
| `git pull` fails (non-fast-forward) | Do NOT force — tell user and ask how to proceed |

## Important rules

- Never force-push, hard-reset, or delete anything on the VPS without explicit user approval
- Never modify `.env` files on the VPS without being asked — only read them for debugging
- If `set -e` causes the chain to abort, paste the failing line's output so the user can act
- The VPS path may differ from local. If the path is wrong, run `pm2 list` first to find the process root
