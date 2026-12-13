"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Maximize2, X } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { money, safeHref, whatsappLink, type Product } from "@/lib/catalog";
import { Picture } from "./media";
import { Dialog } from "./dialog";
import { useShop } from "./shop-state";
import { ProductGrid } from "./product-cards";

export function ProductDetail({ product, whatsapp }: { product: Product; whatsapp?: string }) {
  const [index, setIndex] = useState(0), [full, setFull] = useState(false), [zoom, setZoom] = useState(1);
  const [variantIndex, setVariantIndex] = useState(0), [quantity, setQuantity] = useState(1);
  const { add, wishlist, toggleWishlist } = useShop();
  const router = useRouter(), gesture = useRef({ x: 0, spread: 0, scale: 1 });
  const variant = product.variants[variantIndex];
  const video = safeHref(product.video);
  const enquire = whatsappLink(whatsapp, `Hello, I’d like to ask about ${product.name} (${variant.sku}).`);
  useEffect(() => {
    try {
      const previous = JSON.parse(sessionStorage.getItem("thuhili-recent") ?? "[]") as string[];
      sessionStorage.setItem("thuhili-recent", JSON.stringify([product.slug, ...previous.filter(item => item !== product.slug)].slice(0, 8)));
    } catch {}
  }, [product.slug]);
  function purchase(checkout: boolean) {
    add({ ...variant, slug: product.slug, name: product.name, quantity, image: product.images[0] }, !checkout);
    if (checkout) router.push("/checkout");
  }
  const saved = wishlist.includes(product.slug);
  const controls = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowRight") setIndex((index + 1) % product.images.length);
    if (event.key === "ArrowLeft") setIndex((index + product.images.length - 1) % product.images.length);
  };
  return <div className="side-layout">
    <div className="product-media-container">
      <div className="large-photo" onKeyDown={controls} onTouchStart={event => { gesture.current.x = event.touches[0].clientX; }} onTouchEnd={event => {
        const distance = event.changedTouches[0].clientX - gesture.current.x;
        if (Math.abs(distance) > 35 && product.images.length > 1) setIndex((index + product.images.length + (distance > 0 ? -1 : 1)) % product.images.length);
      }}>{index === product.images.length && video ? <video controls muted playsInline preload="none" src={video} aria-label="Product video" /> : <button onClick={() => { setZoom(1); setFull(true); }} aria-label="Open full-screen gallery"><Picture key={index} media={product.images[index]} /><Maximize2 className="zoom-icon" /></button>}</div>
      <div className="gallery-thumbs">{product.images.map((media, i) => <button key={i} onClick={() => setIndex(i)} aria-label={`Image ${i + 1}`} aria-current={i === index ? "true" : undefined}><Picture media={media} /></button>)}{video && <button onClick={() => setIndex(product.images.length)} aria-current={index === product.images.length ? "true" : undefined}>Video</button>}</div>
    </div>
    <div className="product-info">
      <p className="eyebrow">THUHILI COLLECTION</p><h1>{product.name}</h1><p className="sku">SKU {variant.sku}</p>
      <p className="product-price">{money(variant.price)} {variant.originalPrice && <del>{money(variant.originalPrice)}</del>}</p>
      <p>{product.description}</p><p className="stock">{variant.available ? "In stock" : "Sold out"}</p>
      <div className="form-grid">
        <label className="form-field">Variant<select value={variantIndex} onChange={event => { setVariantIndex(Number(event.target.value)); setQuantity(1); }}>{product.variants.map((item, i) => <option key={item.id} value={i}>{item.label}</option>)}</select></label>
        <label className="form-field">Quantity<select value={quantity} disabled={!variant.available} onChange={event => setQuantity(Number(event.target.value))}>{Array.from({ length: Math.min(Math.max(variant.available, 1), 10) }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
      </div>
      <div className="product-actions"><button className="button primary" disabled={!variant.available} onClick={() => purchase(false)}>Add to bag</button><button className="button outline" disabled={!variant.available} onClick={() => purchase(true)}>Buy now</button><button className="button outline" aria-label={saved ? "Remove from wishlist" : "Save to wishlist"} aria-pressed={saved} onClick={() => toggleWishlist(product.slug)}><Heart size={17} fill={saved ? "currentColor" : "none"} /></button></div>
      {enquire && <a className="text-link" href={enquire}>Enquire on WhatsApp</a>}
      <div className="specs"><details open><summary>Product details</summary><dl>{Object.entries(product.attributes).filter(([key]) => key !== "Care").map(([key, value]) => <div key={key} style={{ display: "contents" }}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></details>
        {product.attributes.Care && <details><summary>Care instructions</summary><p>{product.attributes.Care}</p></details>}
        <details><summary>Shipping and returns</summary><Link href="/shipping-policy" className="text-link">View shipping policy</Link>{" "}<Link href="/return-and-refund-policy" className="text-link">View returns policy</Link></details>
      </div>
    </div>
    <Dialog open={full} close={() => setFull(false)} title={product.name} className="gallery-dialog">
      <div className="full-image" onKeyDown={controls} onTouchStart={event => {
        if (event.touches.length === 2) {
          gesture.current.spread = Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
          gesture.current.scale = zoom;
        }
      }} onTouchMove={event => {
        if (event.touches.length === 2 && gesture.current.spread) {
          const spread = Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
          setZoom(Math.max(1, Math.min(3, gesture.current.scale * spread / gesture.current.spread)));
        }
      }}><button aria-label={zoom === 1 ? "Zoom in" : "Reset zoom"} style={{ display: "block", width: `${zoom * 100}%`, height: `${zoom * 100}%` }} onClick={() => setZoom(zoom === 1 ? 2 : 1)}><Picture media={product.images[index]} /></button></div>
      {product.images.length > 1 && <div className="product-actions"><button className="button outline" onClick={() => { setIndex((index + product.images.length - 1) % product.images.length); setZoom(1); }}>Previous image</button><button className="button outline" onClick={() => { setIndex((index + 1) % product.images.length); setZoom(1); }}>Next image</button></div>}
    </Dialog>
  </div>;
}
export function RecentlyViewed({ current, products }: { current: string; products: Product[] }) {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { try { setRecent(JSON.parse(sessionStorage.getItem("thuhili-recent") ?? "[]")); } catch {} }, [current]);
  const items = recent.filter(slug => slug !== current).flatMap(slug => products.filter(product => product.slug === slug)).slice(0, 4);
  return items.length ? <section className="section"><div className="section-heading"><h2>Recently Viewed</h2></div><ProductGrid products={items} /></section> : null;
}
