import { AppError } from "../utils/app-error.js";
import { query } from "../db/pool.js";
import { recordOperationsIncident, redactOperationsText } from "../services/operations-incident-service.js";
import { notifyCriticalErrorTelegram } from "../services/alert-service.js";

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
        path: req.path,
        statusCode,
        code,
        message: redactOperationsText(error.message),
        stack: redactOperationsText(error.stack),
      }),
    );
    query(
      `insert into app_error_events (request_id, method, path, status_code, code, message, stack)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [requestId, req.method, req.path, statusCode, code, redactOperationsText(error.message), redactOperationsText(error.stack)],
    ).catch(() => {});
    recordOperationsIncident({
      source: "http_api",
      severity: "critical",
      code,
      title: `${req.method} ${req.path} failed`,
      summary: error.message,
      details: { method: req.method, path: req.path, requestId },
    }).catch(() => {});
    notifyCriticalErrorTelegram({
      source: "http_api", code, message: error.message, method: req.method,
      path: req.path, requestId,
    }).catch((alertError) => {
      console.error("[error-handler:telegram-alert]", alertError?.code || "TELEGRAM_ALERT_FAILED");
    });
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
