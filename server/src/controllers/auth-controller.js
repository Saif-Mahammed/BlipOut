import {
  loginWithLocalAuth,
  registerWithLocalAuth,
} from "../services/local-auth-service.js";
import { query } from "../db/pool.js";
import { createAndSendOtp, verifyOtp } from "../services/otp-service.js";

export async function registerLocalAccount(req, res) {
  const data = await registerWithLocalAuth(req.body);
  await createAndSendOtp({ email: req.body.email, purpose: "signup" });
  res
    .status(201)
    .json({ success: true, data: { ...data, emailVerificationRequired: true } });
}

export async function loginLocalAccount(req, res) {
  const data = await loginWithLocalAuth(req.body);
  res.json({ success: true, data });
}

export async function sendOtp(req, res) {
  const { email, purpose } = req.body;
  if (!email) return res.status(400).json({ success: false, error: "Email required" });
  await createAndSendOtp({ email, purpose: purpose || "signup" });
  return res.json({ success: true });
}

export async function confirmOtp(req, res) {
  const { email, otp, purpose } = req.body;
  const result = await verifyOtp({
    email,
    otp: String(otp),
    purpose: purpose || "signup",
  });
  if (!result.valid) {
    return res.status(400).json({ success: false, error: result.reason });
  }
  return res.json({ success: true });
}

export async function acceptTnc(req, res) {
  const userId = req.auth?.userId || req.auth?.profile?.id || req.body.userId;
  const { role, version } = req.body;
  if (!userId || !role) {
    return res.status(400).json({ success: false, error: "userId and role required" });
  }

  await query(
    "insert into tnc_acceptances (user_id, role, version, ip_address, user_agent) values ($1,$2,$3,$4,$5) on conflict do nothing",
    [userId, role, version || "1.0", req.ip, req.headers["user-agent"] || ""],
  );
  return res.json({ success: true });
}
