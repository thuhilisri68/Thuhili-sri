"use client";

import { ArrowUpRight, Heart } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { money, firstPrice, type Product } from "@/lib/catalog";
import { useShop } from "./shop-state";
import { Picture } from "./media";

export function ProductCard({ product, quickAdd = false }: { product: Product; quickAdd?: boolean }) {
  const { wishlist, toggleWishlist, add } = useShop();
  const [image, setImage] = useState(0);
  const touch = useRef(0);
  const saved = wishlist.includes(product.slug);
  const available = product.variants.some(variant => variant.available > 0);
  const singleVariant = product.variants.length === 1 ? product.variants[0] : undefined;
  const productHref = `/product/${product.slug}`;
  return <article className="product-card">
    <div className="product-card-media">
      <Link href={productHref} aria-label={product.name} onTouchStart={event => { touch.current = event.touches[0].clientX; }} onTouchEnd={event => {
        if (product.images.length > 1 && Math.abs(event.changedTouches[0].clientX - touch.current) > 35) setImage((image + 1) % product.images.length);
      }}>
        <Picture media={product.images[image]} />
        {image === 0 && product.images[1] && <Picture media={product.images[1]} className="product-alt" />}
      </Link>
      <button className="wish-button" aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`} aria-pressed={saved} onClick={() => toggleWishlist(product.slug)}><Heart size={18} fill={saved ? "currentColor" : "none"} /></button>
      {(!available || product.newest) && <span className="product-label">{available ? "New arrival" : "Sold out"}</span>}
      {quickAdd && available && (
        <div className="product-quick-add">
          {singleVariant ? (
            <button
              className="button primary"
              type="button"
              aria-label={`Add ${product.name} to bag`}
              onClick={() => add({ ...singleVariant, slug: product.slug, name: product.name, quantity: 1, image: product.images[0] })}
            >Add to bag</button>
          ) : (
            <Link className="button primary" href={productHref} aria-label={`Choose options for ${product.name}`}>Choose options</Link>
          )}
        </div>
      )}
    </div>
    <Link className="product-title" href={`/product/${product.slug}`}>{product.name}<ArrowUpRight size={14} /></Link>
    <div className="product-price">{money(firstPrice(product))} {product.variants[0]?.originalPrice && <del>{money(product.variants[0].originalPrice)}</del>}</div>
  </article>;
}
export function ProductGrid({ products, newArrivals = false }: { products: Product[]; newArrivals?: boolean }) {
  return products.length ? <div className={newArrivals ? "product-grid arrivals-grid" : "product-grid"}>{products.map(product => <ProductCard key={product.slug} product={product} quickAdd={newArrivals} />)}</div> : <p className="empty-inline">No pieces match this selection.</p>;
}
