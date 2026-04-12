import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";
import { assertCondition } from "../utils/app-error.js";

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

export async function createReview(client, { actor, input }) {
  const businessConfig = await loadBusinessConfig(client);
  assertCondition(
    businessConfig.featureFlags[FEATURE_FLAGS.REVIEWS_ENABLED],
    "Reviews are currently disabled.",
    409,
    "REVIEWS_DISABLED"
  );

  const result = await client.query(
    `
      insert into reviews (
        user_id,
        order_id,
        store_id,
        product_id,
        delivery_partner_id,
        rating,
        comment,
        status,
        is_visible
      )
      values ($1, $2, $3, $4, $5, $6, $7, 'published', true)
      returning *
    `,
    [
      actor.profile.id,
      input.orderId ?? null,
      input.storeId ?? null,
      input.productId ?? null,
      input.deliveryPartnerId ?? null,
      input.rating,
      input.comment ?? null,
    ]
  );

  return result.rows[0];
}

export async function listReviews(client, filters = {}) {
  const result = await client.query(
    `
      select *
      from reviews
      where deleted_at is null
        and is_visible = true
        and ($1::uuid is null or store_id = $1)
        and ($2::uuid is null or product_id = $2)
        and ($3::uuid is null or delivery_partner_id = $3)
      order by created_at desc
    `,
    [filters.storeId ?? null, filters.productId ?? null, filters.deliveryPartnerId ?? null]
  );

  return result.rows;
}
