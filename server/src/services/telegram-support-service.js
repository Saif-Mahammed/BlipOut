import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { env } from "../config/env.js";
import { DISPUTE_STATUS } from "../config/constants.js";
import { sendTelegramMessage } from "./telegram-service.js";
import { sendNotification } from "./notification-service.js";
import { resolveDispute } from "./dispute-service.js";
import { resolveOrderTicket } from "./order-ticket-service.js";
import { calculateRefundableOrderAmount } from "./order-service.js";
import { AppError } from "../utils/app-error.js";

const SHORT_ID_LEN = 8;

function shortId(id) {
  return String(id || "").slice(0, SHORT_ID_LEN);
}

function money(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function getAuthorizedSupportChatIds() {
  return Array.from(
    new Set([env.telegramAdminChatId, ...(env.telegramSupportChatIds || [])].map((v) => String(v || "").trim()).filter(Boolean)),
  );
}

export function isAuthorizedSupportChat(chatId) {
  const id = String(chatId || "").trim();
  if (!id) return false;
  return getAuthorizedSupportChatIds().includes(id);
}

async function broadcastSupportAlert(text, { replyMarkup, chatId } = {}) {
  if (chatId) {
    return sendTelegramMessage(text, { replyMarkup, chatId });
  }
  const targets = getAuthorizedSupportChatIds();
  if (!targets.length) return { skipped: "not_configured" };
  const results = await Promise.allSettled(
    targets.map((targetId) => sendTelegramMessage(text, { replyMarkup, chatId: targetId })),
  );
  return { sent: results.some((r) => r.status === "fulfilled") };
}

async function getAdminActor(client) {
  const { rows } = await client.query(
    `select id, full_name, email, default_role
       from profiles
      where default_role = 'admin' and deleted_at is null
      order by created_at asc
      limit 1`,
  );
  if (rows[0]) return { profile: rows[0] };
  const fallback = await client.query(
    "select id, full_name, email, default_role from profiles where deleted_at is null order by created_at asc limit 1",
  );
  return { profile: fallback.rows[0] || { id: null, full_name: "BlipOut Support", default_role: "admin" } };
}

function isCaseResolved(kind, row) {
  const s = String(row?.status || "").toLowerCase();
  if (kind === "D") {
    return [DISPUTE_STATUS.RESOLVED_FOR_USER, DISPUTE_STATUS.RESOLVED_FOR_STORE, DISPUTE_STATUS.REJECTED].includes(s);
  }
  return ["resolved", "resolved_refunded", "resolved_released", "closed", "rejected"].includes(s);
}

function caseActionKeyboard(kind, row) {
  const sid = shortId(row.id);
  const resolved = isCaseResolved(kind, row);
  const rows = [];

  if (!resolved) {
    if (row.order_id) {
      rows.push([
        { text: "💸 100% Refund", callback_data: `sup:a:r100:${kind}:${sid}` },
        { text: "💸 50% Refund", callback_data: `sup:a:r50:${kind}:${sid}` },
      ]);
      rows.push([
        { text: "🏪 Release to Store", callback_data: `sup:a:rel:${kind}:${sid}` },
        { text: "❌ Reject", callback_data: `sup:a:rej:${kind}:${sid}` },
      ]);
    } else {
      rows.push([
        { text: "⏳ In Progress", callback_data: `sup:a:prg:${kind}:${sid}` },
        { text: "✅ Mark Resolved", callback_data: `sup:a:res:${kind}:${sid}` },
      ]);
    }
  }

  rows.push([
    { text: "🔄 Refresh", callback_data: `sup:v:${kind}:${sid}` },
    { text: kind === "D" ? "⚖️ All Disputes" : "🎫 All Tickets", callback_data: `sup:list:${kind}` },
  ]);
  return { inline_keyboard: rows };
}

async function resolveTargetCase(kindHint, rawRef) {
  const ref = String(rawRef || "").trim();
  if (!ref) throw new AppError("Please specify a ticket or dispute reference.", 400, "REF_REQUIRED");

  const isTicketNum = /^(BOC|TKT|SUP)-/i.test(ref);
  const tryOrder = kindHint === "D" ? ["D", "T"] : kindHint === "T" || isTicketNum ? ["T", "D"] : ["T", "D"];

  for (const kind of tryOrder) {
    if (kind === "T") {
      const { rows } = await query(
        `select st.*,
                o.order_number, o.grand_total, o.payment_method, o.status as order_status, o.protection_state,
                o.user_id as order_buyer_id, o.store_id as order_store_id,
                s.business_name as store_name, s.phone as store_phone, s.owner_user_id as store_owner_id,
                p.full_name as customer_name, p.phone as customer_phone, p.email as customer_email
           from support_tickets st
           left join orders o on o.id = st.order_id
           left join stores s on s.id = coalesce(st.store_id, o.store_id)
           left join profiles p on p.id = coalesce(st.buyer_id, st.requester_user_id, o.user_id)
          where upper(st.ticket_number) = upper($1)
             or st.id::text ilike $2
          order by st.created_at desc
          limit 1`,
        [ref, `${ref}%`],
      );
      if (rows[0]) return { kind: "T", row: rows[0] };
    } else {
      const { rows } = await query(
        `select d.*,
                o.order_number, o.grand_total, o.payment_method, o.status as order_status, o.protection_state,
                o.user_id as order_buyer_id, o.store_id,
                s.business_name as store_name, s.phone as store_phone, s.owner_user_id as store_owner_id,
                p.full_name as customer_name, p.phone as customer_phone, p.email as customer_email,
                st.id as linked_ticket_id, st.ticket_number as linked_ticket_number
           from disputes d
           join orders o on o.id = d.order_id
           left join stores s on s.id = o.store_id
           left join profiles p on p.id = coalesce(d.raised_by_user_id, o.user_id)
           left join support_tickets st on st.dispute_id = d.id
          where d.deleted_at is null
            and (d.id::text ilike $1 or upper(coalesce(st.ticket_number, '')) = upper($2))
          order by d.created_at desc
          limit 1`,
        [`${ref}%`, ref],
      );
      if (rows[0]) return { kind: "D", row: rows[0] };
    }
  }
  throw new AppError(`No dispute or ticket found matching "${ref}".`, 404, "CASE_NOT_FOUND");
}

async function fetchCaseMessages(kind, row) {
  if (kind === "D") {
    const { rows } = await query(
      `select dm.message, dm.created_at, dm.sender_user_id, p.full_name, p.default_role
         from dispute_messages dm
         left join profiles p on p.id = dm.sender_user_id
        where dm.dispute_id = $1
        order by dm.created_at desc
        limit 6`,
      [row.id],
    );
    return rows.reverse().map((m) => ({
      who: m.default_role === "admin" ? "Support" : m.default_role === "store_owner" ? "Store" : m.full_name || "Customer",
      text: m.message,
    }));
  }
  const { rows } = await query(
    `select author_type, author_name, message, is_internal, created_at
       from support_ticket_messages
      where ticket_id = $1
      order by created_at desc
      limit 6`,
    [row.id],
  );
  return rows.reverse().map((m) => ({
    who: `${m.author_name || m.author_type}${m.is_internal ? " (internal)" : ""}`,
    text: m.message,
  }));
}

function formatCaseCard(kind, row, messages = [], heading = null) {
  const refTag = kind === "T" && row.ticket_number ? row.ticket_number : shortId(row.id);
  const title = heading || (kind === "D" ? "⚖️ Order Dispute" : row.order_id ? "🚨 Order Issue Ticket" : "🎫 Support Ticket");
  const lines = [
    `${title} [${kind}:${refTag}]`,
    `Status: ${row.status}${row.priority ? ` · Priority: ${row.priority}` : ""}`,
  ];
  if (row.order_id) {
    lines.push(`Order: #${row.order_number || shortId(row.order_id)} · ${money(row.grand_total)} (${row.payment_method || "unknown"}) · ${row.order_status || "—"}`);
  }
  if (row.customer_name || row.requester_name || row.customer_phone || row.requester_phone) {
    lines.push(`Customer: ${row.customer_name || row.requester_name || "User"} (${row.customer_phone || row.requester_phone || row.customer_email || "no phone"})`);
  }
  if (row.store_name) {
    lines.push(`Store: ${row.store_name}${row.store_phone ? ` (${row.store_phone})` : ""}`);
  }
  if (row.dispute_type || row.subject) {
    lines.push(`Topic: ${row.dispute_type || row.subject}`);
  }
  if (row.description) {
    lines.push(`Details: ${String(row.description).slice(0, 700)}`);
  }
  if (row.ai_triage_summary) {
    lines.push(`AI Triage (${row.ai_recommended_action || "review"}): ${row.ai_triage_summary}`);
  }
  if (messages.length) {
    lines.push("", "Recent messages:");
    for (const m of messages) {
      lines.push(`• ${m.who}: ${String(m.text || "").slice(0, 260)}`);
    }
  }
  lines.push(
    "",
    `Tip: Swipe-reply to this message to message the customer${row.store_id ? " & store" : ""}, or use:`,
    `/reply ${refTag} <msg>${row.order_id ? ` · /refund ${refTag} <amt>` : ""}`,
  );
  return lines.join("\n");
}

export async function notifyDisputeCreatedToTelegram(disputeId) {
  const found = await resolveTargetCase("D", disputeId).catch(() => null);
  if (!found) return;
  const messages = await fetchCaseMessages("D", found.row).catch(() => []);
  await broadcastSupportAlert(
    formatCaseCard("D", found.row, messages, "⚖️ New Dispute Opened"),
    { replyMarkup: caseActionKeyboard("D", found.row) },
  ).catch((err) => console.error("[telegram-support:dispute-alert]", err?.message || err));
}

export async function notifyTicketCreatedToTelegram(ticketId) {
  const found = await resolveTargetCase("T", ticketId).catch(() => null);
  if (!found) return;
  const messages = await fetchCaseMessages("T", found.row).catch(() => []);
  await broadcastSupportAlert(
    formatCaseCard("T", found.row, messages, found.row.order_id ? "🚨 New Order Issue" : "🎫 New Support Ticket"),
    { replyMarkup: caseActionKeyboard("T", found.row) },
  ).catch((err) => console.error("[telegram-support:ticket-alert]", err?.message || err));
}

export async function notifySupportMessageToTelegram({ kind, id, senderLabel, message }) {
  const found = await resolveTargetCase(kind, id).catch(() => null);
  if (!found) return;
  const refTag = kind === "T" && found.row.ticket_number ? found.row.ticket_number : shortId(found.row.id);
  const text = [
    `💬 New reply on [${kind}:${refTag}]`,
    `From: ${senderLabel || "User"}${found.row.store_name ? ` · Store: ${found.row.store_name}` : ""}`,
    `Message: ${String(message || "").slice(0, 1200)}`,
    "",
    `Swipe-reply to respond, or tap Inspect below.`,
  ].join("\n");
  await broadcastSupportAlert(text, {
    replyMarkup: {
      inline_keyboard: [[
        { text: "🔍 Inspect Case", callback_data: `sup:v:${kind}:${shortId(found.row.id)}` },
      ]],
    },
  }).catch((err) => console.error("[telegram-support:msg-alert]", err?.message || err));
}

export async function listOpenCasesForTelegram(kindFilter = "ALL") {
  const buttons = [];
  const lines = [];

  if (kindFilter === "ALL" || kindFilter === "D") {
    const { rows: disputes } = await query(
      `select d.id, d.dispute_type, d.status, o.order_number, o.grand_total, s.business_name
         from disputes d
         join orders o on o.id = d.order_id
         left join stores s on s.id = o.store_id
        where d.deleted_at is null
          and d.status not in ('resolved_for_user', 'resolved_for_store', 'rejected')
        order by d.created_at desc
        limit 8`,
    ).catch(() => ({ rows: [] }));
    if (disputes.length) {
      lines.push("⚖️ Open Disputes:");
      for (const d of disputes) {
        const sid = shortId(d.id);
        lines.push(`• [D:${sid}] #${d.order_number || sid} · ${money(d.grand_total)} · ${d.dispute_type} · ${d.business_name || "Store"}`);
        buttons.push([{ text: `⚖️ #${d.order_number || sid} (${d.dispute_type.slice(0, 18)})`, callback_data: `sup:v:D:${sid}` }]);
      }
    }
  }

  if (kindFilter === "ALL" || kindFilter === "T") {
    const { rows: tickets } = await query(
      `select st.id, st.ticket_number, st.category, st.priority, st.status, st.subject, o.order_number
         from support_tickets st
         left join orders o on o.id = st.order_id
        where st.status not in ('resolved', 'resolved_refunded', 'resolved_released', 'closed', 'rejected')
        order by st.last_activity_at desc
        limit 8`,
    ).catch(() => ({ rows: [] }));
    if (tickets.length) {
      if (lines.length) lines.push("");
      lines.push("🎫 Open Support Tickets:");
      for (const t of tickets) {
        const sid = shortId(t.id);
        const label = t.ticket_number || sid;
        lines.push(`• [T:${label}] ${t.subject || t.category} · ${t.status}${t.order_number ? ` · #${t.order_number}` : ""}`);
        buttons.push([{ text: `🎫 ${label}: ${(t.subject || t.category || "Ticket").slice(0, 24)}`, callback_data: `sup:v:T:${sid}` }]);
      }
    }
  }

  if (!lines.length) {
    return {
      text: "✅ No open disputes or support tickets right now.",
      replyMarkup: { inline_keyboard: [[{ text: "⬅️ Back to Menu", callback_data: "adm:menu" }]] },
    };
  }

  buttons.push([{ text: "⬅️ Back to Menu", callback_data: "adm:menu" }]);
  return {
    text: `${lines.join("\n")}\n\nTap a case below or send /case <ref>.`,
    replyMarkup: { inline_keyboard: buttons },
  };
}

export async function inspectCaseForTelegram(kindHint, ref) {
  const { kind, row } = await resolveTargetCase(kindHint, ref);
  const messages = await fetchCaseMessages(kind, row);
  return {
    text: formatCaseCard(kind, row, messages),
    replyMarkup: caseActionKeyboard(kind, row),
  };
}

export async function replyToCaseFromTelegram({ kindHint, ref, message, target = "all", internal = false }) {
  const cleanMsg = String(message || "").trim();
  if (!cleanMsg) throw new AppError("Reply message cannot be empty.", 400, "EMPTY_REPLY");

  const { kind, row } = await resolveTargetCase(kindHint, ref);
  await withTransaction(async (client) => {
    const actor = await getAdminActor(client);
    if (kind === "D") {
      if (!internal && actor.profile?.id) {
        await client.query(
          `insert into dispute_messages (dispute_id, sender_user_id, message)
           values ($1, $2, $3)`,
          [row.id, actor.profile.id, cleanMsg],
        );
      }
      if (!isCaseResolved("D", row)) {
        await client.query("update disputes set status = $2, updated_at = now() where id = $1", [row.id, DISPUTE_STATUS.UNDER_REVIEW]);
      }
      if (row.linked_ticket_id) {
        await client.query(
          `insert into support_ticket_messages (ticket_id, author_type, author_name, message, is_internal)
           values ($1, 'agent', 'BlipOut Support', $2, $3)`,
          [row.linked_ticket_id, cleanMsg, internal],
        );
      }
    } else {
      await client.query(
        `insert into support_ticket_messages (ticket_id, author_type, author_name, message, is_internal)
         values ($1, 'agent', 'BlipOut Support', $2, $3)`,
        [row.id, cleanMsg, internal],
      );
      await client.query(
        `update support_tickets
            set status = case when status = 'open' then 'in_progress' else status end,
                last_activity_at = now(),
                updated_at = now()
          where id = $1`,
        [row.id],
      );
    }
  });

  if (!internal) {
    const customerId = row.buyer_id || row.requester_user_id || row.raised_by_user_id || row.order_buyer_id;
    const refLabel = row.ticket_number || shortId(row.id);
    if (customerId && (target === "all" || target === "customer")) {
      await sendNotification("USER", customerId, {
        title: `Support reply (${refLabel})`,
        body: cleanMsg.slice(0, 240),
        type: kind === "D" ? "dispute" : "support_reply",
        data: { ticketId: row.id, orderId: row.order_id || undefined, disputeId: kind === "D" ? row.id : row.dispute_id || undefined },
      }).catch(() => {});
    }
    if (row.store_owner_id && (target === "all" || target === "store")) {
      await sendNotification("VENDOR", row.store_owner_id, {
        title: `Support update (${refLabel})`,
        body: cleanMsg.slice(0, 240),
        type: "dispute",
        data: { ticketId: row.id, orderId: row.order_id || undefined, storeId: row.store_id || undefined },
      }).catch(() => {});
    }
  }

  const refTag = kind === "T" && row.ticket_number ? row.ticket_number : shortId(row.id);
  return `✅ ${internal ? "Internal note saved" : "Reply sent"} on [${kind}:${refTag}].`;
}

export async function resolveCaseFromTelegram({ kindHint, ref, action, amount = null, note = "" }) {
  const { kind, row } = await resolveTargetCase(kindHint, ref);
  const summary = String(note || "").trim() || `Resolved via Telegram support (${action}).`;

  const outcome = await withTransaction(async (client) => {
    const actor = await getAdminActor(client);

    if (kind === "D") {
      let refundAmt = 0;
      let nextStatus = DISPUTE_STATUS.REJECTED;
      if (action === "r100" || action === "refund") {
        nextStatus = DISPUTE_STATUS.RESOLVED_FOR_USER;
        if (amount != null && Number(amount) > 0) {
          refundAmt = Number(amount);
        } else {
          const orderRes = await client.query("select * from orders where id = $1", [row.order_id]);
          const priorRes = await client.query(
            `select coalesce(sum(total_amount), 0) as refunded
               from payments
              where order_id = $1 and payment_purpose in ('order_refund', 'wallet_refund') and status in ('paid', 'refunded')`,
            [row.order_id],
          );
          refundAmt = orderRes.rows[0]
            ? Math.max(0, calculateRefundableOrderAmount(orderRes.rows[0]) - Number(priorRes.rows[0]?.refunded || 0))
            : Number(row.grand_total || 0);
        }
      } else if (action === "r50") {
        nextStatus = DISPUTE_STATUS.RESOLVED_FOR_USER;
        const orderRes = await client.query("select * from orders where id = $1", [row.order_id]);
        const priorRes = await client.query(
          `select coalesce(sum(total_amount), 0) as refunded
             from payments
            where order_id = $1 and payment_purpose in ('order_refund', 'wallet_refund') and status in ('paid', 'refunded')`,
          [row.order_id],
        );
        const remaining = orderRes.rows[0]
          ? Math.max(0, calculateRefundableOrderAmount(orderRes.rows[0]) - Number(priorRes.rows[0]?.refunded || 0))
          : Number(row.grand_total || 0);
        refundAmt = Math.round(remaining * 50) / 100;
      } else if (action === "rel") {
        nextStatus = DISPUTE_STATUS.RESOLVED_FOR_STORE;
      }

      const resolved = await resolveDispute(client, {
        actor,
        disputeId: row.id,
        input: {
          status: nextStatus,
          refundAmount: refundAmt,
          resolutionSummary: summary,
          adminNotes: summary,
        },
      });
      return { status: resolved.status, refundAmount: refundAmt };
    }

    // kind === "T"
    if (action === "prg") {
      await client.query(
        "update support_tickets set status = 'in_progress', last_activity_at = now(), updated_at = now() where id = $1",
        [row.id],
      );
      return { status: "in_progress", refundAmount: 0 };
    }

    if (row.order_id && ["r100", "r50", "refund", "rel"].includes(action)) {
      let ticketAction = "RELEASE_TO_SELLER";
      let refundAmt = amount != null ? Number(amount) : null;
      if (action === "r100") ticketAction = "REFUND_BUYER";
      else if (action === "r50") {
        ticketAction = "PARTIAL_REFUND";
        const orderRes = await client.query("select * from orders where id = $1", [row.order_id]);
        const priorRes = await client.query(
          `select coalesce(sum(total_amount), 0) as refunded
             from payments
            where order_id = $1 and payment_purpose in ('order_refund', 'wallet_refund') and status in ('paid', 'refunded')`,
          [row.order_id],
        );
        const remaining = orderRes.rows[0]
          ? Math.max(0, calculateRefundableOrderAmount(orderRes.rows[0]) - Number(priorRes.rows[0]?.refunded || 0))
          : Number(row.grand_total || 0);
        refundAmt = Math.round(remaining * 50) / 100;
      } else if (action === "refund") {
        ticketAction = refundAmt != null && refundAmt > 0 ? "PARTIAL_REFUND" : "REFUND_BUYER";
      }
      const resTicket = await resolveOrderTicket(client, {
        actor,
        ticketId: row.id,
        action: ticketAction,
        amount: refundAmt,
        note: summary,
      });
      return { status: resTicket.ticket.status, refundAmount: Number(resTicket.ticket.refund_amount || refundAmt || 0) };
    }

    const nextStatus = action === "rej" ? "rejected" : "resolved";
    await client.query(
      `update support_tickets
          set status = $2, resolution_note = $3, resolved_by = $4, resolved_at = now(), updated_at = now(), last_activity_at = now()
        where id = $1`,
      [row.id, nextStatus, summary, actor.profile?.id || null],
    );
    return { status: nextStatus, refundAmount: 0 };
  });

  const customerId = row.buyer_id || row.requester_user_id || row.raised_by_user_id || row.order_buyer_id;
  const refLabel = row.ticket_number || shortId(row.id);
  const statusMsg = outcome.refundAmount > 0
    ? `Your issue (${refLabel}) was resolved with a refund of ${money(outcome.refundAmount)}.`
    : `Your support request (${refLabel}) was updated to: ${outcome.status}.`;

  if (customerId) {
    await sendNotification("USER", customerId, {
      title: `Case ${refLabel} ${outcome.status === "in_progress" ? "in progress" : "resolved"}`,
      body: statusMsg,
      type: outcome.refundAmount > 0 ? "refund" : kind === "D" ? "dispute" : "support_update",
      data: { ticketId: row.id, orderId: row.order_id || undefined },
    }).catch(() => {});
  }
  if (row.store_owner_id && outcome.status !== "in_progress") {
    await sendNotification("VENDOR", row.store_owner_id, {
      title: `Order case ${refLabel} resolved`,
      body: `BlipOut support updated case ${refLabel} (${outcome.status}).`,
      type: "dispute",
      data: { ticketId: row.id, orderId: row.order_id || undefined, storeId: row.store_id || undefined },
    }).catch(() => {});
  }

  return `✅ Case [${kind}:${refLabel}] → ${outcome.status}${outcome.refundAmount > 0 ? ` (${money(outcome.refundAmount)} refunded)` : ""}`;
}

export async function handleSupportTelegramMessage(message) {
  const chatId = message?.chat?.id;
  if (!isAuthorizedSupportChat(chatId)) return false;

  const text = String(message.text || "").trim();
  if (!text) return false;

  // Natural swipe-reply to any [D:xxx] or [T:xxx] alert message
  const repliedText = String(message?.reply_to_message?.text || "");
  if (repliedText && !text.startsWith("/")) {
    const match = repliedText.match(/\[(D|T):([A-Za-z0-9-]+)\]/);
    if (match) {
      const confirmation = await replyToCaseFromTelegram({
        kindHint: match[1],
        ref: match[2],
        message: text,
      });
      await sendTelegramMessage(confirmation, { chatId });
      return true;
    }
  }

  const [rawCmd, ...rest] = text.split(/\s+/);
  const cmd = rawCmd.toLowerCase().split("@")[0];

  if (cmd === "/disputes") {
    const out = await listOpenCasesForTelegram("D");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup, chatId });
    return true;
  }

  if (cmd === "/tickets") {
    const out = await listOpenCasesForTelegram("ALL");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup, chatId });
    return true;
  }

  if (cmd === "/case") {
    if (!rest[0]) {
      await sendTelegramMessage("Usage: /case <ticketNumber_or_id>", { chatId });
      return true;
    }
    const out = await inspectCaseForTelegram(null, rest[0]);
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup, chatId });
    return true;
  }

  if (cmd === "/reply" || cmd === "/replystore" || cmd === "/note") {
    const ref = rest[0];
    const body = rest.slice(1).join(" ").trim();
    if (!ref || !body) {
      await sendTelegramMessage(`Usage: ${cmd} <ticketNumber_or_id> <message>`, { chatId });
      return true;
    }
    const confirmation = await replyToCaseFromTelegram({
      kindHint: null,
      ref,
      message: body,
      target: cmd === "/replystore" ? "store" : "all",
      internal: cmd === "/note",
    });
    await sendTelegramMessage(confirmation, { chatId });
    return true;
  }

  if (cmd === "/refund") {
    const ref = rest[0];
    const maybeAmt = Number(rest[1]);
    if (!ref) {
      await sendTelegramMessage("Usage: /refund <ticketNumber_or_id> [amount] [reason]", { chatId });
      return true;
    }
    const hasAmount = rest[1] !== undefined && Number.isFinite(maybeAmt) && maybeAmt > 0;
    const note = (hasAmount ? rest.slice(2) : rest.slice(1)).join(" ").trim();
    const confirmation = await resolveCaseFromTelegram({
      kindHint: null,
      ref,
      action: hasAmount ? "refund" : "r100",
      amount: hasAmount ? maybeAmt : null,
      note,
    });
    await sendTelegramMessage(confirmation, { chatId });
    return true;
  }

  if (cmd === "/release" || cmd === "/resolve" || cmd === "/reject") {
    const ref = rest[0];
    if (!ref) {
      await sendTelegramMessage(`Usage: ${cmd} <ticketNumber_or_id> [note]`, { chatId });
      return true;
    }
    const action = cmd === "/release" ? "rel" : cmd === "/resolve" ? "res" : "rej";
    const confirmation = await resolveCaseFromTelegram({
      kindHint: null,
      ref,
      action,
      note: rest.slice(1).join(" ").trim(),
    });
    await sendTelegramMessage(confirmation, { chatId });
    return true;
  }

  return false;
}

export async function handleSupportTelegramCallback(callbackData, chatId) {
  const parts = String(callbackData || "").split(":");
  if (parts[0] !== "sup") return null;

  if (parts[1] === "list") {
    const out = await listOpenCasesForTelegram(parts[2] || "ALL");
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup, chatId });
    return "Cases loaded";
  }

  if (parts[1] === "v" && parts[2] && parts[3]) {
    const out = await inspectCaseForTelegram(parts[2], parts[3]);
    await sendTelegramMessage(out.text, { replyMarkup: out.replyMarkup, chatId });
    return "Case loaded";
  }

  if (parts[1] === "a" && parts[2] && parts[3] && parts[4]) {
    const confirmation = await resolveCaseFromTelegram({
      kindHint: parts[3],
      ref: parts[4],
      action: parts[2],
    });
    await sendTelegramMessage(confirmation, { chatId });
    return "Case updated";
  }

  return null;
}
