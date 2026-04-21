import { env } from "../config/env.js";
import { ensureRedisConnection } from "../lib/redis.js";

function buildCacheKey(key) {
  return `${env.redisPrefix}:cache:${key}`;
}

export async function getCachedJson(key) {
  const redis = await ensureRedisConnection();

  if (!redis) {
    return null;
  }

  const cached = await redis.get(buildCacheKey(key));

  if (!cached) {
    return null;
  }

  return JSON.parse(cached);
}

export async function setCachedJson(key, value, ttlSeconds = env.cacheTtlSeconds) {
  const redis = await ensureRedisConnection();

  if (!redis) {
    return;
  }

  await redis.set(buildCacheKey(key), JSON.stringify(value), "EX", ttlSeconds);
}

export async function deleteCachedJson(key) {
  const redis = await ensureRedisConnection();

  if (!redis) {
    return;
  }

  await redis.del(buildCacheKey(key));
}
