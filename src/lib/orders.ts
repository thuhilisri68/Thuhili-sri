import { revalidateTag } from "next/cache";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { db } from "./db";
import { equal, hmac, HttpError, secret, sha } from "./http";
import { GatewayError, razor, validatePayment, type GatewayPayment } from "./razorpay";
import { z } from "zod";
import { checkout, verification } from "./validation";

type Order = { id: string; ref: string; status: string; total: string | number; customer: { city: string; mobile: string; name: string }; gateway_order: string | null; paid_at: string | null; expires_at: string; history: unknown };
export async function createCheckout(payload: z.infer<typeof checkout>) {
  const publicKey = secret("RAZORPAY_KEY_ID");
  secret("RAZORPAY_KEY_SECRET");
  const token = await hmac(secret("AUTH_SECRET"), "tracking:" + payload.key);
  const requestHash = await sha(JSON.stringify({ ...payload, items: [...payload.items].sort((a, b) => a.id.localeCompare(b.id)) }));
  const trackingHash = await sha(token);
  const sql = db();
  const itemJson = JSON.stringify(payload.items);
  const customer = JSON.stringify(payload.customer);
  const [order] = await sql`SELECT * FROM reserve_order(${itemJson}::jsonb,${payload.pin},${payload.coupon},${customer}::jsonb,${payload.key}::uuid,${requestHash},${trackingHash})` as Order[];
  revalidateTag("storefront");
  if (order.status === "review" || order.status === "cancelled" || (!order.paid_at && Date.parse(order.expires_at) <= Date.now())) {
    throw new HttpError(409, "This reservation expired or requires store assistance. Start a fresh checkout to place another order.");
  }
  const total = Number(order.total);
  if (order.paid_at) return { paid: true, token, total };
  if (order.gateway_order) return { paid: false, gatewayOrder: order.gateway_order, token, total, publicKey };
  const claimed = await sql`UPDATE orders SET gateway_state='creating' WHERE id=${order.id} AND status='pending' AND gateway_state='new' RETURNING id`;
  if (!claimed.length) throw new HttpError(409, "Your payment order is being prepared. Try again shortly.");
  try {
    const gateway = await razor<{ id: string; amount: number; currency: string }>("orders", { amount: total, currency: "INR", receipt: order.ref });
    if (!/^order_[A-Za-z0-9]+$/.test(gateway.id) || gateway.amount !== total || gateway.currency !== "INR") throw new HttpError(502, "Payment order could not be verified.");
    await sql`UPDATE orders SET gateway_order=${gateway.id},gateway_state='ready' WHERE id=${order.id} AND gateway_state='creating'`;
    return { paid: false, gatewayOrder: gateway.id, token, total, publicKey };
  } catch (error) {
    if (error instanceof GatewayError && [400,401,403].includes(error.status)) await sql`UPDATE orders SET gateway_state='new' WHERE id=${order.id} AND gateway_state='creating'`;
    throw new HttpError(502, "The payment gateway could not prepare this order. Please try again shortly.");
  }
}
export async function trackOrder(token: string) {
  const hash = await sha(token);
  const sql = db();
  const [row] = await sql`SELECT o.ref,o.total,o.status,o.history,CASE WHEN s.order_id IS NOT NULL THEN jsonb_build_object('carrier',s.carrier,'reference',s.reference) END AS shipment
    FROM orders o LEFT JOIN shipments s ON o.id=s.order_id WHERE tracking_hash=${hash}`;
  if (!row) throw new HttpError(404, "No order matches that tracking token.");
  return { ...row, total: Number(row.total) };
}
async function enqueue(order: Order, status: string | null) {
  if (status !== "paid") return;
  try {
    const { env } = getCloudflareContext();
    await (env as { NOTIFICATIONS?: { send(message: { orderId: string }): Promise<void> } }).NOTIFICATIONS?.send({ orderId: order.id });
  } catch {}
}
export async function record(order: Order, payment: GatewayPayment, event: string) {
  validatePayment(payment, order.gateway_order!, Number(order.total));
  const sql = db();
  const [result] = await sql`SELECT record_payment(${order.gateway_order},${payment.id},${payment.amount},${payment.status},${event}) AS status`;
  if (result.status === "paid") revalidateTag("storefront");
  if (payment.status === "captured") await enqueue(order, result.status);
  return result.status;
}
export async function checkPayment(payload: z.infer<typeof verification>) {
  const hash = await sha(payload.token);
  const sql = db();
  const [order] = await sql`SELECT * FROM orders WHERE tracking_hash=${hash}` as Order[];
  if (!order?.gateway_order || order.gateway_order !== payload.razorpay_order_id) throw new HttpError(404, "Payment order was not found.");
  const signature = await hmac(secret("RAZORPAY_KEY_SECRET"), order.gateway_order + "|" + payload.razorpay_payment_id);
  if (!equal(signature, payload.razorpay_signature)) throw new HttpError(400, "Payment signature could not be verified.");
  const payment = await razor<GatewayPayment>(`payments/${payload.razorpay_payment_id}`);
  if (payment.id !== payload.razorpay_payment_id) throw new HttpError(400, "Unexpected payment reference.");
  const status = await record(order, payment, `callback:${payment.id}:${payment.status}`);
  return { paid: ["paid","confirmed","processing","packed","shipped","out_for_delivery","delivered"].includes(status), status };
}
export async function paymentWebhook(raw: string, signature: string, eventId: string | null) {
  if (!equal(await hmac(secret("RAZORPAY_WEBHOOK_SECRET"), raw), signature)) throw new HttpError(400, "Invalid webhook signature.");
  const parsed = JSON.parse(raw);
  const sql = db();
  const event = eventId && /^[A-Za-z0-9_-]{1,150}$/.test(eventId) ? eventId : await sha(raw);
  if (["payment.captured", "payment.failed", "payment.authorized"].includes(parsed.event)) {
    const payment = parsed.payload?.payment?.entity as GatewayPayment | undefined;
    if (!payment || !/^pay_[A-Za-z0-9]+$/.test(payment.id) || !/^order_[A-Za-z0-9]+$/.test(payment.order_id) || payment.status !== parsed.event.split(".")[1]) throw new HttpError(400, "Malformed payment event.");
    const [order] = await sql`SELECT * FROM orders WHERE gateway_order=${payment.order_id}` as Order[];
    if (!order) throw new HttpError(503, "Payment order has not been reconciled.");
    await record(order, payment, "webhook:" + event);
  }
  if (["refund.processed","refund.failed"].includes(parsed.event)) {
    const refund = parsed.payload?.refund?.entity;
    if (!refund || !/^rfnd_[A-Za-z0-9]+$/.test(refund.id) || !/^pay_[A-Za-z0-9]+$/.test(refund.payment_id) || refund.status !== parsed.event.split(".")[1]) throw new HttpError(400, "Malformed refund event.");
    const [result] = await sql`WITH eligible AS (
      SELECT r.order_id FROM refunds r WHERE r.payment_id=${refund.payment_id} AND r.amount=${refund.amount} AND (r.gateway_id IS NULL OR r.gateway_id=${refund.id})
    ), logged AS (
      INSERT INTO payment_events(id,order_id,kind) SELECT ${"webhook:" + event},order_id,${parsed.event} FROM eligible ON CONFLICT DO NOTHING RETURNING order_id
    ), changed AS (
      UPDATE refunds r SET gateway_id=${refund.id},status=${refund.status} FROM logged WHERE r.order_id=logged.order_id AND r.status<>'processed' RETURNING r.order_id
    )
    UPDATE orders o SET status='refunded',history=history || jsonb_build_object('status','refunded','at',now()) FROM changed
    WHERE o.id=changed.order_id AND ${refund.status}='processed' RETURNING o.id`;
    return { received: true, updated: Boolean(result) };
  }
  return { received: true };
}
