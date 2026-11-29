import { env } from "../config/env.js";
import { ensureRedisConnection } from "../lib/redis.js";
import { AppError } from "../utils/app-error.js";

const memoryStore = new Map();

function buildRateLimitKey({ prefix, req, keyBy }) {
  const userId = req.auth?.profile?.id;
  const ipAddress = req.ip || req.headers["x-forwarded-for"] || "unknown";
  const customKey =
    typeof keyBy === "function" ? keyBy(req) : null;
  const suffix = customKey || (keyBy === "ip" || !userId ? ipAddress : userId);
  return `${env.redisPrefix}:ratelimit:${prefix}:${suffix}`;
}

async function incrementWithMemoryStore(key, windowMs) {
  const now = Date.now();
  const current = memoryStore.get(key);

  if (!current || current.expiresAt <= now) {
    const nextValue = {
      totalHits: 1,
      expiresAt: now + windowMs,
    };
    memoryStore.set(key, nextValue);
    return nextValue;
  }

  current.totalHits += 1;
  return current;
}

async function incrementWithRedis(key, windowMs, requireRedis) {
  const redis = await ensureRedisConnection();

  if (!redis) {
    if (requireRedis) {
      throw new AppError(
        "Redis is required for this rate limit.",
        503,
        "RATE_LIMIT_STORE_UNAVAILABLE",
      );
    }
    return incrementWithMemoryStore(key, windowMs);
  }

  const multi = redis.multi();
  multi.incr(key);
  multi.pttl(key);
  const [[, totalHits], [, ttl]] = await multi.exec();

  if (ttl < 0) {
    await redis.pexpire(key, windowMs);
  }

  return {
    totalHits: Number(totalHits),
    expiresAt: Date.now() + (ttl > 0 ? ttl : windowMs),
  };
}

export function createRateLimiter({
  prefix,
  windowMs = env.rateLimitWindowMs,
  max = env.rateLimitMax,
  keyBy = "user",
  keyGenerator = null,
  message = "Too many requests. Please slow down and try again shortly.",
  skip = null,
  requireRedis = false,
}) {
  return async function rateLimitMiddleware(req, res, next) {
    try {
      if (typeof skip === "function" && skip(req)) {
        next();
        return;
      }

      const key = buildRateLimitKey({ prefix, req, keyBy: keyGenerator || keyBy });
      const { totalHits, expiresAt } = await incrementWithRedis(key, windowMs, requireRedis);
      const remaining = Math.max(0, max - totalHits);

      const resetAt = new Date(expiresAt).toISOString();
      res.setHeader("X-RateLimit-Limit", max);
      res.setHeader("X-RateLimit-Remaining", remaining);
      res.setHeader("X-RateLimit-Reset", resetAt);
      res.setHeader("x-ratelimit-limit", max);
      res.setHeader("x-ratelimit-remaining", remaining);
      res.setHeader("x-ratelimit-reset", resetAt);

      if (totalHits > max) {
        throw new AppError(
          message,
          429,
          "RATE_LIMITED",
          {
            retryAt: new Date(expiresAt).toISOString(),
          },
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
