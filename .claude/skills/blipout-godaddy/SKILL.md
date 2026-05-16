---
name: blipout-godaddy
description: >
  BlipOut GoDaddy frontend deployment skill. Use this skill whenever the user wants
  to deploy or push the BlipOut frontend to the live website on GoDaddy, update
  blipout.com, push the build live, deploy the static site, or mentions GoDaddy.
  Trigger on: "deploy frontend", "push to GoDaddy", "update the website", "push
  the build", "push live", "deploy to prod", "update blipout.com", "make it live",
  "push frontend", "site isn't updated", or any mention of GoDaddy, public_html,
  or the frontend being outdated. This skill handles the FRONTEND only — the backend
  API lives separately on the VPS (use blipout-deploy for that).
---

# BlipOut GoDaddy Deploy Skill

## What this does

Lint → Build → Rsync dist/ → Verify. Four steps, fully automated, straight to
blipout.com. GoDaddy is Apache shared hosting that serves static files — no Node,
no systemd, no npm on the server side.

## Credentials

```
Host:        blipout.com
SSH user:    udre1pk7fmql
SSH pass:    Noor@290318
Remote path: ~/public_html/
Local dist:  /Users/saifm/Developer/BlipOut/dist/
```

## Step 1 — Lint

Run this first. A broken deploy is worse than no deploy.

```bash
cd /Users/saifm/Developer/BlipOut && npm run lint
```

If lint fails: stop, show the errors, do NOT proceed to build or deploy.

## Step 2 — Build

```bash
cd /Users/saifm/Developer/BlipOut && npm run build
```

Vite outputs to `dist/`. Confirm the build ends with `✓ built in` before continuing.
If the build errors out, stop and report — don't rsync a broken or partial dist.

## Step 3 — Rsync to GoDaddy

```bash
sshpass -p 'Noor@290318' rsync -az --delete --exclude='.DS_Store' \
  -e "ssh -o StrictHostKeyChecking=no" \
  /Users/saifm/Developer/BlipOut/dist/ \
  udre1pk7fmql@blipout.com:public_html/
```

The `--delete` flag removes stale files from public_html that no longer exist in
dist — this keeps the server clean and prevents old JS chunks from being served.
The `.htaccess` inside dist handles Apache SPA routing and is synced automatically;
never delete or skip it.

## Step 4 — Verify

```bash
sshpass -p 'Noor@290318' ssh -o StrictHostKeyChecking=no \
  udre1pk7fmql@blipout.com \
  "echo 'Assets:' && ls public_html/assets/ | wc -l && \
   echo 'htaccess:' && ls -la public_html/.htaccess && \
   echo 'index:' && ls -la public_html/index.html"
```

A healthy deploy shows 40+ asset files, `.htaccess` present, and `index.html` present.
If any of those are missing, something went wrong with the rsync — report it clearly.

## Report back

Tell the user:
- ✅ Lint passed
- ✅ Build completed (include the build time from Vite output)
- ✅ Rsync done — N files transferred
- ✅ Verified: N assets, .htaccess present
- Remind them to hard-refresh in browser (`Cmd+Shift+R`) to bust the cache

If anything failed, paste the exact error output — don't paraphrase it.

## Boundaries

- Only touch `public_html/` on GoDaddy — nothing else on that server
- This skill is for the **frontend only**. For backend/API changes, use `/blipout-deploy`
- Never run `npm ci`, `node`, or any server-side command on GoDaddy — it's static hosting
- Never manually delete `.htaccess` — it's included in dist and rsync handles it
