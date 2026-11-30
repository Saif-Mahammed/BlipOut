import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { createOrderTicket, resolveOrderTicket } from "../services/order-ticket-service.js";
import { notifyLifecycle } from "../services/notification-service.js";
import { sendOperationsAlert } from "../services/alert-service.js";

export async function postOrderTicket(req, res) {
  const description = String(req.body?.description || "").trim();
  if (description.length < 10 || description.length > 4000) return res.status(400).json({ success: false, error: "Describe the issue in 10 to 4000 characters." });
  const ticket = await withTransaction((client) => createOrderTicket(client, {
    actor: req.auth, orderId: req.params.orderId, input: { ...req.body, description },
  }));
  await Promise.allSettled([
    notifyLifecycle({ userId: req.auth.profile.id, storeId: ticket.store_id, event: "TICKET_CREATED", title: "Support request received", body: `Ticket ${ticket.ticket_number} is recorded. We will update you before ${new Date(ticket.sla_deadline).toLocaleString("en-IN")}.`, metadata: { ticketId: ticket.id, ticketNumber: ticket.ticket_number, orderId: req.params.orderId } }),
    ticket.owner_user_id ? notifyLifecycle({ userId: ticket.owner_user_id, storeId: ticket.store_id, event: "TICKET_CREATED", title: "Order issue needs attention", body: `A buyer opened ticket ${ticket.ticket_number} for an order from your store.`, metadata: { ticketId: ticket.id, ticketNumber: ticket.ticket_number, orderId: req.params.orderId } }) : Promise.resolve(),
    sendOperationsAlert(`Order ticket ${ticket.ticket_number} created. AI recommends ${ticket.ai_recommended_action}. SLA: ${ticket.sla_deadline}.`, { eventKey: `ticket:${ticket.id}:created` }),
  ]);
  res.status(201).json({ success: true, data: { ticket_number: ticket.ticket_number, created_at: ticket.created_at, sla_deadline: ticket.sla_deadline, status: ticket.status, ai_triage_summary: ticket.ai_triage_summary } });
}

export async function resolveAdminOrderTicket(req, res) {
  const action = String(req.body?.action || "").toUpperCase();
  const result = await withTransaction((client) => resolveOrderTicket(client, {
    actor: req.auth, ticketId: req.params.ticketId, action,
    amount: req.body?.amount, note: req.body?.note,
  }));
  if (!result.duplicate) {
    const { rows } = await query("select owner_user_id from stores where id=$1", [result.ticket.store_id]);
    await Promise.allSettled([
      notifyLifecycle({ userId: result.ticket.buyer_id, storeId: result.ticket.store_id, event: "TICKET_RESOLVED", title: "Support ticket resolved", body: `Ticket ${result.ticket.ticket_number} has been resolved.`, metadata: { ticketId: result.ticket.id, ticketNumber: result.ticket.ticket_number, orderId: result.ticket.order_id, action } }),
      rows[0]?.owner_user_id ? notifyLifecycle({ userId: rows[0].owner_user_id, storeId: result.ticket.store_id, event: "TICKET_RESOLVED", title: "Order ticket resolved", body: `Ticket ${result.ticket.ticket_number} has been resolved by BlipOut support.`, metadata: { ticketId: result.ticket.id, orderId: result.ticket.order_id } }) : Promise.resolve(),
    ]);
  }
  res.json({ success: true, data: result });
}
