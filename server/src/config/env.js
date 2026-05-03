import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "../..");

const envCandidates = [
  path.join(serverRoot, ".env"),
  path.resolve(process.cwd(), "server/.env"),
  path.resolve(process.cwd(), ".env"),
];

let envLoaded = false;

const DEFAULT_LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:5432/blipout_local";

for (const candidate of envCandidates) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
    envLoaded = true;
    break;
  }
}

if (!envLoaded) {
  dotenv.config();
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  appVersion: process.env.npm_package_version || "0.0.0",
  host: process.env.HOST || "0.0.0.0",
  port: Number(process.env.PORT || 4000),
  appUrl: process.env.APP_URL || "http://localhost:5173",
  corsOrigins: String(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  trustProxy: process.env.TRUST_PROXY || "loopback",
  localDatabaseUrl: process.env.LOCAL_DATABASE_URL || DEFAULT_LOCAL_DATABASE_URL,
  databaseUrl:
    process.env.DATABASE_URL ||
    (process.env.NODE_ENV === "production"
      ? ""
      : process.env.LOCAL_DATABASE_URL || DEFAULT_LOCAL_DATABASE_URL),
  kindeIssuerUrl: process.env.KINDE_ISSUER_URL || "",
  kindeApiAudience: process.env.KINDE_API_AUDIENCE || "",
  authProvider: process.env.AUTH_PROVIDER || "kinde",
  authIssuerUrl:
    process.env.AUTH_ISSUER_URL || process.env.KINDE_ISSUER_URL || "",
  authAudience:
    process.env.AUTH_AUDIENCE || process.env.KINDE_API_AUDIENCE || "",
  authJwksUrl:
    process.env.AUTH_JWKS_URL ||
    (process.env.KINDE_ISSUER_URL
      ? `${process.env.KINDE_ISSUER_URL}/.well-known/jwks.json`
      : ""),
  localAuthJwtSecret: process.env.LOCAL_AUTH_JWT_SECRET || "",
  localAuthJwtExpiresIn: process.env.LOCAL_AUTH_JWT_EXPIRES_IN || "365d",
  enableDevAuthBypass: process.env.ENABLE_DEV_AUTH_BYPASS === "true",
  redisUrl: process.env.REDIS_URL || "",
  redisPrefix: process.env.REDIS_PREFIX || "blipout",
  redisConnectTimeoutMs: Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 5000),
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS || 30),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 120),
  rateLimitAuthMax: Number(process.env.RATE_LIMIT_AUTH_MAX || 10),
  rateLimitAiMax: Number(process.env.RATE_LIMIT_AI_MAX || 20),
  rateLimitPaymentMax: Number(process.env.RATE_LIMIT_PAYMENT_MAX || 5),
  rateLimitWalletMax: Number(process.env.RATE_LIMIT_WALLET_MAX || 20),
  shutdownGraceMs: Number(process.env.SHUTDOWN_GRACE_MS || 10000),
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
  groqApiKey: process.env.GROQ_API_KEY || "",
  groqModel: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || "",
  vapidEmail: process.env.VAPID_EMAIL || "mailto:hello@blipout.com",
  nominatimBaseUrl: process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org",
  nominatimUserAgent:
    process.env.NOMINATIM_USER_AGENT || "BlipOut/1.0 (https://blipout.com)",
  maxProofFileSizeMb: Number(process.env.MAX_PROOF_FILE_SIZE_MB || 5),
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || "",
  smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom: process.env.SMTP_FROM || "BlipOut <noreply@blipout.com>",
  otpExpiryMinutes: Number(process.env.OTP_EXPIRY_MINUTES || 10),
  adminPanelUsername: process.env.ADMIN_PANEL_USERNAME || "blipout",
  adminPanelPasswordHash: process.env.ADMIN_PANEL_PASSWORD_HASH || "",
  customerCareUsername: process.env.CUSTOMER_CARE_USERNAME || "care",
  customerCarePasswordHash: process.env.CUSTOMER_CARE_PASSWORD_HASH || "",
  customerCarePhone: process.env.CUSTOMER_CARE_PHONE || "7989228853",
  developerPortalUsername: process.env.DEVELOPER_PORTAL_USERNAME || "developer",
  developerPortalPasswordHash: process.env.DEVELOPER_PORTAL_PASSWORD_HASH || "",
  thelaSubscriptionAmountPaise: Number(
    process.env.THELA_SUBSCRIPTION_AMOUNT_PAISE || 9900,
  ),
  storeOnboardingAmountPaise: Number(
    process.env.STORE_ONBOARDING_AMOUNT_PAISE || 49900,
  ),
};

if (env.enableDevAuthBypass && env.nodeEnv === "production") {
  throw new Error("ENABLE_DEV_AUTH_BYPASS must be false in production.");
}

export function assertServerEnv() {
  if (!env.databaseUrl) {
    throw new Error(
      "DATABASE_URL is required in production. For local development, start Postgres on 127.0.0.1:5432 or set LOCAL_DATABASE_URL / DATABASE_URL in server/.env.",
    );
  }

  if (
    env.nodeEnv === "production" &&
    !env.enableDevAuthBypass &&
    env.authProvider === "local" &&
    !env.localAuthJwtSecret
  ) {
    throw new Error(
      "LOCAL_AUTH_JWT_SECRET is required when AUTH_PROVIDER=local in production.",
    );
  }

  if (
    env.nodeEnv === "production" &&
    !env.enableDevAuthBypass &&
    env.authProvider !== "placeholder" &&
    env.authProvider !== "local" &&
    (!env.authIssuerUrl || !env.authJwksUrl)
  ) {
    throw new Error(
      "Auth provider configuration is incomplete. Set AUTH_PROVIDER / AUTH_ISSUER_URL / AUTH_JWKS_URL (or the Kinde equivalents) before starting production.",
    );
  }
}
