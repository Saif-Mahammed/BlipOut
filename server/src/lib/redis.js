import Redis from "ioredis";
import { env } from "../config/env.js";

let redis = null;
let connectPromise = null;

function buildRedisOptions() {
  return {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    connectTimeout: env.redisConnectTimeoutMs,
  };
}

export function isRedisConfigured() {
  return Boolean(env.redisUrl);
}

export function getRedisClient() {
  if (!isRedisConfigured()) {
    return null;
  }

  if (!redis) {
    redis = new Redis(env.redisUrl, buildRedisOptions());
    redis.on("error", (error) => {
      console.error("[redis:error]", error.message);
    });
  }

  return redis;
}

export async function ensureRedisConnection() {
  const client = getRedisClient();

  if (!client) {
    return null;
  }

  if (client.status === "ready" || client.status === "connecting") {
    return client;
  }

  if (!connectPromise) {
    connectPromise = client.connect().finally(() => {
      connectPromise = null;
    });
  }

  await connectPromise;
  return client;
}

export async function pingRedis() {
  const client = await ensureRedisConnection();

  if (!client) {
    return {
      enabled: false,
      ready: false,
      status: "disabled",
    };
  }

  const pong = await client.ping();

  return {
    enabled: true,
    ready: pong === "PONG",
    status: client.status,
  };
}

export async function closeRedisConnection() {
  if (!redis) {
    return;
  }

  const client = redis;
  redis = null;
  connectPromise = null;
  await client.quit();
}
