import type { MetadataRoute } from "next";
import { groups, legal } from "@/lib/catalog";
import { getStore } from "@/lib/store";
import { demo } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL;
  if (!base || demo()) return [];
  const { products } = await getStore();
  return ["/", "/about", "/why-us", "/store-location", "/contact", "/collection", ...groups.map(group => `/collection/${group.slug}`), ...legal.map(([key]) => `/${key}`), ...products.map(product => `/product/${product.slug}`)].map(url => ({ url: new URL(url, base).href }));
}
