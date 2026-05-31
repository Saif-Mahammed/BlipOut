import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

function readTurnstileToken(req) {
  return (
    req.body?.turnstileToken ||
    req.body?.cfTurnstileResponse ||
    req.body?.["cf-turnstile-response"] ||
    req.headers["cf-turnstile-response"] ||
    ""
  );
}

export async function verifyTurnstileIfEnabled(req, res, next) {
  try {
    if (!env.captchaEnabled) {
      next();
      return;
    }

    if (!env.turnstileSecretKey) {
      throw new AppError("CAPTCHA verification is not configured.", 503, "CAPTCHA_NOT_CONFIGURED");
    }

    const token = String(readTurnstileToken(req) || "").trim();
    if (!token) {
      throw new AppError("CAPTCHA verification is required.", 400, "CAPTCHA_REQUIRED");
    }

    const form = new URLSearchParams();
    form.set("secret", env.turnstileSecretKey);
    form.set("response", token);
    form.set("remoteip", req.ip || "");

    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload?.success) {
      throw new AppError("CAPTCHA verification failed.", 403, "CAPTCHA_INVALID");
    }

    next();
  } catch (error) {
    next(error);
  }
}
