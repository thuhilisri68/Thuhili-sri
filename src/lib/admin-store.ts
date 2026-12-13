import { z } from "zod";
import { defaultSite } from "./catalog";
import { db, type d1 } from "./db";
import { HttpError } from "./http";
import { razor, GatewayError } from "./razorpay";
import { roles, type Admin, type AdminSection } from "./admin-auth";
import { categoryInput, couponInput, productInput, shippingInput, website } from "./validation";

const transitions: Record<string, string> = {
  paid: "confirmed", confirmed: "processing", processing: "packed", packed: "shipped", shipped: "out_for_delivery", out_for_delivery: "delivered"
};
const summaries = [
  "Today’s orders", "Total orders", "Paid order value", "Pending orders", "Delivered orders", "Low-stock variants", "Out-of-stock variants", "Open enquiries", "Notification retries"
];
export async function adminData(section: AdminSection) {
  const sql = db();
  switch (section) {
    case "dashboard": {
      const [metrics, revenue, recent, top, payments, enquiries] = await Promise.all([
        sql`SELECT json_array(
          (SELECT count(*) FROM orders WHERE date(created_at,'+330 minutes')=date('now','+330 minutes')),
          (SELECT count(*) FROM orders),(SELECT COALESCE(sum(total),0) FROM orders WHERE paid_at IS NOT NULL AND status NOT IN ('refunded','review')),
          (SELECT count(*) FROM orders WHERE status='pending'),(SELECT count(*) FROM orders WHERE status='delivered'),
          (SELECT count(*) FROM variants WHERE active AND stock-reserved BETWEEN 1 AND 5),(SELECT count(*) FROM variants WHERE active AND stock=reserved),
          (SELECT count(*) FROM enquiries WHERE state='new'),(SELECT count(*) FROM notification_jobs WHERE status IN ('pending','failed'))) AS "values"`,
        sql`SELECT strftime('%Y-%m',paid_at,'+330 minutes') AS month,CAST(sum(total) AS TEXT) AS paise FROM orders WHERE paid_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 year') AND status NOT IN ('refunded','review') GROUP BY 1 ORDER BY 1`,
        sql`SELECT ref,status,total,created_at FROM orders ORDER BY created_at DESC LIMIT 10`,
        sql`SELECT p.name, SUM(v.sold) AS sold FROM products p JOIN variants v ON p.id=v.product_id GROUP BY p.id HAVING SUM(v.sold)>0 ORDER BY sold DESC LIMIT 10`,
        sql`SELECT p.id, o.ref, p.amount,p.status FROM payments p JOIN orders o ON o.id=p.order_id ORDER BY p.created_at DESC LIMIT 8`,
        sql`SELECT id,customer->>'category' AS category,state,created_at FROM enquiries ORDER BY created_at DESC LIMIT 8`
      ]);
      return { metrics: summaries.map((label, index) => ({ label, value: Number(metrics[0].values[index]) })), revenue, recent, top, payments, enquiries };
    }
    case "products": return sql`SELECT p.slug,p.name,p.category,p.status,p.description,p.attributes,p.images,p.video,p.featured,p.newest,p.best_seller AS "bestSeller",p.seo_title AS "seoTitle",p.seo_description AS "seoDescription",
        COALESCE((SELECT json_group_array(json_patch(json_object('id',v.id,'label',v.label,'sku',v.sku,'price',v.price,'stock',v.stock),json_object('originalPrice',v.original_price)) ORDER BY v.label)
          FROM variants v WHERE v.product_id=p.id AND v.active),'[]') AS variants FROM products p ORDER BY p.updated_at DESC LIMIT 300`;
    case "categories": return sql`SELECT slug,name,group_slug AS "group",image,active,position FROM categories ORDER BY position,name`;
    case "inventory": return { variants: await sql`SELECT v.id,v.sku,v.label,p.name,v.stock,v.reserved,v.stock-v.reserved AS available,v.sold FROM variants v JOIN products p ON p.id=v.product_id ORDER BY p.name,v.label LIMIT 300`,
      movements: await sql`SELECT m.created_at,v.sku,m.kind,m.quantity,m.order_id FROM inventory_movements m JOIN variants v ON v.id=m.variant_id ORDER BY m.id DESC LIMIT 100` };
    case "orders": return sql`SELECT id,ref,status,total,customer,created_at FROM orders ORDER BY created_at DESC LIMIT 150`;
    case "payments": return sql`SELECT p.id,o.ref,p.amount,p.status,p.created_at FROM payments p JOIN orders o ON o.id=p.order_id ORDER BY p.created_at DESC LIMIT 150`;
    case "refunds": return sql`SELECT o.ref,r.* FROM refunds r JOIN orders o ON r.order_id=o.id ORDER BY r.created_at DESC LIMIT 150`;
    case "customers": return sql`SELECT customer->>'email' AS email, max(customer->>'name') AS name,count(*) AS orders,max(created_at) AS last_order FROM orders GROUP BY 1 ORDER BY last_order DESC LIMIT 150`;
    case "coupons": return sql`SELECT code,kind,value,minimum,active,max_uses AS "maxUses",expires_at AS "expiresAt" FROM coupons ORDER BY code`;
    case "media": return (await sql`SELECT key,type,size,alt,created_at FROM media_assets ORDER BY created_at DESC LIMIT 200`).map(row => ({ ...row, url: publicMediaUrl(row.key) }));
    case "website": {
      const [row] = await sql`SELECT draft,published FROM website_content WHERE id=1`;
      return { draft: row?.draft ?? row?.published ?? defaultSite, published: row?.published ?? defaultSite };
    }
    case "enquiries": return sql`SELECT id,customer,state,created_at FROM enquiries ORDER BY created_at DESC LIMIT 150`;
    case "notifications": return { jobs: await sql`SELECT o.ref,j.* FROM notification_jobs j JOIN orders o ON o.id=j.order_id ORDER BY j.updated_at DESC LIMIT 150`, logs: await sql`SELECT * FROM notification_logs ORDER BY id DESC LIMIT 150` };
    case "reports": return sql`SELECT strftime('%Y-%m',created_at,'+330 minutes') AS month,count(*) AS orders,
      COALESCE(sum(total) FILTER(WHERE paid_at IS NOT NULL AND status NOT IN ('refunded','review')),0) AS sales_paise FROM orders GROUP BY 1 ORDER BY 1 DESC LIMIT 24`;
    case "users": return sql`SELECT id,email,role,disabled,created_at FROM admin_users ORDER BY created_at`;
    case "settings": return sql`SELECT name,prefix,charge,free_threshold AS "freeThreshold",tax_bps AS "taxBps" FROM shipping_zones ORDER BY prefix`;
    case "audit-logs": return sql`SELECT a.id,u.email,a.action,a.target,a.created_at FROM audit_log a LEFT JOIN admin_users u ON a.actor_id=u.id ORDER BY a.id DESC LIMIT 200`;
  }
}
export const publicMediaUrl = (key: string) => `/api/media/${key.split("/").map(encodeURIComponent).join("/")}`;

export async function change(section: AdminSection, payload: unknown, admin: Admin) {
  const sql = db();
  switch (section) {
    case "products": {
      const value = productInput.parse(payload);
      await saveD1Product(sql, value, admin.id);
      return value.slug;
    }
    case "categories": {
      const value = categoryInput.parse(payload);
      await sql.transaction(tx => [
        tx`INSERT INTO categories(slug,name,group_slug,image,active,position) VALUES(${value.slug},${value.name},${value.group},${value.image ? JSON.stringify(value.image) : null},${value.active},${value.position})
          ON CONFLICT(slug) DO UPDATE SET name=excluded.name,group_slug=excluded.group_slug,image=excluded.image,active=excluded.active,position=excluded.position`,
        tx`INSERT INTO audit_log(actor_id,action,target) VALUES(${admin.id},'category.save',${value.slug})`
      ]);
      return value.slug;
    }
    case "inventory": {
      const value = z.object({ id: z.uuid(), delta: z.int().min(-1000000).max(1000000).refine(value => value !== 0) }).parse(payload);
      const [rows] = await sql.transaction(tx => [
        tx`UPDATE variants SET stock=stock+${value.delta} WHERE id=${value.id} RETURNING id`,
        tx`INSERT INTO inventory_movements(variant_id,actor_id,kind,quantity)
          SELECT ${value.id},${admin.id},'manual',${value.delta} WHERE changes()=1`,
        tx`INSERT INTO audit_log(actor_id,action,target) SELECT ${admin.id},'inventory.adjust',${value.id} WHERE changes()=1`
      ]);
      if (!rows.length) throw new HttpError(404, "Variant was not found.");
      return value.id;
    }
    case "orders": {
      if (admin.role === "support") throw new HttpError(403, "This role has read-only access to orders.");
      const order = z.object({ ref: z.string().regex(/^TH-[A-F0-9]{12}$/), status: z.enum(["confirmed","processing","packed","shipped","out_for_delivery","delivered"]), carrier: z.string().trim().max(100).optional(), reference: z.string().trim().max(120).optional() }).parse(payload);
      const previous = Object.keys(transitions).find(status => transitions[status] === order.status);
      if (order.status === "shipped" && (!order.carrier || !order.reference)) throw new HttpError(400, "Enter the shipment carrier and reference.");
      const [rows] = await sql.transaction(tx => [
        tx`UPDATE orders SET status=${order.status},
          history=json_insert(history,'$[#]',json_object('status',${order.status},'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
          WHERE ref=${order.ref} AND status=${previous} RETURNING id`,
        tx`INSERT INTO audit_log(actor_id,action,target) SELECT ${admin.id},${"order." + order.status},${order.ref} WHERE changes()=1`,
        tx`INSERT INTO shipments(order_id,carrier,reference) SELECT id,${order.carrier ?? ""},${order.reference ?? ""}
          FROM orders WHERE ref=${order.ref} AND ${order.status}='shipped' AND changes()=1`
      ]);
      if (!rows.length) throw new HttpError(409, "The order cannot be moved to that status.");
      return order.ref;
    }
    case "refunds": {
      return initiateRefund(z.object({ ref: z.string().regex(/^TH-[A-F0-9]{12}$/) }).parse(payload).ref, admin);
    }
    case "coupons": {
      const value = couponInput.parse(payload);
      await sql.transaction(tx => [
        tx`INSERT INTO coupons(code,kind,value,minimum,active,max_uses,expires_at) VALUES(${value.code},${value.kind},${value.value},${value.minimum},${value.active},${value.maxUses},${value.expiresAt})
          ON CONFLICT(code) DO UPDATE SET kind=excluded.kind,value=excluded.value,minimum=excluded.minimum,active=excluded.active,max_uses=excluded.max_uses,expires_at=excluded.expires_at`,
        tx`INSERT INTO audit_log(actor_id,action,target) VALUES(${admin.id},'coupon.save',${value.code})`
      ]);
      return value.code;
    }
    case "website": {
      const value = z.object({ content: website, publish: z.boolean() }).parse(payload);
      const data = JSON.stringify(value.content);
      await sql.transaction(tx => [
        tx`INSERT INTO website_content(id,draft,published) VALUES(1,${data},CASE WHEN ${value.publish} THEN ${data} END)
          ON CONFLICT(id) DO UPDATE SET draft=excluded.draft,published=COALESCE(excluded.published,website_content.published),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
        tx`INSERT INTO audit_log(actor_id,action,target) VALUES(${admin.id},${value.publish ? "website.publish" : "website.draft"},'website')`
      ]);
      return "website";
    }
    case "enquiries": {
      const value = z.object({ id: z.uuid(), state: z.enum(["new","reviewed","closed"]) }).parse(payload);
      const [rows] = await sql.transaction(tx => [
        tx`UPDATE enquiries SET state=${value.state} WHERE id=${value.id} RETURNING id`,
        tx`INSERT INTO audit_log(actor_id,action,target) SELECT ${admin.id},'enquiry.update',${value.id} WHERE changes()=1`
      ]);
      if (!rows.length) throw new HttpError(404, "Enquiry was not found.");
      return value.id;
    }
    case "notifications": {
      const value = z.object({ orderId: z.uuid() }).parse(payload);
      const [rows] = await sql.transaction(tx => [
        tx`UPDATE notification_jobs SET status='pending',lease_until=NULL,attempts=0,run_after=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE order_id=${value.orderId} AND status IN ('sent','delivered','read','failed') RETURNING order_id`,
        tx`INSERT INTO audit_log(actor_id,action,target) SELECT ${admin.id},'notification.resend',${value.orderId} WHERE changes()=1`
      ]);
      if (!rows.length) throw new HttpError(409, "Select a sent or failed notification.");
      return value.orderId;
    }
    case "settings": {
      const zone = shippingInput.parse(payload);
      await sql.transaction(tx => [
        tx`INSERT INTO shipping_zones(name,prefix,charge,free_threshold,tax_bps) VALUES(${zone.name},${zone.prefix},${zone.charge},${zone.freeThreshold},${zone.taxBps})
          ON CONFLICT(prefix) DO UPDATE SET name=excluded.name,charge=excluded.charge,free_threshold=excluded.free_threshold,tax_bps=excluded.tax_bps`,
        tx`INSERT INTO audit_log(actor_id,action,target) VALUES(${admin.id},'shipping.save',${zone.prefix})`
      ]);
      return zone.prefix;
    }
    case "users": {
      const user = z.object({ id: z.uuid(), role: z.enum(roles), disabled: z.boolean() }).parse(payload);
      if (user.id === admin.id) throw new HttpError(400, "Your own role or access cannot be changed here.");
      await sql.transaction(tx => [
        tx`UPDATE admin_users SET role=${user.role},disabled=${user.disabled} WHERE id=${user.id}`,
        tx`DELETE FROM admin_sessions WHERE user_id=${user.id}`,
        tx`INSERT INTO audit_log(actor_id,action,target) VALUES(${admin.id},'user.access',${user.id})`
      ]);
      return user.id;
    }
    default: throw new HttpError(405, "This section is read-only.");
  }
}

export async function saveD1Product(sql: ReturnType<typeof d1>, value: z.infer<typeof productInput>, actor: string) {
  const variants = JSON.stringify(value.variants.map(variant => ({ ...variant, newId: crypto.randomUUID() })));
  await sql.transaction(tx => [
    tx`INSERT INTO products(slug,name,category,description,attributes,images,video,status,featured,newest,best_seller,seo_title,seo_description)
      VALUES(${value.slug},${value.name},${value.category},${value.description},${JSON.stringify(value.attributes)},${JSON.stringify(value.images)},
        ${value.video},${value.status},${value.featured},${value.newest},${value.bestSeller},${value.seoTitle},${value.seoDescription})
      ON CONFLICT(slug) DO UPDATE SET name=excluded.name,category=excluded.category,description=excluded.description,
        attributes=excluded.attributes,images=excluded.images,video=excluded.video,status=excluded.status,featured=excluded.featured,
        newest=excluded.newest,best_seller=excluded.best_seller,seo_title=excluded.seo_title,seo_description=excluded.seo_description,
        updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    tx`UPDATE variants SET active=0 WHERE product_id=(SELECT id FROM products WHERE slug=${value.slug}) AND active`,
    tx`INSERT INTO variants(id,product_id,label,sku,price,original_price,stock)
      SELECT coalesce(v.id,j.value->>'newId'),
        CASE WHEN j.value->>'id' IS NULL OR v.id IS NOT NULL THEN p.id END,
        j.value->>'label',j.value->>'sku',j.value->>'price',j.value->>'originalPrice',coalesce(j.value->>'stock',0)
      FROM json_each(${variants}) j JOIN products p ON p.slug=${value.slug}
      LEFT JOIN variants v ON v.product_id=p.id
        AND (v.id=j.value->>'id' OR (j.value->>'id' IS NULL AND v.sku=j.value->>'sku'))
      WHERE true
      ON CONFLICT(id) DO UPDATE SET label=excluded.label,sku=excluded.sku,price=excluded.price,
        original_price=excluded.original_price,active=1`,
    tx`INSERT INTO inventory_movements(variant_id,actor_id,kind,quantity)
      SELECT v.id,${actor},'initial',v.stock FROM json_each(${variants}) j
      JOIN variants v ON v.id=j.value->>'newId' WHERE v.stock>0`,
    tx`INSERT INTO audit_log(actor_id,action,target) VALUES(${actor},'product.save',${value.slug})`
  ]);
}

async function initiateRefund(ref: string, admin: Admin) {
  const sql = db();
  const [[order], [row]] = await sql.transaction(tx => [
    tx`SELECT status FROM orders WHERE ref=${ref}`,
    tx`INSERT INTO refunds(order_id,payment_id,amount)
      SELECT o.id,p.id,o.total FROM orders o JOIN payments p ON p.id=(
        SELECT id FROM payments WHERE order_id=o.id AND status='captured' ORDER BY created_at LIMIT 1)
      WHERE o.ref=${ref} AND o.status IN ('paid','confirmed','processing','packed','shipped','out_for_delivery','delivered','review')
      ON CONFLICT(order_id) DO NOTHING RETURNING order_id,payment_id,amount`,
    tx`INSERT INTO audit_log(actor_id,action,target) SELECT ${admin.id},'refund.request',${ref} WHERE changes()=1`,
    tx`UPDATE orders SET status='refund_initiated',history=json_insert(history,'$[#]',json_object('status','refund_initiated','at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
      WHERE ref=${ref} AND changes()=1`
  ]);
  if (!row) throw new HttpError(409, "A refund cannot be started for that order.");
  try {
    const refund = await razor<{ id: string; status: string }>(`payments/${row.payment_id}/refund`, { amount: Number(row.amount), receipt: ref });
    await sql`UPDATE refunds SET gateway_id=${refund.id},status=CASE WHEN status='processed' THEN status ELSE 'submitted' END WHERE order_id=${row.order_id}`;
  } catch (error) {
    if (error instanceof GatewayError && [400,401,403].includes(error.status)) {
      await sql.transaction(tx => [
        tx`UPDATE orders SET status=${order.status},history=json_insert(history,'$[#]',json_object('status',${order.status},'at',strftime('%Y-%m-%dT%H:%M:%fZ','now'))) WHERE id=${row.order_id} AND status='refund_initiated'
          AND EXISTS (SELECT 1 FROM refunds WHERE order_id=orders.id AND gateway_id IS NULL)`,
        tx`DELETE FROM refunds WHERE order_id=${row.order_id} AND gateway_id IS NULL AND changes()=1`
      ]);
    }
    throw new HttpError(502, "The refund response could not be confirmed. Check the gateway before retrying.");
  }
  return ref;
}
