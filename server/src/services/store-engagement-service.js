import { AppError } from "../utils/app-error.js";
import { env } from "../config/env.js";
import { assertSellerStoreVerified } from "./seller-kyc-service.js";
import { createRazorpayOrder, fetchPaidRazorpayOrder, verifyRazorpaySignature } from "./razorpay-service.js";
import { createPaymentRecord } from "./payment-service.js";
import { PAYMENT_STATUS, PAYMENT_PURPOSE } from "../config/constants.js";
import { assertStoreContactOrder } from "./store-order-access.js";

const STOCK_QUERY = /\b(stock|available|availability|in stock|quantity)\b/i;

async function answerWithAi(prompt) {
  if (env.openaiApiKey) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.openaiApiKey}` },
      body: JSON.stringify({ model: env.openaiModel || "gpt-4o-mini", messages: [{ role: "user", content: prompt }], max_tokens: 180, temperature: 0.2 }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return (await response.json()).choices?.[0]?.message?.content?.trim() || "";
  }
  if (env.geminiApiKey) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiApiKey },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 180, temperature: 0.2 } }), signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return (await response.json()).candidates?.[0]?.content?.parts?.map((part) => part.text || "").join(" ").trim() || "";
  }
  return "";
}

export async function createStoreInquiry(client, { actor, storeId, question, latitude, longitude }) {
  const storeResult = await client.query(
    `select s.id,s.owner_user_id,s.business_name,s.store_hours,s.visibility_active,s.support_phone,s.support_email,
       (select json_agg(json_build_object('name',p.name,'stock',p.stock_qty,'available',p.is_active) order by p.name)
        from products p where p.store_id=s.id and p.deleted_at is null and p.is_active=true) as catalog,
       case when $2::numeric is null or $3::numeric is null or s.latitude is null or s.longitude is null then null
       else 6371 * 2 * asin(sqrt(power(sin(radians((s.latitude::numeric-$2::numeric)/2)),2)+cos(radians($2::numeric))*cos(radians(s.latitude::numeric))*power(sin(radians((s.longitude::numeric-$3::numeric)/2)),2))) end as distance_km
     from stores s where s.id=$1 and s.deleted_at is null`,
    [storeId, Number.isFinite(Number(latitude)) ? Number(latitude) : null, Number.isFinite(Number(longitude)) ? Number(longitude) : null],
  );
  const store = storeResult.rows[0];
  if (!store) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  if (actor.profile.default_role !== "admin") {
    await assertStoreContactOrder(client.query.bind(client), { customerId: actor.profile.id, storeId: store.id });
  }
  const catalog = Array.isArray(store.catalog) ? store.catalog.slice(0, 100) : [];
  const needsSeller = STOCK_QUERY.test(question);
  const prompt = `You are BlipOut's store information helper. Answer only from this current store data; never invent stock, opening status, delivery ETA, prices, or promises. If information is missing, say the store owner should confirm. Be concise.\nQuestion: ${question.slice(0, 800)}\nStore: ${store.business_name}\nVisibility/open flag: ${store.visibility_active ? "open" : "closed"}\nHours: ${JSON.stringify(store.store_hours || {})}\nCatalog: ${JSON.stringify(catalog.map(({ name, stock, available }) => ({ name, stock, available })))}\nApproximate distance: ${store.distance_km == null ? "not supplied" : `${Number(store.distance_km).toFixed(1)} km`}`;
  const fallback = needsSeller
    ? "Thanks for checking. I’ve asked the store owner to confirm current availability; please wait for their reply."
    : `The store is ${store.visibility_active ? "currently marked open" : "currently marked closed"}${store.distance_km == null ? "." : ` and about ${Number(store.distance_km).toFixed(1)} km away.`} Store hours or other details may need confirmation from the owner.`;
  const aiReply = await answerWithAi(prompt).catch(() => "");
  const reply = aiReply || fallback;
  const result = await client.query(
    `insert into store_inquiries (store_id,buyer_id,question,ai_reply,status)
     values ($1,$2,$3,$4,$5) returning *`,
    [store.id, actor.profile.id, question.slice(0, 1000), reply.slice(0, 1200), needsSeller ? "NEEDS_SELLER" : "AI_ANSWERED"],
  );
  return { ...result.rows[0], owner_user_id: store.owner_user_id };
}

export async function listStoreInquiries(client, { actor, storeId }) {
  const ownership = await client.query("select owner_user_id from stores where id=$1 and deleted_at is null", [storeId]);
  if (!ownership.rowCount || String(ownership.rows[0].owner_user_id) !== String(actor.profile.id)) throw new AppError("Store not found.", 404, "STORE_NOT_FOUND");
  const { rows } = await client.query(
    `select i.id, i.store_id, i.question, i.ai_reply, i.seller_reply, i.status, i.created_at, i.updated_at,
            coalesce(nullif(p.full_name, ''), 'Customer') as buyer_name
       from store_inquiries i
       left join profiles p on p.id = i.buyer_id
      where i.store_id = $1
      order by i.created_at desc
      limit 100`,
    [storeId],
  );
  return rows;
}

export async function listMyStoreInquiries(client, { actor, storeId }) {
  const { rows } = await client.query(
    `select id, store_id, question, ai_reply, seller_reply, status, created_at, updated_at
       from store_inquiries
      where store_id = $1
        and buyer_id = $2
      order by created_at desc
      limit 20`,
    [storeId, actor.profile.id],
  );
  return rows;
}

export async function replyToStoreInquiry(client, { actor, storeId, inquiryId, reply }) {
  const inquiry = await client.query(
    `select i.buyer_id from store_inquiries i
       join stores s on s.id = i.store_id
      where i.id = $1 and i.store_id = $2 and s.owner_user_id = $3 and s.deleted_at is null`,
    [inquiryId, storeId, actor.profile.id],
  );
  if (!inquiry.rows[0]) throw new AppError("Inquiry not found for this store.", 404, "STORE_INQUIRY_NOT_FOUND");
  await assertStoreContactOrder(client.query.bind(client), { customerId: inquiry.rows[0].buyer_id, storeId });
  const result = await client.query(
    `update store_inquiries i set seller_reply=$4,status='SELLER_REPLIED',updated_at=now()
     from stores s where i.id=$1 and i.store_id=$2 and s.id=i.store_id and s.owner_user_id=$3
     returning i.*`, [inquiryId, storeId, actor.profile.id, reply.slice(0, 1200)],
  );
  if (!result.rowCount) throw new AppError("Inquiry not found for this store.", 404, "STORE_INQUIRY_NOT_FOUND");
  return result.rows[0];
}

export async function createProDiscoveryOrder(client, { actor, storeId }) {
  await assertSellerStoreVerified(client, { actor, storeId });
  const amountPaise = Number(env.proDiscoveryPricePaise);
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) throw new AppError("PRO_DISCOVERY_PRICE_PAISE must be configured to at least 100 paise.", 503, "PRO_DISCOVERY_PRICE_UNAVAILABLE");
  const receipt = `pro_${storeId.replaceAll("-", "").slice(0, 16)}_${Date.now()}`;
  const order = await createRazorpayOrder({ amount: amountPaise, currency: "INR", receipt, notes: { store_id: storeId, user_id: actor.profile.id, plan: "PRO_DISCOVERY" } });
  await client.query("insert into store_subscription_orders (store_id,user_id,gateway_order_id,amount_paise) values ($1,$2,$3,$4)", [storeId, actor.profile.id, order.id, amountPaise]);
  return { orderId: order.id, amount: order.amount, currency: order.currency, keyId: env.razorpayKeyId, plan: "PRO_DISCOVERY" };
}

export async function confirmProDiscoveryPayment(client, { actor, storeId, gatewayOrderId, gatewayPaymentId, signature }) {
  await assertSellerStoreVerified(client, { actor, storeId });
  verifyRazorpaySignature({ razorpayOrderId: gatewayOrderId, razorpayPaymentId: gatewayPaymentId, razorpaySignature: signature });
  const { rows } = await client.query("select * from store_subscription_orders where gateway_order_id=$1 and store_id=$2 and user_id=$3 for update", [gatewayOrderId, storeId, actor.profile.id]);
  const paymentOrder = rows[0];
  if (!paymentOrder) throw new AppError("Subscription checkout was not found for this store.", 404, "SUBSCRIPTION_ORDER_NOT_FOUND");
  if (paymentOrder.status === "paid") return { listing_tier: "PRO_DISCOVERY", expires_at: paymentOrder.paid_at, duplicate: true };
  const paidOrder = await fetchPaidRazorpayOrder(gatewayOrderId);
  if (Number(paidOrder.amount) !== Number(paymentOrder.amount_paise) || paidOrder.currency !== "INR" || paidOrder.notes?.store_id !== storeId || paidOrder.notes?.plan !== "PRO_DISCOVERY") {
    throw new AppError("Razorpay payment does not match the requested discovery subscription.", 409, "SUBSCRIPTION_PAYMENT_MISMATCH");
  }
  const existing = await client.query("select id from payments where gateway_txn_id=$1 limit 1", [gatewayPaymentId]);
  if (!existing.rowCount) await createPaymentRecord(client, {
    userId: actor.profile.id, storeId, paymentPurpose: PAYMENT_PURPOSE.PRO_DISCOVERY_SUBSCRIPTION,
    gatewayProvider: "razorpay", gatewayTxnId: gatewayPaymentId, amount: paymentOrder.amount_paise / 100,
    totalAmount: paymentOrder.amount_paise / 100, status: PAYMENT_STATUS.PAID, paidAt: new Date(),
    referenceType: "store_subscription", referenceId: storeId,
    metadataJson: { plan: "PRO_DISCOVERY", gatewayOrderId },
  });
  const updated = await client.query(
    `update stores set listing_tier='PRO_DISCOVERY', subscription_expires_at=greatest(coalesce(subscription_expires_at,now()),now())+interval '30 days',updated_at=now()
     where id=$1 returning listing_tier,subscription_expires_at`, [storeId],
  );
  await client.query("update store_subscription_orders set status='paid',gateway_payment_id=$2,paid_at=now() where id=$1", [paymentOrder.id, gatewayPaymentId]);
  return updated.rows[0];
}
