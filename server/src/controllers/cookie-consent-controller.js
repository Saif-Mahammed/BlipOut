import { withTransaction } from "../db/transaction.js";
import { recordCookieConsent } from "../services/cookie-consent-service.js";

export async function createCookieConsent(req, res) {
  const sessionId = String(req.body?.sessionId || "").trim();

  if (!sessionId) {
    res.status(400).json({
      success: false,
      error: { code: "COOKIE_SESSION_REQUIRED", message: "A consent session id is required." },
    });
    return;
  }

  const data = await withTransaction((client) =>
    recordCookieConsent(client, {
      userIdOrSession: sessionId.slice(0, 120),
      preferences: req.body?.preferences || {},
    })
  );

  res.status(201).json({ success: true, data });
}
