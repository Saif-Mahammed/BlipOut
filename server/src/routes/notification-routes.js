import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import {
  listNotifications,
  markAllNotificationsRead,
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

export default router;
