import { env } from "../config/env.js";
import { getAuthReadiness } from "../auth/resolve-auth.js";
import { verifyDatabaseConnection } from "../db/pool.js";
import { pingRedis } from "../lib/redis.js";

async function checkDatabase() {
  try {
    await verifyDatabaseConnection();
    return { ready: true, status: "ok" };
  } catch (error) {
    return {
      ready: false,
      status: "error",
      message: error.message,
    };
  }
}

async function checkRedis() {
  try {
    return await pingRedis();
  } catch (error) {
    return {
      enabled: true,
      ready: false,
      status: "error",
      message: error.message,
    };
  }
}

export async function getLivenessStatus() {
  return {
    service: "BlipOut API",
    status: "ok",
    environment: env.nodeEnv,
    version: env.appVersion,
    revision: env.appRevision,
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    timestamp: new Date().toISOString(),
  };
}

export async function getReadinessStatus() {
  const [database, redis] = await Promise.all([checkDatabase(), checkRedis()]);
  const auth = getAuthReadiness();
  const whatsappConfigured = Boolean(
    env.msg91AuthKey &&
      env.msg91WhatsAppSender &&
      env.msg91WhatsAppOtpTemplateId,
  );
  const whatsapp = {
    configured: whatsappConfigured,
    optional: !env.whatsappOtpRequired,
    status: whatsappConfigured
      ? "configured"
      : env.whatsappOtpRequired
        ? "missing_required"
        : "optional_unconfigured",
    senderConfigured: Boolean(env.msg91WhatsAppSender),
    otpTemplateConfigured: Boolean(env.msg91WhatsAppOtpTemplateId),
  };
  const authReady =
    env.enableDevAuthBypass || auth.provider === "placeholder"
      ? true
      : auth.provider === "local"
        ? Boolean(auth.local?.configured)
        : Boolean(auth.jwt?.configured);

  const redisReady = redis.enabled ? redis.ready : true;
  const whatsappReady = whatsappConfigured || !env.whatsappOtpRequired;
  const ready = database.ready && redisReady && authReady && whatsappReady;

  return {
    ready,
    revision: env.appRevision,
    checks: {
      database,
      redis,
      auth: {
        ready: authReady,
        ...auth,
      },
      whatsapp,
      operationsAlerts: {
        telegramConfigured: Boolean(env.telegramBotToken && env.telegramAdminChatId),
        geminiConfigured: Boolean(env.geminiApiKey),
      },
    },
    timestamp: new Date().toISOString(),
  };
}
