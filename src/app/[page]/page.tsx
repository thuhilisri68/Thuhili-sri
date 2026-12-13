import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { ContactForm } from "@/components/contact";
import { Picture } from "@/components/media";
import { Bag, Checkout, Track, Wishlist } from "@/components/shopping";
import { legal, safeHref, whatsappLink } from "@/lib/catalog";
import { demo, hasDatabase } from "@/lib/db";
import { getStore } from "@/lib/store";

const labels: Record<string, string> = { about: "About Us", "why-us": "Why Us", "store-location": "Store Location", contact: "Contact", cart: "Shopping Bag", checkout: "Checkout", wishlist: "Wishlist", "order-success": "Order Confirmation", "track-order": "Track Your Order", account: "Your Account", ...Object.fromEntries(legal) };
const privatePages = ["checkout", "cart", "wishlist", "order-success", "track-order", "account"];
type Props = { params: Promise<{ page: string }> };
export async function generateMetadata({ params }: Props) {
  const { page } = await params;
  return { title: labels[page], alternates: { canonical: `/${page}` }, robots: privatePages.includes(page) ? { index: false, follow: false } : undefined };
}
export default async function PlainPage({ params }: Props) {
  const { page } = await params;
  if (!labels[page]) notFound();
  const { site, products } = await getStore();
  const details = site.store, whatsapp = whatsappLink(details.whatsapp);
  const content = site.pages[page];
  const links = <div className="store-details">
    {details.address && <p>{details.address}</p>}{details.hours && <p>{details.hours}</p>}
    {details.phone && <a href={`tel:${details.phone.replace(/[^+\d]/g, "")}`}>{details.phone}</a>}
    {details.email && <a href={`mailto:${details.email}`}>{details.email}</a>}
    {whatsapp && <a className="text-link" href={whatsapp}>Message on WhatsApp <ArrowUpRight size={15} /></a>}
  </div>;
  if (page === "about" || page === "why-us") return <article className="page-wrap editorial-page">
    <div className="editorial-top"><div><div className="eyebrow">{labels[page]}</div><h1>{content?.title ?? labels[page]}</h1><p>{content?.intro}</p></div>{content?.image && <Picture media={content.image} eager />}</div>
    {content?.sections.map(section => <section className="story-section" key={section.title}><div><h2>{section.title}</h2><p>{section.body}</p></div>{section.image && <Picture media={section.image} />}</section>)}
  </article>;
  const map = details.mapQuery || details.address;
  return <div className={`page-wrap ${legal.some(([slug]) => slug === page) ? "policy" : ""}`}>
    <header className="page-intro"><nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>{labels[page]}</span></nav><h1>{content?.title || labels[page]}</h1>{content?.intro && <p>{content.intro}</p>}</header>
    {page === "store-location" && <><div className="side-layout"><div className="store-details">{links}
      {map ? <a className="button primary" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(map)}`}>Get directions <ArrowUpRight size={15} /></a> : <Link className="text-link" href="/contact">Enquire about a store visit <ArrowUpRight size={15} /></Link>}
    </div>{details.gallery[0] && <div style={{ aspectRatio: "4/3" }}><Picture media={details.gallery[0]} eager /></div>}</div>{map && <iframe className="store-map" loading="lazy" title="Thuhili store map" referrerPolicy="strict-origin-when-cross-origin" src={`https://maps.google.com/maps?q=${encodeURIComponent(map)}&output=embed`} />}{details.gallery.slice(1).length > 0 && <div className="occasion-grid section">{details.gallery.slice(1).map(image => <div key={image.url} style={{ aspectRatio: "4/3" }}><Picture media={image} /></div>)}</div>}</>}
    {page === "contact" && <div className="side-layout">{links}<ContactForm siteKey={process.env.TURNSTILE_SITE_KEY} /></div>}
    {page === "cart" && <div style={{ maxWidth: 640 }}><Bag /></div>}
    {page === "checkout" && <Checkout preview={demo() || !process.env.RAZORPAY_KEY_ID || !hasDatabase()} />}
    {page === "wishlist" && <Wishlist products={products} />}
    {(page === "track-order" || page === "order-success") && <div style={{ maxWidth: 700 }}><Track success={page === "order-success"} /></div>}
    {page === "account" && <div className="bag-content"><Link className="text-link" href="/track-order">Track an order <ArrowUpRight size={15} /></Link><Link className="text-link" href="/wishlist">Open your wishlist <ArrowUpRight size={15} /></Link></div>}
    {legal.some(([slug]) => slug === page) && (content?.sections.length ? content.sections.map(section => <section key={section.title}><h2 style={{ fontSize: 32 }}>{section.title}</h2><p>{section.body}</p></section>) : <p>For details, <Link className="text-link" href="/contact">contact the store</Link>.</p>)}
  </div>;
}
