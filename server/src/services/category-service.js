import { FEATURE_FLAGS } from "../config/constants.js";
import { loadBusinessConfig } from "./config-service.js";

export async function listPublicCategories(client) {
  const businessConfig = await loadBusinessConfig(client);

  if (!businessConfig.featureFlags[FEATURE_FLAGS.PRODUCT_CATEGORIES_ENABLED]) {
    return [];
  }

  const result = await client.query(
    `
      select id, name, slug, parent_id, icon_emoji
      from categories
      where coalesce(is_active, true) = true
      order by name asc
    `,
  );

  return result.rows;
}
