import { query } from "../db/pool.js";
import QRCode from "qrcode";
import { env } from "../config/env.js";
import { withTransaction } from "../db/transaction.js";
import { getCachedJson, setCachedJson } from "../services/cache-service.js";
import {
  activateStoreVisibility,
  createStore,
  listPublicStores,
  getStoreMenuShareTarget,
  updateStoreBrandAsset,
  updateStoreDetails,
} from "../services/store-service.js";
import {
  getStorePayoutSetup,
  updateStorePayoutSetup,
} from "../services/vendor-payout-service.js";
import { translateArray } from "../services/translation-service.js";
import { sanitizeText } from "../lib/sanitize.js";
import { submitSellerKyc, sanitizeStoreForClient, tryAutoApproveSellerKyc, refreshKycReviewSummary } from "../services/seller-kyc-service.js";
import { createProDiscoveryOrder, confirmProDiscoveryPayment, createStoreInquiry, listMyStoreInquiries, listStoreInquiries, replyToStoreInquiry } from "../services/store-engagement-service.js";
import { notifyLifecycle } from "../services/notification-service.js";
import { sendOperationsAlert } from "../services/alert-service.js";
import { notifySellerKycNeedsReview } from "../services/operations-approval-service.js";

function sanitizeStoreInput(input) {
  return {
    ...input,
    businessName: sanitizeText(input.businessName),
    legalName: sanitizeText(input.legalName),
    description: sanitizeText(input.description),
    addressLine1: sanitizeText(input.addressLine1),
    addressLine2: sanitizeText(input.addressLine2),
    locality: sanitizeText(input.locality),
    city: sanitizeText(input.city),
    state: sanitizeText(input.state),
    pincode: sanitizeText(input.pincode),
    billingAddress: sanitizeText(input.billingAddress),
    specials: Array.isArray(input.specials)
      ? input.specials.map((special) => ({ ...special, name: sanitizeText(special.name) }))
      : input.specials,
    sellerKyc: input.sellerKyc,
  };
}

export async function registerStore(req, res) {
  const data = await withTransaction(async (client) => {
    const created = await createStore(client, { actor: req.auth, input: sanitizeStoreInput(req.body) });
    if (req.body.sellerKyc) {
      const store = await submitSellerKyc(client, { actor: req.auth, storeId: created.store.id, input: req.body.sellerKyc });
      return { ...created, store };
    }
    return created;
  });

  if (req.body.sellerKyc && data.store?.id) {
    void refreshKycReviewSummary(data.store.id).catch((error) => {
      console.warn("[seller-kyc:summary]", error?.code || "SUMMARY_REFRESH_FAILED");
    });
  }

  let store = data.store;
  if (req.body.sellerKyc && store?.id) {
    const automatic = await tryAutoApproveSellerKyc(store.id).catch((error) => {
      console.error("[seller-kyc:auto-approval]", error?.code || "AUTO_APPROVAL_FAILED");
      return { approved: false, reason: "auto_approval_error" };
    });
    if (automatic.approved) {
      store = { ...store, ...automatic.store };
      await Promise.allSettled([
        notifyLifecycle({
          userId: automatic.store.owner_user_id,
          storeId: automatic.store.id,
          event: "STORE_APPROVED",
          title: "Seller application approved",
          body: "Your store verification is approved and onboarding is complete.",
          metadata: { storeId: automatic.store.id },
        }),
        sendOperationsAlert(`✅ Seller KYC approved by AI\nStore: ${String(store.business_name || store.id).slice(0, 120)}\nRisk: LOW\nStore ID: ${store.id}`),
      ]);
    } else {
      await Promise.allSettled([
        notifySellerKycNeedsReview({
          storeId: store.id,
          businessName: store.business_name,
          reason: automatic.reason || "AI checks require a human review.",
        }),
        query("select id from profiles where default_role='admin' and deleted_at is null").then((admins) =>
          Promise.allSettled(admins.rows.map((admin) => notifyLifecycle({
            userId: admin.id,
            storeId: store.id,
            event: "KYC_SUBMITTED",
            title: "Seller KYC submitted",
            body: "A seller application is ready for review.",
            metadata: { storeId: store.id },
          }))),
        ),
      ]);
    }
  }

  res.status(201).json({ success: true, data: { ...data, store: sanitizeStoreForClient(store) } });
}

export async function submitStoreKyc(req, res) {
  const data = await withTransaction((client) => submitSellerKyc(client, {
    actor: req.auth,
    storeId: req.params.storeId,
    input: req.body,
  }));
  void refreshKycReviewSummary(req.params.storeId).catch((error) => {
    console.warn("[seller-kyc:summary]", error?.code || "SUMMARY_REFRESH_FAILED");
  });
  const automatic = await tryAutoApproveSellerKyc(req.params.storeId).catch((error) => {
    console.error("[seller-kyc:auto-approval]", error?.code || "AUTO_APPROVAL_FAILED");
    return { approved: false, reason: "auto_approval_error" };
  });
  if (automatic.approved) {
    await Promise.allSettled([
      notifyLifecycle({ userId: automatic.store.owner_user_id, storeId: automatic.store.id,
        event: "STORE_APPROVED", title: "Seller application approved", body: "Your store verification is approved and onboarding is complete.",
        metadata: { storeId: automatic.store.id } }),
      sendOperationsAlert(`✅ Seller KYC approved by AI\nStore: ${String(automatic.store.business_name || automatic.store.id).slice(0, 120)}\nRisk: LOW\nStore ID: ${automatic.store.id}`),
    ]);
    return res.json({ success: true, data: { ...data, kyc_status: "VERIFIED", onboarding_status: "approved" } });
  }
  const admins = await query("select id from profiles where default_role='admin' and deleted_at is null");
  await Promise.allSettled([
    ...admins.rows.map((admin) => notifyLifecycle({ userId: admin.id, storeId: req.params.storeId, event: "KYC_SUBMITTED", title: "Seller KYC submitted", body: "A seller application is ready for review.", metadata: { storeId: req.params.storeId } })),
    notifySellerKycNeedsReview({
      storeId: req.params.storeId,
      businessName: data.business_name,
      reason: automatic.reason || "AI checks require a human review.",
    }),
  ]);
  res.json({ success: true, data });
}

export async function postStoreInquiry(req, res) {
  const question = String(req.body?.question || "").trim();
  if (question.length < 3 || question.length > 1000) return res.status(400).json({ success: false, error: "Question must be between 3 and 1000 characters." });
  const inquiry = await withTransaction((client) => createStoreInquiry(client, {
    actor: req.auth, storeId: req.params.storeId, question,
    latitude: req.body?.latitude, longitude: req.body?.longitude,
  }));
  if (inquiry.status === "NEEDS_SELLER") {
    void Promise.allSettled([
      notifyLifecycle({
        entityType: "VENDOR",
        userId: inquiry.owner_user_id,
        storeId: inquiry.store_id,
        event: "STORE_INQUIRY",
        title: "Aria Relay question",
        body: question.slice(0, 140),
        metadata: { inquiryId: inquiry.id, storeId: inquiry.store_id },
      }),
      notifyLifecycle({ userId: req.auth.profile.id, storeId: inquiry.store_id, event: "STORE_INQUIRY", title: "Aria asked the store owner", body: "The store owner has been asked to confirm current availability.", metadata: { inquiryId: inquiry.id } }),
    ]);
  }
  res.status(201).json({ success: true, data: inquiry });
}

export async function getStoreInquiries(req, res) {
  const data = await withTransaction((client) => listStoreInquiries(client, { actor: req.auth, storeId: req.params.storeId }));
  res.json({ success: true, data });
}

export async function getMyStoreInquiries(req, res) {
  const data = await withTransaction((client) => listMyStoreInquiries(client, { actor: req.auth, storeId: req.params.storeId }));
  res.json({ success: true, data });
}

export async function postStoreInquiryReply(req, res) {
  const reply = String(req.body?.reply || "").trim();
  if (reply.length < 2 || reply.length > 1200) return res.status(400).json({ success: false, error: "Reply must be between 2 and 1200 characters." });
  const data = await withTransaction((client) => replyToStoreInquiry(client, { actor: req.auth, storeId: req.params.storeId, inquiryId: req.params.inquiryId, reply }));
  const buyer = await query("select buyer_id from store_inquiries where id=$1", [data.id]);
  void notifyLifecycle({ userId: buyer.rows[0]?.buyer_id, storeId: data.store_id, event: "STORE_INQUIRY_REPLY", title: "The store replied", body: reply.slice(0, 140), metadata: { inquiryId: data.id, storeId: data.store_id } }).catch(() => null);
  res.json({ success: true, data });
}

export async function postStoreSubscription(req, res) {
  const data = await withTransaction((client) => req.body?.razorpayOrderId
    ? confirmProDiscoveryPayment(client, { actor: req.auth, storeId: req.params.storeId, gatewayOrderId: req.body.razorpayOrderId, gatewayPaymentId: req.body.razorpayPaymentId, signature: req.body.razorpaySignature })
    : createProDiscoveryOrder(client, { actor: req.auth, storeId: req.params.storeId }));
  res.status(req.body?.razorpayOrderId ? 200 : 201).json({ success: true, data });
}

export async function getPublicStores(req, res) {
  const radiusKm = req.query.radius == null ? 10 : Number(req.query.radius);
  if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 10) {
    res.status(400).json({
      success: false,
      error: "Store radius must be between 0 and 10km.",
    });
    return;
  }

  const cacheKey = `public-stores:${req.query.localityId || "all"}:${req.query.lat || "no-lat"}:${req.query.lon || "no-lon"}:${radiusKm}:${req.query.page || 1}:${req.query.limit || 20}:${req.query.search || ""}:${req.lang || "en"}`;
  const cached = await getCachedJson(cacheKey);

  if (cached) {
    res.json({ success: true, data: cached, meta: { cache: "hit" } });
    return;
  }

  const data = await withTransaction((client) =>
    listPublicStores(client, {
      localityId: req.query.localityId,
      lat: req.query.lat,
      lon: req.query.lon,
      radiusKm,
      page: req.query.page,
      limit: req.query.limit,
      search: req.query.search,
    })
  );
  const localizedData = {
    ...data,
    data: await translateArray(data.data, req.lang, ["description"]),
  };

  await setCachedJson(cacheKey, localizedData);

  res.json({ success: true, data: localizedData, meta: { cache: "miss" } });
}

export async function payStoreVisibility(req, res) {
  const data = await withTransaction((client) =>
    activateStoreVisibility(client, {
      actor: req.auth,
      storeId: req.params.storeId,
    })
  );

  res.json({ success: true, data });
}

export async function getMyStores(req, res) {
  const result = await query(
    `
    select s.*
      from stores s
      join store_memberships sm on sm.store_id = s.id
      where sm.user_id = $1
        and s.deleted_at is null
      order by s.created_at desc
    `,
    [req.auth.profile.id]
  );

  res.json({ success: true, data: result.rows.map(sanitizeStoreForClient) });
}

export async function updateMyStore(req, res) {
  const data = await withTransaction((client) =>
    updateStoreDetails(client, {
      actor: req.auth,
      storeId: req.params.storeId,
      input: sanitizeStoreInput(req.body),
    })
  );

  res.json({ success: true, data });
}

export async function uploadStoreLogo(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: { code: "STORE_LOGO_REQUIRED", message: "Upload a store logo." },
    });
  }

  const data = await withTransaction((client) =>
    updateStoreBrandAsset(client, {
      actor: req.auth,
      storeId: req.params.storeId,
      assetType: "logo",
      assetUrl: `/uploads/stores/${req.file.filename}`,
    })
  );

  res.status(201).json({ success: true, data });
}

export async function uploadStoreBanner(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: { code: "STORE_BANNER_REQUIRED", message: "Upload a store banner." },
    });
  }

  const data = await withTransaction((client) =>
    updateStoreBrandAsset(client, {
      actor: req.auth,
      storeId: req.params.storeId,
      assetType: "banner",
      assetUrl: `/uploads/stores/${req.file.filename}`,
    })
  );

  res.status(201).json({ success: true, data });
}

export async function getStoreMenuQr(req, res) {
  const data = await withTransaction((client) =>
    getStoreMenuShareTarget(client, {
      actor: req.auth,
      storeId: req.params.storeId,
      appUrl: env.appUrl || `${req.protocol}://${req.get("host")}`,
    })
  );
  const qrDataUrl = await QRCode.toDataURL(data.url, { margin: 1, width: 512 });
  res.json({
    success: true,
    data: {
      store: data.store,
      url: data.url,
      qrDataUrl,
    },
  });
}

export async function getStorePayout(req, res) {
  const data = await withTransaction((client) =>
    getStorePayoutSetup(client, {
      actor: req.auth,
      storeId: req.params.storeId,
    })
  );

  res.json({ success: true, data });
}

export async function updateStorePayout(req, res) {
  const data = await withTransaction((client) =>
    updateStorePayoutSetup(client, {
      actor: req.auth,
      storeId: req.params.storeId,
      input: req.body,
    })
  );

  res.json({ success: true, data });
}
