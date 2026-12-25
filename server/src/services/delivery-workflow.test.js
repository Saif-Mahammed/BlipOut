import { afterAll, beforeAll, beforeEach, expect, jest, test } from "@jest/globals";
import { PGlite } from "@electric-sql/pglite";
import { assertAssignedDeliveryOrder, autoAssignStoreDelivery, assignStoreDeliveryPartner, listAssignedDeliveries, setDeliveryPartnerAvailability } from "./delivery-partner-service.js";
import { issueDeliveryOtp } from "./delivery-otp-service.js";
import { updateOrderStatusSchema } from "../validators/order.js";

jest.unstable_mockModule("./notification-service.js", () => ({ notifyOrderPlaced: jest.fn(), notifyOrderStatus: jest.fn(), notifyLifecycle: jest.fn() }));
jest.unstable_mockModule("./seller-kyc-service.js", () => ({ assertSellerStoreVerified: jest.fn() }));
jest.unstable_mockModule("./whatsapp-service.js", () => ({ sendOrderConfirmation: jest.fn(), sendOrderStatusUpdate: async () => {}, notifyOrderConfirmed: async () => {}, notifyOrderCancelled: async () => {} }));
const { listOrders, updateOrderStatus, verifyDeliveryOtp } = await import("./order-service.js");
let db;
const id = (n) => `10000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const actor = { profile: { id: id(1), default_role: "local_mobility_provider" } };
const client = { query: async (...args) => { const r = await db.query(...args); return { ...r, rowCount: r.rows.length || r.affectedRows || 0 }; } };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create table feature_flags(key text);
    create table app_settings(key text);
    create table fee_configurations(code text);
    create table tax_configurations(code text);
    create table profiles(id uuid primary key,full_name text,phone text,call_number text,is_active boolean default true,deleted_at timestamptz);
    create table stores(id uuid primary key,owner_user_id uuid,business_name text,self_delivery_enabled boolean default true,kyc_status text,onboarding_status text,deleted_at timestamptz);
    create table delivery_partners(id uuid primary key,user_id uuid,store_id uuid,status text default 'approved',is_available boolean default true,created_at timestamptz default now(),updated_at timestamptz);
    create table blocklist_entries(entity_type text,entity_id uuid,is_active boolean);
    create table user_addresses(id uuid primary key,address_line_1 text,address_line_2 text,locality text,city text,pincode text,latitude numeric,longitude numeric);
    create table orders(id uuid primary key,order_number text,user_id uuid,store_id uuid,delivery_partner_id uuid,address_id uuid,
      status text default 'ready_for_pickup',fulfillment_type text default 'store_delivery',grand_total numeric default 100,
      payment_status text default 'paid',protection_state text default 'SELLER_ACCEPTED',created_at timestamptz default now(),
      delivered_at timestamptz,deleted_at timestamptz,dispatched_at timestamptz,updated_at timestamptz,
      delivery_confirmed_at timestamptz,settlement_release_at timestamptz,gateway_signature text default 'private',seller_accepted_at timestamptz,cancellation_source text,cancellation_reason text);
    create table order_status_history(order_id uuid,status text,note text,changed_by uuid);
    create table order_items(id uuid primary key,order_id uuid);
    create table order_delivery_secrets(order_id uuid primary key,otp_hash text,otp_ciphertext text,attempts integer default 0,locked_until timestamptz,consumed_at timestamptz);
  `);
}, 30000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  process.env.DELIVERY_OTP_ENCRYPTION_KEY = "b".repeat(64);
  await db.exec("truncate profiles,stores,delivery_partners,blocklist_entries,user_addresses,orders,order_status_history,order_delivery_secrets");
  await client.query("insert into profiles(id,full_name,phone) values($1,'Rider','111'),($2,'Other rider','222'),($3,'Buyer','333')", [id(1),id(2),id(3)]);
  await client.query("insert into stores(id,owner_user_id,business_name) values($1,$2,'Store'),($3,$4,'Other store')", [id(10),id(20),id(11),id(21)]);
  await client.query("insert into delivery_partners(id,user_id,store_id) values($1,$2,$3),($4,$5,$6)", [id(30),id(1),id(10),id(31),id(2),id(11)]);
});
async function order(n = 40, partner = id(30), store = id(10)) {
  await client.query("insert into orders(id,order_number,user_id,store_id,delivery_partner_id) values($1,$2,$3,$4,$5)", [id(n),`BO-${n}`,id(3),store,partner]);
  return id(n);
}
async function secret(orderId) {
  const issued = issueDeliveryOtp();
  await client.query("insert into order_delivery_secrets(order_id,otp_hash,otp_ciphertext) values($1,$2,$3)", [orderId,issued.hash,issued.ciphertext]);
  return issued.otp;
}

test("rider lists only assigned store deliveries; forged user/store filters cannot widen access", async () => {
  await order(); await order(41,id(31),id(11)); await order(42,null); await order(43,id(30),id(11));
  const result = await listOrders(client,{actor,filters:{userId:id(2),storeId:id(11)}});
  expect(result.data.map((o)=>o.id)).toEqual([id(40)]);
  expect(result.data[0]).not.toHaveProperty("gateway_signature");
  await expect(listAssignedDeliveries(client,{userId:id(1),filters:{scope:"available"}})).rejects.toMatchObject({code:"DELIVERY_SCOPE_INVALID"});
});
test("completed deliveries are listed with pagination and without customer phone", async () => {
  await order(); await order(41);
  await client.query("update orders set status='delivered',protection_state='DELIVERED' where id=$1",[id(41)]);
  const result = await listAssignedDeliveries(client,{userId:id(1),filters:{scope:"completed",limit:1}});
  expect(result.data[0]).toMatchObject({id:id(41),customer_phone:null});
  expect(result.pagination.total).toBe(1);
});
test.each(["suspended","pending"])("%s riders are denied",async(status)=>{
  await order(); await client.query("update delivery_partners set status=$1 where user_id=$2",[status,id(1)]);
  await expect(listAssignedDeliveries(client,{userId:id(1)})).rejects.toMatchObject({code:"DELIVERY_PARTNER_NOT_APPROVED"});
});
test("blocklisted riders cannot read assigned orders",async()=>{
  await order(); await client.query("insert into blocklist_entries values('DELIVERY_PARTNER',$1,true)",[id(30)]);
  await expect(assertAssignedDeliveryOrder(client,{userId:id(1),orderId:id(40)})).rejects.toMatchObject({code:"BLOCKLISTED"});
});
test("unassigned and another rider's orders cannot be picked up or completed",async()=>{
  await order(40,null); await order(41,id(31),id(11));
  for (const orderId of [id(40),id(41)]) {
    await expect(updateOrderStatus(client,{actor,orderId,status:"out_for_delivery"})).rejects.toMatchObject({code:"ORDER_NOT_ASSIGNED"});
    await expect(verifyDeliveryOtp(client,{actor,orderId,otp:"1234"})).rejects.toMatchObject({code:"DELIVERY_OTP_FORBIDDEN"});
  }
});
test("assigned rider starts a ready order and completes it only with buyer OTP",async()=>{
  const orderId=await order();const otp=await secret(orderId);
  expect(updateOrderStatusSchema.safeParse({status:"out_for_delivery"}).success).toBe(true);
  await expect(verifyDeliveryOtp(client,{actor,orderId,otp})).rejects.toMatchObject({code:"DELIVERY_NOT_AWAITING_CONFIRMATION"});
  const started=await updateOrderStatus(client,{actor,orderId,status:"out_for_delivery"});
  expect(started).toMatchObject({status:"out_for_delivery",protection_state:"OUT_FOR_DELIVERY"});
  await expect(updateOrderStatus(client,{actor,orderId,status:"delivered"})).rejects.toMatchObject({code:"ORDER_STATUS_FORBIDDEN"});
  expect(await verifyDeliveryOtp(client,{actor,orderId,otp:"0000"})).toMatchObject({invalidOtp:true});
  const completed=await verifyDeliveryOtp(client,{actor,orderId,otp});
  expect(completed.order).toMatchObject({status:"delivered",protection_state:"DELIVERED"});
  expect(completed.order.settlement_release_at).toBeTruthy();
  expect((await client.query("select consumed_at from order_delivery_secrets where order_id=$1",[orderId])).rows[0].consumed_at).toBeTruthy();
  expect(await verifyDeliveryOtp(client,{actor,orderId,otp})).toMatchObject({duplicate:true});
});
test("preparing orders cannot be started and offline riders can finish existing assignments",async()=>{
  const orderId=await order();
  await client.query("update orders set status='preparing' where id=$1",[orderId]);
  await expect(updateOrderStatus(client,{actor,orderId,status:"out_for_delivery"})).rejects.toMatchObject({code:"DELIVERY_NOT_READY"});
  await client.query("update orders set status='ready_for_pickup' where id=$1",[orderId]);
  await client.query("update delivery_partners set is_available=false where user_id=$1",[id(1)]);
  await expect(updateOrderStatus(client,{actor,orderId,status:"out_for_delivery"})).resolves.toMatchObject({status:"out_for_delivery"});
});
test("OTP attempts lock after five failures and permit retry after expiry",async()=>{
  const orderId=await order();const otp=await secret(orderId);
  await updateOrderStatus(client,{actor,orderId,status:"out_for_delivery"});
  for(let i=0;i<5;i++) await verifyDeliveryOtp(client,{actor,orderId,otp:"0000"});
  expect(await verifyDeliveryOtp(client,{actor,orderId,otp})).toEqual({locked:true});
  await client.query("update order_delivery_secrets set locked_until=now()-interval '1 minute' where order_id=$1",[orderId]);
  await expect(verifyDeliveryOtp(client,{actor,orderId,otp})).resolves.toMatchObject({order:{status:"delivered"}});
});
test("automatic assignment selects only this store's available approved rider",async()=>{
  const orderId=await order(40,null);
  const row=(await client.query("select * from orders where id=$1",[orderId])).rows[0];
  expect(await autoAssignStoreDelivery(client,row)).toMatchObject({id:id(30)});
  expect(row.delivery_partner_id).toBe(id(30));
});
test("manual assignment checks store ownership, store-bound rider and order state",async()=>{
  const orderId=await order(40,null);
  const storeActor={profile:{id:id(20),default_role:"store_owner"}};
  await expect(assignStoreDeliveryPartner(client,{actor:storeActor,orderId,partnerId:id(31)})).rejects.toMatchObject({code:"PARTNER_STORE_MISMATCH"});
  await expect(assignStoreDeliveryPartner(client,{actor,orderId,partnerId:id(30)})).rejects.toMatchObject({code:"STORE_FORBIDDEN"});
  await expect(assignStoreDeliveryPartner(client,{actor:storeActor,orderId,partnerId:id(30)})).resolves.toMatchObject({order:{delivery_partner_id:id(30)}});
  await client.query("update orders set status='delivered' where id=$1",[orderId]);
  await expect(assignStoreDeliveryPartner(client,{actor:storeActor,orderId,partnerId:id(30)})).rejects.toMatchObject({code:"DELIVERY_ASSIGNMENT_NOT_ALLOWED"});
});

test("marking store delivery ready assigns the same-store rider and exposes it in that rider's orders",async()=>{
  const orderId=await order(40,null);
  await client.query("update orders set status='preparing' where id=$1",[orderId]);
  const storeActor={profile:{id:id(20),default_role:"store_owner"}};
  const ready=await updateOrderStatus(client,{actor:storeActor,orderId,status:"ready_for_pickup"});
  expect(ready.delivery_partner_id).toBe(id(30));
  expect((await listAssignedDeliveries(client,{userId:id(1)})).data.map(o=>o.id)).toContain(orderId);
  expect(await autoAssignStoreDelivery(client,ready)).toBeNull();
});

test("handoff retries assignment when the rider was offline at ready",async()=>{
  const orderId=await order(40,null);
  await client.query("update delivery_partners set is_available=false where id=$1",[id(30)]);
  const row=(await client.query("select * from orders where id=$1",[orderId])).rows[0];
  expect(await autoAssignStoreDelivery(client,row)).toBeNull();
  await client.query("update delivery_partners set is_available=true where id=$1",[id(30)]);
  const handed=await updateOrderStatus(client,{actor:{profile:{id:id(20),default_role:"store_owner"}},orderId,status:"store_handoff"});
  expect(handed.delivery_partner_id).toBe(id(30));
});

test("coming online assigns waiting store deliveries but never customer pickup orders",async()=>{
  const orderId=await order(40,null);await order(41,null);
  await client.query("update orders set fulfillment_type='pickup' where id=$1",[id(41)]);
  await client.query("update delivery_partners set is_available=false where id=$1",[id(30)]);
  const result=await setDeliveryPartnerAvailability(client,{userId:id(1),isAvailable:true});
  expect(result.assignments.map(a=>a.orderId)).toEqual([orderId]);
  expect((await client.query("select delivery_partner_id from orders where id=$1",[id(41)])).rows[0].delivery_partner_id).toBeNull();
});

test.each(["pickup","delivered","cancelled"])("automatic assignment rejects %s even when a stale object says ready delivery",async(state)=>{
  const orderId=await order(40,null);
  await client.query(state==='pickup'?"update orders set fulfillment_type='pickup' where id=$1":"update orders set status=$2 where id=$1",state==='pickup'?[orderId]:[orderId,state]);
  expect(await autoAssignStoreDelivery(client,{id:orderId,store_id:id(10),fulfillment_type:"store_delivery"})).toBeNull();
});

test("buyer, seller and rider lists agree as the same delivery moves through handoff and completion", async () => {
  const orderId = await order(40, null);
  await client.query("update orders set status='preparing' where id=$1", [orderId]);
  const otp = await secret(orderId);
  const seller = { profile: { id: id(20), default_role: "store_owner" } };
  const buyer = { profile: { id: id(3), default_role: "customer" } };

  async function expectSharedStatus(status) {
    const lists = await Promise.all([
      listOrders(client, { actor: buyer, filters: { userId: id(3) } }),
      listOrders(client, { actor: seller, filters: { storeId: id(10) } }),
      listAssignedDeliveries(client, { userId: id(1), filters: { scope: "all" } }),
    ]);
    for (const list of lists) {
      expect(list.data.find((row) => row.id === orderId)).toMatchObject({ status });
    }
  }

  await updateOrderStatus(client, { actor: seller, orderId, status: "ready_for_pickup" });
  await expectSharedStatus("ready_for_pickup");
  await updateOrderStatus(client, { actor, orderId, status: "out_for_delivery" });
  await expectSharedStatus("out_for_delivery");
  await verifyDeliveryOtp(client, { actor, orderId, otp });
  await expectSharedStatus("delivered");
});
