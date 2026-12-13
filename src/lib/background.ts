import { db } from "./db";
import { money } from "./catalog";
import { razor, validatePayment, type GatewayPayment } from "./razorpay";

export type Job = { orderId: string };
export type NotificationConfig = {
  WHATSAPP_API_VERSION?: string; WHATSAPP_ACCESS_TOKEN?: string; WHATSAPP_PHONE_NUMBER_ID?: string; WHATSAPP_ORDER_TEMPLATE_NAME?: string;
  WHATSAPP_TEMPLATE_LANGUAGE?: string; WHATSAPP_ADMIN_NUMBER?: string; WHATSAPP_ADMIN_OPTED_IN?: string; APP_URL?: string;
};
type GatewayOrder = { id: string; amount: number; currency: string; receipt: string };

export async function reconcileOrders() {
  const sql = db();
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) return;
  const creating = await sql`SELECT id,ref,total FROM orders WHERE gateway_state='creating' AND gateway_order IS NULL AND created_at>now()-interval '1 day' ORDER BY created_at LIMIT 10`;
  await Promise.allSettled(creating.map(async order => {
    const found = await razor<{ items: GatewayOrder[] }>(`orders?receipt=${encodeURIComponent(order.ref)}&count=10`);
    const candidate = found.items.find(item => item.receipt === order.ref && item.amount === Number(order.total) && item.currency === "INR");
    if (candidate) await sql`UPDATE orders SET gateway_state='ready',gateway_order=${candidate.id} WHERE id=${order.id} AND gateway_state='creating'`;
  }));
  const pending = await sql`SELECT id,gateway_order,total FROM orders WHERE status='pending' AND gateway_order IS NOT NULL
    AND expires_at < now() + interval '5 minutes' ORDER BY expires_at LIMIT 10`;
  await Promise.allSettled(pending.map(async order => {
    const response = await razor<{ items: GatewayPayment[] }>(`orders/${order.gateway_order}/payments`);
    for (const payment of response.items.filter(payment => payment.status === "captured")) {
      validatePayment(payment, order.gateway_order, Number(order.total));
      await sql`SELECT record_payment(${order.gateway_order},${payment.id},${payment.amount},${payment.status},${"reconcile:" + payment.id})`;
    }
  }));
}
export async function scheduledJobs() {
  const sql = db();
  await reconcileOrders();
  await sql`SELECT expire_reservations()`;
  await sql`DELETE FROM rate_limits WHERE expires_at<now()`;
  await sql`DELETE FROM admin_sessions WHERE expires_at<now()`;
  // A send interrupted after reaching Meta needs operator reconciliation before it can be retried.
  await sql`UPDATE notification_jobs SET status='failed',last_error='Delivery acknowledgement missing',updated_at=now()
    WHERE status='sending' AND lease_until<now()`;
  return await sql`SELECT order_id AS "orderId" FROM notification_jobs WHERE status='pending' AND run_after<=now() ORDER BY run_after LIMIT 100` as Job[];
}
export async function deliverNotification(job: Job, env: NotificationConfig) {
  const sql = db();
  const [order] = await sql`WITH claim AS (
    UPDATE notification_jobs SET status='sending',attempts=attempts+1,lease_until=now()+interval '2 minutes',updated_at=now()
      WHERE order_id=${job.orderId} AND status='pending' AND run_after<=now() RETURNING order_id,attempts
    )
    SELECT o.id,o.ref,o.total,o.customer,claim.attempts,
      (SELECT string_agg(name || ' × ' || quantity, ', ' ORDER BY name) FROM order_items WHERE order_id=o.id) AS products,
      (SELECT sum(quantity)::int FROM order_items WHERE order_id=o.id) AS quantity
      FROM claim JOIN orders o ON o.id=claim.order_id`;
  if (!order) return;
  let providerId: string | null = null;
  let status = "failed", reason: string | null = null;
  const expires = Math.min(3600, 60 * 2 ** Number(order.attempts));
  const recipient = env.WHATSAPP_ADMIN_NUMBER?.replace(/\D/g, "");
  const version = env.WHATSAPP_API_VERSION;
  if (!(env.WHATSAPP_ADMIN_OPTED_IN === "true" && env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_ORDER_TEMPLATE_NAME &&
        /^[0-9]{6,30}$/.test(env.WHATSAPP_PHONE_NUMBER_ID ?? "") && /^v\d+\.\d+$/.test(version ?? "") && recipient && env.APP_URL)) {
    reason = "WhatsApp configuration or recipient opt-in is missing";
  } else {
    try {
      const values = [order.ref, order.customer.name, order.customer.mobile, order.products, order.quantity, money(Number(order.total)), "Paid", order.customer.city, new URL(`/admin/orders?ref=${encodeURIComponent(order.ref)}`, env.APP_URL).href];
      const parameters = values.map(value => ({ type: "text", text: String(value).replace(/\s+/g, " ").slice(0, 300) }));
      const response = await fetch(`https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` },
        body: JSON.stringify({ messaging_product: "whatsapp", to: recipient, type: "template", template: { name: env.WHATSAPP_ORDER_TEMPLATE_NAME, language: { code: env.WHATSAPP_TEMPLATE_LANGUAGE || "en" }, components: [{ type: "body", parameters }] } }),
        signal: AbortSignal.timeout(15000)
      });
      if (response.ok) {
        const data = await response.json() as { messages?: { id: string }[] };
        providerId = data.messages?.[0]?.id ?? null;
        status = providerId ? "sent" : "failed";
        if (!providerId) reason = "Provider did not supply a message ID";
      } else {
        const retry = response.status === 429 || response.status >= 500;
        status = retry && order.attempts < 6 ? "pending" : "failed";
        reason = `Provider returned HTTP ${response.status}`;
      }
    } catch { reason = "Delivery acknowledgement missing"; }
  }
  await sql.transaction(tx => [
    tx`UPDATE notification_jobs SET status=${status},provider_id=${providerId},run_after=now()+${expires} * interval '1 second',
      lease_until=NULL,last_error=${reason},updated_at=now() WHERE order_id=${job.orderId} AND status='sending'`,
    tx`INSERT INTO notification_logs(order_id,status,provider_id) VALUES(${job.orderId},${status},${providerId})`
  ]);
}
