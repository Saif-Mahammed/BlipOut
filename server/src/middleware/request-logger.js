import pino from "pino";

const logger = pino({
  base: null,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.body.password",
      "req.body.token",
      "req.body.otp",
      "req.body.cardNumber",
      "req.body.razorpay_signature",
    ],
    censor: "[redacted]",
  },
});

function sanitizePath(value = "") {
  return String(value).replace(
    /([?&](?:token|password|otp|code|authorization|razorpay_signature)=)[^&]+/gi,
    "$1[redacted]",
  );
}

export function requestLogger(req, res, next) {
  const startedAt = req.context?.startedAt ?? process.hrtime.bigint();
  const safePath = sanitizePath(req.originalUrl || req.path || "");

  res.on("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;

    logger.info({
      type: "request",
      requestId: req.context?.requestId ?? null,
      method: req.method,
      path: safePath,
      statusCode: res.statusCode,
      durationMs: Number(elapsedMs.toFixed(2)),
      ip: req.ip,
      userId: req.auth?.profile?.id ?? null,
      role: req.auth?.profile?.default_role ?? null,
    });
  });

  next();
}
