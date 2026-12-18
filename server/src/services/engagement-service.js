import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { AppError, assertCondition } from "../utils/app-error.js";

export async function addFavorite(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertCondition(
    businessConfig.featureFlags[FEATURE_FLAGS.FAVORITES_ENABLED],
    "Favorites are currently disabled.",
    409,
    "FAVORITES_DISABLED"
  );

  const targetColumn = input.storeId ? "store_id" : "product_id";
  const targetId = input.storeId ?? input.productId;

  const existing = await client.query(
    `
      select *
      from favorites
      where user_id = $1
        and ${targetColumn} = $2
      order by created_at desc
      limit 1
    `,
    [actor.profile.id, targetId]
  );

  if (existing.rowCount) {
    const favorite = existing.rows[0];

    if (!favorite.deleted_at) {
      return { ...favorite, alreadyExists: true };
    }

    const restored = await client.query(
      `
        update favorites
        set deleted_at = null
        where id = $1
        returning *
      `,
      [favorite.id]
    );

    return restored.rows[0];
  }

  if (input.storeId) {
    const storeCheck = await client.query("select id from stores where id = $1 and deleted_at is null", [input.storeId]);
    if (!storeCheck.rowCount) {
      throw new AppError("Store not found. For street carts, use Notify (100m) to follow.", 404, "STORE_NOT_FOUND");
    }
  }

  const result = await client.query(
    `
      insert into favorites (user_id, store_id, product_id)
      values ($1, $2, $3)
      returning *
    `,
    [actor.profile.id, input.storeId ?? null, input.productId ?? null]
  );

  return result.rows[0];
}

export async function removeFavorite(client, { actor, favoriteId }) {
  await client.query(
    "update favorites set deleted_at = now() where id = $1 and user_id = $2",
    [favoriteId, actor.profile.id]
  );

  return { success: true };
}

export async function listFavorites(client, userId) {
  const result = await client.query(
    `
      select *
      from favorites
      where user_id = $1
        and deleted_at is null
      order by created_at desc
    `,
    [userId]
  );

  return result.rows;
}

async function assertDeliveredStoreOrderForReview(client, { userId, storeId, orderId }) {
  if (!storeId) {
    return;
  }

  const result = await client.query(
    `
      select id
      from orders
      where user_id = $1
        and store_id = $2
        and lower(status) = 'delivered'
        and deleted_at is null
        and ($3::uuid is null or id = $3)
      limit 1
    `,
    [userId, storeId, orderId ?? null],
  );

  assertCondition(
    result.rowCount > 0,
    "You can review this store after a delivered order.",
    403,
    "REVIEW_REQUIRES_DELIVERED_ORDER",
  );
}

export async function createReview(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertCondition(
    businessConfig.featureFlags[FEATURE_FLAGS.REVIEWS_ENABLED],
    "Reviews are currently disabled.",
    409,
    "REVIEWS_DISABLED"
  );

  await assertDeliveredStoreOrderForReview(client, {
    userId: actor.profile.id,
    storeId: input.storeId,
    orderId: input.orderId,
  });

  const result = await client.query(
    `
      insert into reviews (
        user_id,
        order_id,
        store_id,
        product_id,
        delivery_partner_id,
        vendor_user_id,
        rating,
        comment,
        status,
        is_visible,
        photo_url
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, 'published', true, $9)
      returning *
    `,
    [
      actor.profile.id,
      input.orderId ?? null,
      input.storeId ?? null,
      input.productId ?? null,
      input.deliveryPartnerId ?? null,
      input.vendorUserId ?? null,
      input.rating,
      input.comment ?? null,
      input.photoUrl ?? null,
    ]
  );

  await refreshReviewRollups(client, {
    storeId: input.storeId,
    deliveryPartnerId: input.deliveryPartnerId,
    vendorUserId: input.vendorUserId,
  });

  return result.rows[0];
}

export async function createDeliveryPartnerReview(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertCondition(
    businessConfig.featureFlags.partner_rating_enabled,
    "Delivery partner ratings are currently disabled.",
    409,
    "PARTNER_RATING_DISABLED",
  );

  const orderResult = await client.query(
    `
      select id, delivery_partner_id
      from orders
      where id = $1
        and user_id = $2
        and lower(status) = 'delivered'
        and delivery_partner_id is not null
        and deleted_at is null
      limit 1
    `,
    [input.orderId, actor.profile.id],
  );

  assertCondition(orderResult.rowCount > 0, "You can rate a delivery partner after delivery.", 403, "PARTNER_REVIEW_REQUIRES_DELIVERY");

  const result = await client.query(
    `
      insert into reviews (user_id, order_id, delivery_partner_id, rating, comment, status, is_visible)
      values ($1,$2,$3,$4,$5,'published',true)
      returning *
    `,
    [
      actor.profile.id,
      input.orderId,
      orderResult.rows[0].delivery_partner_id,
      input.rating,
      input.comment || null,
    ],
  );

  await refreshReviewRollups(client, {
    deliveryPartnerId: orderResult.rows[0].delivery_partner_id,
  });

  return result.rows[0];
}

export async function listReviews(client, filters = {}) {
  const result = await client.query(
    `
      select
        r.*,
        p.full_name as user_name,
        case
          when p.full_name is null or p.full_name = '' then 'BlipOut customer'
          when position(' ' in p.full_name) = 0 then p.full_name
          else split_part(p.full_name, ' ', 1) || ' ' || left(split_part(p.full_name, ' ', 2), 1) || '.'
        end as display_name,
        (r.order_id is not null) as verified_purchase
      from reviews r
      left join profiles p on p.id = r.user_id
      where r.deleted_at is null
        and r.is_visible = true
        and ($1::uuid is null or r.store_id = $1)
        and ($2::uuid is null or r.product_id = $2)
        and ($3::uuid is null or r.delivery_partner_id = $3)
        and ($4::uuid is null or r.vendor_user_id = $4)
      order by created_at desc
    `,
    [
      filters.storeId ?? null,
      filters.productId ?? null,
      filters.deliveryPartnerId ?? null,
      filters.vendorUserId ?? null,
    ]
  );

  return result.rows;
}

async function refreshReviewRollups(client, { storeId, deliveryPartnerId, vendorUserId }) {
  if (storeId) {
    await client.query(
      `
        update stores
        set rating_avg=coalesce((
              select round(avg(rating)::numeric, 2)
              from reviews
              where store_id=$1
                and deleted_at is null
                and is_visible=true
                and status='published'
            ), 0),
            rating_count=(
              select count(*)::int
              from reviews
              where store_id=$1
                and deleted_at is null
                and is_visible=true
                and status='published'
            ),
            updated_at=now()
        where id=$1
      `,
      [storeId],
    );
  }

  if (deliveryPartnerId) {
    await client.query(
      `
        update delivery_partners
        set rating_avg=coalesce((
              select round(avg(rating)::numeric, 2)
              from reviews
              where delivery_partner_id=$1
                and deleted_at is null
                and is_visible=true
                and status='published'
            ), 0),
            rating_count=(
              select count(*)::int
              from reviews
              where delivery_partner_id=$1
                and deleted_at is null
                and is_visible=true
                and status='published'
            ),
            updated_at=now()
        where id=$1
      `,
      [deliveryPartnerId],
    );
  }

  if (vendorUserId) {
    await client.query(
      `
        update profiles
        set rating_avg=coalesce((
              select round(avg(rating)::numeric, 2)
              from reviews
              where vendor_user_id=$1
                and deleted_at is null
                and is_visible=true
                and status='published'
            ), 0),
            rating_count=(
              select count(*)::int
              from reviews
              where vendor_user_id=$1
                and deleted_at is null
                and is_visible=true
                and status='published'
            ),
            updated_at=now()
        where id=$1
      `,
      [vendorUserId],
    );
  }
}
