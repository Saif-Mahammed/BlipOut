import { afterAll, beforeAll, beforeEach, expect, test } from "@jest/globals";
import { PGlite } from "@electric-sql/pglite";
import { assertStoreContactOrder, findEligibleStoreOrder } from "./store-order-access.js";
import { createStoreInquiry, replyToStoreInquiry } from "./store-engagement-service.js";

const customerId = "10000000-0000-0000-0000-000000000001";
const otherCustomer = "10000000-0000-0000-0000-000000000002";
const ownerId = "20000000-0000-0000-0000-000000000001";
const storeId = "30000000-0000-0000-0000-000000000001";
const otherStore = "30000000-0000-0000-0000-000000000002";
const inquiryId = "40000000-0000-0000-0000-000000000001";
let db;
const query = async (...args) => {
  const result = await db.query(...args);
  return { ...result, rowCount: result.affectedRows ?? result.rows.length };
};
const client = { query };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create table stores (id uuid primary key, owner_user_id uuid, business_name text,
      store_hours jsonb, visibility_active boolean, support_phone text, support_email text,
      latitude numeric, longitude numeric, deleted_at timestamptz);
    create table products (store_id uuid, name text, stock_qty integer, is_active boolean, deleted_at timestamptz);
    create table orders (id uuid default gen_random_uuid(), user_id uuid, store_id uuid, status text,
      payment_status text, order_number text, deleted_at timestamptz, delivered_at timestamptz,
      updated_at timestamptz default now(), created_at timestamptz default now());
    create table store_inquiries (id uuid primary key, store_id uuid, buyer_id uuid,
      seller_reply text, status text, updated_at timestamptz);
  `);
  await query("insert into stores (id, owner_user_id, business_name) values ($1, $2, 'Store'), ($3, $2, 'Other store')", [storeId, ownerId, otherStore]);
}, 30000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec("truncate orders, store_inquiries"); });

async function order({ status = "confirmed", payment = "paid", customer = customerId, store = storeId, daysAgo = 0, deleted = false } = {}) {
  await query(`insert into orders (user_id, store_id, status, payment_status, delivered_at, deleted_at)
    values ($1, $2, $3, $4, case when $3='delivered' then now() - $5 * interval '1 day' else null end, case when $6 then now() else null end)`,
  [customer, store, status, payment, daysAgo, deleted]);
}

test("no order denies contact with a stable 403", async () => {
  await expect(assertStoreContactOrder(query, { customerId, storeId })).rejects.toMatchObject({ statusCode: 403, code: "STORE_ORDER_REQUIRED" });
});

test.each([
  ["pending", "unpaid", 0, false],
  ["pending", "paid", 0, true],
  ["confirmed", "paid", 0, true],
  ["preparing", "refunded", 0, false],
  ["delivered", "paid", 0, false],
  ["confirmed", "unpaid", 0, false],
  ["preparing", "paid", 0, true],
  ["delivered", "paid", 6, false],
  ["delivered", "paid", 8, false],
  ["cancelled", "paid", 0, false],
  ["returned", "paid", 0, false],
  ["delivery_failed", "paid", 0, false],
])("%s/%s order delivered %s days ago allows contact: %s", async (status, payment, daysAgo, allowed) => {
  await order({ status, payment, daysAgo });
  expect(Boolean(await findEligibleStoreOrder(query, { customerId, storeId }))).toBe(allowed);
});

test("another customer, another store of the same owner, and deleted orders do not qualify", async () => {
  await order({ customer: otherCustomer });
  await order({ store: otherStore });
  await order({ deleted: true });
  expect(await findEligibleStoreOrder(query, { customerId, storeId, storeOwnerId: ownerId })).toBeNull();
});

test("database failure denies contact instead of falling back to permission", async () => {
  await expect(assertStoreContactOrder(async () => { throw new Error("DB unavailable"); }, { customerId, storeId })).rejects.toThrow("DB unavailable");
});

test("a completed order followed by cancellations does not unlock chat or calls", async () => {
  await order({ status: "delivered", daysAgo: 6 });
  await order({ status: "cancelled", payment: "refunded" });
  await expect(assertStoreContactOrder(query, { customerId, storeId })).rejects.toMatchObject({ code: "STORE_ORDER_REQUIRED" });
  await expect(createStoreInquiry(client, {
    actor: { profile: { id: customerId, default_role: "customer" } }, storeId, question: "Contact the store",
  })).rejects.toMatchObject({ code: "STORE_ORDER_REQUIRED" });
});

test("delivery or cancellation immediately revokes access to a previously eligible order", async () => {
  await order();
  await expect(assertStoreContactOrder(query, { customerId, storeId })).resolves.toBeTruthy();
  await query("update orders set status='delivered',delivered_at=now()");
  await expect(assertStoreContactOrder(query, { customerId, storeId })).rejects.toMatchObject({ code: "STORE_ORDER_REQUIRED" });
  await query("update orders set status='disputed'");
  await expect(assertStoreContactOrder(query, { customerId, storeId })).rejects.toMatchObject({ code: "STORE_ORDER_REQUIRED" });
});

test("store inquiry creation rejects customers without an order before AI or persistence", async () => {
  await expect(createStoreInquiry(client, {
    actor: { profile: { id: customerId, default_role: "customer" } }, storeId, question: "Is this in stock?",
  })).rejects.toMatchObject({ statusCode: 403, code: "STORE_ORDER_REQUIRED" });
  expect((await query("select count(*)::int as count from store_inquiries")).rows[0].count).toBe(0);
});

test("old pre-order inquiries cannot receive new seller replies; eligible orders restore replies", async () => {
  await query("insert into store_inquiries (id, store_id, buyer_id) values ($1,$2,$3)", [inquiryId, storeId, customerId]);
  const args = { actor: { profile: { id: ownerId } }, storeId, inquiryId, reply: "Yes, available" };
  await expect(replyToStoreInquiry(client, args)).rejects.toMatchObject({ code: "STORE_ORDER_REQUIRED" });
  await order();
  await expect(replyToStoreInquiry(client, args)).resolves.toMatchObject({ seller_reply: "Yes, available", status: "SELLER_REPLIED" });
});
