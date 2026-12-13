import type { d1 } from "./db";
import { HttpError } from "./http";

type Database = ReturnType<typeof d1>;
type Basket = { items: { id: string; quantity: number }[]; pin: string; coupon: string };
export type Order = { id: string; ref: string; status: string; total: number; gateway_order: string | null; paid_at: string | null; expires_at: string };
const requested = `SELECT value->>'id' AS id, value->>'quantity' AS quantity FROM json_each(?1)`;
const quoteCTE = `WITH requested AS (${requested}),
  lines AS (
    SELECT r.quantity,v.price,v.stock-v.reserved AS available
      FROM requested r JOIN variants v ON v.id=r.id AND v.active
      JOIN products p ON p.id=v.product_id AND p.status='published'
      JOIN categories c ON c.slug=p.category AND c.active
  ), cart AS (
    SELECT count(*) AS matched, coalesce(sum(quantity*price),0) AS subtotal,
      coalesce(min(quantity BETWEEN 1 AND 10 AND quantity<=available),0) AS available
      FROM lines
  ), zone AS (
    SELECT * FROM shipping_zones WHERE substr(?2,1,length(prefix))=prefix
      ORDER BY length(prefix) DESC LIMIT 1
  ), offer AS (
    SELECT c.*, (SELECT count(*) FROM orders o WHERE o.coupon=c.code AND
       (o.paid_at IS NOT NULL OR (o.status='pending' AND o.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')))) AS used
      FROM coupons c WHERE c.code=?3 AND c.active AND (c.expires_at IS NULL OR julianday(c.expires_at)>julianday('now'))
  ), discounted AS (
    SELECT subtotal,
      CASE WHEN offer.code IS NULL THEN 0 ELSE min(subtotal-1,
        CASE offer.kind WHEN 'fixed' THEN offer.value ELSE (subtotal*offer.value+50)/100 END) END AS discount,
      zone.charge,zone.free_threshold,zone.tax_bps,
      CASE
        WHEN zone.id IS NULL THEN 'Delivery is unavailable for this PIN code.'
        WHEN (SELECT count(*) FROM requested) NOT BETWEEN 1 AND 30 THEN 'Your bag needs between 1 and 30 variants.'
        WHEN matched <> (SELECT count(DISTINCT id) FROM requested) OR matched <> (SELECT count(*) FROM requested) THEN 'One or more pieces are no longer available.'
        WHEN NOT available THEN 'One or more pieces are unavailable in that quantity.'
        WHEN ?3<>'' AND (offer.code IS NULL OR offer.minimum>subtotal) THEN 'The coupon is unavailable for this bag.'
        WHEN offer.max_uses IS NOT NULL AND offer.max_uses<=offer.used THEN 'The coupon has reached its usage limit.'
      END AS error FROM cart LEFT JOIN zone ON true LEFT JOIN offer ON true
  ), delivery AS (
    SELECT *,CASE WHEN subtotal-discount >= free_threshold THEN 0 ELSE charge END AS shipping FROM discounted
  ), totals AS (
    SELECT *, ((subtotal-discount+shipping)*tax_bps+5000)/10000 AS tax FROM delivery
  )`;

function parameters(basket: Basket) {
  return [JSON.stringify(basket.items), basket.pin, basket.coupon] as const;
}

export async function quoteBasket(sql: Database, basket: Basket) {
  const [{ error, ...quote }] = await sql.query(`${quoteCTE}
    SELECT subtotal, discount, shipping, tax, subtotal-discount+shipping+tax AS total, error FROM totals`, ...parameters(basket));
  if (error) throw new HttpError(409, error);
  return quote;
}

export async function reserveOrder(sql: Database, basket: Basket, customer: unknown, key: string, digest: string, trackingHash: string) {
  const id = crypto.randomUUID();
  const [, , , orders, problems] = await sql.transaction((tx, statement) => [
    statement(`${quoteCTE}
      INSERT INTO orders(id,checkout_key,request_hash,tracking_hash,customer,destination,coupon,subtotal,discount,shipping,tax,total)
      SELECT ?4,?5,?6,?7,?8,?2,NULLIF(?3,''),subtotal,discount,shipping,tax,subtotal-discount+shipping+tax
      FROM totals WHERE error IS NULL
      ON CONFLICT(checkout_key) DO NOTHING`, ...parameters(basket), id, key, digest, trackingHash, JSON.stringify(customer)),
    statement(`WITH requested AS (${requested})
      INSERT INTO order_items(order_id,variant_id,name,sku,label,quantity,unit_price)
      SELECT o.id,v.id,p.name,v.sku,v.label,r.quantity,v.price
      FROM orders o JOIN requested r ON true JOIN variants v ON v.id=r.id JOIN products p ON p.id=v.product_id
      WHERE o.id=?2`, JSON.stringify(basket.items), id),
    tx`INSERT INTO stock_reservations(order_id,variant_id,quantity)
      SELECT order_id,variant_id,quantity FROM order_items WHERE order_id=${id}`,
    tx`SELECT id,ref,status,total,gateway_order,paid_at,expires_at,request_hash FROM orders WHERE checkout_key=${key}`,
    statement(`${quoteCTE} SELECT error FROM totals`, ...parameters(basket))
  ]);
  const order = orders[0] as (Order & { request_hash: string }) | undefined;
  if (!order) throw new HttpError(409, problems[0]?.error ?? "Your checkout could not be prepared.");
  if (order.request_hash !== digest) throw new HttpError(409, "This checkout request has changed.");
  return order;
}

export async function expireReservations(sql: Database) {
  return sql`UPDATE orders SET status='cancelled',
    history=json_insert(history,'$[#]',json_object('status','cancelled','at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
    WHERE id IN (SELECT id FROM orders WHERE status='pending' AND expires_at<strftime('%Y-%m-%dT%H:%M:%fZ','now') ORDER BY expires_at LIMIT 50)
    RETURNING id`;
}

export async function recordD1Payment(sql: Database, gateway: string, payment: string, paise: number, state: string, event: string) {
  const [, , , rows] = await sql.transaction(tx => [
    tx`INSERT INTO payment_events(id,order_id,kind) SELECT ${event},id,${state}
      FROM orders WHERE gateway_order=${gateway} ON CONFLICT(id) DO NOTHING`,
    tx`INSERT INTO payments(id,order_id,amount,status) SELECT ${payment},id,${paise},${state}
      FROM orders WHERE gateway_order=${gateway} AND changes()=1
      ON CONFLICT(id) DO UPDATE SET status=excluded.status WHERE payments.status<>'captured'`,
    tx`UPDATE orders SET
      history=json_insert(history,'$[#]',json_object('status',CASE WHEN status='pending' THEN 'paid' ELSE 'review' END,'at',strftime('%Y-%m-%dT%H:%M:%fZ','now'))),
      paid_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),status=CASE WHEN status='pending' THEN 'paid' ELSE 'review' END
      WHERE gateway_order=${gateway} AND paid_at IS NULL AND ${state}='captured'
      AND EXISTS (SELECT 1 FROM payments WHERE id=${payment} AND order_id=orders.id AND status='captured')`,
    tx`SELECT status FROM orders WHERE gateway_order=${gateway}`
  ]);
  return rows[0]?.status as string | undefined;
}
