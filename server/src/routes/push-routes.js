import { Router } from "express";
import { query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();

router.post("/subscribe", requireAuth, asyncHandler(async (req, res) => {
  const { subscription } = req.body;

  if (!subscription?.endpoint) {
    return res.status(400).json({
      success: false,
      error: "Subscription endpoint required",
    });
  }

  const userId = req.auth.profile.id;

  await query(
    `insert into push_subscriptions (user_id, endpoint, subscription_json, is_active)
     values ($1, $2, $3, true)
     on conflict (endpoint) do update
       set user_id = excluded.user_id,
           subscription_json = excluded.subscription_json,
           is_active = true,
           updated_at = now()`,
    [userId, subscription.endpoint, subscription],
  );

  res.status(201).json({ success: true, data: { subscribed: true } });
}));

router.delete("/subscribe", requireAuth, asyncHandler(async (req, res) => {
  const { endpoint } = req.body;

  if (endpoint) {
    await query(
      "update push_subscriptions set is_active=false where endpoint=$1 and user_id=$2",
      [endpoint, req.auth.profile.id],
    );
  }

  res.json({ success: true });
}));

export default router;
