import { afterAll, beforeAll, beforeEach, expect, test } from "@jest/globals";
import { PGlite } from "@electric-sql/pglite";
import { expireThelaReservations } from "./thela-inventory-service.js";

let db;
const itemA = "10000000-0000-0000-0000-000000000001";
const itemB = "10000000-0000-0000-0000-000000000002";
const vendorA = "20000000-0000-0000-0000-000000000001";
const vendorB = "20000000-0000-0000-0000-000000000002";
const customerA = "30000000-0000-0000-0000-000000000001";
const customerB = "30000000-0000-0000-0000-000000000002";

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create table thela_items(id uuid primary key, stock_qty integer not null, updated_at timestamptz default now());
    create table thela_reservations(
      id uuid primary key, thela_user_id uuid not null, thela_item_id uuid not null,
      customer_user_id uuid not null, quantity integer not null, status text not null,
      expires_at timestamptz not null, updated_at timestamptz default now()
    );
  `);
});
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("truncate thela_items,thela_reservations");
  await db.query("insert into thela_items(id,stock_qty) values($1,4),($2,10)", [itemA,itemB]);
  await db.query(
    `insert into thela_reservations(id,thela_user_id,thela_item_id,customer_user_id,quantity,status,expires_at)
     values
      ('40000000-0000-0000-0000-000000000001',$1,$3,$5,3,'reserved',now()-interval '1 minute'),
      ('40000000-0000-0000-0000-000000000002',$1,$3,$6,2,'reserved',now()-interval '1 minute'),
      ('40000000-0000-0000-0000-000000000003',$1,$3,$5,4,'reserved',now()+interval '1 hour'),
      ('40000000-0000-0000-0000-000000000004',$1,$4,$5,5,'fulfilled',now()-interval '1 minute'),
      ('40000000-0000-0000-0000-000000000005',$2,$4,$5,6,'reserved',now()-interval '1 minute')`,
    [vendorA,vendorB,itemA,itemB,customerA,customerB],
  );
});

test("expired reservations restore available stock once and leave live or fulfilled reservations alone", async () => {
  const first = await expireThelaReservations(db, { thelaUserId: vendorA });
  expect(first).toEqual({ reservations: 2, quantity: 5 });
  expect((await db.query("select stock_qty from thela_items where id=$1", [itemA])).rows[0].stock_qty).toBe(9);
  expect((await db.query("select status from thela_reservations where id='40000000-0000-0000-0000-000000000003'")).rows[0].status).toBe("reserved");
  expect((await expireThelaReservations(db, { thelaUserId: vendorA }))).toEqual({ reservations: 0, quantity: 0 });
  expect((await db.query("select stock_qty from thela_items where id=$1", [itemA])).rows[0].stock_qty).toBe(9);
  expect((await db.query("select status from thela_reservations where id='40000000-0000-0000-0000-000000000004'")).rows[0].status).toBe("fulfilled");
});

test("expiry scope restores only the selected item or customer reservations", async () => {
  const result = await expireThelaReservations(db, { itemId: itemB, customerUserId: customerA });
  expect(result).toEqual({ reservations: 1, quantity: 6 });
  expect((await expireThelaReservations(db, { thelaUserId: vendorB })).quantity).toBe(0);
  expect((await db.query("select stock_qty from thela_items where id=$1", [itemB])).rows[0].stock_qty).toBe(16);
});
