---
name: blipout-deploy
description: Use for BlipOut VPS deployment, backend restarts, migrations, logs, and production health checks.
---

# BlipOut VPS operations

Production API: `https://api.blipout.tech`  
Frontend: `https://blipout.com`  
Backend service: `blipout-backend` (systemd)

Use the SSH target configured on the operator machine. Discover the application directory on the current VPS before an operation; do not assume a host address or working path. Never store credentials or production `.env` values in this repository.

## Read-only checks

```bash
ssh "$BLIPOUT_VPS_SSH_TARGET" "systemctl is-active blipout-backend"
curl -fsS https://api.blipout.tech/api/health
curl -fsS https://api.blipout.tech/api/readiness
```

For logs:

```bash
ssh "$BLIPOUT_VPS_SSH_TARGET" "journalctl -u blipout-backend -n 80 --no-pager"
```

## Deployment

Deploy only when the user explicitly requests a production deployment. Before deployment, verify the SSH target and app directory, then use the release procedure in `VPS.md`. Inspect pending migrations before running them. Stop and explain if a migration drops, truncates, deletes, or renames data. Never force-push, hard-reset, or edit production `.env` files.
