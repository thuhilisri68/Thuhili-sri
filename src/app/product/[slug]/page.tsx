import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/store";
import { safeHref } from "@/lib/catalog";
import { ProductDetail, RecentlyViewed } from "@/components/product-detail";
import { ProductGrid } from "@/components/product-cards";
import { demo } from "@/lib/db";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const product = (await getStore()).products.find(item => item.slug === slug);
  return product ? { title: product.seoTitle || product.name, description: product.seoDescription || product.description, alternates: { canonical: `/product/${slug}` }, openGraph: { title: product.name, description: product.description, ...(process.env.APP_URL && product.images[0] ? { images: [product.images[0].url] } : {}) } } : {};
}
export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const { products, site } = await getStore();
  const product = products.find(item => item.slug === slug);
  if (!product) notFound();
  const related = products.filter(item => item.slug !== slug).sort((a,b) => Number(b.category === product.category) - Number(a.category === product.category)).slice(0, 4);
  const variant = product.variants[0];
  const structured = { "@context": "https://schema.org", "@type": "Product", name: product.name, description: product.description, sku: variant.sku, image: process.env.APP_URL ? product.images.map(image => safeHref(image.url)).filter(Boolean).map(url => new URL(url!, process.env.APP_URL).href) : [], offers: { "@type": "Offer", price: (variant.price / 100).toFixed(2), priceCurrency: "INR", availability: variant.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } };
  return <article className="page-wrap editorial-page"><nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/collection">Collection</Link><span>/</span><span>{product.name}</span></nav>
    <ProductDetail product={product} whatsapp={site.store.whatsapp} />
    {related.length > 0 && <section className="section"><div className="section-heading"><h2>Related Pieces</h2></div><ProductGrid products={related} /></section>}
    <RecentlyViewed current={slug} products={products} />
    {!demo() && process.env.APP_URL && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />}
  </article>;
}
