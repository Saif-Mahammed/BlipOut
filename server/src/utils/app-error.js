export class AppError extends Error {
  constructor(message, statusCode = 400, code = "APP_ERROR", details = null) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function assertCondition(condition, message, statusCode, code, details) {
  if (!condition) {
    throw new AppError(message, statusCode, code, details);
  }
}
