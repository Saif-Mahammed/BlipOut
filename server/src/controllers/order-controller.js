import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import {
  addOrderComment,
  listOrders,
  placeOrder,
  previewOrder,
  updateOrderStatus,
} from "../services/order-service.js";
import { addOrderProof } from "../services/proof-service.js";
import { AppError } from "../utils/app-error.js";
import { sanitizeText } from "../lib/sanitize.js";

async function getAccessibleOrder(orderId, profileId, role) {
  const { rows } = await query(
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
        and o.deleted_at is null
        and (
          $3::boolean
          or o.user_id = $2
          or s.owner_user_id = $2
          or dp.user_id = $2
        )
      limit 1
    `,
    [orderId, profileId, role === "admin"],
  );

  if (!rows[0]) {
    throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
  }

  return rows[0];
}

export async function createOrder(req, res) {
  const data = await withTransaction((client) =>
    placeOrder(client, { actor: req.auth, input: req.body })
  );

  res.status(201).json({ success: true, data });
}

export async function previewOrderTotals(req, res) {
  const data = await withTransaction((client) =>
    previewOrder(client, { actor: req.auth, input: req.body })
  );

  res.json({ success: true, data });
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
        page: req.query.page,
        limit: req.query.limit,
      },
    })
  );

  res.json({ success: true, data });
}

export async function getOrderDetails(req, res) {
  const order = await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );

  const [itemResult, proofResult, commentResult] = await Promise.all([
    query("select * from order_items where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_proofs where order_id = $1 order by created_at asc", [req.params.orderId]),
    query("select * from order_comments where order_id = $1 order by created_at asc", [req.params.orderId]),
  ]);

  res.json({
    success: true,
    data: {
      order,
      items: itemResult.rows,
      proofs: proofResult.rows,
      comments: commentResult.rows,
    },
  });
}

export async function postOrderComment(req, res) {
  await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );
  const data = await withTransaction((client) =>
    addOrderComment(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      message: sanitizeText(req.body.message),
    })
  );

  res.status(201).json({ success: true, data });
}

export async function patchOrderStatus(req, res) {
  await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );
  const data = await withTransaction((client) =>
    updateOrderStatus(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      status: req.body.status,
      note: sanitizeText(req.body.note),
    })
  );

  res.json({ success: true, data });
}

export async function uploadOrderProof(req, res) {
  await getAccessibleOrder(
    req.params.orderId,
    req.auth.profile.id,
    req.auth.profile.default_role,
  );
  const data = await withTransaction((client) =>
    addOrderProof(client, {
      actor: req.auth,
      orderId: req.params.orderId,
      proofType: req.body.proofType,
      file: req.file,
      note: sanitizeText(req.body.note),
    })
  );

  res.status(201).json({ success: true, data });
}
