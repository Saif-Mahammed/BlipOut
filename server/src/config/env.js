import dotenv from "dotenv";
import fs from "fs";
import crypto from "crypto";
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
const runtimeLocalJwtSecret =
  process.env.NODE_ENV === "production" ? "" : crypto.randomBytes(32).toString("hex");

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

const readRevisionFile = () => {
  try {
    const candidates = [
      path.join(serverRoot, "..", "REVISION"),
      path.join(process.cwd(), "REVISION"),
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        const value = fs.readFileSync(file, "utf8").trim();
        if (value) return value;
      }
    }
  } catch {
    return "";
  }
  return "";
};

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  appVersion: process.env.npm_package_version || "0.0.0",
  appRevision:
    process.env.APP_REVISION ||
    process.env.BUILD_REVISION ||
    process.env.GIT_COMMIT ||
    readRevisionFile() ||
    "unknown",
  whatsappOtpRequired: process.env.WHATSAPP_OTP_REQUIRED === "true",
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
  databaseSslCaFile: process.env.DATABASE_SSL_CA_FILE || "",
  databaseSslServername: process.env.DATABASE_SSL_SERVERNAME || "",
  authProvider: process.env.AUTH_PROVIDER || "local",
  localAuthJwtSecret:
    process.env.LOCAL_AUTH_JWT_SECRET ||
    runtimeLocalJwtSecret,
  localAuthJwtSecretPrevious: process.env.LOCAL_AUTH_JWT_SECRET_PREVIOUS || "",
  localAuthJwtExpiresIn: process.env.LOCAL_AUTH_JWT_EXPIRES_IN || "14d",
  localDevSeedPassword:
    process.env.LOCAL_DEV_SEED_PASSWORD ||
    (process.env.NODE_ENV === "production" ? "" : "BlipOutLocal123"),
  authCookieName: process.env.AUTH_COOKIE_NAME || "blipout_session",
  enableDevAuthBypass: process.env.ENABLE_DEV_AUTH_BYPASS === "true",
  captchaEnabled: process.env.CAPTCHA_ENABLED === "true",
  turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY || "",
  redisUrl: process.env.REDIS_URL || "",
  redisPrefix: process.env.REDIS_PREFIX || "blipout",
  redisConnectTimeoutMs: Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 5000),
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS || 30),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 120),
  rateLimitApiMax: Number(process.env.RATE_LIMIT_API_MAX || 600),
  rateLimitAuthMax: Number(process.env.RATE_LIMIT_AUTH_MAX || 10),
  rateLimitAiMax: Number(process.env.RATE_LIMIT_AI_MAX || 20),
  rateLimitPaymentMax: Number(process.env.RATE_LIMIT_PAYMENT_MAX || 5),
  rateLimitWalletMax: Number(process.env.RATE_LIMIT_WALLET_MAX || 20),
  shutdownGraceMs: Number(process.env.SHUTDOWN_GRACE_MS || 10000),
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  groqApiKey: process.env.GROQ_API_KEY || "",
  groqModel: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
  elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || "",
  elevenlabsVoiceId: process.env.ELEVENLABS_VOICE_ID || "cgSgspJ2msm6clMCkdW9",
  elevenlabsModelId: process.env.ELEVENLABS_MODEL_ID || "",
  proDiscoveryPricePaise: Number(process.env.PRO_DISCOVERY_PRICE_PAISE || 49900),
  supportTicketSlaHours: Number(process.env.SUPPORT_TICKET_SLA_HOURS || 48),
  aiAutoKycApproval: process.env.AI_AUTO_KYC_APPROVAL === "true",
  aiAutoResolveTickets: process.env.AI_AUTO_RESOLVE_TICKETS === "true",
  aiAutoRefundMaxPaise: Number(process.env.AI_AUTO_REFUND_MAX_PAISE || 50000),
  grievanceOfficerName: process.env.GRIEVANCE_OFFICER_NAME || "",
  grievanceOfficerDesignation: process.env.GRIEVANCE_OFFICER_DESIGNATION || "",
  grievanceOfficerEmail: process.env.GRIEVANCE_OFFICER_EMAIL || "",
  grievanceOfficerPhone: process.env.GRIEVANCE_OFFICER_PHONE || "",
  razorpayRouteAutoOnboard: process.env.RAZORPAY_ROUTE_AUTO_ONBOARD === "true",
  razorpayRouteCategory: process.env.RAZORPAY_ROUTE_CATEGORY || "",
  razorpayRouteSubcategory: process.env.RAZORPAY_ROUTE_SUBCATEGORY || "",
  googleTranslateApiKey: process.env.GOOGLE_TRANSLATE_API_KEY || "",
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
  signupPhoneOtpRequired: process.env.SIGNUP_PHONE_OTP_REQUIRED === "true",
  adminPanelUsername: process.env.ADMIN_PANEL_USERNAME || "blipout",
  adminPanelPasswordHash: process.env.ADMIN_PANEL_PASSWORD_HASH || "",
  adminTotpSecret: process.env.ADMIN_TOTP_SECRET || "",
  adminPhone: process.env.ADMIN_PHONE || "",
  adminEmail: process.env.ADMIN_EMAIL || "",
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
  msg91AuthKey: process.env.MSG91_AUTHKEY || process.env.MSG91_AUTH_KEY || "",
  msg91WidgetId: process.env.MSG91_WIDGET_ID || "",
  msg91WidgetTokenAuth: process.env.MSG91_TOKEN_AUTH || process.env.MSG91_WIDGET_TOKEN_AUTH || "",
  msg91WhatsAppSender: process.env.MSG91_WHATSAPP_SENDER || "",
  msg91WhatsAppOtpTemplateId: process.env.MSG91_WHATSAPP_OTP_TEMPLATE_ID || "",
  msg91WhatsAppOrderConfirmedTemplateId:
    process.env.MSG91_WHATSAPP_ORDER_CONFIRMED_TEMPLATE_ID || "",
  msg91WhatsAppOrderStatusTemplateId:
    process.env.MSG91_WHATSAPP_ORDER_STATUS_TEMPLATE_ID || "",
  msg91WhatsAppInvoiceTemplateId:
    process.env.MSG91_WHATSAPP_INVOICE_TEMPLATE_ID || "",
  msg91WhatsAppWalletTopupTemplateId:
    process.env.MSG91_WHATSAPP_WALLET_TOPUP_TEMPLATE_ID || "",
  msg91WhatsAppNamespace: process.env.MSG91_WHATSAPP_NAMESPACE || "",
  msg91WhatsAppBaseUrl:
    process.env.MSG91_WHATSAPP_BASE_URL ||
    "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
  msg91WhatsAppTimeoutMs: Number(process.env.MSG91_WHATSAPP_TIMEOUT_MS || 3500),
  msg91WhatsAppRetries: Number(process.env.MSG91_WHATSAPP_RETRIES || 1),
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
  telegramAdminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID || "",
  telegramSupportChatIds: String(process.env.TELEGRAM_SUPPORT_CHAT_IDS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean),
  telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || "",
};

if (env.enableDevAuthBypass) {
  console.warn(
    `[startup-warning] ENABLE_DEV_AUTH_BYPASS=true in NODE_ENV=${env.nodeEnv}. Use this only for intentional local development.`,
  );
}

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

  if (env.nodeEnv === "production" && env.authProvider !== "local") {
    throw new Error(
      "AUTH_PROVIDER must be local in production. BlipOut production auth is issued by the VPS backend only.",
    );
  }
}

const REQUIRED_IN_PRODUCTION = [
  "DATABASE_URL",
  "LOCAL_AUTH_JWT_SECRET",
  "REDIS_URL",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "MSG91_WIDGET_ID",
  "GEMINI_API_KEY",
  "OPENAI_API_KEY",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_ADMIN_CHAT_ID",
  "TELEGRAM_WEBHOOK_SECRET",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
];

if (env.nodeEnv === "production") {
  if (!env.razorpayWebhookSecret) {
    console.warn(
      "[startup] RAZORPAY_WEBHOOK_SECRET is not set — wallet webhook credits will fail.",
    );
  }

  const missing = REQUIRED_IN_PRODUCTION.filter((key) => !process.env[key]);
  if (!(process.env.MSG91_AUTHKEY || process.env.MSG91_AUTH_KEY)) missing.push("MSG91_AUTHKEY");
  if (!(process.env.MSG91_TOKEN_AUTH || process.env.MSG91_WIDGET_TOKEN_AUTH)) missing.push("MSG91_TOKEN_AUTH");
  for (const key of ["DELIVERY_OTP_ENCRYPTION_KEY", "SELLER_KYC_ENCRYPTION_KEY"]) {
    if (!/^[a-f0-9]{64}$/i.test(process.env[key] || "")) missing.push(`${key} (64 hex characters)`);
  }
  if (!process.env.ADMIN_PHONE && !process.env.ADMIN_EMAIL) {
    missing.push("ADMIN_PHONE or ADMIN_EMAIL");
  }
  if (env.signupPhoneOtpRequired && !env.msg91WidgetId) {
    missing.push(
      ...["MSG91_WHATSAPP_SENDER", "MSG91_WHATSAPP_OTP_TEMPLATE_ID"]
        .filter((key) => !process.env[key]),
    );
  }
  if (missing.length > 0) {
    console.error(`[STARTUP] Missing required environment variables: ${missing.join(", ")}`);
    process.exit(1);
  }

  if (!/^[A-Za-z0-9_-]{1,256}$/.test(env.telegramWebhookSecret)) {
    console.error("[STARTUP] TELEGRAM_WEBHOOK_SECRET must be 1–256 letters, numbers, underscores, or hyphens.");
    process.exit(1);
  }

  if (
    process.env.MSG91_WHATSAPP_OTP_TEMPLATE_ID &&
    !/^[A-Za-z0-9_-]{1,128}$/.test(process.env.MSG91_WHATSAPP_OTP_TEMPLATE_ID)
  ) {
    console.error("[STARTUP] MSG91_WHATSAPP_OTP_TEMPLATE_ID must be 1–128 letters, numbers, underscores, or hyphens.");
    process.exit(1);
  }
  if (process.env.MSG91_WIDGET_ID && !/^[A-Za-z0-9_-]{1,128}$/.test(process.env.MSG91_WIDGET_ID)) {
    console.error("[STARTUP] MSG91_WIDGET_ID must be 1–128 letters, numbers, underscores, or hyphens.");
    process.exit(1);
  }
}
