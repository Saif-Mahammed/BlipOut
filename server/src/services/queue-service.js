import crypto from "crypto";
import { env } from "../config/env.js";
import { ensureRedisConnection } from "../lib/redis.js";

function buildQueueKey(queueName) {
  return `${env.redisPrefix}:queue:${queueName}`;
}

export async function enqueueJob(queueName, payload) {
  const redis = await ensureRedisConnection();

  if (!redis) {
    return null;
  }

  const job = {
    id: crypto.randomUUID(),
    queueName,
    createdAt: new Date().toISOString(),
    payload,
  };

  await redis.rpush(buildQueueKey(queueName), JSON.stringify(job));

  return job;
}
