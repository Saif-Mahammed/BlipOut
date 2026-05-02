import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import {
  addOrderComment,
  listOrders,
  placeOrder,
  updateOrderStatus,
} from "../services/order-service.js";
import { addOrderProof } from "../services/proof-service.js";

export async function createOrder(req, res) {
  const data = await withTransaction((client) =>
    placeOrder(client, { actor: req.auth, input: req.body })
  );

  res.status(201).json({ success: true, data });
}

export async function getOrders(req, res) {
  const isAdmin = req.auth.profile.default_role === "admin";
  const isStoreOwner = req.auth.profile.default_role === "store_owner";
  const isDeliveryPartner =
    req.auth.profile.default_role === "local_mobility_provider";
  const data = await withTransaction((client) =>
    listOrders(client, {
      actor: req.auth,
      filters: {
        userId:
          isAdmin && req.query.scope !== "me"
            ? req.query.userId ?? null
            : isStoreOwner && req.query.storeId
              ? null
              : isDeliveryPartner
                ? null
              : req.auth.profile.id,
        storeId: req.query.storeId,
        status: req.query.status,
        scope: req.query.scope,
        deliveryPartnerUserId: isDeliveryPartner ? req.auth.profile.id : null,
      },
    })
  );

  res.json({ success: true, data });
}

export async function getOrderDetails(req, res) {
  const [orderResult, itemResult, proofResult, commentResult] = await Promise.all([
    query(
      `
        select
          o.*,
          p.full_name as delivery_partner_name,
          p.phone as delivery_partner_phone,
          s.business_name as store_name
        from orders o
        left join delivery_partners dp on dp.id = o.delivery_partner_id
        left join profiles p on p.id = dp.user_id
        left join stores s on s.id = o.store_id
        where o.id = $1
      `,
      [req.params.orderId]
    ),
    query("select * from order_items where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_proofs where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_comments where order_id = $1 order by created_at asc", [req.params.orderId]),
  ]);

  res.json({
    success: true,
    data: {
      order: orderResult.rows[0] ?? null,
      items: itemResult.rows,
      proofs: req.auth.profile.default_role === "customer" ? [] : proofResult.rows,
      comments: commentResult.rows,
    },
  });
}

export async function postOrderComment(req, res) {
  const data = await withTransaction((client) =>
    addOrderComment(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      message: req.body.message,
    })
  );

  res.status(201).json({ success: true, data });
}

export async function patchOrderStatus(req, res) {
  const data = await withTransaction((client) =>
    updateOrderStatus(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      status: req.body.status,
      note: req.body.note,
    })
  );

  res.json({ success: true, data });
}

export async function uploadOrderProof(req, res) {
  const data = await withTransaction((client) =>
    addOrderProof(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      proofType: req.body.proofType,
      file: req.file,
      note: req.body.note,
    })
  );

  res.status(201).json({ success: true, data });
}
