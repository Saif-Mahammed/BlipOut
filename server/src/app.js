import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import path from "path";
import apiRoutes from "./routes/index.js";
import publicRoutes from "./routes/public-routes.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error-handler.js";
import { env } from "./config/env.js";

const app = express();

app.use(
  cors({
    origin: [env.appUrl, "http://localhost:5173"],
    credentials: true,
  })
);
app.use(helmet());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));
app.use(
  "/uploads",
  express.static(path.resolve("server/uploads"), {
    maxAge: "1d",
  })
);

app.get("/api/health", (req, res) => {
  res.json({ success: true, data: { status: "ok" } });
});

app.use("/api/v1/public", publicRoutes);
app.use("/api/v1", requireAuth, apiRoutes);
app.use(errorHandler);

export default app;
