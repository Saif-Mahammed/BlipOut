import express from "express";
import helmet from "helmet";
import path from "path";
import cors from "cors";
import { getLivenessStatus, getReadinessStatus } from "./services/health-service.js";
import apiRoutes from "./routes/index.js";
import publicRoutes from "./routes/public-routes.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { attachRequestContext } from "./middleware/request-context.js";
import { requestLogger } from "./middleware/request-logger.js";
import { createRateLimiter } from "./middleware/rate-limit.js";
import { env } from "./config/env.js";

const app = express();

const allowedOrigins = [
  env.appUrl,
  ...env.corsOrigins,
  "https://www.blipout.com",
  "https://blipout.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
].filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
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
    "x-dev-role",
    "x-dev-user",
    "x-dev-user-id",
    "x-dev-email",
    "x-dev-name",
    "x-dev-auth",
    "x-requested-with",
  ],
};

app.disable("x-powered-by");
app.set("trust proxy", env.trustProxy);
app.use(attachRequestContext);
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(helmet());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);
app.use(
  "/uploads",
  express.static(path.resolve("server/uploads"), {
    maxAge: "1d",
  }),
);
app.use(
  "/api",
  createRateLimiter({
    prefix: "api",
    skip: (req) => req.path === "/health" || req.path === "/readiness",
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

app.use("/api/v1/public", publicRoutes);
app.use("/api/v1", requireAuth, apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
