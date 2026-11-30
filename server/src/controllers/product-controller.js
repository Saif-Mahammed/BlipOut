import { withTransaction } from "../db/transaction.js";
import { getCachedJson, setCachedJson } from "../services/cache-service.js";
import {
  activateProductBoost,
  attachProductImage,
  bulkUploadProducts,
  createProduct,
  deleteProduct,
  listStoreProducts,
  listPublicProducts,
  payProductListingFee,
  updateProductDetails,
} from "../services/product-service.js";
import {
  createProductReservation,
  listReservations,
} from "../services/reservation-service.js";
import { translateArray } from "../services/translation-service.js";
import { sanitizeText } from "../lib/sanitize.js";

function sanitizeProductInput(input) {
  return {
    ...input,
    name: sanitizeText(input.name),
    description: sanitizeText(input.description),
    sku: sanitizeText(input.sku),
    unit: sanitizeText(input.unit),
  };
}

function buildProductPlaceholderImage(name = "BlipOut Product") {
  const safeName = String(name || "BlipOut Product").slice(0, 24);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef1ff"/></linearGradient></defs><rect width="640" height="640" rx="56" fill="url(#bg)"/><rect x="34" y="34" width="572" height="572" rx="40" fill="#f1eeff"/><text x="50%" y="47%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="42" font-weight="700" fill="#1e1633">${safeName}</text><text x="50%" y="61%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" fill="#6c5ce7">BlipOut local</text></svg>`
  )}`;
}

const PRODUCT_IMAGE_OVERRIDES = {
  lemon:
    "https://images.unsplash.com/photo-1587496679742-bad502958fbf?auto=format&fit=crop&w=900&q=80",
  orange:
    "https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=900&q=80",
  banana:
    "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=900&q=80",
  apple:
    "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=80",
  apples:
    "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=80",
  tomato:
    "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80",
  tomatoes:
    "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80",
  peanuts:
    "https://images.unsplash.com/photo-1546545584-c03ac781caaf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "farm fresh eggs":
    "https://images.unsplash.com/photo-1685552285979-ec5e04a4efa1?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "organic toor dal":
    "https://images.unsplash.com/photo-1615485500551-a968b29b07fa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "premium basmati rice":
    "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80",
};

function getProductImageOverride(name) {
  const normalizedName = String(name || "").trim().toLowerCase();
  const singularName = normalizedName.endsWith("es")
    ? normalizedName.slice(0, -2)
    : normalizedName.endsWith("s")
      ? normalizedName.slice(0, -1)
      : normalizedName;
  return PRODUCT_IMAGE_OVERRIDES[normalizedName] || PRODUCT_IMAGE_OVERRIDES[singularName] || null;
}

async function fetchUnsplashProductImage(name) {
  if (!process.env.UNSPLASH_ACCESS_KEY || !name) {
    return null;
  }

  const queryCandidates = [`${name} food product`, `${name}`, `${name} grocery`];

  for (const candidate of queryCandidates) {
    try {
      const unsplashRes = await fetch(
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(candidate)}&per_page=1&orientation=squarish`,
        {
          headers: {
            Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`,
          },
        }
      );

      if (!unsplashRes.ok) {
        continue;
      }

      const unsplashData = await unsplashRes.json();
      const nextUrl =
        unsplashData.results?.[0]?.urls?.regular ||
        unsplashData.results?.[0]?.urls?.small ||
        null;

      if (nextUrl) {
        return nextUrl;
      }
    } catch {
      // Continue trying broader queries.
    }
  }

  return null;
}

export async function createStoreProduct(req, res) {
  const sanitizedBody = sanitizeProductInput(req.body);
  let imageUrl = sanitizedBody.imageUrl || getProductImageOverride(sanitizedBody.name);
  if (!imageUrl && sanitizedBody.name) {
    imageUrl = await fetchUnsplashProductImage(sanitizedBody.name);
  }

  if (!imageUrl && sanitizedBody.name) {
    imageUrl = buildProductPlaceholderImage(sanitizedBody.name);
  }

  let data = await withTransaction((client) =>
    createProduct(client, {
      actor: req.auth,
      input: {
        ...sanitizedBody,
        imageUrl,
      },
    })
  );

  if (
    process.env.ENABLE_DEV_AUTH_BYPASS === "true" &&
    data?.product?.id &&
    data?.product?.visibility_status !== "active"
  ) {
    const activation = await withTransaction((client) =>
      payProductListingFee(client, {
        actor: req.auth,
        productId: data.product.id,
      })
    );
    data = {
      ...data,
      product: activation?.product || data.product,
      listingPayment: activation?.payment || data.listingPayment,
    };
  }

  res.status(201).json({ success: true, data });
}

export async function bulkUploadStoreProducts(req, res) {
  const data = await withTransaction((client) =>
    bulkUploadProducts(client, {
      actor: req.auth,
      input: req.body || {},
    })
  );

  res.status(201).json({ success: true, data });
}

export async function getPublicProducts(req, res) {
  const searchQuery = req.query.q || req.query.search || "";
  const cacheKey = `public-products:${req.query.storeId || "all"}:${req.query.categoryId || "all"}:${req.query.page || 1}:${req.query.limit || 20}:${searchQuery}:${req.lang || "en"}`;
  const cached = await getCachedJson(cacheKey);

  if (cached) {
    res.json({ success: true, data: cached, meta: { cache: "hit" } });
    return;
  }

  const data = await withTransaction((client) =>
    listPublicProducts(client, {
      storeId: req.query.storeId,
      categoryId: req.query.categoryId,
      page: req.query.page,
      limit: req.query.limit,
      search: req.query.search,
      q: req.query.q,
    })
  );
  const localizedData = {
    ...data,
    data: await translateArray(data.data, req.lang, [
      "name",
      "description",
      "category_name",
    ]),
  };

  await setCachedJson(cacheKey, localizedData);

  res.json({ success: true, data: localizedData, meta: { cache: "miss" } });
}

export async function getStoreProducts(req, res) {
  const storeId = req.query.storeId;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (storeId && !uuidRegex.test(storeId)) {
    return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "storeId must be a valid UUID." } });
  }
  const data = await withTransaction((client) =>
    listStoreProducts(client, {
      actor: req.auth,
      storeId,
    })
  );

  res.json({ success: true, data, products: data, items: data });
}

export async function settleProductListingFee(req, res) {
  const data = await withTransaction((client) =>
    payProductListingFee(client, {
      actor: req.auth,
      productId: req.params.productId,
    })
  );

  res.json({ success: true, data });
}

export async function boostProduct(req, res) {
  const data = await withTransaction((client) =>
    activateProductBoost(client, {
      actor: req.auth,
      productId: req.params.productId,
    })
  );

  res.json({ success: true, data });
}

export async function updateStoreProduct(req, res) {
  const sanitizedBody = sanitizeProductInput(req.body);
  const data = await withTransaction((client) =>
    updateProductDetails(client, {
      actor: req.auth,
      productId: req.params.productId,
      input: sanitizedBody,
    })
  );

  res.json({ success: true, data });
}

export async function uploadProductImage(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: { code: "PRODUCT_IMAGE_REQUIRED", message: "Upload a product image." },
    });
  }

  const data = await withTransaction((client) =>
    attachProductImage(client, {
      actor: req.auth,
      productId: req.params.productId,
      imageUrl: `/uploads/products/${req.file.filename}`,
    })
  );

  res.status(201).json({ success: true, data });
}

export async function deleteStoreProduct(req, res) {
  const data = await withTransaction((client) =>
    deleteProduct(client, {
      actor: req.auth,
      productId: req.params.productId,
    })
  );

  res.json({ success: true, data });
}

export async function reserveProduct(req, res) {
  const data = await withTransaction((client) =>
    createProductReservation(client, {
      actor: req.auth,
      productId: req.params.productId,
      input: req.body,
    })
  );

  res.status(201).json({ success: true, data });
}

export async function getProductReservations(req, res) {
  const data = await withTransaction((client) =>
    listReservations(client, {
      actor: req.auth,
      filters: req.query,
    })
  );

  res.json({ success: true, data });
}
