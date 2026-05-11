import { listUserSessions, revokeUserSession } from "../services/session-service.js";

export async function getMySessions(req, res) {
  const data = await listUserSessions(req.auth.profile.id);
  res.json({ success: true, data });
}

export async function deleteMySession(req, res) {
  const data = await revokeUserSession(req.auth.profile.id, req.params.sessionId);
  res.json({ success: true, data });
}
