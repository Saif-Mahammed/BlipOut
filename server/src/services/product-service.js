import {
  APP_SETTINGS,
  FEATURE_FLAGS,
  FEE_CODES,
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
  ROLES,
} from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import {
  calculateOperationalFee,
  canProductBePublic,
  canStoreBePublic,
} from "./fee-service.js";
import { createPaymentRecord } from "./payment-service.js";
import { assertNotBlocklisted } from "./blocklist-service.js";
import { writeAuditLog } from "../utils/audit-log.js";
import { AppError, assertCondition } from "../utils/app-error.js";
import { paginationEnvelope, parsePagination, sanitizeSearchTerm } from "../utils/pagination.js";
import { assertSellerStoreVerified } from "./seller-kyc-service.js";
import { assertStoreCanAddProduct } from "./product-tier-service.js";

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function buildUniqueProductSlug(client, storeId, name) {
  const baseSlug = slugify(name) || "product";
  // Include soft-deleted rows because products_store_id_slug_key spans all rows.
  const existing = await client.query(
    `
      select slug
      from products
      where store_id = $1
        and (
          slug = $2
          or slug like $3
        )
    `,
    [storeId, baseSlug, `${baseSlug}-%`]
  );

  const existingSlugs = new Set(existing.rows.map((row) => row.slug));
  if (!existingSlugs.has(baseSlug)) {
    return baseSlug;
  }

  let suffix = 2;
  while (existingSlugs.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }

  return `${baseSlug}-${suffix}`;
}

async function resolveProductStore(client, { actor, storeId }) {
  if (storeId) {
    const existingStore = await client.query("select * from stores where id = $1 and deleted_at is null", [storeId]);
    if (!existingStore.rowCount) {
      throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
    }
    return existingStore.rows[0];
  }

  if (actor.profile.default_role !== ROLES.THELA_VENDOR) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const existingThelaStore = await client.query(
    `
      select *
      from stores
      where owner_user_id = $1
        and deleted_at is null
      order by created_at asc
      limit 1
    `,
    [actor.profile.id]
  );

  if (existingThelaStore.rowCount) {
    return existingThelaStore.rows[0];
  }

  const profileName = actor.profile.full_name || "Vendor";
  const profileEmail = actor.profile.email || `${actor.profile.id}@blipout.local`;
  const profilePhone = actor.profile.phone || "0000000000";
  const createdStore = await client.query(
    `
      insert into stores (
        owner_user_id,
        business_name,
        legal_name,
        description,
        phone,
        email,
        address_line_1,
        locality_name,
        city,
        state,
        pincode,
        billing_address,
        is_active,
        visibility_active,
        onboarding_status
      )
      values ($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$6,true,false,'approved')
      returning *
    `,
    [
      actor.profile.id,
      `${profileName} Catalog`,
      "Mobile vendor catalog",
      profilePhone,
      profileEmail,
      "Mobile vendor route",
      "Local area",
      "Local city",
      "Local state",
      "000000",
    ]
  );

  await client.query(
    `
      insert into store_memberships (store_id, user_id, membership_role)
      values ($1, $2, 'owner')
      on conflict do nothing
    `,
    [createdStore.rows[0].id, actor.profile.id]
  );

  return createdStore.rows[0];
}

const PRODUCT_IMAGE_OVERRIDES = {
  lemon:
    "https://images.unsplash.com/photo-1587496679742-bad502958fbf?auto=format&fit=crop&w=900&q=80",
  orange:
    "https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=900&q=80",
  banana:
    "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=900&q=80",
  apples:
    "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=80",
  apple:
    "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=80",
  peanuts:
    "https://images.unsplash.com/photo-1546545584-c03ac781caaf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  tomato:
    "https://images.unsplash.com/photo-1533499513792-8c4483a36c9a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  tomatoes:
    "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80",
  "farm fresh eggs":
    "https://images.unsplash.com/photo-1685552285979-ec5e04a4efa1?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "organic toor dal":
    "https://images.unsplash.com/photo-1615485500551-a968b29b07fa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  "premium basmati rice":
    "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80",
};

function buildProductPlaceholderImage(name = "BlipOut Product") {
  const safeName = String(name || "BlipOut Product").slice(0, 24);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef1ff"/></linearGradient></defs><rect width="640" height="640" rx="56" fill="url(#bg)"/><rect x="34" y="34" width="572" height="572" rx="40" fill="#f1eeff"/><text x="50%" y="47%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="42" font-weight="700" fill="#1e1633">${safeName}</text><text x="50%" y="61%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" fill="#6c5ce7">BlipOut local</text></svg>`
  )}`;
}

function resolveProductImage(product) {
  const rawUrl = String(product?.image_url || "").trim();
  if (rawUrl && !rawUrl.startsWith("data:image/svg+xml")) {
    return rawUrl;
  }

  const normalizedName = String(product?.name || "")
    .trim()
    .toLowerCase();
  const singularName = normalizedName.endsWith("es")
    ? normalizedName.slice(0, -2)
    : normalizedName.endsWith("s")
      ? normalizedName.slice(0, -1)
      : normalizedName;

  return (
    PRODUCT_IMAGE_OVERRIDES[normalizedName] ||
    PRODUCT_IMAGE_OVERRIDES[singularName] ||
    buildProductPlaceholderImage(product?.name)
  );
}

export async function createProduct(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  const listingFeePaid = !businessConfig.featureFlags.product_listing_fee_enabled;
  const isAiScanDraft = input.aiScanStatus === "draft";
  const visibilityStatus = listingFeePaid && !isAiScanDraft ? "active" : "hidden";

  const store = await resolveProductStore(client, { actor, storeId: input.storeId });
  await assertNotBlocklisted("VENDOR", store.id);
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(store.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError(
      "You do not have access to this store inventory.",
      403,
      "STORE_FORBIDDEN"
    );
  }
  await assertSellerStoreVerified(client, { actor, storeId: store.id });

  if (!isAiScanDraft) {
    const cleanName = String(input.name || "").trim();
    const cleanBarcode = input.barcode ? String(input.barcode).trim() : null;
    const existingMatch = await client.query(
      `
        select *
        from products
        where store_id = $1
          and deleted_at is null
          and is_active = true
          and (
            lower(trim(name)) = lower(trim($2))
            or ($3::text is not null and barcode = $3::text)
          )
        order by created_at asc
        limit 1
        for update
      `,
      [store.id, cleanName, cleanBarcode]
    );
    if (existingMatch.rowCount > 0) {
      const existing = existingMatch.rows[0];
      const addedStock = Math.max(0, Math.floor(Number(input.stockQty || 0)));
      const merged = await client.query(
        `
          update products
          set stock_qty = stock_qty + $2,
              price = coalesce($3, price),
              compare_price = coalesce($4, compare_price),
              unit = coalesce($5, unit),
              description = coalesce($6, description),
              updated_at = now()
          where id = $1
          returning *
        `,
        [
          existing.id,
          addedStock,
          input.price ?? null,
          input.comparePrice ?? null,
          input.unit ?? null,
          input.description ?? null,
        ]
      );
      return { product: merged.rows[0], payment: null, stockMerged: true };
    }
  }

  if (actor.profile.default_role !== ROLES.ADMIN) {
    await assertStoreCanAddProduct(client, store);
  }

  const uniqueSlug = await buildUniqueProductSlug(client, store.id, input.name);

  let result;
  try {
    result = await client.query(
      `
        insert into products (
          store_id,
          category_id,
          name,
          slug,
          description,
          sku,
          barcode,
          price,
          compare_price,
          flash_price_paise,
          flash_ends_at,
          stock_qty,
          unit,
          image_url,
          is_active,
          is_featured,
          gst_rate,
          gst_mode,
          age_restricted,
          listing_fee_paid,
          visibility_status,
          ai_scan_status,
          ai_scan_metadata
        )
        values (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14, $15, false, $16, $17, $18, $19, $20, $21, $22::jsonb
        )
        returning *
      `,
      [
        store.id,
        input.categoryId ?? null,
        input.name,
        uniqueSlug,
        input.description ?? null,
        input.sku ?? null,
        input.barcode ?? null,
        input.price,
        input.comparePrice ?? null,
        input.flashPricePaise ?? null,
        input.flashEndsAt ?? null,
        input.stockQty,
        input.unit,
        input.imageUrl ?? null,
        input.isActive ?? true,
        input.gstRate ?? 0,
        input.gstMode,
        input.ageRestricted ?? false,
        listingFeePaid,
        visibilityStatus,
        input.aiScanStatus || "confirmed",
        JSON.stringify(input.aiScanMetadata || {}),
      ]
    );
  } catch (error) {
    if (error?.code === "23505" && error?.constraint === "products_store_id_slug_key") {
      throw new AppError(
        "A product with a similar name already exists for this store. Please rename it and try again.",
        409,
        "PRODUCT_DUPLICATE_SLUG"
      );
    }

    throw error;
  }

  const product = result.rows[0];

  let payment = null;
  if (!listingFeePaid) {
    const amount = calculateOperationalFee({
      businessConfig,
      code: FEE_CODES.PRODUCT_LISTING,
    });

    payment = await createPaymentRecord(client, {
      userId: actor.profile.id,
      storeId: store.id,
      paymentPurpose: PAYMENT_PURPOSE.PRODUCT_LISTING_FEE,
      gatewayProvider: "manual",
      amount,
      taxAmount: 0,
      totalAmount: amount,
      status: PAYMENT_STATUS.PENDING,
      referenceType: "product",
      referenceId: product.id,
    });
  }

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "product",
    entityId: product.id,
    action: "product.created",
    before: null,
    after: product,
  });

  return { product, listingPayment: payment };
}

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === "\"" && quoted && next === "\"") {
      current += "\"";
      index += 1;
    } else if (char === "\"") {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  cells.push(current.trim());
  return cells;
}

export async function bulkUploadProducts(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertCondition(
    businessConfig.featureFlags[FEATURE_FLAGS.BULK_PRODUCT_CSV_ENABLED],
    "Bulk product upload is not enabled yet.",
    404,
    "BULK_PRODUCT_UPLOAD_DISABLED",
  );

  const csv = String(input.csv || "").trim();
  if (!csv) {
    throw new AppError("CSV content is required.", 400, "CSV_REQUIRED");
  }

  const [headerLine, ...rows] = csv.split(/\r?\n/).filter(Boolean);
  const headers = parseCsvLine(headerLine).map((header) => header.toLowerCase());
  for (const header of ["name", "price_inr"]) {
    assertCondition(headers.includes(header), `CSV is missing ${header}.`, 400, "CSV_HEADER_MISSING");
  }

  const created = [];
  const failedRows = [];
  for (const [rowIndex, line] of rows.entries()) {
    const cells = parseCsvLine(line);
    const row = headers.reduce((accumulator, header, index) => {
      accumulator[header] = cells[index] || "";
      return accumulator;
    }, {});

    try {
      const price = Number(row.price_inr);
      assertCondition(Number.isFinite(price) && price >= 0, "Invalid price.", 400, "INVALID_PRICE");
      const result = await createProduct(client, {
        actor,
        input: {
          storeId: input.storeId,
          name: row.name,
          description: row.description || null,
          sku: row.sku || null,
          barcode: row.barcode || null,
          price,
          comparePrice: row.compare_price_inr ? Number(row.compare_price_inr) : null,
          stockQty: row.stock_qty ? Number(row.stock_qty) : 0,
          unit: row.unit || "unit",
          gstRate: row.tax_rate_percent ? Number(row.tax_rate_percent) : 0,
          gstMode: row.gst_mode || "no_gst",
          isActive: true,
        },
      });
      created.push(result.product);
    } catch (error) {
      failedRows.push({ row: rowIndex + 2, message: error.message || "Could not import row." });
    }
  }

  return { success_count: created.length, failed_rows: failedRows, products: created };
}

export async function listStoreProducts(client, { actor, storeId }) {
  const store = await resolveProductStore(client, { actor, storeId });
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(store.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError(
      "You do not have access to this store inventory.",
      403,
      "STORE_FORBIDDEN"
    );
  }

  const result = await client.query(
    `
      select p.*, s.business_name as store_name
      from products p
      join stores s on s.id = p.store_id
      where p.store_id = $1
        and p.deleted_at is null
      order by p.created_at desc
    `,
    [storeId]
  );

  return result.rows.map((row) => ({
    ...row,
    image_url: resolveProductImage(row),
  }));
}

export async function updateProductDetails(client, { actor, productId, input }) {
  const existing = await client.query(
    `
      select p.*, s.owner_user_id
      from products p
      join stores s on s.id = p.store_id
      where p.id = $1
        and p.deleted_at is null
    `,
    [productId]
  );

  if (!existing.rowCount) {
    throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  }

  const currentProduct = existing.rows[0];
  await assertNotBlocklisted("VENDOR", currentProduct.store_id);
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(currentProduct.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError(
      "You do not have access to update this product.",
      403,
      "PRODUCT_FORBIDDEN"
    );
  }
  await assertSellerStoreVerified(client, { actor, storeId: currentProduct.store_id });

  const nextIsActive =
    input.isActive === undefined ? currentProduct.is_active : input.isActive;

  if (currentProduct.ai_scan_status === "draft" && nextIsActive === true) {
    const cleanName = String(input.name ?? currentProduct.name ?? "").trim();
    const cleanBarcode = input.barcode ?? currentProduct.barcode ?? null;
    const duplicate = await client.query(
      `
        select *
        from products
        where store_id = $1
          and id <> $2
          and deleted_at is null
          and is_active = true
          and (
            lower(trim(name)) = lower(trim($3))
            or ($4::text is not null and barcode = $4::text)
          )
        order by created_at asc
        limit 1
        for update
      `,
      [currentProduct.store_id, currentProduct.id, cleanName, cleanBarcode ? String(cleanBarcode).trim() : null]
    );
    if (duplicate.rowCount > 0) {
      const target = duplicate.rows[0];
      const addedStock = Math.max(0, Math.floor(Number(input.stockQty ?? currentProduct.stock_qty ?? 0)));
      const merged = await client.query(
        `
          update products
          set stock_qty = stock_qty + $2,
              price = coalesce($3, price),
              compare_price = coalesce($4, compare_price),
              image_url = coalesce($5, image_url),
              updated_at = now()
          where id = $1
          returning *
        `,
        [
          target.id,
          addedStock,
          input.price ?? null,
          input.comparePrice ?? null,
          currentProduct.image_url || input.imageUrl || null,
        ]
      );
      await client.query("update products set deleted_at = now(), updated_at = now() where id = $1", [currentProduct.id]);
      return merged.rows[0];
    }
  }
  const nextVisibilityStatus =
    nextIsActive && currentProduct.listing_fee_paid ? "active" : "hidden";

  const result = await client.query(
    `
      update products
      set
        category_id = coalesce($2, category_id),
        name = coalesce($3, name),
        description = coalesce($4, description),
        sku = coalesce($5, sku),
        barcode = coalesce($6, barcode),
        price = coalesce($7, price),
        compare_price = coalesce($8, compare_price),
        flash_price_paise = coalesce($9, flash_price_paise),
        flash_ends_at = coalesce($10::timestamptz, flash_ends_at),
        stock_qty = coalesce($11, stock_qty),
        unit = coalesce($12, unit),
        image_url = coalesce($13, image_url),
        is_active = $14,
        gst_rate = coalesce($15, gst_rate),
        gst_mode = coalesce($16, gst_mode),
        age_restricted = coalesce($17, age_restricted),
        visibility_status = $18,
        ai_scan_status = case when ai_scan_status = 'draft' then 'confirmed' else ai_scan_status end,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      productId,
      input.categoryId ?? null,
      input.name ?? null,
      input.description ?? null,
      input.sku ?? null,
      input.barcode ?? null,
      input.price ?? null,
      input.comparePrice ?? null,
      input.flashPricePaise ?? null,
      input.flashEndsAt ?? null,
      input.stockQty ?? null,
      input.unit ?? null,
      input.imageUrl === "" ? null : input.imageUrl ?? null,
      nextIsActive,
      input.gstRate ?? null,
      input.gstMode ?? null,
      input.ageRestricted ?? null,
      nextVisibilityStatus,
    ]
  );

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "product",
    entityId: productId,
    action: "product.updated",
    before: currentProduct,
    after: result.rows[0],
  });

  return result.rows[0];
}

export async function attachProductImage(client, { actor, productId, imageUrl }) {
  const existing = await client.query(
    `
      select p.*, s.owner_user_id
      from products p
      join stores s on s.id = p.store_id
      where p.id = $1
        and p.deleted_at is null
    `,
    [productId],
  );

  if (!existing.rowCount) {
    throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  }

  const currentProduct = existing.rows[0];
  await assertSellerStoreVerified(client, { actor, storeId: currentProduct.store_id });
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(currentProduct.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError("You do not have access to update this product.", 403, "PRODUCT_FORBIDDEN");
  }

  const sortResult = await client.query(
    "select coalesce(max(sort_order), 0) + 1 as next_sort_order from product_images where product_id = $1",
    [productId],
  );
  const sortOrder = Number(sortResult.rows[0]?.next_sort_order || 1);

  const imageResult = await client.query(
    `
      insert into product_images (product_id, image_url, sort_order)
      values ($1, $2, $3)
      returning *
    `,
    [productId, imageUrl, sortOrder],
  );

  const productResult = await client.query(
    `
      update products
      set image_url = $2,
          updated_at = now()
      where id = $1
      returning *
    `,
    [productId, imageUrl],
  );

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "product",
    entityId: productId,
    action: "product.image_attached",
    before: currentProduct,
    after: productResult.rows[0],
  });

  return {
    image: imageResult.rows[0],
    product: productResult.rows[0],
  };
}

export async function deleteProduct(client, { actor, productId }) {
  const existing = await client.query(
    `
      select p.*, s.owner_user_id
      from products p
      join stores s on s.id = p.store_id
      where p.id = $1
        and p.deleted_at is null
    `,
    [productId]
  );

  if (!existing.rowCount) {
    throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  }

  const currentProduct = existing.rows[0];
  await assertSellerStoreVerified(client, { actor, storeId: currentProduct.store_id });
  if (
    actor.profile.default_role !== ROLES.ADMIN &&
    String(currentProduct.owner_user_id) !== String(actor.profile.id)
  ) {
    throw new AppError(
      "You do not have access to delete this product.",
      403,
      "PRODUCT_FORBIDDEN"
    );
  }

  const result = await client.query(
    `
      update products
      set deleted_at = now(), updated_at = now()
      where id = $1
      returning *
    `,
    [productId]
  );

  await writeAuditLog(client, {
    actorUserId: actor.profile.id,
    entityType: "product",
    entityId: productId,
    action: "product.deleted",
    before: currentProduct,
    after: result.rows[0],
  });

  return result.rows[0];
}

export async function payProductListingFee(client, { actor, productId }) {
  const { rows: productRows } = await client.query("select store_id from products where id=$1 and deleted_at is null", [productId]);
  if (!productRows[0]) throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  await assertSellerStoreVerified(client, { actor, storeId: productRows[0].store_id });
  const businessConfig = await loadBusinessConfig(client);
  const amount = calculateOperationalFee({
    businessConfig,
    code: FEE_CODES.PRODUCT_LISTING,
  });

  const payment = await createPaymentRecord(client, {
    userId: actor.profile.id,
    paymentPurpose: PAYMENT_PURPOSE.PRODUCT_LISTING_FEE,
    gatewayProvider: "manual",
    amount,
    taxAmount: 0,
    totalAmount: amount,
    status: PAYMENT_STATUS.PAID,
    paidAt: new Date(),
    referenceType: "product",
    referenceId: productId,
  });

  const result = await client.query(
    `
      update products
      set listing_fee_paid = true, visibility_status = 'active', updated_at = now()
      where id = $1
      returning *
    `,
    [productId]
  );

  return { payment, product: result.rows[0] };
}

export async function activateProductBoost(client, { actor, productId }) {
  const { rows: productRows } = await client.query("select store_id from products where id=$1 and deleted_at is null", [productId]);
  if (!productRows[0]) throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
  await assertSellerStoreVerified(client, { actor, storeId: productRows[0].store_id });
  const businessConfig = await loadBusinessConfig(client);
  const durationDays = Number(
    businessConfig.appSettings[APP_SETTINGS.PRODUCT_BOOST_DURATION_DAYS] || 7
  );
  const amount = calculateOperationalFee({
    businessConfig,
    code: FEE_CODES.PRODUCT_BOOST,
  });

  const payment = await createPaymentRecord(client, {
    userId: actor.profile.id,
    paymentPurpose: PAYMENT_PURPOSE.PRODUCT_BOOST_FEE,
    gatewayProvider: "manual",
    amount,
    taxAmount: 0,
    totalAmount: amount,
    status: PAYMENT_STATUS.PAID,
    paidAt: new Date(),
    referenceType: "product",
    referenceId: productId,
  });

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + durationDays * 86400000);

  const result = await client.query(
    `
      insert into product_boosts (product_id, starts_at, ends_at, payment_id, is_active)
      values ($1, $2, $3, $4, true)
      returning *
    `,
    [productId, startsAt, endsAt, payment.id]
  );

  await client.query(
    "update products set is_featured = true, updated_at = now() where id = $1",
    [productId]
  );

  return { payment, boost: result.rows[0] };
}

export async function listPublicProducts(client, filters = {}) {
  const businessConfig = await loadBusinessConfig(client);
  const { page, limit, offset } = parsePagination(filters, { defaultLimit: 20, maxLimit: 50 });
  const search = sanitizeSearchTerm(filters.q || filters.search);
  const params = [
    filters.storeId ?? null,
    filters.categoryId ?? null,
    search || null,
    limit,
    offset,
  ];
  const whereClause = `
      where p.deleted_at is null
        and s.deleted_at is null
        and ($1::uuid is null or p.store_id = $1)
        and ($2::uuid is null or p.category_id = $2)
        and (
          $3::text is null
          or p.search_vector @@ plainto_tsquery('simple', $3)
          or p.name ilike ('%' || $3 || '%')
          or p.description ilike ('%' || $3 || '%')
        )
  `;
  const [result, totalResult] = await Promise.all([
    client.query(
    `
      select
        p.*,
        c.name as category_name,
        c.slug as category_slug,
        s.business_name as store_name,
        s.is_active as store_is_active,
        s.kyc_status,
        s.is_blocklisted,
        s.required_photos_uploaded,
        s.photos_approved,
        s.onboarding_status,
        s.visibility_active,
        s.visibility_end_at,
        s.deleted_at as store_deleted_at
      from products p
      join stores s on s.id = p.store_id
      left join categories c on c.id = p.category_id
      ${whereClause}
      order by p.created_at desc
      limit $4 offset $5
    `,
      params,
    ),
    client.query(`select count(*)::int as total from products p join stores s on s.id = p.store_id ${whereClause}`, params.slice(0, 3)),
  ]);

  const data = result.rows
    .filter((row) =>
      canProductBePublic({
        businessConfig,
        storeVisible: canStoreBePublic({ businessConfig, store: row }),
        product: row,
      })
    )
    .map((row) => ({
      ...row,
      image_url: resolveProductImage(row),
    }));

  return paginationEnvelope({
    data,
    page,
    limit,
    total: Number(totalResult.rows[0]?.total || 0),
  });
}
