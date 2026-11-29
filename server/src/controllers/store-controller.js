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
  };
}

export async function registerStore(req, res) {
  const data = await withTransaction((client) =>
    createStore(client, { actor: req.auth, input: sanitizeStoreInput(req.body) })
  );

  res.status(201).json({ success: true, data });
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

  res.json({ success: true, data: result.rows });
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
