import { beforeEach, expect, test } from "@jest/globals";
import { env } from "../config/env.js";
import { processSellerKycDecision } from "./operations-approval-service.js";

const completePendingSeller = {
  id: "store-1",
  owner_user_id: "seller-1",
  business_name: "Example Market",
  legal_name: "Example Market",
  business_type: "proprietorship",
  email: "seller@example.test",
  phone: "9876543210",
  address_line_1: "1 Market Road",
  city: "Guntakal",
  state: "Andhra Pradesh",
  pincode: "515801",
  pan_number_encrypted: "encrypted-pan",
  bank_account_number_encrypted: "encrypted-account",
  bank_ifsc: "HDFC0001234",
  razorpay_terms_accepted: true,
  latitude: 15.17,
  longitude: 77.37,
  razorpay_route_account_id: null,
  kyc_status: "PENDING_VERIFICATION",
};

beforeEach(() => {
  env.razorpayRouteAutoOnboard = false;
});

test("authorized Telegram approval verifies a complete seller and leaves payout setup pending when Route is not configured", async () => {
  const calls = [];
  const client = { query: async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("from stores where id=$1")) return { rowCount: 1, rows: [completePendingSeller] };
    return { rowCount: 1, rows: [] };
  } };

  const result = await processSellerKycDecision(client, {
    approval: { action_code: "approve_seller_kyc", resource_id: "store-1" },
  });

  expect(result).toMatchObject({ action: "seller_kyc_approved", storeId: "store-1", userId: "seller-1", payoutSetupStatus: "pending" });
  expect(calls.at(-1).sql).toContain("kyc_status='VERIFIED'");
  expect(calls.at(-1).sql).toContain("payout_setup_status");
});

test("Telegram rejection closes a pending seller application", async () => {
  const calls = [];
  const client = { query: async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("from stores where id=$1")) return { rowCount: 1, rows: [completePendingSeller] };
    return { rowCount: 1, rows: [] };
  } };

  const result = await processSellerKycDecision(client, {
    approval: { action_code: "reject_seller_kyc", resource_id: "store-1" },
  });

  expect(result).toMatchObject({ action: "seller_kyc_rejected", storeId: "store-1", userId: "seller-1" });
  expect(calls.at(-1).sql).toContain("kyc_status='REJECTED'");
});
