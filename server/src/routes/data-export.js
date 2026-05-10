import { Router } from "express";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();

router.get(
  "/export",
  asyncHandler(async (req, res) => {
    const profileId = req.auth.profile.id;

    const [profileResult, ordersResult, walletResult, reviewsResult] = await Promise.all([
      query(
        `
          select id, full_name, email, phone, default_role, created_at
          from profiles
          where id = $1
        `,
        [profileId],
      ),
      query(
        `
          select
            o.id,
            o.order_number,
            s.business_name as store,
            o.status,
            o.created_at,
            o.grand_total as total,
            coalesce(json_agg(
              json_build_object(
                'id', oi.id,
                'productName', oi.product_name_snapshot,
                'unitPrice', oi.unit_price,
                'quantity', oi.quantity,
                'totalAmount', oi.total_amount
              )
            ) filter (where oi.id is not null), '[]'::json) as items
          from orders o
          left join stores s on s.id = o.store_id
          left join order_items oi on oi.order_id = o.id
          where o.user_id = $1
            and o.deleted_at is null
          group by o.id, s.business_name
          order by o.created_at desc
        `,
        [profileId],
      ),
      query(
        `
          select id, direction, transaction_type as type, amount, note as description, created_at
          from wallet_transactions
          where user_id = $1
          order by created_at desc
        `,
        [profileId],
      ),
      query(
        `
          select id, order_id, store_id, product_id, delivery_partner_id, rating, comment, created_at
          from reviews
          where user_id = $1
            and deleted_at is null
          order by created_at desc
        `,
        [profileId],
      ),
    ]);

    const communityPosts = [];
    const exportJson = {
      exportedAt: new Date().toISOString(),
      profile: profileResult.rows[0] || null,
      orders: ordersResult.rows,
      walletTransactions: walletResult.rows,
      reviews: reviewsResult.rows,
      communityPosts,
    };

    res.setHeader("Content-Type", "application/json");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="blipout-data-export.json"',
    );
    res.send(JSON.stringify(exportJson, null, 2));
  }),
);

export default router;
