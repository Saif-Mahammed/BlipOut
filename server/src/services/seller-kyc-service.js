import crypto from "node:crypto";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import { query } from "../db/pool.js";
import { createRazorpayRouteLinkedAccount } from "./razorpay-service.js";

const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const REGISTERED_BUSINESS_TYPES = new Set(["proprietorship", "partnership", "llp", "private_limited", "public_limited"]);

function lookupHash(value) {
  return crypto.createHmac("sha256", getEncryptionKey()).update(String(value).trim().toUpperCase()).digest("hex");
}

function normalizeBusinessName(value) {
  return String(value || "").toUpperCase().split(/[^A-Z0-9]+/)
    .filter((part) => part && !["PRIVATE", "LIMITED", "LLP", "PVT", "LTD", "THE"].includes(part))
    .join("");
}

async function summarizeKycReview({ storeName, legalName, beneficiaryName, riskFlags }) {
  const fallback = deterministicKycReviewSummary(riskFlags);
  if (!env.geminiApiKey && !env.openaiApiKey) return fallback;

  const prompt = [
    "Write a short internal seller KYC review note from the provided business names and deterministic flags.",
    "Do not verify identity, infer fraud, claim documents were checked, or lower any risk level.",
    "Return one plain-English sentence under 300 characters. Do not include financial identifiers.",
    JSON.stringify({ storeName, legalName, beneficiaryName, riskFlags }),
  ].join("\n\n");
  try {
    let result = "";
    if (env.openaiApiKey) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.openaiApiKey}` },
        body: JSON.stringify({ model: env.openaiModel || "gpt-4o-mini", messages: [{ role: "user", content: prompt }], max_tokens: 120, temperature: 0.1 }),
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const json = await response.json();
        result = json.choices?.[0]?.message?.content?.trim() || "";
      }
    }
    if (!result && env.geminiApiKey) {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiApiKey },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 120, temperature: 0.1 } }),
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const json = await response.json();
        result = json.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join(" ").trim() || "";
      }
    }
    return result.replace(/[\r\n\t]+/g, " ").slice(0, 300) || fallback;
  } catch {
    return fallback;
  }
}

function deterministicKycReviewSummary(riskFlags) {
  return riskFlags.length
    ? `Manual review required: ${riskFlags.join("; ")}. Identity and bank data passed format checks; verify source documents before approval.`
    : "No deterministic format, name, or duplicate-account risk flags were found. Complete standard source-document review before approval.";
}

export async function refreshKycReviewSummary(storeId) {
  const { rows } = await query(
    `select business_name, legal_name, bank_account_name, ai_risk_flags
     from stores where id=$1 and deleted_at is null`,
    [storeId],
  );
  const store = rows[0];
  if (!store) return null;
  const riskFlags = Array.isArray(store.ai_risk_flags) ? store.ai_risk_flags : [];
  const summary = await summarizeKycReview({
    storeName: store.business_name,
    legalName: store.legal_name,
    beneficiaryName: store.bank_account_name,
    riskFlags,
  });
  await query(
    `update stores set ai_review_summary=$2, updated_at=now()
     where id=$1 and deleted_at is null`,
    [storeId, summary],
  );
  return summary;
}

export async function analyzeKyc(client, { storeId, storeName, legalName, beneficiaryName, pan, accountNumber, gstin }) {
  const panHash = lookupHash(pan);
  const bankHash = lookupHash(accountNumber);
  const duplicate = await client.query(
    `select id, business_name, kyc_status from stores
     where id <> $1 and kyc_status in ('SUSPENDED','REJECTED')
       and (pan_lookup_hash = $2 or bank_account_lookup_hash = $3)
     limit 10`,
    [storeId, panHash, bankHash],
  );
  const flags = [];
  const names = [storeName, legalName, beneficiaryName].map(normalizeBusinessName);
  if (names.some((name) => !name) || new Set(names).size > 1) flags.push("Business, legal, and beneficiary names do not match exactly.");
  if (duplicate.rowCount) flags.push("PAN or settlement account matches a rejected or suspended seller application.");
  if (gstin && !GSTIN_PATTERN.test(gstin)) flags.push("GSTIN format needs manual review.");
  const risk = duplicate.rowCount || flags.length > 1 ? "HIGH" : flags.length ? "MEDIUM" : "LOW";
  const summary = deterministicKycReviewSummary(flags);
  return { panHash, bankHash, risk, flags, summary, duplicateSellerIds: duplicate.rows.map((row) => row.id) };
}

function getEncryptionKey() {
  const raw = String(process.env.SELLER_KYC_ENCRYPTION_KEY || "").trim();
  if (!/^[a-f0-9]{64}$/i.test(raw)) {
    throw new AppError("Seller KYC encryption is not configured.", 503, "SELLER_KYC_ENCRYPTION_UNAVAILABLE");
  }
  return Buffer.from(raw, "hex");
}

export function encryptSellerKycValue(value) {
  if (!value) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptSellerKycValue(value) {
  if (!value) return null;
  const [iv, tag, ciphertext] = String(value).split(".");
  if (!iv || !tag || !ciphertext) {
    throw new AppError("Stored seller KYC data could not be decrypted.", 500, "SELLER_KYC_DATA_INVALID");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function validateSellerKycInput(input = {}) {
  const pan = String(input.panNumber || "").trim().toUpperCase();
  const gstin = String(input.gstin || "").trim().toUpperCase();
  const accountNumber = String(input.bankAccountNumber || "").replace(/\s/g, "");
  const ifsc = String(input.bankIfsc || "").trim().toUpperCase();
  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  const businessType = String(input.businessType || "proprietorship").trim().toLowerCase();

  if (!PAN_PATTERN.test(pan)) throw new AppError("Enter a valid PAN number.", 400, "SELLER_PAN_INVALID");
  if (input.gstRegistered === true && !GSTIN_PATTERN.test(gstin)) {
    throw new AppError("A valid GSTIN is required for GST-registered stores.", 400, "SELLER_GSTIN_INVALID");
  }
  if (!/^[0-9]{5,35}$/.test(accountNumber)) {
    throw new AppError("Enter a valid bank account number.", 400, "SELLER_BANK_ACCOUNT_INVALID");
  }
  if (!IFSC_PATTERN.test(ifsc)) throw new AppError("Enter a valid IFSC code.", 400, "SELLER_IFSC_INVALID");
  if (!String(input.bankAccountName || "").trim()) {
    throw new AppError("Bank account holder name is required.", 400, "SELLER_BANK_NAME_REQUIRED");
  }
  if (!String(input.legalName || "").trim()) {
    throw new AppError("Legal business name is required.", 400, "SELLER_LEGAL_NAME_REQUIRED");
  }
  if (input.razorpayTermsAccepted !== true) {
    throw new AppError("Razorpay linked-account terms must be accepted before seller onboarding.", 400, "RAZORPAY_TERMS_REQUIRED");
  }
  if (!new Set(["individual", ...REGISTERED_BUSINESS_TYPES]).has(businessType)) {
    throw new AppError("Choose a supported Razorpay business type.", 400, "SELLER_BUSINESS_TYPE_INVALID");
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new AppError("Store coordinates are required for hyperlocal verification.", 400, "SELLER_LOCATION_REQUIRED");
  }
  return { pan, gstin: input.gstRegistered ? gstin : null, accountNumber, ifsc, latitude, longitude, businessType };
}

export async function assertSellerStoreVerified(client, { actor, storeId }) {
  if (actor?.profile?.default_role === "admin") return null;
  const { rows } = await client.query(
    `select id, owner_user_id, kyc_status, onboarding_status, is_blocklisted
     from stores where id = $1 and deleted_at is null`,
    [storeId],
  );
  const store = rows[0];
  if (!store || String(store.owner_user_id) !== String(actor?.profile?.id)) {
    throw new AppError("You do not have access to this store.", 403, "STORE_FORBIDDEN");
  }
  if (store.kyc_status !== "VERIFIED" || store.onboarding_status !== "approved" || store.is_blocklisted) {
    throw new AppError("Seller verification is required before you can operate this store.", 403, "SELLER_KYC_REQUIRED");
  }
  return store;
}

export function sanitizeStoreForClient(store) {
  if (!store) return store;
  const {
    legal_name,
    gstin,
    bank_account_name,
    pan_number_encrypted,
    bank_account_number_encrypted,
    bank_ifsc,
    pan_lookup_hash,
    bank_account_lookup_hash,
    ai_risk_level,
    ai_risk_flags,
    ai_review_summary,
    ...safeStore
  } = store;
  void legal_name;
  void gstin;
  void bank_account_name;
  void bank_ifsc;
  void pan_lookup_hash;
  void bank_account_lookup_hash;
  void ai_risk_level;
  void ai_risk_flags;
  void ai_review_summary;
  return {
    ...safeStore,
    bank_account_last4: store.bank_account_number_encrypted
      ? (() => {
          try { return decryptSellerKycValue(store.bank_account_number_encrypted).slice(-4); }
          catch { return null; }
        })()
      : null,
    gst_registered: Boolean(store.gst_registered),
    kyc_submitted: Boolean(pan_number_encrypted || bank_account_number_encrypted),
  };
}

export function getAdminKycDetails(store) {
  if (!store) return null;
  return {
    id: store.id,
    business_name: store.business_name,
    legal_name: store.legal_name,
    email: store.email,
    phone: store.phone,
    gst_registered: store.gst_registered,
    gstin: store.gstin,
    pan_number: decryptSellerKycValue(store.pan_number_encrypted),
    bank_account_number: decryptSellerKycValue(store.bank_account_number_encrypted),
    bank_account_name: store.bank_account_name,
    bank_ifsc: store.bank_ifsc,
    address_line_1: store.address_line_1,
    address_line_2: store.address_line_2,
    locality_name: store.locality_name,
    city: store.city,
    state: store.state,
    pincode: store.pincode,
    latitude: store.latitude,
    longitude: store.longitude,
    kyc_status: store.kyc_status,
    razorpay_route_account_id: store.razorpay_route_account_id,
    payout_setup_status: store.payout_setup_status,
    business_type: store.business_type,
    ai_risk_level: store.ai_risk_level,
    ai_risk_flags: store.ai_risk_flags,
    ai_review_summary: store.ai_review_summary,
    razorpay_onboarding_status: store.razorpay_onboarding_status,
  };
}

export function buildRazorpayRouteCompositePayload(store) {
  if (!store?.id || !store?.email || !store?.business_type || !store?.legal_name) {
    throw new AppError("Seller details are incomplete for Razorpay Route onboarding.", 422, "ROUTE_ACCOUNT_SELLER_DATA_INCOMPLETE");
  }
  const category = String(process.env.RAZORPAY_ROUTE_CATEGORY || "").trim();
  const subcategory = String(process.env.RAZORPAY_ROUTE_SUBCATEGORY || "").trim();
  if (!category || !subcategory) {
    throw new AppError("Set Razorpay's approved Route category and subcategory before automatic onboarding.", 503, "ROUTE_ACCOUNT_CATEGORY_NOT_CONFIGURED");
  }
  const accountNumber = decryptSellerKycValue(store.bank_account_number_encrypted);
  const pan = decryptSellerKycValue(store.pan_number_encrypted);
  const phone = String(store.phone || "").replace(/[^0-9+]/g, "");
  const payload = {
    type: "route",
    tnc_accepted: true,
    reference_id: String(store.id),
    email: String(store.email),
    phone: phone.startsWith("+") ? phone : `+91${phone}`,
    legal_business_name: String(store.legal_name),
    business_type: store.business_type,
    customer_facing_business_name: String(store.business_name),
    profile: {
      category,
      subcategory,
      business_model: String(process.env.RAZORPAY_ROUTE_BUSINESS_MODEL || "Hyperlocal discovery and independent store commerce").slice(0, 250),
      addresses: {
        operation: {
          street1: String(store.address_line_1 || "").slice(0, 100),
          street2: String(store.address_line_2 || "").slice(0, 100),
          city: String(store.city || "").slice(0, 100),
          state: String(store.state || "").slice(0, 100),
          postal_code: Number(store.pincode),
          country: "IN",
        },
        registered: {
          street1: String(store.address_line_1 || "").slice(0, 100),
          street2: String(store.address_line_2 || "").slice(0, 100),
          city: String(store.city || "").slice(0, 100),
          state: String(store.state || "").slice(0, 100),
          postal_code: Number(store.pincode),
          country: "IN",
        },
      },
    },
    bank_account: {
      account_number: accountNumber,
      ifsc_code: store.bank_ifsc,
      beneficiary_name: store.bank_account_name,
    },
  };
  if (store.business_type !== "individual" && REGISTERED_BUSINESS_TYPES.has(store.business_type)) {
    payload.legal_info = { pan, ...(store.gst_registered && store.gstin ? { gst: store.gstin } : {}) };
  }
  return payload;
}

export async function createRouteAccountForSeller(store) {
  const payload = buildRazorpayRouteCompositePayload(store);
  const linkedAccount = await createRazorpayRouteLinkedAccount(payload, {
    idempotencyKey: `blipout_route_${store.id.replaceAll("-", "")}`,
  });
  return { accountId: linkedAccount.id, status: String(linkedAccount.status || "created").toLowerCase() };
}

export async function submitSellerKyc(client, { actor, storeId, input }) {
  const verified = validateSellerKycInput(input);
  const { rows } = await client.query(
    `select id, owner_user_id, kyc_status from stores where id = $1 and deleted_at is null for update`,
    [storeId],
  );
  const store = rows[0];
  if (!store || String(store.owner_user_id) !== String(actor?.profile?.id)) {
    throw new AppError("You do not have access to this store.", 403, "STORE_FORBIDDEN");
  }
  if (store.kyc_status === "SUSPENDED") {
    throw new AppError("This store is suspended and cannot update its verification application.", 403, "SELLER_SUSPENDED");
  }
  const risk = await analyzeKyc(client, {
    storeId,
    storeName: (await client.query("select business_name from stores where id=$1", [storeId])).rows[0]?.business_name,
    legalName: input.legalName,
    beneficiaryName: input.bankAccountName,
    pan: verified.pan,
    accountNumber: verified.accountNumber,
    gstin: verified.gstin,
  });
  const result = await client.query(
    `update stores
     set legal_name = $2,
         pan_number_encrypted = $3,
         gst_registered = $4,
         gstin = $5,
         address_line_1 = $6,
         address_line_2 = $7,
         locality_name = $8,
         city = $9,
         state = $10,
         pincode = $11,
         latitude = $12,
         longitude = $13,
         bank_account_name = $14,
         bank_account_number_encrypted = $15,
         bank_ifsc = $16,
         business_type = $17,
         pan_lookup_hash = $18,
         bank_account_lookup_hash = $19,
         ai_risk_level = $20,
         ai_risk_flags = $21::jsonb,
         ai_review_summary = $22,
         razorpay_terms_accepted = true,
         razorpay_terms_accepted_at = now(),
         kyc_status = 'PENDING_VERIFICATION',
         kyc_reviewed_by = null,
         kyc_reviewed_at = null,
         kyc_rejection_reason = null,
         updated_at = now()
     where id = $1
     returning *`,
    [
      storeId,
      String(input.legalName).trim(),
      encryptSellerKycValue(verified.pan),
      input.gstRegistered === true,
      verified.gstin,
      String(input.addressLine1).trim(),
      String(input.addressLine2 || "").trim() || null,
      String(input.locality).trim(),
      String(input.city).trim(),
      String(input.state).trim(),
      String(input.pincode).trim(),
      verified.latitude,
      verified.longitude,
      String(input.bankAccountName).trim(),
      encryptSellerKycValue(verified.accountNumber),
      verified.ifsc,
      verified.businessType,
      risk.panHash,
      risk.bankHash,
      risk.risk,
      JSON.stringify(risk.flags),
      risk.summary,
    ],
  );
  return sanitizeStoreForClient(result.rows[0]);
}

async function aiKycPasses(store) {
  const prompt = [
    "You are a conservative KYC consistency check. You cannot authenticate a person or verify documents.",
    "Return exactly PASS only when business, legal, and beneficiary names are clearly consistent; otherwise return REVIEW.",
    `Business name: ${String(store.business_name || "").slice(0, 160)}`,
    `Legal name: ${String(store.legal_name || "").slice(0, 160)}`,
    `Beneficiary name: ${String(store.bank_account_name || "").slice(0, 160)}`,
  ].join("\n");
  try {
    let text = "";
    if (env.openaiApiKey) {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.openaiApiKey}` },
        body: JSON.stringify({ model: env.openaiModel, input: prompt, max_output_tokens: 10 }), signal: AbortSignal.timeout(8000),
      });
      if (response.ok) text = (await response.json()).output_text || "";
    } else if (env.geminiApiKey) {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiApiKey },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 10, temperature: 0 } }), signal: AbortSignal.timeout(8000),
      });
      if (response.ok) text = (await response.json()).candidates?.[0]?.content?.parts?.map((part) => part.text || "").join(" ") || "";
    }
    return /^\s*PASS\s*[.!]?\s*$/i.test(text);
  } catch {
    return false;
  }
}

export async function tryAutoApproveSellerKyc(storeId) {
  if (!env.aiAutoKycApproval) return { approved: false, reason: "disabled" };
  const result = await (await import("../db/pool.js")).query(`select * from stores
    where id=$1 and deleted_at is null and kyc_status='PENDING_VERIFICATION' and ai_risk_level='LOW'
      and pan_number_encrypted is not null and bank_account_number_encrypted is not null
      and bank_ifsc is not null and latitude is not null and longitude is not null
      and razorpay_terms_accepted=true and not is_blocklisted`, [storeId]);
  const store = result.rows[0];
  if (!store || !hasAutoKycDeterministicClearance(store) || !(await aiKycPasses(store))) return { approved: false, reason: "risk_review" };
  const area = await (await import("../db/pool.js")).query(`select id from approved_locations where active=true
    and 6371 * 2 * asin(sqrt(power(sin(radians(center_lat::float8-$1::float8)/2),2)
      + cos(radians(center_lat::float8))*cos(radians($1::float8))*power(sin(radians(center_lng::float8-$2::float8)/2),2))) <= least(radius_km,10)
    limit 1`, [store.latitude, store.longitude]);
  if (!area.rowCount) return { approved: false, reason: "outside_service_area" };

  let routeAccountId = null;
  let routeStatus = "missing";
  if (env.razorpayRouteAutoOnboard) {
    if (process.env.RAZORPAY_ROUTE_TRANSFERS_ENABLED !== "true") return { approved: false, reason: "route_transfers_disabled" };
    try {
      const account = await createRouteAccountForSeller(store);
      routeAccountId = account.accountId;
      routeStatus = account.status;
    } catch {
      return { approved: false, reason: "route_onboarding_failed" };
    }
    if (!new Set(["active", "activated"]).has(routeStatus)) return { approved: false, reason: "route_account_pending" };
  }
  const updated = await (await import("../db/pool.js")).query(`update stores set kyc_status='VERIFIED',
      kyc_reviewed_at=now(),onboarding_status='approved',razorpay_route_account_id=$2,
      payout_setup_status=case when $3 in ('active','activated') then 'active' else 'pending' end,
      razorpay_onboarding_status=$3,is_active=true,status='APPROVED',updated_at=now()
    where id=$1 and kyc_status='PENDING_VERIFICATION' and ai_risk_level='LOW'
    returning id,business_name,owner_user_id,kyc_status,onboarding_status`, [storeId, routeAccountId, routeStatus]);
  if (!updated.rowCount) return { approved: false, reason: "application_changed" };
  return { approved: true, store: updated.rows[0] };
}

export function hasAutoKycDeterministicClearance(store) {
  return Boolean(store && store.ai_risk_level === "LOW" && store.pan_number_encrypted
    && store.bank_account_number_encrypted && store.bank_ifsc && store.latitude != null
    && store.longitude != null && store.razorpay_terms_accepted === true && !store.is_blocklisted);
}
