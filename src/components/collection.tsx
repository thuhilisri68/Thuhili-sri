"use client";

import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { firstPrice, groups, type Category, type Product } from "@/lib/catalog";
import { inPriceRange, priceRanges } from "@/lib/price-ranges";
import { ProductGrid } from "./product-cards";
import { Dialog } from "./dialog";

const attributes = ["Fabric", "Colour", "Length", "Occasion", "Zari"] as const;
const singular: Record<string, string> = { Weddings: "Wedding", Festivals: "Festival", Celebrations: "Celebration", "Everyday Elegance": "Everyday" };
export function Collection({ products, categories, group }: { products: Product[]; categories: Category[]; group?: string }) {
  const [show, setShow] = useState(false);
  const [limit, setLimit] = useState(16);
  const params = useSearchParams(), router = useRouter(), path = usePathname();
  const priceRange = priceRanges.find(range => range.id === params.get("price"));
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setLimit(16);
    router.replace(`${path}${next.size ? "?" + next : ""}`, { scroll: false });
  };
  const results = products.filter(product => {
    const query = params.get("q")?.toLowerCase();
    const max = Number(params.get("max") || 0);
    const occasion = params.get("occasion") ?? "";
    return (!query || [product.name, ...Object.values(product.attributes)].join(" ").toLowerCase().includes(query))
      && (!params.get("category") || product.category === params.get("category"))
      && (!params.get("new") || product.newest)
      && (!params.get("stock") || product.variants.some(variant => variant.available > 0))
      && (!max || firstPrice(product) <= max * 100)
      && (!priceRange || inPriceRange(firstPrice(product), priceRange))
      && attributes.every(attribute => {
        const candidate = params.get(attribute.toLowerCase());
        return !candidate || product.attributes[attribute] === (attribute === "Occasion" ? singular[occasion] ?? occasion : candidate);
      });
  });
  switch (params.get("sort")) {
    case "new": results.sort((a, b) => Number(b.newest) - Number(a.newest)); break;
    case "low": results.sort((a, b) => firstPrice(a) - firstPrice(b)); break;
    case "high": results.sort((a, b) => firstPrice(b) - firstPrice(a)); break;
    case "popular": results.sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0)); break;
    default: results.sort((a, b) => Number(b.featured) - Number(a.featured));
  }
  const filters = <div className="filters">
    <h2>Filters</h2>
    <label className="form-field">Category<select value={params.get("category") ?? ""} onChange={event => set("category", event.target.value)}><option value="">All categories</option>{categories.map(category => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select></label>
    {attributes.map(attribute => {
      const key = attribute.toLowerCase();
      const list = Array.from(new Set(products.map(product => product.attributes[attribute]).filter(Boolean))).sort();
      return <label className="form-field" key={key}>{attribute}<select aria-label={attribute} value={singular[params.get(key) ?? ""] ?? params.get(key) ?? ""} onChange={event => set(key, event.target.value)}><option value="">All</option>{list.map(value => <option key={value}>{value}</option>)}</select></label>;
    })}
    <label className="form-field">Price range<select value={priceRange?.id ?? ""} onChange={event => set("price", event.target.value)}><option value="">All price ranges</option>{priceRanges.map(range => <option key={range.id} value={range.id}>{range.label}</option>)}</select></label>
    <label className="form-field">Maximum price (₹)<select value={params.get("max") ?? ""} onChange={event => set("max", event.target.value)}><option value="">Any price</option>{[3000, 6000, 10000, 20000, 50000].map(value => <option key={value}>{value}</option>)}</select></label>
    <label><input type="checkbox" checked={Boolean(params.get("stock"))} onChange={event => set("stock", event.target.checked ? "1" : "")} /> In stock</label>
    <label><input type="checkbox" checked={Boolean(params.get("new"))} onChange={event => set("new", event.target.checked ? "1" : "")} /> New arrivals</label>
    {params.size > 0 && <Link className="text-link" href={path}>Clear filters</Link>}
  </div>;
  return <>
    <nav className="collection-pills" aria-label="Collections"><Link aria-current={!group ? "page" : undefined} href="/collection">Shop All</Link>{groups.map(item => <Link key={item.slug} aria-current={item.slug === group ? "page" : undefined} href={`/collection/${item.slug}`}>{item.name}</Link>)}</nav>
    <div className="catalog-layout">
      <aside>{filters}</aside>
      <div><div className="catalog-toolbar"><span aria-live="polite">{results.length} {results.length === 1 ? "piece" : "pieces"}{priceRange && ` · ${priceRange.label}`}{params.get("q") && ` for “${params.get("q")}”`}</span><button className="button outline filter-toggle" onClick={() => setShow(true)}><SlidersHorizontal size={15} /> Filters</button>
        <select aria-label="Sort collection" value={params.get("sort") ?? ""} onChange={event => set("sort", event.target.value)}><option value="">Featured</option><option value="new">Newest</option><option value="low">Price low to high</option><option value="high">Price high to low</option><option value="popular">Most popular</option></select></div>
        <ProductGrid products={results.slice(0, limit)} />{results.length > limit && <button className="button outline" onClick={() => setLimit(limit + 16)}>Load more pieces</button>}
      </div>
    </div>
    <Dialog open={show} close={() => setShow(false)} title="Filter collection" className="drawer">{filters}<button className="button primary" onClick={() => setShow(false)}>View {results.length} pieces</button></Dialog>
  </>;
}
