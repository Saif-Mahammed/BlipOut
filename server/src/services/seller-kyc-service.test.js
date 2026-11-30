import { beforeEach, expect, test } from "@jest/globals";
import {
  assertSellerStoreVerified,
  analyzeKyc,
  hasAutoKycDeterministicClearance,
  buildRazorpayRouteCompositePayload,
  decryptSellerKycValue,
  encryptSellerKycValue,
  validateSellerKycInput,
} from "./seller-kyc-service.js";

beforeEach(() => {
  process.env.SELLER_KYC_ENCRYPTION_KEY = "a".repeat(64);
});

test("seller KYC sensitive values are encrypted and can be recovered", () => {
  const encrypted = encryptSellerKycValue("ABCPD1234F");
  expect(encrypted).not.toContain("ABCPD1234F");
  expect(decryptSellerKycValue(encrypted)).toBe("ABCPD1234F");
});

test("seller KYC validates PAN, bank, coordinates, and Razorpay consent", () => {
  const input = {
    legalName: "Example Foods",
    panNumber: "ABCPD1234F",
    gstRegistered: false,
    bankAccountName: "Example Foods",
    bankAccountNumber: "1234567890",
    bankIfsc: "HDFC0001234",
    latitude: 12.9716,
    longitude: 77.5946,
    razorpayTermsAccepted: true,
  };
  expect(validateSellerKycInput(input)).toMatchObject({ pan: "ABCPD1234F", latitude: 12.9716 });
  expect(() => validateSellerKycInput({ ...input, panNumber: "BADPAN" })).toThrow("valid PAN");
  expect(() => validateSellerKycInput({ ...input, razorpayTermsAccepted: false })).toThrow("terms must be accepted");
});

test("unverified sellers cannot operate their store", async () => {
  const client = { query: async () => ({ rows: [{ id: "store-1", owner_user_id: "seller-1", kyc_status: "PENDING_VERIFICATION", onboarding_status: "pending", is_blocklisted: false }] }) };
  await expect(assertSellerStoreVerified(client, {
    actor: { profile: { id: "seller-1", default_role: "store_owner" } },
    storeId: "store-1",
  })).rejects.toMatchObject({ code: "SELLER_KYC_REQUIRED", statusCode: 403 });
});

test("automatic KYC policy allows only LOW risk complete applications", () => {
  const clear = { ai_risk_level: "LOW", pan_number_encrypted: "cipher", bank_account_number_encrypted: "cipher",
    bank_ifsc: "HDFC0001234", latitude: 12, longitude: 77, razorpay_terms_accepted: true, is_blocklisted: false };
  expect(hasAutoKycDeterministicClearance(clear)).toBe(true);
  expect(hasAutoKycDeterministicClearance({ ...clear, ai_risk_level: "HIGH" })).toBe(false);
  expect(hasAutoKycDeterministicClearance({ ...clear, bank_account_number_encrypted: null })).toBe(false);
});

test("KYC scoring raises high risk for previously rejected PAN or bank hashes", async () => {
  const client = { query: async () => ({ rowCount: 1, rows: [{ id: "rejected-store", kyc_status: "REJECTED" }] }) };
  const score = await analyzeKyc(client, {
    storeId: "new-store", storeName: "Example Foods", legalName: "Example Foods",
    beneficiaryName: "Example Foods", pan: "ABCPD1234F", accountNumber: "1234567890", gstin: null,
  });
  expect(score.risk).toBe("HIGH");
  expect(score.flags.join(" ")).toMatch(/rejected or suspended/);
});

test("Razorpay Route composite omits legal_info for individual accounts", () => {
  process.env.RAZORPAY_ROUTE_CATEGORY = "retail";
  process.env.RAZORPAY_ROUTE_SUBCATEGORY = "grocery";
  const store = {
    id: "store-id", business_name: "Example Foods", legal_name: "Saif Example", business_type: "individual",
    email: "owner@example.com", phone: "9876543210", address_line_1: "1 Market Road", city: "Guntakal", state: "AP", pincode: "515801",
    bank_account_number_encrypted: encryptSellerKycValue("1234567890"), bank_account_name: "Saif Example", bank_ifsc: "HDFC0001234",
    pan_number_encrypted: encryptSellerKycValue("ABCPD1234F"), gst_registered: false,
  };
  const payload = buildRazorpayRouteCompositePayload(store);
  expect(payload.type).toBe("route");
  expect(payload.tnc_accepted).toBe(true);
  expect(payload.bank_account.account_number).toBe("1234567890");
  expect(payload).not.toHaveProperty("legal_info");
});

test("Razorpay Route composite includes legal_info for a registered seller", () => {
  process.env.RAZORPAY_ROUTE_CATEGORY = "retail";
  process.env.RAZORPAY_ROUTE_SUBCATEGORY = "grocery";
  const store = {
    id: "store-id", business_name: "Example Foods", legal_name: "Example Foods LLP", business_type: "llp",
    email: "owner@example.com", phone: "9876543210", address_line_1: "1 Market Road", city: "Guntakal", state: "AP", pincode: "515801",
    bank_account_number_encrypted: encryptSellerKycValue("1234567890"), bank_account_name: "Example Foods LLP", bank_ifsc: "HDFC0001234",
    pan_number_encrypted: encryptSellerKycValue("ABCPD1234F"), gst_registered: true, gstin: "29ABCPD1234F1Z5",
  };
  const payload = buildRazorpayRouteCompositePayload(store);
  expect(payload.legal_info).toEqual({ pan: "ABCPD1234F", gst: "29ABCPD1234F1Z5" });
});
