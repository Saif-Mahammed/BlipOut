import { FEATURE_FLAGS } from "../config/constants.js";
import { query } from "../db/pool.js";
import { ensureRedisConnection } from "../lib/redis.js";

const MAX_HISTORY_ITEMS = 8;
const CONTEXT_TTL_SECONDS = 60 * 60 * 6;

async function isAiContextEnabled() {
  const { rows } = await query("select is_enabled from feature_flags where key = $1", [
    FEATURE_FLAGS.AI_CONTEXT_REDIS_ENABLED,
  ]);
  return rows[0]?.is_enabled === true;
}

function contextKey(profileId, role) {
  return `ai_context:${role}:${profileId}`;
}

export async function loadAssistantContext({ profileId, role }) {
  if (!profileId || !(await isAiContextEnabled())) return [];
  const redis = await ensureRedisConnection();
  if (!redis) return [];
  const raw = await redis.get(contextKey(profileId, role));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

export async function saveAssistantContext({ profileId, role, message, reply }) {
  if (!profileId || !(await isAiContextEnabled())) return;
  const redis = await ensureRedisConnection();
  if (!redis) return;
  const existing = await loadAssistantContext({ profileId, role });
  const next = [
    ...existing,
    {
      at: new Date().toISOString(),
      message: String(message || "").slice(0, 500),
      reply: String(reply || "").slice(0, 500),
    },
  ].slice(-MAX_HISTORY_ITEMS);
  await redis.set(contextKey(profileId, role), JSON.stringify(next), "EX", CONTEXT_TTL_SECONDS);
}
