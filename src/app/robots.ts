import type { MetadataRoute } from "next";
import { demo } from "@/lib/db";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL;
  return { rules: { userAgent: "*", disallow: demo() ? "/" : ["/admin", "/api", "/checkout", "/order-success", "/account", "/track-order", "/cart", "/wishlist"] }, ...(base ? { sitemap: new URL("/sitemap.xml", base).href } : {}) };
}
