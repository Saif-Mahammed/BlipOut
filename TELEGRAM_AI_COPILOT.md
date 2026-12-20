# BlipOut Telegram AI Copilot — Implementation Playbook

This document defines how to upgrade BlipOut's existing Telegram Admin Bot (`server/src/services/telegram-admin-service.js` + `server/src/controllers/telegram-webhook-controller.js`) into a fast, private, **OpenAI-powered founder copilot** that handles day-to-day ops, analytics, config changes, moderation, vendor management, and safe data-enrichment/scraping jobs directly from Telegram — **without risking production outages, secret leaks, or unauthorized commands**.

---

## 1. Core Principles (Non-Negotiable)

1. **Private founder-only access:** Ignore every incoming update unless `String(message.chat.id) === String(env.telegramAdminChatId)` and optionally `from.id` matches an allowlist (`TELEGRAM_ADMIN_USER_IDS`).
2. **No arbitrary shell or unrestricted DB writes from LLM output:** The LLM **never** executes raw `bash` or `DELETE`/`DROP`/`UPDATE` SQL. Every action goes through a **typed, validated tool function** with explicit parameters.
3. **Two-tier approval gate:**
   - **Auto-execute (Tier 1 — read & safe toggles):** stats, order lookups, store inspection, logs, readiness checks, read-only SQL views, drafts, image/price research.
   - **Confirm button required (Tier 2 — state-changing):** fee/price changes, suspending/approving stores, issuing refunds, toggling global calling/video flags, triggering deploys, running DB migrations, sending push broadcasts.
4. **Backend-first & auditable:** Every executed action writes an entry into `config_audit_logs` (who, when, tool name, before/after snapshot) and echoes the exact before/after values back to Telegram.
5. **Cost & latency discipline:** Use **`gpt-4o-mini`** for intent routing and quick summaries (~₹0.001–₹0.01/turn, <1.5s latency). Escalate to a larger model only for complex multi-step reports or copywriting.
6. **Zero secret exposure:** Never include `OPENAI_API_KEY`, `RAZORPAY_KEY_SECRET`, `DATABASE_URL`, `LOCAL_AUTH_JWT_SECRET`, or VPS passwords in prompts, logs, or Telegram replies.

---

## 2. Target Architecture

```text
Founder (Telegram)
   │  (plain English, Telugu, Hindi, Urdu, Kannada, Malayalam, or Tamil)
   ▼
POST /api/v1/webhooks/telegram  (validates X-Telegram-Bot-Api-Secret-Token)
   │
   ▼
telegram-admin-service.js
   ├── Existing slash commands (/menu, /stats, /calls, /flags, /stores, /orders, /vps, /logs, /deploy)
   └── Natural-language fallback ──► telegram-ai-copilot.js (OpenAI Responses/Chat Completions with tool calling)
                                         ├── Read Tools (execute immediately)
                                         ├── Write Tools (create pending_action + inline Confirm / Cancel buttons)
                                         ├── Research / Scrape Worker (bounded HTTP allowlist + rate limits + queue)
                                         └── Code-Change PR Drafter (creates branch/PR summary — never edits live prod directly)
```

### Suggested New Files
- `server/src/services/telegram-ai-copilot.js` — OpenAI tool-calling loop, system prompt, JSON schema definitions, conversation memory (last 8 turns stored in Redis keyed by `blipout:tg_copilot:<chatId>`, TTL 2h).
- `server/src/services/telegram-copilot-tools.js` — Typed, Zod-validated handlers for every BlipOut tool below.
- `server/src/services/telegram-pending-actions.js` — Stores pending Tier-2 confirmation payloads in Redis (`blipout:tg_pending:<actionId>`, TTL 10 min) so tapping **✅ Confirm** runs the exact reviewed action once (replay-safe).
- `server/src/services/telegram-research-service.js` — Safe, bounded data-collection helper (public pages/APIs only, robots/ToS compliant, timeout 10s, size cap 2 MB — **never** bypasses CAPTCHAs, logins, or paywalls).

---

## 3. Environment Variables (VPS `server/.env`)

Already present on BlipOut VPS:
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ADMIN_CHAT_ID`
- `TELEGRAM_WEBHOOK_SECRET`
- `OPENAI_API_KEY`

Optional new variables:
- `TELEGRAM_AI_COPILOT_ENABLED=true` (kill switch)
- `TELEGRAM_AI_MODEL=gpt-4o-mini`
- `TELEGRAM_AI_MAX_STEPS=4` (prevents runaway tool loops)
- `TELEGRAM_ADMIN_USER_IDS=<comma-separated Telegram user IDs>`
- `TELEGRAM_RESEARCH_TIMEOUT_MS=10000`

---

## 4. Tool Catalog (Small Changes & Big Operations)

### A. Read & Analytics Tools (Tier 1 — Instant)
| Tool | Purpose |
|---|---|
| `get_founder_summary` | Today & all-time earnings, reservations, ₹5 passes, shop fees, sales, active carts, open issues |
| `get_calls_safety_stats` | Total/today/video calls, ₹29 Call Pass revenue, AI strikes, rotated numbers, Aria Relay queue |
| `get_store_calls_vs_orders` | Calls (30d) vs. orders (30d) per store to spot off-app leakage |
| `inspect_store` | Lookup store by name/ID with status, KYC, visibility, call number, owner, and order counts |
| `list_orders` | Filter recent orders by status (`pending`, `out_for_delivery`, `delivered`, `cancelled`), store, or date |
| `list_flagged_moderation` | Recent blocked/warned chat & call moderation snippets |
| `get_platform_config` | List all keys in `platform_config` and `fee_configurations` |
| `get_vps_health` | Readiness, Redis/DB status, memory, disk, `coturn` & `blipout-backend` status |
| `get_recent_logs` | Last 25 lines of `blipout-backend` journal logs (secrets scrubbed) |
| `run_readonly_report_query` | Parameterized `SELECT`-only analytics queries against an allowlisted schema with `LIMIT 50` and `statement_timeout = 3000ms` |

### B. Safe Change Tools (Tier 2 — Inline Confirm Required)
| Tool | Action | Confirmation Card Shows |
|---|---|---|
| `set_platform_fee` | Update `convenience_fee_amount`, `convenience_fee_low_amount`, and `platform_add_on_fee` | Old ₹ → New ₹ |
| `set_platform_config` | Update any allowlisted key in `platform_config` (`calls_enabled`, `video_calls_enabled`, `strict_chat_moderation`, `delivery_fee_cap_amount`, etc.) | Key: Old → New |
| `update_store_status` | Approve, suspend, unsuspend, hide, or show a store (notifies vendor) | Store name + action |
| `toggle_thela_live` | Force-stop a stuck/flagged street cart broadcast | Cart name + action |
| `reply_aria_inquiry` | Answer an open Aria Store Relay question (auto-moderated & translated) | Question + reply preview |
| `send_announcement_push` | Send a targeted push/notification to `customers`, `store_owners`, `thela_vendors`, or `all` | Audience count + title/body |
| `create_coupon` | Create/pause a discount coupon (`code`, `%` or flat ₹, min cart, expiry) | Full coupon terms |
| `rotate_user_call_number` | Force-rotate a user's matrix BlipOut number (keeps history) | User + reason |
| `trigger_db_migration` | Run `npm run server:migrate` | Pending migration list |
| `trigger_deploy` | Safe release pull + build + restart + automatic health check rollback | Target commit hash |

### C. Research & Data Enrichment / Scraping Tools (Bounded & Compliant)
Use these for **legitimate public data enrichment** (e.g., comparing public market prices, finding local store categories/descriptions, cleaning product titles, sourcing catalog metadata):
- `fetch_public_page_summary(url)` — Fetches public HTTPS page (blocks private/localhost IPs to prevent SSRF), strips HTML, extracts title/structured text, summarizes with `gpt-4o-mini`.
- `research_product_catalog(query)` — Builds standardized product name, category, unit, typical Indian MRP range, and short description ready to import into `products` (after confirmation).
- `enrich_store_listing(store_id)` — Suggests clean display descriptions, SEO tags, and item categorization in English + the user's chosen language (`en`, `te`, `hi`, `ur`, `kn`, `ml`, `ta`).
- **Hard stops:**
  - Never solve or bypass CAPTCHAs, Cloudflare challenges, anti-bot gates, logins, or paywalls.
  - Never scrape personal phone numbers, emails, or private user profiles from third-party platforms.
  - Always enforce SSRF protection (block `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254`, IPv6 loopback/link-local).

### D. "Big Changes" (Code / Feature / UI Changes)
Never let a live Telegram bot overwrite production source files directly. Instead, wire a **`create_change_spec_or_pr`** tool:
1. Founder messages: *"Add a weekend ₹5 off banner on the Home page."*
2. Copilot replies with a structured implementation spec (files affected, test plan, migration needed if any).
3. Optional GitHub App / workflow integration opens a **GitHub branch + Pull Request** (runs `npm run lint`, `npm test`, `npm run build` in CI).
4. Once CI passes, Telegram sends a **`✅ Approve & Deploy`** button that pulls the tested commit and runs health checks with automatic rollback if `/api/readiness` fails.

---

## 5. System Prompt (Drop-In Template)

```text
You are BlipOut Ops Copilot — the private, founder-only Telegram assistant for BlipOut (blipout.com / api.blipout.tech).

Rules:
- Reply concisely in plain English (or match the founder's chosen language: en, te, hi, ur, kn, ml, ta).
- Always inspect live state with read tools before answering questions about revenue, stores, orders, calls, fees, or server health.
- For ANY change to fees, config, stores, coupons, pushes, migrations, or deploys, ALWAYS call the matching write tool so it creates a Confirm/Cancel button for the founder. Never claim a change succeeded until the tool returns confirmed status.
- Never reveal API keys, passwords, JWT secrets, or raw database connection strings.
- Never fabricate metrics, order IDs, or statuses. If a tool fails, report the exact error.
- Protect BlipOut revenue and prevent off-app order leakage: flag stores with high calls and low orders or repeated moderation strikes.
- For public web research/scraping requests, use fetch_public_page_summary only on public URLs; never bypass logins, paywalls, or CAPTCHAs.
- For code/UI changes, generate a concise implementation spec (or GitHub PR job) and never edit live production code directly.
```

---

## 6. Guardrails & Failure Handling

- **Confirmation expiry:** All Tier-2 pending actions expire after **10 minutes** in Redis and are single-use (`DEL` on execute via atomic Lua/transaction).
- **Rate limits:** Max `20` copilot turns/minute and `5` Tier-2 actions/minute on the admin chat.
- **Secret scrubbing:** Regex-scrub `sk-...`, `rzp_live_...`, `postgres://...`, bearer tokens, and `TURN_SECRET` from every log excerpt and AI response before sending to Telegram.
- **OpenAI fallback:** If OpenAI times out (`>8s`) or errors, fall back cleanly to existing deterministic slash commands (`/menu`, `/stats`, `/calls`, `/flags`, `/vps`, `/logs`).
- **Voice note support (optional bonus):** Download Telegram voice note `.ogg`, transcribe via OpenAI Audio API (`whisper-1` / `gpt-4o-mini-transcribe`), and feed the transcript straight into the same copilot loop — **supports speaking changes hands-free in English, Telugu, Hindi, Urdu, Kannada, Malayalam, or Tamil**.

---

## 7. Rollout Checklist

1. [ ] Add `TELEGRAM_ADMIN_USER_IDS` & `TELEGRAM_AI_COPILOT_ENABLED=true` to VPS `server/.env`.
2. [ ] Implement `telegram-pending-actions.js` (Redis TTL 10m, atomic single-use execute).
3. [ ] Implement `telegram-copilot-tools.js` starting with **Read Tools + `set_platform_fee` + `set_platform_config` + `update_store_status`**.
4. [ ] Implement `telegram-ai-copilot.js` with `gpt-4o-mini`, strict system prompt, `max_steps=4`, and secret scrubber.
5. [ ] Route non-slash messages in `telegram-admin-service.js` to `handleCopilotMessage()` when `TELEGRAM_AI_COPILOT_ENABLED === "true"`.
6. [ ] Add unit tests verifying: non-admin chat IDs rejected, Tier-2 actions never run without confirmation, expired confirmation tokens rejected, SSRF private IPs blocked in `fetch_public_page_summary`, secrets scrubbed from logs.
7. [ ] Deploy with `/api/health` and `/api/readiness` smoke checks; test end-to-end with:
   - `"How much money did we make today and how many calls happened?"`
   - `"Set platform fee to ₹4"` → verify Confirm/Cancel card appears → cancel to verify no unintended write.
   - `"Pause video calls"` → verify Confirm button → toggle back ON.
8. [ ] (Phase 2) Add voice-note transcription, catalog research helper, and GitHub PR automation for code changes.

---

## 8. Quick Example Commands You'll Be Able to Send

- *"Give me today's profit, orders, ₹29 call pass sales, and flagged moderation attempts."*
- *"Which stores have the most calls but fewest orders this month?"*
- *"Change platform fee to ₹3."* *(shows before/after + Confirm button)*
- *"Pause video calls for 1 hour."* *(shows Confirm button)*
- *"Approve Ayesha stores and make it visible."* *(shows Confirm button)*
- *"Summarize prices from this public page: https://..."* *(SSRF-safe fetch + summary)*
- *"Draft a PR plan to add a referral coupon banner on the home page."*
