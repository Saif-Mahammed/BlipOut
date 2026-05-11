import crypto from "crypto";

export function attachRequestContext(req, res, next) {
  const requestId = String(req.headers["x-request-id"] || crypto.randomUUID());
  const startedAt = process.hrtime.bigint();

  req.context = {
    requestId,
    startedAt,
  };

  res.setHeader("X-Request-Id", requestId);
  res.setHeader("x-request-id", requestId);

  next();
}
