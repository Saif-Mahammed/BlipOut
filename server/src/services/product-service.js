import {
  APP_SETTINGS,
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
import { writeAuditLog } from "../utils/audit-log.js";
import { AppError } from "../utils/app-error.js";

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function createProduct(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  const listingFeePaid = !businessConfig.featureFlags.product_listing_fee_enabled;
  const visibilityStatus = listingFeePaid ? "active" : "hidden";

  const existingStore = await client.query("select * from stores where id = $1", [input.storeId]);
  if (!existingStore.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const result = await client.query(
    `
      insert into products (
        store_id,
        category_id,
        name,
        slug,
        description,
        sku,
        price,
        compare_price,
        stock_qty,
        unit,
        image_url,
        is_active,
        is_featured,
        gst_rate,
        gst_mode,
        listing_fee_paid,
        visibility_status
      )
      values (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, false, $13, $14, $15, $16
      )
      returning *
    `,
    [
      input.storeId,
      input.categoryId ?? null,
      input.name,
      slugify(input.name),
      input.description ?? null,
      input.sku ?? null,
      input.price,
      input.comparePrice ?? null,
      input.stockQty,
      input.unit,
      input.imageUrl ?? null,
      input.isActive ?? true,
      input.gstRate ?? 0,
      input.gstMode,
      listingFeePaid,
      visibilityStatus,
    ]
  );

  const product = result.rows[0];

  let payment = null;
  if (!listingFeePaid) {
    const amount = calculateOperationalFee({
      businessConfig,
      code: FEE_CODES.PRODUCT_LISTING,
    });

    payment = await createPaymentRecord(client, {
      userId: actor.profile.id,
      storeId: input.storeId,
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

export async function listStoreProducts(client, { actor, storeId }) {
  const storeResult = await client.query(
    `
      select s.*
      from stores s
      where s.id = $1
        and s.deleted_at is null
    `,
    [storeId]
  );

  if (!storeResult.rowCount) {
    throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  }

  const store = storeResult.rows[0];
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

  return result.rows;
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

  const nextIsActive =
    input.isActive === undefined ? currentProduct.is_active : input.isActive;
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
        price = coalesce($6, price),
        compare_price = coalesce($7, compare_price),
        stock_qty = coalesce($8, stock_qty),
        unit = coalesce($9, unit),
        image_url = coalesce($10, image_url),
        is_active = $11,
        gst_rate = coalesce($12, gst_rate),
        gst_mode = coalesce($13, gst_mode),
        visibility_status = $14,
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
      input.price ?? null,
      input.comparePrice ?? null,
      input.stockQty ?? null,
      input.unit ?? null,
      input.imageUrl === "" ? null : input.imageUrl ?? null,
      nextIsActive,
      input.gstRate ?? null,
      input.gstMode ?? null,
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

export async function payProductListingFee(client, { actor, productId }) {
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
  const result = await client.query(
    `
      select
        p.*,
        s.business_name as store_name,
        s.is_active as store_is_active,
        s.onboarding_status,
        s.visibility_active,
        s.visibility_end_at,
        s.deleted_at as store_deleted_at
      from products p
      join stores s on s.id = p.store_id
      where p.deleted_at is null
        and s.deleted_at is null
        and ($1::uuid is null or p.store_id = $1)
        and ($2::uuid is null or p.category_id = $2)
      order by p.created_at desc
    `,
    [filters.storeId ?? null, filters.categoryId ?? null]
  );

  return result.rows.filter((row) =>
    canProductBePublic({
      businessConfig,
      storeVisible: canStoreBePublic({ businessConfig, store: row }),
      product: row,
    })
  );
}
