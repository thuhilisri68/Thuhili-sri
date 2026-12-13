import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import type { D1Database } from "@cloudflare/workers-types";
import { d1 } from "../src/lib/db";
import { expireReservations, quoteBasket, recordD1Payment, reserveOrder } from "../src/lib/commerce-db";
import { saveD1Product } from "../src/lib/admin-store";

const runtime = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: "export default { fetch() { return new Response('D1 test'); } }",
  d1Databases: ["DB"]
}));
let sql: ReturnType<typeof d1>;
const item = "00000000-0000-4000-8000-000000000001";
const key = (index: number) => `00000000-0000-4000-8000-00000000000${index}`;
const basket = (quantity = 1, coupon = "", pin = "600001") => ({ items: [{ id: item, quantity }], coupon, pin });
const shop = (quantity: number, order: number, code = "", digest = "request-" + order) =>
  reserveOrder(sql, basket(quantity, code), { name: "Test Fixture", city: "Chennai" }, key(order), digest, "tracking-" + order);

async function stock() {
  const [row] = await sql`SELECT stock,reserved,sold FROM variants WHERE id=${item}`;
  return row;
}
before(async () => {
  const binding = await runtime.getD1Database("DB") as unknown as D1Database;
  sql = d1(binding);
  const migration = await readFile(new URL("../db/d1/0001_store.sql", import.meta.url), "utf8");
  const statements = migration.trim().split(/(?<=;)\r?\n+(?=(?:CREATE|INSERT)\b)/);
  await binding.batch(statements.map(statement => binding.prepare(statement)));
  await sql.transaction(tx => [
    tx`INSERT INTO shipping_zones(name,prefix,charge,free_threshold,tax_bps) VALUES('Fixture zone','600',5000,100000,500)`,
    tx`INSERT INTO coupons(code,kind,value,minimum,max_uses) VALUES('FIXTURE','percent',10,40000,1)`,
    tx`INSERT INTO products(slug,name,category,description,status) VALUES('fixture','Fixture','6-yard-sarees','Test fixture','published')`,
    tx`INSERT INTO variants(id,product_id,label,sku,price,stock)
      SELECT ${item},id,'6 yards','FIXTURE-01',50000,2 FROM products WHERE slug='fixture'`
  ]);
});

after(() => runtime.dispose());

test("quotes reflect real price, the shipping zone, coupon and tax", async () => {
  assert.deepEqual(await quoteBasket(sql, basket(1, "FIXTURE")), { subtotal: 50000, discount: 5000, shipping: 5000, tax: 2500, total: 52500 });
  await assert.rejects(quoteBasket(sql, basket(1, "", "100001")), /unavailable/);
  const [product] = await sql`SELECT * FROM storefront_products WHERE slug='fixture'`;
  assert.deepEqual(product.variants, [{ id: item, label: "6 yards", sku: "FIXTURE-01", price: 50000, available: 2 }]);
});

test("competing reservations cannot oversell and captured webhooks deduct once", async () => {
  const outcome = await Promise.allSettled([shop(2, 1), shop(2, 2)]);
  assert.equal(outcome.filter(result => result.status === "fulfilled").length, 1);
  assert.deepEqual(await stock(), { stock: 2, reserved: 2, sold: 0 });
  const [order] = await sql`UPDATE orders SET gateway_order='order_fixture' RETURNING id,checkout_key,total`;
  const winner = Number(order.checkout_key.slice(-1));
  assert.equal((await shop(2, winner)).id, order.id);
  await assert.rejects(shop(2, winner, "", "different-request"), /checkout request has changed/);
  const pay = (event: string, status = "captured", amount = order.total) => recordD1Payment(sql, "order_fixture", "pay_fixture", amount, status, event);
  await assert.rejects(pay("bad", "captured", 1), /amount mismatch/);
  assert.deepEqual(await sql`SELECT id FROM payment_events WHERE id='bad'`, []);
  await pay("failure", "failed");
  assert.equal((await stock()).reserved, 2);
  await pay("webhook-one");
  await pay("webhook-one");
  await pay("callback-one");
  assert.deepEqual(await stock(), { stock: 0, reserved: 0, sold: 2 });
  assert.deepEqual(await sql`SELECT count(*) AS count FROM notification_jobs`, [{ count: 1 }]);
});

test("expired stock returns to inventory and late captures go to review", async () => {
  await sql`UPDATE variants SET stock=2 WHERE id=${item}`;
  const order = await shop(1, 3, "FIXTURE");
  await assert.rejects(shop(1, 4, "FIXTURE"), /usage limit/);
  await sql`UPDATE orders SET gateway_order='order_late',expires_at='2000-01-01T00:00:00.000Z' WHERE id=${order.id}`;
  await expireReservations(sql);
  assert.equal(await recordD1Payment(sql, "order_late", "pay_late", order.total, "captured", "late-capture"), "review");
  assert.deepEqual(await stock(), { stock: 2, reserved: 0, sold: 2 });
});

test("product save adds initial stock to the ledger and preserves inventory on edit", async () => {
  const [actor] = await sql`INSERT INTO admin_users(email,password_hash,role,mfa_secret)
    VALUES('test@example.test','fixture','super','fixture') RETURNING id`;
  const draft = { slug: "new-piece", name: "New piece", category: "6-yard-sarees", description: "Fixture", attributes: {}, images: [],
    status: "draft" as const, featured: false, newest: false, bestSeller: false, variants: [{ label: "One", sku: "NEW-FIXTURE", stock: 9, price: 20000 }] };
  await saveD1Product(sql, draft, actor.id);
  await saveD1Product(sql, { ...draft, name: "Updated piece", variants: [{ ...draft.variants[0], stock: 4 }] }, actor.id);
  const rows = await sql`SELECT p.name,v.stock,m.quantity FROM variants v JOIN products p ON p.id=v.product_id
    JOIN inventory_movements m ON m.variant_id=v.id AND m.kind='initial' WHERE v.sku='NEW-FIXTURE'`;
  assert.deepEqual(rows, [{ name: "Updated piece", stock: 9, quantity: 9 }]);
});
