import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { getCachedJson, setCachedJson } from "../services/cache-service.js";
import {
  activateStoreVisibility,
  createStore,
  listPublicStores,
  updateStoreDetails,
} from "../services/store-service.js";
import { translateArray } from "../services/translation-service.js";

export async function registerStore(req, res) {
  const data = await withTransaction((client) =>
    createStore(client, { actor: req.auth, input: req.body })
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

  const cacheKey = `public-stores:${req.query.localityId || "all"}:${req.query.lat || "no-lat"}:${req.query.lon || "no-lon"}:${radiusKm}:${req.lang || "en"}`;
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
    })
  );
  const localizedData = await translateArray(data, req.lang, ["description"]);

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
      input: req.body,
    })
  );

  res.json({ success: true, data });
}
