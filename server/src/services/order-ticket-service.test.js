import { expect, test } from "@jest/globals";
import { createOrderTicket } from "./order-ticket-service.js";
import { UNRESOLVED_ORDER_TICKET_GUARD_SQL } from "./background-job-service.js";

test("opening a buyer ticket disputes the order and settlement guard blocks unresolved tickets", async () => {
  const calls = [];
  const client = {
    query: async (sql) => {
      calls.push(sql);
      if (sql.includes("from orders o join stores s")) return { rows: [{
        id: "order-1", order_number: "BO-1", user_id: "buyer-1", store_id: "store-1", owner_user_id: "seller-1",
        status: "confirmed", created_at: new Date(), seller_accepted_at: new Date(), delivered_at: null,
      }], rowCount: 1 };
      if (sql.includes("from support_tickets st join stores s")) return { rows: [], rowCount: 0 };
      if (sql.includes("select consumed_at from order_delivery_secrets")) return { rows: [], rowCount: 0 };
      if (sql.includes("select message, created_at from order_comments")) return { rows: [], rowCount: 0 };
      if (sql.includes("insert into support_tickets")) return { rows: [{ id: "ticket-1", ticket_number: "BOC-123", order_id: "order-1", store_id: "store-1", status: "ai_triaged", ai_recommended_action: "REFUND_BUYER", ai_triage_summary: "No handoff was verified.", sla_deadline: new Date(Date.now() + 3600000), created_at: new Date() }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    },
  };
  const receipt = await createOrderTicket(client, {
    actor: { profile: { id: "buyer-1", full_name: "Buyer", default_role: "customer" } },
    orderId: "order-1", input: { description: "The order was not prepared." },
  });
  expect(receipt.ticket_number).toBe("BOC-123");
  expect(calls.some((sql) => sql.includes("update orders set status='disputed'"))).toBe(true);
  expect(UNRESOLVED_ORDER_TICKET_GUARD_SQL).toContain("st.resolved_at is null");
  expect(UNRESOLVED_ORDER_TICKET_GUARD_SQL).toContain("st.order_id=o.id");
});
