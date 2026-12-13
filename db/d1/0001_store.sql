CREATE TABLE admin_users (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))), email text NOT NULL UNIQUE,
  password_hash text NOT NULL, role text NOT NULL CHECK (role IN ('super','product','inventory','order','content','support')),
  mfa_secret text NOT NULL, last_mfa_step INTEGER, disabled INTEGER NOT NULL DEFAULT false, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE admin_sessions (
  token_hash text PRIMARY KEY, user_id TEXT NOT NULL REFERENCES admin_users(id),
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY, actor_id TEXT REFERENCES admin_users(id),
  action text NOT NULL, target text, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE rate_limits (
  key text PRIMARY KEY, hits integer NOT NULL, expires_at TEXT NOT NULL
);
CREATE TABLE categories (
  slug text PRIMARY KEY, name text NOT NULL, group_slug text NOT NULL CHECK (group_slug IN ('traditional-sarees','modern-sarees','mens-vesti')),
  image TEXT, active INTEGER NOT NULL DEFAULT true, position integer NOT NULL DEFAULT 0
);
INSERT INTO categories(slug, name, group_slug, position) VALUES
  ('6-yard-sarees','6-Yard Sarees','traditional-sarees',1),('10-yard-sarees','10-Yard Sarees','traditional-sarees',2),
  ('6-12-yard-sarees','6–12-Yard Sarees','traditional-sarees',3),('contemporary-sarees','Modern Sarees','modern-sarees',4),
  ('4-cubit-vesti','4-Cubit Vesti','mens-vesti',5),('8-cubit-vesti','8-Cubit Vesti','mens-vesti',6);
CREATE TABLE products (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))), slug text NOT NULL UNIQUE, name text NOT NULL,
  category text NOT NULL REFERENCES categories(slug), description text NOT NULL,
  attributes TEXT NOT NULL DEFAULT '{}', images TEXT NOT NULL DEFAULT '[]', video text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  featured INTEGER NOT NULL DEFAULT false, newest INTEGER NOT NULL DEFAULT false, best_seller INTEGER NOT NULL DEFAULT false,
  seo_title text, seo_description text, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX products_catalogue ON products(status, category, created_at DESC);
CREATE TABLE variants (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))), product_id TEXT NOT NULL REFERENCES products(id),
  label text NOT NULL, sku text NOT NULL UNIQUE, price INTEGER NOT NULL CHECK(price > 0),
  original_price INTEGER CHECK(original_price > 0), active INTEGER NOT NULL DEFAULT true,
  stock integer NOT NULL DEFAULT 0, reserved integer NOT NULL DEFAULT 0, sold integer NOT NULL DEFAULT 0,
  CHECK (stock >= reserved AND reserved >= 0 AND sold >= 0)
);
CREATE INDEX variant_product ON variants(product_id);
CREATE TABLE inventory_movements (
  id INTEGER PRIMARY KEY, variant_id TEXT NOT NULL REFERENCES variants(id),
  order_id TEXT REFERENCES orders(id), actor_id TEXT REFERENCES admin_users(id), kind text NOT NULL,
  quantity integer NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE website_content (
  id integer PRIMARY KEY CHECK (id = 1), draft TEXT, published TEXT, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE media_assets (
  key text PRIMARY KEY, type text NOT NULL, size INTEGER NOT NULL, alt text NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE enquiries (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))), customer TEXT NOT NULL, state text NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE shipping_zones (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))), name text NOT NULL, prefix text NOT NULL UNIQUE CHECK (length(prefix) BETWEEN 1 AND 6 AND prefix GLOB '[1-9]*' AND prefix NOT GLOB '*[^0-9]*'),
  charge INTEGER NOT NULL CHECK(charge >= 0), free_threshold INTEGER CHECK(free_threshold >= 0),
  tax_bps integer NOT NULL DEFAULT 0 CHECK(tax_bps BETWEEN 0 AND 10000)
);
CREATE TABLE coupons (
  code text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('fixed','percent')), value integer NOT NULL CHECK(value > 0),
  minimum INTEGER NOT NULL DEFAULT 0 CHECK(minimum >= 0), active INTEGER NOT NULL DEFAULT true,
  max_uses integer CHECK(max_uses > 0), expires_at TEXT,
  CHECK(kind <> 'percent' OR value <= 100)
);
CREATE TABLE orders (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))), ref text NOT NULL UNIQUE DEFAULT ('TH-' || upper(hex(randomblob(6)))),
  checkout_key TEXT NOT NULL UNIQUE, request_hash text NOT NULL, tracking_hash text NOT NULL UNIQUE,
  customer TEXT NOT NULL, destination text NOT NULL, coupon text REFERENCES coupons(code),
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, shipping INTEGER NOT NULL, tax INTEGER NOT NULL, total INTEGER NOT NULL CHECK(total > 0),
  status text NOT NULL DEFAULT 'pending', history TEXT NOT NULL DEFAULT (json_array(json_object('status','pending','at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))),
  gateway_order text UNIQUE, gateway_state text NOT NULL DEFAULT 'new', expires_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now','+20 minutes')),
  paid_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX order_expiry ON orders(expires_at) WHERE status = 'pending';
CREATE INDEX order_status ON orders(status, created_at DESC);
CREATE INDEX order_coupon ON orders(coupon) WHERE coupon IS NOT NULL;
CREATE TABLE order_items (
  order_id TEXT NOT NULL REFERENCES orders(id), variant_id TEXT NOT NULL REFERENCES variants(id), name text NOT NULL, sku text NOT NULL, label text NOT NULL,
  quantity integer NOT NULL CHECK(quantity > 0), unit_price INTEGER NOT NULL CHECK(unit_price > 0), PRIMARY KEY(order_id, variant_id)
);
CREATE TABLE stock_reservations (
  order_id TEXT NOT NULL REFERENCES orders(id), variant_id TEXT NOT NULL REFERENCES variants(id), quantity integer NOT NULL CHECK(quantity > 0),
  state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','sold','released')), PRIMARY KEY(order_id, variant_id)
);
CREATE TABLE payments (
  id text PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), amount INTEGER NOT NULL,
  status text NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE payment_events (
  id text PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), kind text NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE refunds (
  order_id TEXT PRIMARY KEY REFERENCES orders(id), payment_id text NOT NULL REFERENCES payments(id),
  gateway_id text UNIQUE, amount INTEGER NOT NULL, status text NOT NULL DEFAULT 'initiated', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE shipments (
  order_id TEXT PRIMARY KEY REFERENCES orders(id), carrier text NOT NULL, reference text NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE notification_jobs (
  order_id TEXT PRIMARY KEY REFERENCES orders(id), status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0, run_after TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), lease_until TEXT,
  provider_id text, last_error text, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE notification_logs (
  id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
  status text NOT NULL, provider_id text, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX notification_ready ON notification_jobs(run_after) WHERE status IN ('pending','sending');

CREATE TABLE notification_events (
  provider_id text NOT NULL, status text NOT NULL, order_id TEXT NOT NULL REFERENCES orders(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY(provider_id,status)
);
CREATE INDEX notification_provider ON notification_jobs(provider_id) WHERE provider_id IS NOT NULL;


CREATE VIEW storefront_products AS
SELECT p.slug, p.name, p.category, p.description, p.attributes, p.images, p.video,
       p.featured, p.newest, p.best_seller AS "bestSeller", p.seo_title AS "seoTitle",
       p.seo_description AS "seoDescription", SUM(v.sold) AS sales,
       json_group_array(json_patch(
         json_object('id',v.id,'label',v.label,'sku',v.sku,'price',v.price,'available',v.stock-v.reserved),
         json_object('originalPrice',v.original_price)
       ) ORDER BY v.label, v.id) AS variants
FROM products p
JOIN categories c ON c.slug=p.category AND c.active
JOIN variants v ON v.product_id=p.id AND v.active
WHERE p.status='published'
GROUP BY p.id ORDER BY p.created_at DESC;

CREATE TRIGGER reserve_variant_stock AFTER INSERT ON stock_reservations
WHEN NEW.state='reserved'
BEGIN
  UPDATE variants SET reserved=reserved+NEW.quantity WHERE id=NEW.variant_id;
  INSERT INTO inventory_movements(variant_id,order_id,kind,quantity)
    VALUES(NEW.variant_id,NEW.order_id,'reserve',NEW.quantity);
END;

CREATE TRIGGER finish_variant_reservation AFTER UPDATE OF state ON stock_reservations
WHEN OLD.state='reserved' AND NEW.state IN ('sold','released')
BEGIN
  UPDATE variants SET
    reserved=reserved-NEW.quantity,
    stock=stock-CASE WHEN NEW.state='sold' THEN NEW.quantity ELSE 0 END,
    sold=sold+CASE WHEN NEW.state='sold' THEN NEW.quantity ELSE 0 END
    WHERE id=NEW.variant_id;
  INSERT INTO inventory_movements(variant_id,order_id,kind,quantity)
    VALUES(NEW.variant_id,NEW.order_id,CASE WHEN NEW.state='sold' THEN 'sale' ELSE 'release' END,NEW.quantity);
END;

CREATE TRIGGER finish_order_reservations AFTER UPDATE OF status ON orders
WHEN OLD.status='pending' AND NEW.status IN ('paid','cancelled')
BEGIN
  UPDATE stock_reservations SET state=CASE WHEN NEW.status='paid' THEN 'sold' ELSE 'released' END
    WHERE order_id=NEW.id AND state='reserved';
  INSERT INTO notification_jobs(order_id) SELECT NEW.id WHERE NEW.status='paid'
    ON CONFLICT(order_id) DO NOTHING;
END;

CREATE TRIGGER validate_payment BEFORE INSERT ON payments
BEGIN
  SELECT CASE WHEN NEW.amount <> (SELECT total FROM orders WHERE id=NEW.order_id)
    THEN RAISE(ABORT, 'payment amount mismatch') END;
  SELECT CASE WHEN EXISTS(SELECT 1 FROM payments WHERE id=NEW.id AND order_id<>NEW.order_id)
    THEN RAISE(ABORT, 'payment order mismatch') END;
END;

CREATE TRIGGER log_provider_notification AFTER INSERT ON notification_events
BEGIN
  INSERT INTO notification_logs(order_id,status,provider_id) VALUES(NEW.order_id,NEW.status,NEW.provider_id);
  UPDATE notification_jobs SET status=NEW.status,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    last_error=CASE WHEN NEW.status='failed' THEN 'Meta reported delivery failure' END
    WHERE order_id=NEW.order_id AND provider_id=NEW.provider_id
    AND (status='sent' OR (status='delivered' AND NEW.status='read'));
END;
