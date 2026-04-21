import { AppError } from "../utils/app-error.js";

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
        stack: error.stack,
      }),
    );
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      requestId,
      message:
        statusCode >= 500
          ? "Something went wrong while processing the request."
          : error.message,
      details,
    },
  });
}
