export function requestLogger(req, res, next) {
  const startedAt = req.context?.startedAt ?? process.hrtime.bigint();

  res.on("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;

    console.log(
      JSON.stringify({
        type: "request",
        requestId: req.context?.requestId ?? null,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Number(elapsedMs.toFixed(2)),
        ip: req.ip,
        userId: req.auth?.profile?.id ?? null,
        role: req.auth?.profile?.default_role ?? null,
      }),
    );
  });

  next();
}
