import { query } from "../db/pool.js";
import { AppError } from "../utils/app-error.js";
import { moderateContentWithAi } from "./ai-service.js";
import { sendOperationsAlert } from "./alert-service.js";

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

export async function createCommunityPost({ title, body, authorName, tags = [] }) {
  const cleanTitle = String(title || "").trim().slice(0, 200);
  const cleanBody = String(body || "").trim().slice(0, 5000);
  const cleanAuthor = String(authorName || "BlipOut User").trim().slice(0, 100);
  const cleanTags = Array.isArray(tags) ? tags.map((t) => String(t).trim().toLowerCase().slice(0, 40)).filter(Boolean).slice(0, 8) : [];

  if (!cleanTitle) throw new AppError("Post title is required.", 400, "VALIDATION_ERROR");
  if (!cleanBody) throw new AppError("Post content is required.", 400, "VALIDATION_ERROR");

  const moderationEnabled = await isModerationEnabled();
  let moderationStatus = "approved";
  let isPublished = true;
  let moderationReason = null;

  if (moderationEnabled) {
    const mod = await moderateContentWithAi({ title: cleanTitle, body: cleanBody, type: "community_post" });
    moderationStatus = mod.decision;
    isPublished = mod.decision === "approved";
    moderationReason = mod.reason;
    if (mod.decision === "rejected" || mod.decision === "pending") {
      void sendOperationsAlert(
        `AI moderation (${mod.decision}) on community post "${cleanTitle}": ${mod.reason}`,
        { eventKey: `community-mod:${cleanTitle.slice(0, 40)}`, severity: mod.decision === "rejected" ? "warning" : "info" },
      ).catch(() => null);
    }
  }

  const { rows } = await query(
    `insert into community_posts (title, body, author_name, tags, is_published, moderation_status)
     values ($1, $2, $3, $4, $5, $6)
     returning id, title, author_name, tags, is_published, moderation_status, created_at`,
    [cleanTitle, cleanBody, cleanAuthor, cleanTags, isPublished, moderationStatus],
  );
  return { ...rows[0], moderated: moderationEnabled, moderationReason };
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
