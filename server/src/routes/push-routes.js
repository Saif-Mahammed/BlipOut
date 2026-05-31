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
    `with updated as (
       update push_subscriptions
       set subscription_json = $3, is_active = true
       where user_id = $1 and endpoint = $2
       returning id
     )
     insert into push_subscriptions (user_id, endpoint, subscription_json, is_active)
     select $1, $2, $3, true
     where not exists (select 1 from updated)`,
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
