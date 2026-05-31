import { FEATURE_FLAGS } from "../config/constants.js";
import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

async function assertSmartSearchEnabled() {
  const { rows } = await query("select is_enabled from feature_flags where key=$1", [
    FEATURE_FLAGS.SMART_SEARCH_ENABLED,
  ]);
  if (!rows[0]?.is_enabled) {
    throw new AppError("Smart search is not enabled yet.", 404, "SMART_SEARCH_DISABLED");
  }
}

export async function searchPublicCatalog({ q, limit = 8 }) {
  await assertSmartSearchEnabled();
  const term = String(q || "").trim();
  const safeLimit = Math.min(Math.max(Number(limit || 8), 1), 20);

  if (term.length < 2) {
    return { products: [], stores: [] };
  }

  const [productResult, storeResult] = await Promise.all([
    query(
      `
        select
          p.id,
          p.name,
          p.price,
          p.compare_price,
          p.image_url,
          p.stock_qty,
          p.unit,
          s.id as store_id,
          s.business_name as store_name,
          s.locality_name
        from products p
        join stores s on s.id = p.store_id and s.deleted_at is null
        where p.deleted_at is null
          and p.is_active = true
          and s.is_active = true
          and (
            p.search_vector @@ plainto_tsquery('english', $1)
            or p.name ilike '%' || $1 || '%'
            or coalesce(p.sku, '') ilike '%' || $1 || '%'
            or coalesce(p.barcode, '') ilike '%' || $1 || '%'
          )
        order by ts_rank_cd(p.search_vector, plainto_tsquery('english', $1)) desc, p.updated_at desc
        limit $2
      `,
      [term, safeLimit],
    ),
    query(
      `
        select id, business_name, description, locality_name, city, rating_avg, logo_url, banner_url
        from stores
        where deleted_at is null
          and is_active = true
          and (
            business_name ilike '%' || $1 || '%'
            or coalesce(description, '') ilike '%' || $1 || '%'
            or coalesce(locality_name, '') ilike '%' || $1 || '%'
          )
        order by rating_avg desc nulls last, updated_at desc
        limit $2
      `,
      [term, safeLimit],
    ),
  ]);

  return { products: productResult.rows, stores: storeResult.rows };
}
