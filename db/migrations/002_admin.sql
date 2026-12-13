ALTER TABLE admin_users ADD COLUMN last_mfa_step bigint;
CREATE FUNCTION save_product(data jsonb, actor uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE product uuid; line record; variant uuid; before_stock integer; written uuid[] := '{}'; target_stock integer;
BEGIN
  INSERT INTO products(slug,name,category,description,attributes,images,video,status,featured,newest,best_seller,seo_title,seo_description)
  VALUES(data->>'slug',data->>'name',data->>'category',data->>'description',data->'attributes',data->'images',data->>'video',data->>'status',
  (data->>'featured')::boolean,(data->>'newest')::boolean,(data->>'bestSeller')::boolean,data->>'seoTitle',data->>'seoDescription')
  ON CONFLICT(slug) DO UPDATE SET name=excluded.name,category=excluded.category,description=excluded.description,attributes=excluded.attributes,
    images=excluded.images,video=excluded.video,status=excluded.status,featured=excluded.featured,newest=excluded.newest,best_seller=excluded.best_seller,
    seo_title=excluded.seo_title,seo_description=excluded.seo_description,updated_at=now()
  RETURNING id INTO product;
  PERFORM 1 FROM variants WHERE product_id=product ORDER BY id FOR UPDATE;
  FOR line IN SELECT * FROM jsonb_to_recordset(data->'variants') AS v(id uuid,label text,sku text,price bigint,"originalPrice" bigint,stock integer) LOOP
    SELECT id,stock INTO variant,before_stock FROM variants WHERE product_id=product AND (id=line.id OR (line.id IS NULL AND sku=line.sku));
    IF NOT FOUND THEN
      IF line.id IS NOT NULL THEN RAISE EXCEPTION 'shop: A variant does not belong to this product.'; END IF;
      INSERT INTO variants(product_id,label,sku,price,original_price,stock)
        VALUES(product,line.label,line.sku,line.price,line."originalPrice",COALESCE(line.stock,0)) RETURNING id,stock INTO variant,target_stock;
      before_stock := 0;
    ELSE
      target_stock := before_stock;
      UPDATE variants SET label=line.label,sku=line.sku,price=line.price,original_price=line."originalPrice",active=true WHERE id=variant;
    END IF;
    written := array_append(written,variant);
    IF target_stock <> before_stock THEN
      INSERT INTO inventory_movements(variant_id,actor_id,kind,quantity) VALUES(variant,actor,'initial',target_stock-before_stock);
    END IF;
  END LOOP;
  UPDATE variants SET active=false WHERE product_id=product AND NOT (id=ANY(written));
  INSERT INTO audit_log(actor_id,action,target) VALUES(actor,'product.save',data->>'slug');
  RETURN product;
END $$;
