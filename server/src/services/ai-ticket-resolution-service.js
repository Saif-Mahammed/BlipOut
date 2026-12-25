import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { resolveOrderTicket } from "./order-ticket-service.js";
import { sendOperationsAlert } from "./alert-service.js";
import { sendNotification } from "./notification-service.js";
import { notifyOrderStatus } from "./notification-service.js";

const DELIVERY_SLA_MINUTES = Math.max(1, Number(process.env.ORDER_DELIVERY_SLA_MINUTES || 120));

export function classifyTicketForAutomaticResolution(ticket, maxRefundPaise = env.aiAutoRefundMaxPaise) {
  const text = `${ticket.category || ""} ${ticket.subject || ""} ${ticket.description || ""}`.toLowerCase();
  const nonDelivery = /not delivered|never arrived|did not arrive|didn't arrive|not received|haven't received/.test(text);
  const minorIssue = /damaged|packaging|missing item|wrong item/.test(text);
  const amountPaise = Math.round(Number(ticket.claimed_amount_paise || Number(ticket.grand_total || 0) * 100));
  if (amountPaise > maxRefundPaise) return { action: "ESCALATE", reason: "claim_exceeds_automatic_refund_limit" };
  if (nonDelivery && !ticket.delivery_verified && ticket.protection_state === "OUT_FOR_DELIVERY") {
    return { action: "REFUND_BUYER", reason: "delivery_otp_unverified_after_sla" };
  }
  if (ticket.delivery_verified && minorIssue && ticket.high_trust_buyer && ticket.delivery_proof_exists) {
    return { action: "ESCALATE", reason: "partial_refund_requires_safe_route_ledger_support" };
  }
  if (ticket.delivery_verified && ticket.delivery_proof_exists && ticket.settlement_due) {
    return { action: "RELEASE_TO_SELLER", reason: "verified_handoff_and_settlement_buffer_elapsed" };
  }
  return { action: "REVIEW", reason: "insufficient_or_conflicting_evidence" };
}

async function processTicket(ticket) {
  const decision = classifyTicketForAutomaticResolution(ticket);
  if (decision.action === "ESCALATE") {
    await query(`update support_tickets set status='escalated',last_activity_at=now(),updated_at=now()
      where id=$1 and resolved_at is null`, [ticket.id]);
    await sendOperationsAlert(`AI ticket ${ticket.ticket_number} escalated: ${decision.reason}.`, { eventKey: `ai-ticket:${ticket.id}:escalated` }).catch(() => null);
    return "escalated";
  }
  if (decision.action === "REVIEW") return "review";

  const resolution = await withTransaction(async (client) => {
    const current = await client.query(`select st.id,st.status,st.resolved_at from support_tickets st
      where st.id=$1 for update`, [ticket.id]);
    if (!current.rowCount || current.rows[0].resolved_at || current.rows[0].status === "escalated") return null;
    const result = await resolveOrderTicket(client, {
      actor: { profile: { id: null, default_role: "admin" } }, ticketId: ticket.id,
      action: decision.action, amount: null,
      note: decision.reason === "delivery_otp_unverified_after_sla"
        ? "Refunded automatically after the delivery SLA elapsed without a verified buyer handoff."
        : "Escrow released after verified handoff and the settlement buffer elapsed.",
    });
    if (decision.action === "REFUND_BUYER") {
      await client.query(`update stores set seller_default_strikes=seller_default_strikes+1,
        is_blocklisted=(seller_default_strikes+1)>=2,
        is_active=case when (seller_default_strikes+1)>=2 then false else is_active end,
        visibility_active=case when (seller_default_strikes+1)>=2 then false else visibility_active end,
        kyc_status=case when (seller_default_strikes+1)>=2 then 'SUSPENDED' else kyc_status end,
        onboarding_status=case when (seller_default_strikes+1)>=2 then 'suspended' else onboarding_status end,
        updated_at=now() where id=$1`, [ticket.store_id]);
    }
    await client.query(`update support_tickets set ai_resolution_action=$2,ai_resolved_at=now()
      where id=$1`, [ticket.id, decision.action]);
    return result;
  });
  if (!resolution || resolution.duplicate) return "duplicate";
  if (decision.action === "REFUND_BUYER") {
    await notifyOrderStatus({
      order: { id: ticket.order_id, order_number: ticket.order_number, store_id: ticket.store_id, payment_status: "refunded" },
      customerId: ticket.buyer_id,
      status: "cancelled",
    }).catch(() => null);
    await sendNotification("VENDOR", ticket.owner_user_id, {
      title: "Order refunded after delivery SLA review",
      body: `Order ${ticket.order_number} had no verified buyer handoff after the delivery window and was refunded.`,
      type: "ai_ticket_resolution", data: { event: "ai_ticket_resolution", orderId: ticket.order_id, ticketId: ticket.id },
    }).catch(() => null);
  }
  return decision.action === "REFUND_BUYER" ? "refunded" : "released";
}

export async function processAiTicketResolutions() {
  if (!env.aiAutoResolveTickets) return { processed: 0, skipped: "disabled" };
  const { rows } = await query(`select st.id,st.ticket_number,st.buyer_id,st.store_id,st.category,st.subject,st.description,
      st.claimed_amount_paise,o.id as order_id,o.order_number,o.grand_total,o.protection_state,o.dispatched_at,o.settlement_release_at,
      s.owner_user_id,ods.consumed_at is not null as delivery_verified,
      exists(select 1 from order_proofs op where op.order_id=o.id) as delivery_proof_exists,
      (select count(*) from orders history where history.user_id=st.buyer_id and history.status='delivered')>=5
        and not exists(select 1 from refund_operations ro join orders refunded on refunded.id=ro.order_id
          where refunded.user_id=st.buyer_id and ro.status='completed') as high_trust_buyer,
      o.settlement_release_at is not null and o.settlement_release_at<=now() as settlement_due
    from support_tickets st join orders o on o.id=st.order_id join stores s on s.id=o.store_id
    left join order_delivery_secrets ods on ods.order_id=o.id
    where st.order_id is not null and st.resolved_at is null and st.status not in ('closed','escalated')
    order by st.created_at asc limit 30`);
  const counts = { processed: 0, refunded: 0, released: 0, escalated: 0, review: 0 };
  for (const ticket of rows) {
    if (!ticket.delivery_verified && ticket.protection_state === "OUT_FOR_DELIVERY" && ticket.dispatched_at
      && Date.now() - new Date(ticket.dispatched_at).getTime() < DELIVERY_SLA_MINUTES * 60000) continue;
    const result = await processTicket(ticket);
    if (result && result !== "duplicate") { counts.processed += 1; counts[result] = (counts[result] || 0) + 1; }
  }
  return counts;
}
