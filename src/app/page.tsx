import Link from "next/link";
import { ArrowRight, ArrowUpRight, Heart, MapPin, ShoppingBag } from "lucide-react";
import { brand, firstPrice, groups, type Media } from "@/lib/catalog";
import { getStore } from "@/lib/store";
import { demo } from "@/lib/db";
import { inPriceRange, priceRanges } from "@/lib/price-ranges";
import { CategoryStrip } from "@/components/category-strip";
import { Hero } from "@/components/hero";
import { Picture } from "@/components/media";
import { ProductGrid } from "@/components/product-cards";
import { StoreServices } from "@/components/store-services";
import { ReelStrip } from "@/components/reel-strip";

const previewPriceImages: Media[] = [0, 1, 2, 3].map(tile => ({
  url: "/demo/category-strip.webp", alt: "", tile
}));

export default async function Home() {
  const { site, categories, products } = await getStore();
  const newProducts = products.filter(product => product.newest).slice(0, 5);
  const best = products.filter(product => product.bestSeller || (product.sales ?? 0) > 0).sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0)).slice(0, 4);
  const sections: Record<string, React.ReactNode> = {
    new: newProducts.length > 0 && <section className="section page-wrap arrivals-section" aria-labelledby="just-arrived">
      <div className="arrivals-heading">
        <div className="arrivals-heading-copy">
          <h2 id="just-arrived">Just Arrived</h2>
          <p>New sarees and vesti for everyday wear and celebrations.</p>
        </div>
        <Link className="text-link" href="/collection?new=1">View all arrivals <ArrowRight size={16} /></Link>
      </div>
      <ProductGrid products={newProducts} newArrivals />
    </section>,
    editorial: <><section className="section page-wrap price-section" aria-labelledby="shop-by-price">
      <h2 id="shop-by-price">Shop by Price Range</h2>
      <div className="price-grid">
        {priceRanges.map((range, index) => {
          const image = demo() ? previewPriceImages[index]
            : products.find(product => product.images.length && inPriceRange(firstPrice(product), range))?.images[0] ?? categories[index]?.image;
          return <Link className="price-card" key={range.id} href={`/collection?price=${range.id}`}>
            {image && <span className="price-card-image" aria-hidden="true"><Picture media={{ ...image, alt: "" }} /></span>}
            <span className="price-card-copy"><span>{range.title}</span><strong>{range.label}</strong></span>
          </Link>;
        })}
      </div>
    </section>
    <section className="page-wrap collection-invitation" aria-labelledby="collection-invitation">
      <div className="collection-invitation-content">
        <p>Thuhili Sri Venkateshwara Silks</p>
        <h2 id="collection-invitation">Find Your Next Favourite Drape</h2>
        <Link className="button collection-invitation-action" href="/collection">Shop the collection <ArrowRight size={15} /></Link>
      </div>
    </section></>,
    signature: categories.length > 0 && <section className="section page-wrap">
      <div className="center-heading"><div className="eyebrow"><span /> THE THUHILI EDIT <span /></div><h2>Signature Collections</h2></div>
      <div className="signature-grid">{groups.filter(group => categories.some(category => category.group === group.slug)).map(group => {
        const category = categories.find(item => item.group === group.slug);
        return <Link href={`/collection/${group.slug}`} key={group.slug} className="signature-card"><Picture media={category?.image} /><div>{group.name}<ArrowUpRight size={20} /></div></Link>;
      })}</div>
    </section>,
    occasions: site.occasions.some(occasion => occasion.image) && <section className="section page-wrap">
      <div className="section-heading"><h2>Shop by Occasion</h2></div>
      <div className="occasion-grid">{site.occasions.map(occasion => <Link className="category-card" key={occasion.name} href={`/collection?occasion=${encodeURIComponent(occasion.name)}`}><div className="category-image"><Picture media={occasion.image} /></div><div className="category-title">{occasion.name}<ArrowUpRight size={15} /></div></Link>)}</div>
    </section>,
    best: best.length > 0 && <section className="section page-wrap"><div className="section-heading"><h2>Best Sellers</h2><Link className="text-link" href="/collection?sort=popular">Browse best sellers <ArrowRight size={16} /></Link></div><ProductGrid products={best} /></section>,
    store: <StoreServices site={site} preview={demo()} />,
    trust: <section className="trust-strip page-wrap" aria-label="Shopping services"><Link href="/collection"><ShoppingBag size={20} />Explore the collection</Link><Link href="/wishlist"><Heart size={20} />Save your favourites</Link><Link href="/store-location"><MapPin size={20} />Find our store</Link></section>
  };
  return <>
    <div className="home-masthead">
      <Hero campaigns={site.hero} />
      {site.homepage.includes("categories") && categories.length > 0 && <CategoryStrip categories={categories} />}
    </div>
    {site.homepage.filter(key => key !== "categories").map(key => <div key={key}>
      {key === "occasions" && site.reels && site.reels.length > 0 && <ReelStrip reels={site.reels} />}
      {sections[key]}
      {key === "signature" && !site.homepage.includes("occasions") && site.reels && site.reels.length > 0 && <ReelStrip reels={site.reels} />}
    </div>)}
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": site.store.address ? "ClothingStore" : "Organization", name: brand, ...(process.env.APP_URL ? { url: process.env.APP_URL } : {}), ...(site.store.address ? { address: site.store.address } : {}), ...(site.store.phone ? { telephone: site.store.phone } : {}) }).replace(/</g, "\\u003c") }} />
  </>;
}
