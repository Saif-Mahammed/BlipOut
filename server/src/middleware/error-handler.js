import { AppError } from "../utils/app-error.js";
import { query } from "../db/pool.js";
import { recordOperationsIncident } from "../services/operations-incident-service.js";

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = error instanceof AppError ? error.statusCode : 500;
  const code = error instanceof AppError ? error.code : "INTERNAL_SERVER_ERROR";
  const requestId = req.context?.requestId ?? null;

  const details =
    error instanceof AppError
      ? error.details
      : process.env.NODE_ENV === "production"
        ? null
        : { message: error.message };

  if (statusCode >= 500) {
    console.error(
      JSON.stringify({
        type: "error",
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode,
        code,
        message: error.message,
        details: error instanceof AppError ? error.details : null,
        stack: error.stack,
      }),
    );
    query(
      `insert into app_error_events (request_id, method, path, status_code, code, message, stack)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [requestId, req.method, req.originalUrl, statusCode, code, error.message, error.stack],
    ).catch(() => {});
    recordOperationsIncident({
      source: "http_api",
      severity: "critical",
      code,
      title: `${req.method} ${req.path} failed`,
      summary: error.message,
      details: { method: req.method, path: req.path, requestId },
    }).catch(() => {});
  }

  const message =
    error instanceof AppError && String(code || "").startsWith("WHATSAPP_")
      ? error.message
      : statusCode >= 500
        ? "Something went wrong while processing the request."
        : error.message;

  return res.status(statusCode).json({
    success: false,
    error: message,
    code,
    requestId,
    ...(details ? { details } : {}),
  });
}
