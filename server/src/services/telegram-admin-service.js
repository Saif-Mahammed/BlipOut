import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { getReadinessStatus } from "./health-service.js";
import { runOperationsWatchdogOnce } from "./operations-watchdog-service.js";
import { sendTelegramMessage } from "./telegram-service.js";
import { sendNotification } from "./notification-service.js";
import { listOpenCasesForTelegram } from "./telegram-support-service.js";
import { clearCallModerationConfigCache, getCallModerationConfig } from "./moderation-service.js";

const execFileAsync = promisify(execFile);

function getEnvKeyStatusText() {
  const keys = [
    ["OPENAI_API_KEY", Boolean(process.env.OPENAI_API_KEY)],
    ["GEMINI_API_KEY", Boolean(process.env.GEMINI_API_KEY)],
    ["GROQ_API_KEY", Boolean(process.env.GROQ_API_KEY)],
    ["UNSPLASH_ACCESS_KEY", Boolean(process.env.UNSPLASH_ACCESS_KEY)],
    ["RAZORPAY_KEY_ID", Boolean(process.env.RAZORPAY_KEY_ID)],
    ["RAZORPAY_KEY_SECRET", Boolean(process.env.RAZORPAY_KEY_SECRET)],
    ["TELEGRAM_BOT_TOKEN", Boolean(process.env.TELEGRAM_BOT_TOKEN)],
    ["TELEGRAM_ADMIN_CHAT_ID", Boolean(process.env.TELEGRAM_ADMIN_CHAT_ID)],
  ];
  return [
    "🔑 *VPS API Key Status*",
    ...keys.map(([k, ok]) => `${ok ? "✅" : "❌"} \`${k}\``),
  ].join("\n");
}

async function runMigrateCommand() {
  try {
    const { stdout, stderr } = await execFileAsync("npm", ["run", "server:migrate"], { timeout: 30000 });
    return `🗄️ *Migrations Complete*\n\`\`\`\n${(stdout || stderr || "OK").slice(-2000)}\n\`\`\``;
  } catch (err) {
    return `❌ *Migration Failed*\n\`\`\`\n${String(err?.stderr || err?.message || err).slice(-2000)}\n\`\`\``;
  }
}

async function triggerDeployVps() {
  await sendTelegramMessage("🚀 Pulling latest `main`, migrating DB, building frontend, and restarting backend…");
  try {
    const { stdout } = await execFileAsync(
      "bash",
      ["-lc", "git pull --ff-only origin main && npm run server:migrate && npm run build"],
      { timeout: 120000 },
    );
    await sendTelegramMessage(`✅ *Build & Migrate OK*\n\`\`\`\n${stdout.slice(-2000)}\n\`\`\`\n🔄 Restarting \`blipout-backend\`…`);
    setTimeout(() => {
      execFile("systemctl", ["restart", "blipout-backend"], () => {});
    }, 300);
  } catch (err) {
    await sendTelegramMessage(`❌ *Deploy Failed*\n\`\`\`\n${String(err?.stderr || err?.message || err).slice(-2000)}\n\`\`\``);
  }
}

function mainMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "📊 Stats", callback_data: "adm:stats" },
        { text: "📞 Calls & Safety", callback_data: "adm:calls" },
      ],
      [
        { text: "🖥️ VPS & Health", callback_data: "adm:vps" },
        { text: "⚙️ Feature Flags", callback_data: "adm:flags" },
      ],
      [
        { text: "⏳ Pending Stores", callback_data: "adm:pending" },
        { text: "🏪 All Stores", callback_data: "adm:stores" },
      ],
      [
        { text: "📦 Recent Orders", callback_data: "adm:orders" },
        { text: "⚖️ Open Disputes", callback_data: "sup:list:D" },
      ],
      [
        { text: "🎫 Support Tickets", callback_data: "sup:list:ALL" },
        { text: "📋 Run Watchdog", callback_data: "adm:digest" },
      ],
      [
        { text: "📜 Backend Logs", callback_data: "adm:logs" },
        { text: "🔄 Restart Backend", callback_data: "adm:restart_backend" },
      ],
      [
        { text: "🚀 Pull & Deploy", callback_data: "adm:deploy_vps" },
        { text: "🗄️ Run Migrations", callback_data: "adm:migrate_db" },
      ],
      [
        { text: "🔑 Env Key Status", callback_data: "adm:env_status" },
      ],
    ],
  };
}

function storeActionKeyboard(store) {
  const id = store.id;
  const isSuspended = store.onboarding_status === "suspended" || store.kyc_status === "SUSPENDED";
  const isPending = store.onboarding_status === "pending";
  const isVisible = Boolean(store.visibility_active);

  const row1 = [];
  if (isSuspended || isPending || store.onboarding_status === "rejected") {
    row1.push({ text: isSuspended ? "✅ Unsuspend & Go Live" : "✅ Approve Store", callback_data: `adm:store_approve:${id}` });
  } else {
    row1.push({ text: "🚫 Suspend Store", callback_data: `adm:store_suspend:${id}` });
  }
  row1.push({
    text: isVisible ? "🙈 Hide Store" : "👁️ Show Store",
    callback_data: `adm:store_vis:${id}:${isVisible ? "0" : "1"}`,
  });

  return {
    inline_keyboard: [
      row1,
      [{ text: "⬅️ Back to Menu", callback_data: "adm:menu" }],
    ],
  };
}

async function getStatsText() {
  const [usersRes, storesRes, ordersRes, ticketsRes] = await Promise.all([
    query("select count(*)::int as total from profiles where deleted_at is null"),
    query(`
      select
        count(*)::int as total,
        count(*) filter (where onboarding_status = 'approved' and visibility_active = true)::int as live,
        count(*) filter (where onboarding_status = 'pending')::int as pending,
        count(*) filter (where onboarding_status = 'suspended' or kyc_status = 'SUSPENDED')::int as suspended
      from stores where deleted_at is null
    `),
    query(`
      select
        count(*)::int as total_today,
        coalesce(sum(grand_total), 0)::numeric(12,2) as revenue_today,
        count(*) filter (where status in ('placed','confirmed','accepted','preparing','ready_for_pickup'))::int as active_orders
      from orders
      where created_at >= date_trunc('day', now())
    `),
    query(`
      select (
        (select count(*)::int from support_tickets where status not in ('resolved','resolved_refunded','resolved_released','closed','rejected'))
        + (select count(*)::int from disputes where deleted_at is null and status not in ('resolved_for_user','resolved_for_store','rejected'))
      ) as open_tickets
    `).catch(() => ({ rows: [{ open_tickets: 0 }] })),
  ]);

  const s = storesRes.rows[0] || {};
  const o = ordersRes.rows[0] || {};
  return [
    "📊 *BlipOut Live Overview*",
    "",
    `👥 Users: ${usersRes.rows[0]?.total || 0}`,
    `🏪 Stores: ${s.total || 0} total · ${s.live || 0} live · ${s.pending || 0} pending · ${s.suspended || 0} suspended`,
    `📦 Orders today: ${o.total_today || 0} (₹${Number(o.revenue_today || 0).toLocaleString("en-IN")})`,
    `🔥 Active orders now: ${o.active_orders || 0}`,
    `🎫 Open tickets: ${ticketsRes.rows[0]?.open_tickets || 0}`,
  ].join("\n");
}

async function getVpsText() {
  const readiness = await getReadinessStatus().catch(() => ({ ready: false, checks: {} }));
  const memTotalGb = (os.totalmem() / 1024 ** 3).toFixed(1);
  const memFreeGb = (os.freemem() / 1024 ** 3).toFixed(1);
  const load = os.loadavg().map((n) => n.toFixed(2)).join(", ");
  const uptimeMins = Math.floor(process.uptime() / 60);

  let svcStatus = "";
  let diskLine = "";
  try {
    const { stdout: svcs } = await execFileAsync("systemctl", [
      "is-active",
      "blipout-backend",
      "caddy",
      "hermes-gateway",
      "postgresql@18-main",
      "redis-server",
    ], { timeout: 4000 }).catch((err) => ({ stdout: err?.stdout || "" }));
    const names = ["blipout-backend", "caddy", "hermes-gateway", "postgresql", "redis"];
    const states = String(svcs || "").trim().split("\n");
    svcStatus = names.map((n, i) => `• ${n}: ${states[i] || "unknown"}`).join("\n");
  } catch {
    svcStatus = "• systemctl status unavailable";
  }

  try {
    const { stdout: dfOut } = await execFileAsync("df", ["-h", "/"], { timeout: 3000 });
    const lines = dfOut.trim().split("\n");
    if (lines[1]) {
      const parts = lines[1].trim().split(/\s+/);
      diskLine = `💾 Disk /: ${parts[2]} used / ${parts[1]} (${parts[4]})`;
    }
  } catch { /* ignore */ }

  return [
    "🖥️ *BlipOut VPS Status*",
    "",
    `✅ API Ready: ${readiness.ready ? "YES" : "NO"}`,
    `🗄️ DB: ${readiness.checks?.database?.status || "unknown"} · Redis: ${readiness.checks?.redis?.status || "unknown"}`,
    `⏱️ Backend uptime: ${uptimeMins} min · Load: ${load}`,
    `🧠 Free RAM: ${memFreeGb} GB / ${memTotalGb} GB`,
    diskLine,
    "",
    "Services:",
    svcStatus,
  ].filter(Boolean).join("\n");
}

async function listStores(filter = "all") {
  const where = filter === "pending"
    ? "and onboarding_status = 'pending'"
    : filter === "suspended"
      ? "and (onboarding_status = 'suspended' or kyc_status = 'SUSPENDED')"
      : "";
  const { rows } = await query(
    `select id, business_name, locality_name, city, onboarding_status, kyc_status, visibility_active, seller_default_strikes
       from stores
      where deleted_at is null ${where}
      order by updated_at desc
      limit 10`,
  );
  if (!rows.length) {
    return {
      text: filter === "pending" ? "✅ No pending stores waiting for approval." : "No stores found.",
      replyMarkup: mainMenuKeyboard(),
    };
  }
  const lines = rows.map((s, i) => {
    const badge = s.onboarding_status === "suspended" || s.kyc_status === "SUSPENDED"
      ? "🚫"
      : s.onboarding_status === "pending"
        ? "⏳"
        : s.visibility_active ? "🟢" : "⚪";
    return `${i + 1}. ${badge} ${s.business_name} (${s.locality_name || s.city || "—"}) · ${s.onboarding_status}`;
  });
  const buttons = rows.slice(0, 6).map((s) => ([{
    text: `Manage: ${s.business_name.slice(0, 26)}`,
    callback_data: `adm:store_view:${s.id}`,
  }]));
  buttons.push([{ text: "⬅️ Back to Menu", callback_data: "adm:menu" }]);
  return {
    text: `🏪 *${filter === "pending" ? "Pending Stores" : "Recent Stores"}*\n\n${lines.join("\n")}\n\nTip: send \`/store <name>\` to find any store.`,
    replyMarkup: { inline_keyboard: buttons },
  };
}

async function inspectStore(queryOrId) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(queryOrId || "").trim());
  const { rows } = isUuid
    ? await query("select * from stores where id = $1 and deleted_at is null limit 1", [queryOrId.trim()])
    : await query("select * from stores where deleted_at is null and business_name ilike $1 order by updated_at desc limit 1", [`%${String(queryOrId || "").trim()}%`]);

  const s = rows[0];
  if (!s) {
    return { text: `❌ No store found matching "${queryOrId}".`, replyMarkup: mainMenuKeyboard() };
  }
  const text = [
    `🏪 *${s.business_name}*`,
    `ID: \`${s.id}\``,
    `📍 ${[s.locality_name, s.city, s.state].filter(Boolean).join(", ") || "—"}`,
    `📞 ${s.phone || "—"}`,
    `📋 Onboarding: ${s.onboarding_status} · KYC: ${s.kyc_status}`,
    `👁️ Visible: ${s.visibility_active ? "Yes" : "Hidden"} · Active: ${s.is_active ? "Yes" : "No"}`,
    `⚠️ Default Strikes: ${s.seller_default_strikes || 0} · Blocklisted: ${s.is_blocklisted ? "Yes" : "No"}`,
  ].join("\n");
  return { text, replyMarkup: storeActionKeyboard(s) };
}

async function listOrdersText() {
  const { rows } = await query(`
    select o.order_number, o.status, o.grand_total, o.fulfillment_type, s.business_name
      from orders o
      left join stores s on s.id = o.store_id
     order by o.created_at desc
     limit 10
  `);
  if (!rows.length) return "📦 No orders yet.";
  const lines = rows.map((o) => `• ${o.order_number} · ₹${Number(o.grand_total || 0).toFixed(0)} · ${o.status} · ${o.business_name || "Store"}`);
  return `📦 *Latest 10 Orders*\n\n${lines.join("\n")}`;
}

async function listTicketsText() {
  return listOpenCasesForTelegram("ALL");
}

async function listFlagsMenu() {
  const { rows } = await query("select key, value from platform_config order by key asc limit 20").catch(() => ({ rows: [] }));
  if (!rows.length) {
    return { text: "⚙️ No config keys found.", replyMarkup: mainMenuKeyboard() };
  }
  const lines = rows.map((r) => `• \`${r.key}\`: ${JSON.stringify(r.value)}`);
  return {
    text: `⚙️ *Platform Config*\n\n${lines.join("\n")}\n\nChange any key with \`/setconfig <key> <value>\``,
    replyMarkup: { inline_keyboard: [[{ text: "⬅️ Back to Menu", callback_data: "adm:menu" }]] },
  };
}

async function getCallsControlMenu() {
  const [callsAgg, passesAgg, rotatedAgg, inqAgg, cfg] = await Promise.all([
    query(`select
      count(*)::int as total_calls,
      count(*) filter (where created_at >= date_trunc('day', now()))::int as calls_today,
      count(*) filter (where call_type = 'video')::int as video_calls,
      count(*) filter (where moderation_status in ('warned', 'blocked'))::int as flagged_calls
      from voice_calls`).catch(() => ({ rows: [{}] })),
    query(`select coalesce(sum(amount_paise), 0)::bigint as rev, count(*)::int as cnt from call_pass_purchases`).catch(() => ({ rows: [{}] })),
    query("select count(*)::int as cnt from call_number_history").catch(() => ({ rows: [{ cnt: 0 }] })),
    query("select count(*)::int as total, count(*) filter (where status = 'open')::int as open_cnt from ai_store_inquiries").catch(() => ({ rows: [{}] })),
    getCallModerationConfig(),
  ]);
  const c = callsAgg.rows[0] || {};
  const p = passesAgg.rows[0] || {};
  const i = inqAgg.rows[0] || {};
  const callsOn = cfg.calls_enabled !== "false";
  const videoOn = cfg.video_calls_enabled !== "false";
  const strictOn = cfg.strict_chat_moderation !== "false";
  const text = [
    "📞 *BlipOut Calls, Safety & Revenue*",
    "",
    `• Calls today: *${c.calls_today || 0}* (${c.total_calls || 0} total · ${c.video_calls || 0} video)`,
    `• ₹29 Call Passes: *₹${(Number(p.rev || 0) / 100).toLocaleString("en-IN")}* (${p.cnt || 0} sold)`,
    `• AI Moderation flags: *${c.flagged_calls || 0}*`,
    `• Rotated numbers saved: *${rotatedAgg.rows[0]?.cnt || 0}*`,
    `• Aria Relay Q&A: *${i.total || 0}* (${i.open_cnt || 0} open)`,
    "",
    `Calling: ${callsOn ? "🟢 ON" : "🔴 PAUSED"}`,
    `Video (Thela/Delivery): ${videoOn ? "🟢 ON" : "🔴 PAUSED"}`,
    `Strict Moderation: ${strictOn ? "🟢 ON" : "🟡 OFF"}`,
  ].join("\n");
  return {
    text,
    replyMarkup: {
      inline_keyboard: [
        [
          { text: callsOn ? "⏸ Pause Calling" : "▶️ Enable Calling", callback_data: `adm:calltoggle:calls_enabled:${callsOn ? "false" : "true"}` },
          { text: videoOn ? "📵 Pause Video" : "📹 Enable Video", callback_data: `adm:calltoggle:video_calls_enabled:${videoOn ? "false" : "true"}` },
        ],
        [
          { text: strictOn ? "🛡️ Moderation: ON" : "🛡️ Moderation: OFF", callback_data: `adm:calltoggle:strict_chat_moderation:${strictOn ? "false" : "true"}` },
          { text: "⬅️ Back", callback_data: "adm:menu" },
        ],
      ],
    },
  };
}

export async function handleAdminTelegramMessage(message) {
  const chatId = message?.chat?.id;
  if (!chatId || String(chatId) !== String(env.telegramAdminChatId)) return false;

  const text = String(message.text || "").trim();
  if (!text) return false;

  const [rawCmd, ...rest] = text.split(/\s+/);
  const cmd = rawCmd.toLowerCase().split("@")[0];
  const arg = rest.join(" ").trim();

  if (cmd === "/start" || cmd === "/menu" || cmd === "/help") {
    await sendTelegramMessage(
      "⚡ *BlipOut Admin Control*\nTap any button below or use `/stats`, `/pending`, `/stores`, `/store <name>`, `/orders`, `/disputes`, `/tickets`, `/case <id>`, `/reply <id> <msg>`, `/refund <id> [amt] [note]`, `/release <id> [note]`, `/reject <id> [note]`, `/vps`, `/logs`, `/digest`.",
      { replyMarkup: mainMenuKeyboard() },
    );
    return true;
  }

  if (cmd === "/stats") {
    await sendTelegramMessage(await getStatsText(), { replyMarkup: mainMenuKeyboard() });
    return true;
  }

  if (cmd === "/vps" || cmd === "/health") {
    await sendTelegramMessage(await getVpsText(), { replyMarkup: mainMenuKeyboard() });
    return true;
  }

  if (cmd === "/pending") {
    const out = await listStores("pending");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return true;
  }

  if (cmd === "/stores") {
    const out = await listStores("all");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return true;
  }

  if (cmd === "/suspended") {
    const out = await listStores("suspended");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return true;
  }

  if (cmd === "/store") {
    if (!arg) {
      await sendTelegramMessage("Usage: `/store Ayesha` (enter part of the store name or its UUID)", { replyMarkup: mainMenuKeyboard() });
      return true;
    }
    const out = await inspectStore(arg);
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return true;
  }

  if (cmd === "/calls") {
    const out = await getCallsControlMenu();
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return true;
  }

  if (cmd === "/orders") {
    await sendTelegramMessage(await listOrdersText(), { replyMarkup: mainMenuKeyboard() });
    return true;
  }

  if (cmd === "/tickets") {
    const out = await listTicketsText();
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return true;
  }

  if (cmd === "/flags" || cmd === "/config") {
    const out = await listFlagsMenu();
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return true;
  }

  if (cmd === "/logs") {
    const { stdout } = await execFileAsync("journalctl", ["-u", "blipout-backend", "-n", "20", "--no-pager"], { timeout: 5000 }).catch(() => ({ stdout: "Could not read logs." }));
    await sendTelegramMessage(`📜 *Recent Backend Logs*\n\`\`\`\n${stdout.slice(-3000)}\n\`\`\``, { replyMarkup: mainMenuKeyboard() });
    return true;
  }

  if (cmd === "/digest") {
    const result = await runOperationsWatchdogOnce({ forceDigest: true }).catch((e) => ({ error: e.message }));
    await sendTelegramMessage(`📋 Watchdog run complete: ${JSON.stringify(result)}`, { replyMarkup: mainMenuKeyboard() });
    return true;
  }

  if (cmd === "/env") {
    await sendTelegramMessage(getEnvKeyStatusText(), { replyMarkup: mainMenuKeyboard() });
    return true;
  }

  if (cmd === "/migrate") {
    const out = await runMigrateCommand();
    await sendTelegramMessage(out, { replyMarkup: mainMenuKeyboard() });
    return true;
  }

  if (cmd === "/deploy") {
    await triggerDeployVps();
    return true;
  }

  if (cmd.startsWith("/setconfig ")) {
    const [, key, ...rest] = String(text || "").trim().split(/\s+/);
    const val = rest.join(" ");
    if (!key || !val) {
      await sendTelegramMessage("Usage: `/setconfig <key> <value>`");
      return true;
    }
    const updated = await query(
      `update platform_config set value = $2, updated_at = now() where key = $1 returning key, value`,
      [key, val],
    );
    if (!updated.rowCount) {
      await sendTelegramMessage(`❌ Config key \`${key}\` not found in \`platform_config\`.`);
    } else {
      await sendTelegramMessage(`✅ Updated \`${updated.rows[0].key}\` = \`${updated.rows[0].value}\``);
    }
    return true;
  }

  await sendTelegramMessage(
    "⚡ *BlipOut Admin Control*\nChoose an action:",
    { replyMarkup: mainMenuKeyboard() },
  );
  return true;
}

export async function handleAdminTelegramCallback(callbackData) {
  const parts = String(callbackData || "").split(":");
  if (parts[0] !== "adm") return null;

  const action = parts[1];
  if (action === "menu") {
    await sendTelegramMessage("⚡ *BlipOut Admin Control*\nChoose an action:", { replyMarkup: mainMenuKeyboard() });
    return "Menu opened";
  }
  if (action === "stats") {
    await sendTelegramMessage(await getStatsText(), { replyMarkup: mainMenuKeyboard() });
    return "Stats loaded";
  }
  if (action === "vps") {
    await sendTelegramMessage(await getVpsText(), { replyMarkup: mainMenuKeyboard() });
    return "VPS status loaded";
  }
  if (action === "pending") {
    const out = await listStores("pending");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return "Pending stores loaded";
  }
  if (action === "stores") {
    const out = await listStores("all");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return "Stores loaded";
  }
  if (action === "orders") {
    await sendTelegramMessage(await listOrdersText(), { replyMarkup: mainMenuKeyboard() });
    return "Orders loaded";
  }
  if (action === "tickets") {
    const out = await listTicketsText();
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return "Tickets loaded";
  }
  if (action === "flags") {
    const out = await listFlagsMenu();
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return "Config loaded";
  }
  if (action === "digest") {
    const result = await runOperationsWatchdogOnce({ forceDigest: true }).catch((e) => ({ error: e.message }));
    await sendTelegramMessage(`📋 Watchdog run complete: ${JSON.stringify(result)}`, { replyMarkup: mainMenuKeyboard() });
    return "Watchdog run";
  }
  if (action === "logs") {
    const { stdout } = await execFileAsync("journalctl", ["-u", "blipout-backend", "-n", "20", "--no-pager"], { timeout: 5000 }).catch(() => ({ stdout: "Could not read logs." }));
    await sendTelegramMessage(`📜 *Recent Backend Logs*\n\`\`\`\n${stdout.slice(-3000)}\n\`\`\``, { replyMarkup: mainMenuKeyboard() });
    return "Logs loaded";
  }
  if (action === "restart_backend") {
    await sendTelegramMessage("🔄 Restarting `blipout-backend` now…");
    setTimeout(() => {
      execFile("systemctl", ["restart", "blipout-backend"], () => {});
    }, 300);
    return "Restart triggered";
  }
  if (action === "calls") {
    const out = await getCallsControlMenu();
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return "Calls menu loaded";
  }
  if (action === "calltoggle" && parts[2] && parts[3]) {
    const key = parts[2];
    const val = parts[3] === "true" ? "true" : "false";
    if (!["calls_enabled", "video_calls_enabled", "strict_chat_moderation"].includes(key)) {
      return "Invalid toggle";
    }
    await query(
      `insert into platform_config (key, category, value, value_type, description, updated_at)
       values ($1, 'calls', $2, 'string', 'Managed from Telegram Admin Bot', now())
       on conflict (key) do update set value = $2, updated_at = now()`,
      [key, val],
    );
    clearCallModerationConfigCache();
    const out = await getCallsControlMenu();
    await sendTelegramMessage(`✅ Updated \`${key}\` = \`${val}\`\n\n${out.text}`, { replyMarkup: out.replyMarkup });
    return `${key}=${val}`;
  }
  if (action === "env_status") {
    await sendTelegramMessage(getEnvKeyStatusText(), { replyMarkup: mainMenuKeyboard() });
    return "Env status loaded";
  }
  if (action === "migrate_db") {
    await sendTelegramMessage(await runMigrateCommand(), { replyMarkup: mainMenuKeyboard() });
    return "Migrations run";
  }
  if (action === "deploy_vps") {
    await triggerDeployVps();
    return "Deploy started";
  }
  if (action === "store_view" && parts[2]) {
    const out = await inspectStore(parts[2]);
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup });
    return "Store loaded";
  }
  if (action === "store_approve" && parts[2]) {
    const storeId = parts[2];
    const { rows } = await query(
      `update stores
          set onboarding_status = 'approved',
              kyc_status = 'VERIFIED',
              status = 'LIVE',
              is_active = true,
              visibility_active = true,
              is_blocklisted = false,
              seller_default_strikes = 0,
              updated_at = now()
        where id = $1
        returning *`,
      [storeId],
    );
    const updated = rows[0];
    if (!updated) return "Store not found";
    await sendNotification("VENDOR", updated.owner_user_id, {
      title: "Store is live!",
      body: `${updated.business_name} is approved and visible to nearby customers.`,
      type: "STORE_APPROVED",
      data: { storeId: updated.id },
    }).catch(() => {});
    const out = await inspectStore(updated.id);
    await sendTelegramMessage(`✅ *${updated.business_name}* is now LIVE & unsuspended!\n\n${out.text}`, { replyMarkup: out.replyMarkup });
    return "Store approved & live";
  }
  if (action === "store_suspend" && parts[2]) {
    const storeId = parts[2];
    const { rows } = await query(
      `update stores
          set onboarding_status = 'suspended',
              kyc_status = 'SUSPENDED',
              is_active = false,
              visibility_active = false,
              is_blocklisted = true,
              updated_at = now()
        where id = $1
        returning *`,
      [storeId],
    );
    if (!rows[0]) return "Store not found";
    const out = await inspectStore(rows[0].id);
    await sendTelegramMessage(`🚫 *${rows[0].business_name}* suspended.\n\n${out.text}`, { replyMarkup: out.replyMarkup });
    return "Store suspended";
  }
  if (action === "store_vis" && parts[2]) {
    const storeId = parts[2];
    const vis = parts[3] === "1";
    const { rows } = await query(
      "update stores set visibility_active = $2, updated_at = now() where id = $1 returning *",
      [storeId, vis],
    );
    if (!rows[0]) return "Store not found";
    const out = await inspectStore(rows[0].id);
    await sendTelegramMessage(`${vis ? "👁️" : "🙈"} *${rows[0].business_name}* is now ${vis ? "visible" : "hidden"}.\n\n${out.text}`, { replyMarkup: out.replyMarkup });
    return vis ? "Store visible" : "Store hidden";
  }

  return null;
}
