CREATE TABLE admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE,
  password_hash text NOT NULL, role text NOT NULL CHECK (role IN ('super','product','inventory','order','content','support')),
  mfa_secret text NOT NULL, disabled boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE admin_sessions (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES admin_users(id),
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES admin_users(id),
  action text NOT NULL, target text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE rate_limits (
  key text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE categories (
  slug text PRIMARY KEY, name text NOT NULL, group_slug text NOT NULL CHECK (group_slug IN ('traditional-sarees','modern-sarees','mens-vesti')),
  image jsonb, active boolean NOT NULL DEFAULT true, position integer NOT NULL DEFAULT 0
);
INSERT INTO categories(slug, name, group_slug, position) VALUES
  ('6-yard-sarees','6-Yard Sarees','traditional-sarees',1),('10-yard-sarees','10-Yard Sarees','traditional-sarees',2),
  ('6-12-yard-sarees','6–12-Yard Sarees','traditional-sarees',3),('contemporary-sarees','Modern Sarees','modern-sarees',4),
  ('4-cubit-vesti','4-Cubit Vesti','mens-vesti',5),('8-cubit-vesti','8-Cubit Vesti','mens-vesti',6);
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE, name text NOT NULL,
  category text NOT NULL REFERENCES categories(slug), description text NOT NULL,
  attributes jsonb NOT NULL DEFAULT '{}', images jsonb NOT NULL DEFAULT '[]', video text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  featured boolean NOT NULL DEFAULT false, newest boolean NOT NULL DEFAULT false, best_seller boolean NOT NULL DEFAULT false,
  seo_title text, seo_description text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_catalogue ON products(status, category, created_at DESC);
CREATE TABLE variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES products(id),
  label text NOT NULL, sku text NOT NULL UNIQUE, price bigint NOT NULL CHECK(price > 0),
  original_price bigint CHECK(original_price > 0), active boolean NOT NULL DEFAULT true,
  stock integer NOT NULL DEFAULT 0, reserved integer NOT NULL DEFAULT 0, sold integer NOT NULL DEFAULT 0,
  CHECK (stock >= reserved AND reserved >= 0 AND sold >= 0)
);
CREATE INDEX variant_product ON variants(product_id);
CREATE TABLE inventory_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, variant_id uuid NOT NULL REFERENCES variants(id),
  order_id uuid, actor_id uuid REFERENCES admin_users(id), kind text NOT NULL,
  quantity integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE website_content (
  id integer PRIMARY KEY CHECK (id = 1), draft jsonb, published jsonb, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE media_assets (
  key text PRIMARY KEY, type text NOT NULL, size bigint NOT NULL, alt text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer jsonb NOT NULL, state text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shipping_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, prefix text NOT NULL UNIQUE CHECK (prefix ~ '^[1-9][0-9]{0,5}$'),
  charge bigint NOT NULL CHECK(charge >= 0), free_threshold bigint CHECK(free_threshold >= 0),
  tax_bps integer NOT NULL DEFAULT 0 CHECK(tax_bps BETWEEN 0 AND 10000)
);
CREATE TABLE coupons (
  code text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('fixed','percent')), value integer NOT NULL CHECK(value > 0),
  minimum bigint NOT NULL DEFAULT 0 CHECK(minimum >= 0), active boolean NOT NULL DEFAULT true,
  max_uses integer CHECK(max_uses > 0), expires_at timestamptz,
  CHECK(kind <> 'percent' OR value <= 100)
);
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text NOT NULL UNIQUE DEFAULT ('TH-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  checkout_key uuid NOT NULL UNIQUE, request_hash text NOT NULL, tracking_hash text NOT NULL UNIQUE,
  customer jsonb NOT NULL, destination text NOT NULL, coupon text REFERENCES coupons(code),
  subtotal bigint NOT NULL, discount bigint NOT NULL, shipping bigint NOT NULL, tax bigint NOT NULL, total bigint NOT NULL CHECK(total > 0),
  status text NOT NULL DEFAULT 'pending', history jsonb NOT NULL DEFAULT jsonb_build_array(jsonb_build_object('status','pending','at',now())),
  gateway_order text UNIQUE, gateway_state text NOT NULL DEFAULT 'new', expires_at timestamptz NOT NULL DEFAULT now() + interval '20 minutes',
  paid_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_expiry ON orders(expires_at) WHERE status = 'pending';
CREATE INDEX order_status ON orders(status, created_at DESC);
CREATE INDEX order_coupon ON orders(coupon) WHERE coupon IS NOT NULL;
CREATE TABLE order_items (
  order_id uuid NOT NULL REFERENCES orders(id), variant_id uuid NOT NULL REFERENCES variants(id), name text NOT NULL, sku text NOT NULL, label text NOT NULL,
  quantity integer NOT NULL CHECK(quantity > 0), unit_price bigint NOT NULL CHECK(unit_price > 0), PRIMARY KEY(order_id, variant_id)
);
ALTER TABLE inventory_movements ADD FOREIGN KEY (order_id) REFERENCES orders(id);
CREATE TABLE stock_reservations (
  order_id uuid NOT NULL REFERENCES orders(id), variant_id uuid NOT NULL REFERENCES variants(id), quantity integer NOT NULL CHECK(quantity > 0),
  state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','sold','released')), PRIMARY KEY(order_id, variant_id)
);
CREATE TABLE payments (
  id text PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), amount bigint NOT NULL,
  status text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE payment_events (
  id text PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE refunds (
  order_id uuid PRIMARY KEY REFERENCES orders(id), payment_id text NOT NULL REFERENCES payments(id),
  gateway_id text UNIQUE, amount bigint NOT NULL, status text NOT NULL DEFAULT 'initiated', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shipments (
  order_id uuid PRIMARY KEY REFERENCES orders(id), carrier text NOT NULL, reference text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notification_jobs (
  order_id uuid PRIMARY KEY REFERENCES orders(id), status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0, run_after timestamptz NOT NULL DEFAULT now(), lease_until timestamptz,
  provider_id text, last_error text, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notification_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id),
  status text NOT NULL, provider_id text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_ready ON notification_jobs(run_after) WHERE status IN ('pending','sending');

CREATE VIEW storefront_products AS
SELECT p.slug, p.name, p.category, p.description, p.attributes, p.images, p.video, p.featured, p.newest,
       p.best_seller AS "bestSeller", p.seo_title AS "seoTitle", p.seo_description AS "seoDescription",
       sum(v.sold)::int AS sales,
       jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',v.id,'label',v.label,'sku',v.sku,'price',v.price,'originalPrice',v.original_price,'available',v.stock-v.reserved)) ORDER BY v.label,v.id) AS variants
FROM products p JOIN categories c ON c.slug=p.category AND c.active
JOIN variants v ON v.product_id=p.id AND v.active
WHERE p.status='published' GROUP BY p.id ORDER BY p.created_at DESC;

CREATE FUNCTION calculate_quote(items jsonb, pin text, coupon_code text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  line record; zone shipping_zones; coupon coupons; subtotal bigint := 0; discount bigint := 0; shipping bigint; tax bigint; total bigint;
  expected integer := jsonb_array_length(items); matched integer := 0; snapshot jsonb := '[]';
BEGIN
  IF expected < 1 OR expected > 30 THEN RAISE EXCEPTION 'shop: Your bag needs between 1 and 30 variants.'; END IF;
  SELECT * INTO zone FROM shipping_zones WHERE left(pin,length(prefix))=prefix ORDER BY length(prefix) DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'shop: Delivery is unavailable for this PIN code.'; END IF;
  FOR line IN SELECT x.id, x.quantity, p.name, v.sku, v.label, v.price, v.stock-v.reserved AS available
    FROM jsonb_to_recordset(items) AS x(id uuid, quantity integer)
    JOIN variants v ON v.id=x.id AND v.active JOIN products p ON v.product_id=p.id AND p.status='published'
    JOIN categories c ON c.slug=p.category AND c.active ORDER BY v.id
  LOOP
    matched := matched + 1;
    IF line.quantity < 1 OR line.quantity > 10 OR line.available < line.quantity THEN RAISE EXCEPTION 'shop: One or more pieces are unavailable in that quantity.'; END IF;
    subtotal := subtotal + line.quantity * line.price;
    snapshot := snapshot || to_jsonb(line);
  END LOOP;
  IF matched <> expected THEN RAISE EXCEPTION 'shop: One or more pieces are no longer available.'; END IF;
  IF coupon_code <> '' THEN
    SELECT * INTO coupon FROM coupons WHERE code=coupon_code AND active AND (expires_at IS NULL OR expires_at>now());
    IF NOT FOUND OR coupon.minimum > subtotal THEN RAISE EXCEPTION 'shop: The coupon is unavailable for this bag.'; END IF;
    IF coupon.max_uses IS NOT NULL AND coupon.max_uses <=
      (SELECT count(*) FROM orders WHERE orders.coupon=coupon_code AND (paid_at IS NOT NULL OR (status='pending' AND expires_at>now())))
      THEN RAISE EXCEPTION 'shop: The coupon has reached its usage limit.'; END IF;
    discount := LEAST(subtotal-1, CASE coupon.kind WHEN 'fixed' THEN coupon.value ELSE round(subtotal * coupon.value / 100.0)::bigint END);
  END IF;
  shipping := CASE WHEN subtotal-discount >= zone.free_threshold THEN 0 ELSE zone.charge END;
  tax := round((subtotal-discount+shipping) * zone.tax_bps / 10000.0)::bigint;
  total := subtotal-discount+shipping+tax;
  RETURN jsonb_build_object('subtotal',subtotal,'discount',discount,'shipping',shipping,'tax',tax,'total',total,'lines',snapshot);
END $$;

CREATE FUNCTION reserve_order(items jsonb, pin text, coupon_code text, customer_data jsonb, checkout uuid, request_digest text, tracking_digest text) RETURNS orders LANGUAGE plpgsql AS $$
DECLARE
  current orders; quote jsonb; line record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(checkout::text, 0));
  SELECT * INTO current FROM orders WHERE checkout_key=checkout;
  IF FOUND THEN
    IF current.request_hash <> request_digest THEN RAISE EXCEPTION 'shop: This checkout request has changed.'; END IF;
    RETURN current;
  END IF;
  PERFORM 1 FROM variants WHERE id IN (SELECT x.id FROM jsonb_to_recordset(items) x(id uuid)) ORDER BY id FOR UPDATE;
  IF coupon_code <> '' THEN PERFORM 1 FROM coupons WHERE code=coupon_code FOR UPDATE; END IF;
  quote := calculate_quote(items, pin, coupon_code);
  INSERT INTO orders(checkout_key,request_hash,tracking_hash,customer,destination,coupon,subtotal,discount,shipping,tax,total)
    VALUES(checkout,request_digest,tracking_digest,customer_data,pin,NULLIF(coupon_code,''),(quote->>'subtotal')::bigint,(quote->>'discount')::bigint,(quote->>'shipping')::bigint,(quote->>'tax')::bigint,(quote->>'total')::bigint)
    RETURNING * INTO current;
  FOR line IN SELECT * FROM jsonb_to_recordset(quote->'lines') x(id uuid, name text, sku text, label text, quantity integer, price bigint) LOOP
    UPDATE variants SET reserved=reserved+line.quantity WHERE id=line.id;
    INSERT INTO order_items VALUES(current.id,line.id,line.name,line.sku,line.label,line.quantity,line.price);
    INSERT INTO stock_reservations(order_id,variant_id,quantity) VALUES(current.id,line.id,line.quantity);
    INSERT INTO inventory_movements(variant_id,order_id,kind,quantity) VALUES(line.id,current.id,'reserve',line.quantity);
  END LOOP;
  RETURN current;
END $$;

CREATE FUNCTION expire_reservations() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE current orders; item stock_reservations; released integer := 0;
BEGIN
  FOR current IN SELECT * FROM orders WHERE status='pending' AND expires_at<now() ORDER BY expires_at LIMIT 50 FOR UPDATE SKIP LOCKED LOOP
    FOR item IN SELECT * FROM stock_reservations WHERE order_id=current.id AND state='reserved' ORDER BY variant_id LOOP
      UPDATE variants SET reserved=reserved-item.quantity WHERE id=item.variant_id;
      UPDATE stock_reservations SET state='released' WHERE order_id=current.id AND variant_id=item.variant_id;
      INSERT INTO inventory_movements(variant_id,order_id,kind,quantity) VALUES(item.variant_id,current.id,'release',item.quantity);
    END LOOP;
    UPDATE orders SET status='cancelled',history=history || jsonb_build_object('status','cancelled','at',now()) WHERE id=current.id;
    released := released+1;
  END LOOP;
  RETURN released;
END $$;

CREATE FUNCTION record_payment(gateway text, payment text, paise bigint, payment_state text, event_key text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE current orders; item stock_reservations; next_status text; payment_owner uuid;
BEGIN
  SELECT * INTO current FROM orders WHERE gateway_order=gateway FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF paise <> current.total THEN RAISE EXCEPTION 'payment amount mismatch'; END IF;
  INSERT INTO payment_events(id,order_id,kind) VALUES(event_key,current.id,payment_state) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN current.status; END IF;
  INSERT INTO payments(id,order_id,amount,status) VALUES(payment,current.id,paise,payment_state)
    ON CONFLICT(id) DO UPDATE SET status=excluded.status
    WHERE payments.order_id=excluded.order_id AND payments.status<>'captured';
  SELECT order_id INTO payment_owner FROM payments WHERE id=payment;
  IF payment_owner <> current.id THEN RAISE EXCEPTION 'payment order mismatch'; END IF;
  IF payment_state <> 'captured' OR current.paid_at IS NOT NULL THEN RETURN current.status; END IF;
  next_status := CASE WHEN current.status='pending' THEN 'paid' ELSE 'review' END;
  IF next_status='paid' THEN
    FOR item IN SELECT * FROM stock_reservations WHERE order_id=current.id AND state='reserved' ORDER BY variant_id LOOP
      UPDATE variants SET stock=stock-item.quantity,reserved=reserved-item.quantity,sold=sold+item.quantity WHERE id=item.variant_id;
      UPDATE stock_reservations SET state='sold' WHERE order_id=current.id AND variant_id=item.variant_id;
      INSERT INTO inventory_movements(variant_id,order_id,kind,quantity) VALUES(item.variant_id,current.id,'sale',item.quantity);
    END LOOP;
    INSERT INTO notification_jobs(order_id) VALUES(current.id) ON CONFLICT DO NOTHING;
  END IF;
  UPDATE orders SET paid_at=now(),status=next_status,history=history || jsonb_build_object('status',next_status,'at',now()) WHERE id=current.id;
  RETURN next_status;
END $$;
