import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";

async function isModerationEnabled() {
  const { rows } = await query("select is_enabled from feature_flags where key='community_moderation_enabled'");
  return rows[0]?.is_enabled === true;
}

function excerpt(body = "") {
  const text = String(body).replace(/\s+/g, " ").trim();
  return text.length > 150 ? `${text.slice(0, 147)}...` : text;
}

export async function listCommunityPosts({ page = 1, limit = 10, tag } = {}) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 25);
  const params = [safeLimit, (safePage - 1) * safeLimit];
  const tagClause = tag ? "and $3 = any(tags)" : "";
  if (tag) params.push(String(tag));
  const moderationClause = await isModerationEnabled()
    ? "and moderation_status = 'approved'"
    : "";

  const { rows } = await query(
    `
      select id, title, body, author_name, tags, image_url, like_count, created_at
      from community_posts
      where is_published = true
      ${moderationClause}
      ${tagClause}
      order by created_at desc
      limit $1 offset $2
    `,
    params,
  );

  return rows.map((post) => ({ ...post, excerpt: excerpt(post.body) }));
}

export async function likeCommunityPost(id) {
  const { rows } = await query(
    `update community_posts
     set like_count = like_count + 1
     where id = $1 and is_published = true
     returning like_count`,
    [id],
  );
  if (!rows.length) {
    throw new AppError("Community post not found.", 404, "COMMUNITY_POST_NOT_FOUND");
  }
  return rows[0].like_count;
}

export async function getCommunityPost(id) {
  const moderationClause = await isModerationEnabled()
    ? "and moderation_status = 'approved'"
    : "";
  const { rows } = await query(
    `
      select id, title, body, author_name, tags, image_url, created_at
      from community_posts
      where id=$1 and is_published=true
      ${moderationClause}
    `,
    [id],
  );
  if (!rows.length) {
    throw new AppError("Community post not found.", 404, "COMMUNITY_POST_NOT_FOUND");
  }
  return rows[0];
}
