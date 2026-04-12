import { AppError } from "../utils/app-error.js";

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = error instanceof AppError ? error.statusCode : 500;
  const code = error instanceof AppError ? error.code : "INTERNAL_SERVER_ERROR";

  if (statusCode >= 500) {
    console.error(error);
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message:
        statusCode >= 500
          ? "Something went wrong while processing the request."
          : error.message,
      details: error instanceof AppError ? error.details : null,
    },
  });
}
