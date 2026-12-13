import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notification-service.js";

const router = Router();

function entityForProfile(profile) {
  if (profile.default_role === "store_owner" || profile.default_role === "thela_vendor") return "VENDOR";
  if (profile.default_role === "local_mobility_provider") return "DELIVERY_PARTNER";
  return "USER";
}

router.get("/", asyncHandler(async (req, res) => {
  const entityType = entityForProfile(req.auth.profile);
  const data = await listNotifications(entityType, req.auth.profile.id);
  res.json({ success: true, data });
}));

router.patch("/read-all", asyncHandler(async (req, res) => {
  const entityType = entityForProfile(req.auth.profile);
  await markAllNotificationsRead(entityType, req.auth.profile.id);
  res.json({ success: true });
}));

router.patch("/:id/read", asyncHandler(async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(req.params.id || ""))) {
    return res.json({ success: true });
  }
  const updated = await markNotificationRead(req.auth.profile.id, req.params.id);
  if (!updated) return res.status(404).json({ success: false, error: "Notification not found." });
  return res.json({ success: true });
}));

export default router;
