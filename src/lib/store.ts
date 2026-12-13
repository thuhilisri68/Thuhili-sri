import { cache } from "react";
import { unstable_cache } from "next/cache";
import { defaultSite, type Category, type Product, type Site } from "./catalog";
import { db, demo } from "./db";
import { demoCategories, demoProducts, demoSite } from "./demo";

async function loadStore() {
  if (demo()) return { site: demoSite, categories: demoCategories, products: demoProducts };
  if (!process.env.DATABASE_URL) return { site: defaultSite, categories: [] as Category[], products: [] as Product[] };
  const sql = db();
  const [config, categories, products] = await Promise.all([
    sql`SELECT published FROM website_content WHERE id = 1`,
    sql`SELECT slug, name, group_slug AS "group", image FROM categories WHERE active ORDER BY position, name`,
    sql`SELECT * FROM storefront_products`
  ]);
  return { site: (config[0]?.published ?? defaultSite) as Site, categories: categories as Category[], products: products as Product[] };
}
export const getStore = cache(async () => demo() || !process.env.DATABASE_URL ? loadStore() : unstable_cache(loadStore, ["storefront-v1"], { tags: ["storefront"], revalidate: 60 })());

