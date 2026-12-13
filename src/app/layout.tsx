import type { Metadata } from "next";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/manrope";
import "./globals.css";
import { getStore } from "@/lib/store";
import { demo } from "@/lib/db";
import { brand, safeHref } from "@/lib/catalog";
import { StoreShell } from "@/components/shell";
import { connection } from "next/server";

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getStore();
  const url = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  const title = site.seoTitle || `${brand} | Sarees & Traditional Wear`;
  const description = site.seoDescription || "Shop traditional and modern sarees and men’s vesti at Thuhili Sri Venkateshwara Silks.";
  const image = safeHref(site.hero[0]?.poster?.url);
  return {
    title: { default: title, template: `%s | ${brand}` }, description,
    metadataBase: url ? new URL(url) : undefined,
    openGraph: { title, description, siteName: brand, ...(url && image ? { images: [image] } : {}) },
    icons: safeHref(site.favicon) ?? "/icon.svg",
    robots: demo() ? { index: false, follow: false } : undefined,
    other: { "page-type": "product", "site-kind": "other" }
  };
}
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const { site, categories, products } = await getStore();
  return <html lang="en" data-type="product"><body><StoreShell site={site} categories={categories} products={products} preview={demo()}>{children}</StoreShell></body></html>;
}
