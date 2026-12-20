import express from "express";
import compression from "compression";
import helmet from "helmet";
import path from "path";
import cors from "cors";
import cookieParser from "cookie-parser";
import { createHash } from "crypto";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import adminPanel from "./admin/index.js";
import { requireAdminPortalIpAllowlist } from "./admin/ip-allowlist.js";
import customerCarePanel from "./customer-care/index.js";
import developerPanel from "./developer/index.js";
import razorpayWebhook, { handleRazorpayWebhook, razorpayWebhookLimiter } from "./routes/razorpay-webhook.js";
import { receiveTelegramUpdate } from "./controllers/telegram-webhook-controller.js";
import { getLivenessStatus, getReadinessStatus } from "./services/health-service.js";
import apiRoutes from "./routes/index.js";
import adminRoutes from "./routes/admin-routes.js";
import authRoutes from "./routes/auth-routes.js";
import { verifyWidgetOtp } from "./controllers/auth-controller.js";
import publicRoutes from "./routes/public-routes.js";
import waitlistRoutes from "./routes/waitlist-routes.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { attachRequestContext } from "./middleware/request-context.js";
import { requestLogger } from "./middleware/request-logger.js";
import { createRateLimiter } from "./middleware/rate-limit.js";
import { asyncHandler } from "./utils/async-handler.js";
import { attachLanguage } from "./middleware/language.js";
import { enforcePlatformEnabled } from "./middleware/platform-lockdown.js";
import { env } from "./config/env.js";

const app = express();
const adminPanelHtml = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "admin/panel.html"),
  "utf-8",
);
const adminPanelScriptHashes = [...adminPanelHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
  ([, script]) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`,
);
const customerCarePanelHtml = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "customer-care/panel.html"),
  "utf-8",
);
const customerCarePanelScriptHashes = [
  ...customerCarePanelHtml.matchAll(/<script>([\s\S]*?)<\/script>/g),
].map(([, script]) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`);
const developerPanelHtml = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "developer/panel.html"),
  "utf-8",
);
const developerPanelScriptHashes = [
  ...developerPanelHtml.matchAll(/<script>([\s\S]*?)<\/script>/g),
].map(([, script]) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`);

const allowedOrigins = [
  env.appUrl,
  ...env.corsOrigins,
  "https://api.blipout.tech",
  "https://www.blipout.com",
  "https://blipout.com",
  "http://blipout.com",
  "http://www.blipout.com",
  "https://blipout.com",
  "https://driver.blipout.com",
  ...(env.nodeEnv === "production"
    ? []
    : ["http://localhost:5173", "http://127.0.0.1:5173"]),
].filter(Boolean);

function isAllowedOrigin(origin) {
  if (allowedOrigins.includes(origin)) {
    return true;
  }

  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Accept",
    "Accept-Language",
    "Idempotency-Key",
    "x-idempotency-key",
    "x-requested-with",
    ...(env.nodeEnv !== "production"
      ? ["x-dev-role", "x-dev-user", "x-dev-user-id", "x-dev-email", "x-dev-name", "x-dev-auth"]
      : []),
  ],
};

function noStorePortalResponses(req, res, next) {
  delete req.headers["if-none-match"];
  delete req.headers["if-modified-since"];
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
}

function sendPortalHtml(res, html) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.send(html);
}

app.disable("x-powered-by");
app.set("trust proxy", env.trustProxy);
app.use(compression());
app.use(attachRequestContext);
app.use(attachLanguage);
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(
  helmet({
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    permittedCrossDomainPolicies: { permittedPolicies: "none" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy: {
      directives: {
        "connect-src": [
          "'self'",
          "https://api.blipout.tech",
          "https://maps.googleapis.com",
          "https://maps.gstatic.com",
          "https://api.razorpay.com",
          "https://*.razorpay.com",
          "https://checkout.razorpay.com",
          "https://lumberjack.razorpay.com",
        ],
        "script-src": [
          "'self'",
          "https://cdn.jsdelivr.net",
          "https://checkout.razorpay.com",
          "https://*.razorpay.com",
          "https://maps.googleapis.com",
          ...adminPanelScriptHashes,
          ...customerCarePanelScriptHashes,
          ...developerPanelScriptHashes,
        ],
        "style-src": [
          "'self'",
          "'unsafe-inline'",
          "https://fonts.googleapis.com",
          "https://cdn.jsdelivr.net",
        ],
        "font-src": [
          "'self'",
          "data:",
          "https://fonts.gstatic.com",
          "https://cdn.jsdelivr.net",
        ],
        "img-src": [
          "'self'",
          "data:",
          "https://api.blipout.tech",
          "https://images.unsplash.com",
          "https://maps.gstatic.com",
          "https://maps.googleapis.com",
        ],
        "frame-src": ["https://api.razorpay.com", "https://checkout.razorpay.com", "https://*.razorpay.com", "https://www.openstreetmap.org"],
        "script-src-attr": ["'unsafe-inline'"],
        "report-uri": ["/api/v1/public/csp-report"],
      },
    },
  }),
);
app.use((req, res, next) => {
  res.setHeader(
    "Permissions-Policy",
    'camera=(self), microphone=(self), geolocation=(self), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com"), usb=()',
  );
  next();
});
app.post("/webhooks/telegram", express.json({ limit: "20kb" }), asyncHandler(receiveTelegramUpdate));
app.use("/webhooks", express.raw({ type: "application/json", limit: "512kb" }), razorpayWebhook);
app.post("/api/razorpay/webhook", express.raw({ type: "application/json", limit: "512kb" }), razorpayWebhookLimiter, handleRazorpayWebhook);
// Vision and thela routes handle their own body parsing (for images); skip global parser for them
app.use((req, _res, next) => {
  if (
    req.path.startsWith("/api/v1/vision") ||
    req.path.startsWith("/api/v1/vendor/ai-scan") ||
    req.path.startsWith("/api/v1/thela")
  ) {
    return next();
  }
  express.json({ limit: "100kb" })(req, _res, next);
});
app.use(cookieParser());
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(requestLogger);
app.use(
  "/uploads",
  express.static(path.resolve("server/uploads"), {
    maxAge: "1d",
  }),
);
// Fallback for missing upload files — serve a clean SVG placeholder instead of 404
app.use("/uploads", (req, res) => {
  res.setHeader("Content-Type", "image/svg+xml");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" rx="16" fill="#f1eeff"/><text x="50%" y="48%" dominant-baseline="middle" text-anchor="middle" font-family="Arial,sans-serif" font-size="18" font-weight="600" fill="#6c5ce7">BlipOut</text><text x="50%" y="62%" dominant-baseline="middle" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#a09bbf">Image not available</text></svg>`);
});
app.use(
  "/api",
  createRateLimiter({
    prefix: "api",
    max: env.rateLimitApiMax,
    skip: (req) =>
      req.path === "/health" ||
      req.path === "/readiness" ||
      ["GET", "HEAD", "OPTIONS"].includes(req.method),
  }),
);

app.get("/", (req, res) => {
  res.json({
    success: true,
    data: {
      service: "BlipOut API",
      status: "online",
      health: "/api/health",
      version: "v1",
    },
  });
});

app.get("/api", (req, res) => {
  res.json({
    success: true,
    data: {
      service: "BlipOut API",
      health: "/api/health",
      publicBase: "/api/v1/public",
      protectedBase: "/api/v1",
    },
  });
});

app.get("/api/health", async (req, res, next) => {
  try {
    res.json({ success: true, data: await getLivenessStatus() });
  } catch (error) {
    next(error);
  }
});

app.get("/api/readiness", async (req, res, next) => {
  try {
    const readiness = await getReadinessStatus();
    res.status(readiness.ready ? 200 : 503).json({
      success: readiness.ready,
      data: readiness,
    });
  } catch (error) {
    next(error);
  }
});

app.use(["/blipout-admin", "/blipout-admin/api"], requireAdminPortalIpAllowlist);
app.use("/blipout-admin/api", noStorePortalResponses, adminPanel);
app.get(["/blipout-admin", "/blipout-admin/panel"], (req, res) => {
  sendPortalHtml(res, adminPanelHtml);
});

app.use(["/customer-care", "/customer-care/api"], requireAdminPortalIpAllowlist);
app.use("/customer-care/api", noStorePortalResponses, customerCarePanel);
app.get(["/customer-care", "/customer-care/panel"], (req, res) => {
  sendPortalHtml(res, customerCarePanelHtml);
});

app.use(["/developer-portal", "/developer-portal/api"], requireAdminPortalIpAllowlist);
app.use("/developer-portal/api", noStorePortalResponses, developerPanel);
app.get(["/developer-portal", "/developer-portal/panel"], (req, res) => {
  sendPortalHtml(res, developerPanelHtml);
});

app.use(enforcePlatformEnabled);
app.post(
  "/api/auth/verify-widget-otp",
  createRateLimiter({
    prefix: "msg91-widget-otp",
    max: env.rateLimitAuthMax,
    windowMs: 15 * 60 * 1000,
    keyBy: "ip",
    requireRedis: env.nodeEnv === "production",
  }),
  asyncHandler(verifyWidgetOtp),
);
app.use("/api/v1/public", publicRoutes);
app.use("/api/waitlist", waitlistRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/admin", requireAuth, adminRoutes);
app.use("/api/v1", requireAuth, apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
