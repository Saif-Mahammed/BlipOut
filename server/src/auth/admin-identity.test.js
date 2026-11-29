import { describe, expect, test } from "@jest/globals";
import { isFounderIdentity } from "./admin-identity.js";

const allowlist = { email: "founder@blipout.com", phone: "+919876543210" };

describe("founder admin identity", () => {
  test("matches verified phone formats to the configured founder", () => {
    expect(isFounderIdentity({ phone: "9876543210", phoneVerified: true }, allowlist)).toBe(true);
    expect(isFounderIdentity({ phone: "9876543210", phoneVerified: false }, allowlist)).toBe(false);
  });

  test("matches verified email case-insensitively", () => {
    expect(isFounderIdentity({ email: "Founder@BlipOut.com", emailVerified: true }, allowlist)).toBe(true);
    expect(isFounderIdentity({ email: "founder@blipout.com", emailVerified: false }, allowlist)).toBe(false);
  });

  test("accepts the identity just verified by the MSG91 widget", () => {
    expect(isFounderIdentity({ verifiedIdentifier: { type: "phone", phone: "+91 98765 43210" } }, allowlist)).toBe(true);
    expect(isFounderIdentity({ verifiedIdentifier: { type: "email", email: "other@blipout.com" } }, allowlist)).toBe(false);
  });

  test("never treats missing or malformed allowlist values as a match", () => {
    expect(isFounderIdentity({ verifiedIdentifier: { type: "phone", phone: "not-a-phone" } }, {})).toBe(false);
    expect(isFounderIdentity({ phone: "9876543210", phoneVerified: true }, { phone: "" })).toBe(false);
  });
});
