import { expect, test } from "@jest/globals";
import { classifyTicketForAutomaticResolution } from "./ai-ticket-resolution-service.js";

test("unverified non-delivery after SLA is eligible for an idempotent full refund", () => {
  expect(classifyTicketForAutomaticResolution({
    category: "non_delivery", description: "My order never arrived", delivery_verified: false,
    protection_state: "OUT_FOR_DELIVERY", grand_total: 200,
  })).toEqual({ action: "REFUND_BUYER", reason: "delivery_otp_unverified_after_sla" });
});

test("high-value disputed ticket escalates to a human admin", () => {
  expect(classifyTicketForAutomaticResolution({
    category: "order_issue", description: "Item missing, please refund", delivery_verified: true,
    protection_state: "DELIVERED", grand_total: 700, delivery_proof_exists: true,
  })).toEqual({ action: "ESCALATE", reason: "claim_exceeds_automatic_refund_limit" });
});

test("low-value minor item complaints are held when transfer reversal cannot be safely prorated", () => {
  expect(classifyTicketForAutomaticResolution({
    category: "order_issue", description: "Packaging damaged", delivery_verified: true,
    high_trust_buyer: true, delivery_proof_exists: true, grand_total: 200,
  })).toEqual({ action: "ESCALATE", reason: "partial_refund_requires_safe_route_ledger_support" });
});
