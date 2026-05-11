import { env } from "../config/env.js";

export function getSessionCookieName() {
  return env.authCookieName || "blipout_session";
}

export function getCookieToken(req) {
  const cookieName = getSessionCookieName();
  const token = req.cookies?.[cookieName];
  return typeof token === "string" && token.trim() ? token.trim() : null;
}

export function setSessionCookie(res, token) {
  res.cookie(getSessionCookieName(), token, {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "strict",
    maxAge: 14 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(getSessionCookieName(), {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "strict",
    path: "/",
  });
}
