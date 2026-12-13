import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const item = "00000000-0000-4000-8000-000000000001";
const key = (index: number) => `00000000-0000-4000-8000-00000000000${index}`;
const input = (quantity = 1) => JSON.stringify([{ id: item, quantity }]);
const shop = (quantity: number, order: number, code = "") => db.query<{ id: string; total: number }>(
  "SELECT id,total::int FROM reserve_order($1::jsonb,'600001',$2,$3::jsonb,$4::uuid,$5,$6)",
  [input(quantity), code, JSON.stringify({ name: "Test Fixture", city: "Chennai" }), key(order), "request-" + order, "tracking-" + order]
);
async function stock() {
  return (await db.query<{ stock: number; reserved: number; sold: number }>("SELECT stock,reserved,sold FROM variants WHERE id=$1", [item])).rows[0];
}
before(async () => {
  for (const file of ["001_store.sql", "002_admin.sql", "003_delivery.sql"]) await db.exec(await readFile(new URL("../db/migrations/" + file, import.meta.url), "utf8"));
  await db.exec(`
    INSERT INTO shipping_zones(name,prefix,charge,free_threshold,tax_bps) VALUES('Fixture zone','600',5000,100000,500);
    INSERT INTO coupons(code,kind,value,minimum,max_uses) VALUES('FIXTURE','percent',10,40000,1);
    INSERT INTO products(slug,name,category,description,status) VALUES('fixture','Fixture','6-yard-sarees','Test fixture','published');
    INSERT INTO variants(id,product_id,label,sku,price,stock)
      SELECT '${item}',id,'6 yards','FIXTURE-01',50000,2 FROM products WHERE slug='fixture';
  `);
});
after(() => db.close());

test("quotes reflect real price, the shipping zone, coupon and tax", async () => {
  const [row] = (await db.query<{ result: Record<string, number> }>("SELECT calculate_quote($1::jsonb,'600001','FIXTURE')-'lines' AS result", [input()])).rows;
  assert.deepEqual(row.result, { subtotal: 50000, discount: 5000, shipping: 5000, tax: 2500, total: 52500 });
  await assert.rejects(db.query("SELECT calculate_quote($1::jsonb,'100001','')", [input()]), /unavailable/);
});
test("competing reservations cannot oversell and captured webhooks deduct once", async () => {
  const outcome = await Promise.allSettled([shop(2, 1), shop(2, 2)]);
  assert.equal(outcome.filter(result => result.status === "fulfilled").length, 1);
  assert.deepEqual(await stock(), { stock: 2, reserved: 2, sold: 0 });
  const [order] = (await db.query<{ id: string; checkout_key: string; total: string }>("UPDATE orders SET gateway_order='order_fixture' RETURNING id,checkout_key,total")).rows;
  assert.equal((await shop(2, Number(order.checkout_key.slice(-1)))).rows[0].id, order.id);
  await assert.rejects(db.query("SELECT record_payment('order_fixture','pay_fixture',1,'captured','bad')"), /amount mismatch/);
  await db.query("SELECT record_payment('order_fixture','pay_fixture',$1,'failed','failure')", [order.total]);
  assert.equal((await stock()).reserved, 2);
  await db.query("SELECT record_payment('order_fixture','pay_fixture',$1,'captured','webhook-one')", [order.total]);
  await db.query("SELECT record_payment('order_fixture','pay_fixture',$1,'captured','webhook-one')", [order.total]);
  await db.query("SELECT record_payment('order_fixture','pay_fixture',$1,'captured','callback-one')", [order.total]);
  assert.deepEqual(await stock(), { stock: 0, reserved: 0, sold: 2 });
  assert.equal((await db.query<{ count: number }>("SELECT count(*)::int AS count FROM notification_jobs")).rows[0].count, 1);
});
test("expired stock returns to inventory and late captures go to review", async () => {
  await db.query("UPDATE variants SET stock=2 WHERE id=$1", [item]);
  const order = (await shop(1, 3, "FIXTURE")).rows[0];
  await assert.rejects(shop(1, 4, "FIXTURE"), /usage limit/);
  await db.query("UPDATE orders SET gateway_order='order_late',expires_at=now()-interval '1 minute' WHERE id=$1", [order.id]);
  await db.query("SELECT expire_reservations()");
  const state = await db.query<{ record_payment: string }>("SELECT record_payment('order_late','pay_late',$1,'captured','late-capture')", [order.total]);
  assert.equal(state.rows[0].record_payment, "review");
  assert.deepEqual(await stock(), { stock: 2, reserved: 0, sold: 2 });
});
test("product save adds initial stock to the ledger and preserves inventory on edit", async () => {
  const actor = (await db.query<{ id: string }>("INSERT INTO admin_users(email,password_hash,role,mfa_secret) VALUES('test@example.test','fixture','super','fixture') RETURNING id")).rows[0].id;
  const draft = { slug: "new-piece", name: "New piece", category: "6-yard-sarees", description: "Fixture", attributes: {}, images: [], status: "draft", featured: false, newest: false, bestSeller: false, variants: [{ label: "One", sku: "NEW-FIXTURE", stock: 9, price: 20000 }] };
  await db.query("SELECT save_product($1::jsonb,$2::uuid)", [JSON.stringify(draft), actor]);
  await db.query("SELECT save_product($1::jsonb,$2::uuid)", [JSON.stringify({ ...draft, name: "Updated piece", variants: [{ ...draft.variants[0], stock: 4 }] }), actor]);
  const [row] = (await db.query<{ name: string; stock: number }>("SELECT p.name,v.stock FROM variants v JOIN products p ON p.id=v.product_id WHERE v.sku='NEW-FIXTURE'")).rows;
  assert.deepEqual(row, { name: "Updated piece", stock: 9 });
});
