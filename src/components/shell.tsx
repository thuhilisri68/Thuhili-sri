"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, ChevronDown, Heart, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { categoryLink, groups, legal, navigation, safeHref, whatsappLink, type Category, type Product, type Site, brand } from "@/lib/catalog";
import { ShopProvider, useShop } from "./shop-state";
import { Dialog } from "./dialog";
import { Picture } from "./media";
import { Bag } from "./shopping";
import { Wordmark } from "./wordmark";
import { AnnouncementStrip } from "./announcement-strip";
function Header({ site, categories, products }: { site: Site; categories: Category[]; products: Product[] }) {
  const path = usePathname();
  const home = path === "/";
  const router = useRouter();
  const { lines, bagOpen, setBagOpen } = useShop();
  const [panel, setPanel] = useState("");
  const [mega, setMega] = useState(false);
  const [query, setQuery] = useState("");
  const [resultsQuery, setResultsQuery] = useState("");
  useEffect(() => { setMega(false); setPanel(""); setBagOpen(false); }, [path, setBagOpen]);
  useEffect(() => {
    const timer = setTimeout(() => setResultsQuery(query.trim().toLowerCase()), 180);
    return () => clearTimeout(timer);
  }, [query]);
  const count = lines.reduce((sum, item) => sum + item.quantity, 0);
  const results = resultsQuery ? products.filter(product => [product.name, ...Object.values(product.attributes)].join(" ").toLowerCase().includes(resultsQuery)).slice(0, 5) : [];
  return <>
    <header className={home ? "site-header home-header" : "site-header"}>
      <div className="header-inner page-wrap">
        <button className="icon-button mobile-menu" onClick={() => setPanel("menu")} aria-label="Open menu"><Menu size={23} /></button>
        <Wordmark logo={site.logo} shine={home} />
        <nav className="main-nav" aria-label="Main navigation" onKeyDown={event => { if (event.key === "Escape") setMega(false); }}>
          {navigation.map(([href, text]) => <div className="nav-item" key={href} onMouseLeave={() => href === "/collection" && setMega(false)}>
            <div className="nav-pair" onMouseEnter={() => href === "/collection" && setMega(true)}>
              <Link href={href} aria-current={path === href ? "page" : undefined} className={path === href || (href !== "/" && path.startsWith(href + "/")) ? "active" : ""}>{text}</Link>
              {href === "/collection" && <button className="mega-toggle" onClick={() => setMega(!mega)} aria-expanded={mega} aria-controls="collection-mega" aria-label="Collection categories"><ChevronDown size={12} /></button>}
            </div>
            {href === "/collection" && mega && <div className="mega-menu" id="collection-mega">
              {groups.map(group => <div key={group.slug}><Link className="mega-title" href={`/collection/${group.slug}`}>{group.name}</Link>{categories.filter(category => category.group === group.slug).map(category => <Link key={category.slug} href={categoryLink(category)}>{category.name}</Link>)}</div>)}
              <div>{categories[0]?.image && <Link className="mega-image" href="/collection?new=1"><Picture media={categories[0].image} /></Link>}<Link href="/collection?new=1">New arrivals <ArrowUpRight size={13} /></Link><Link href="/collection">Featured collections <ArrowUpRight size={13} /></Link></div>
            </div>}
          </div>)}
        </nav>
        <div className="header-actions">
          <button className="icon-button" aria-label="Search" onClick={() => setPanel("search")}><Search size={20} strokeWidth={1.45} /></button>
          {home && <Link className="icon-button header-account" href="/account" aria-label="Account"><UserRound size={20} strokeWidth={1.45} /></Link>}
          <Link className="icon-button header-wish" href="/wishlist" aria-label="Wishlist"><Heart size={20} strokeWidth={1.45} /></Link>
          <button className="icon-button bag-icon" aria-label={`Shopping bag, ${count} items`} onClick={() => setBagOpen(true)}><ShoppingBag size={20} strokeWidth={1.45} /><span>{count}</span></button>
        </div>
      </div>
      <AnnouncementStrip messages={site.announcementMessages ?? [site.announcement]} />
    </header>
    <Dialog open={panel === "menu"} close={() => setPanel("")} title="Menu" className="drawer mobile-drawer">
      <nav className="mobile-links" aria-label="Mobile navigation">
        {navigation.map(([href, label]) => href === "/collection" ? <details key={href}><summary>Collection</summary><Link href={href} onClick={() => setPanel("")}>Shop all</Link>{categories.map(category => <Link key={category.slug} href={categoryLink(category)} onClick={() => setPanel("")}>{category.name}</Link>)}</details> : <Link key={href} href={href} aria-current={path === href ? "page" : undefined} onClick={() => setPanel("")}>{label}</Link>)}
        <Link href="/wishlist" onClick={() => setPanel("")}>Wishlist</Link><Link href="/account" onClick={() => setPanel("")}>Account</Link>
      </nav>
    </Dialog>
    <Dialog open={panel === "search"} close={() => setPanel("")} title="Search the collection" className="search-dialog">
      <form className="search-form" onSubmit={event => { event.preventDefault(); setPanel(""); router.push("/collection?q=" + encodeURIComponent(query.trim())); }}>
        <Search size={18} /><input aria-label="Search sarees, fabrics and colours" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search sarees, fabrics and colours" autoFocus />{query && <button className="icon-button" type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={16} /></button>}<button className="icon-button" type="submit" aria-label="Search collection"><ArrowRight size={18} /></button>
      </form>
      <div className="search-results">{resultsQuery ? results.length ? results.map(product => <Link key={product.slug} href={`/product/${product.slug}`} onClick={() => setPanel("")}>{product.name}<ArrowUpRight size={14} /></Link>) : <p>No matching pieces.</p> : groups.map(group => <Link href={`/collection/${group.slug}`} key={group.slug} onClick={() => setPanel("")}>{group.name}<ArrowUpRight size={14} /></Link>)}</div>
    </Dialog>
    <Dialog open={bagOpen} close={() => setBagOpen(false)} title="Shopping Bag" className="drawer"><Bag compact /></Dialog>
  </>;
}
function Footer({ site, preview }: { site: Site; preview: boolean }) {
  const whatsapp = whatsappLink(site.store.whatsapp);
  return <footer className="footer"><div className="page-wrap">
    <div className="footer-grid">
      <div><Wordmark logo={site.logo} /><p>{site.slogan}</p>{site.store.address && <p>{site.store.address}</p>}</div>
      <div><h2>Explore</h2><Link href="/about">About Us</Link><Link href="/collection">Collection</Link><Link href="/store-location">Store Location</Link><Link href="/why-us">Why Us</Link></div>
      <div><h2>Customer Care</h2><Link href="/contact">Contact</Link><Link href="/track-order">Track an Order</Link><Link href="/account">Account</Link><Link href="/wishlist">Wishlist</Link>{whatsapp && <a href={whatsapp}>WhatsApp</a>}{site.store.email && <a href={`mailto:${site.store.email}`}>{site.store.email}</a>}{site.social.map(social => safeHref(social.url) && <a key={social.name} href={social.url}>{social.name}</a>)}</div>
      <div><h2>Policies</h2>{legal.map(([slug, label]) => <Link key={slug} href={`/${slug}`}>{label}</Link>)}</div>
    </div>
    <div className="footer-bottom"><span>© {brand}</span><span>{preview ? "Development preview · Illustrative catalogue" : "Sarees & Traditional Wear"}</span></div>
  </div></footer>;
}
export function StoreShell({ children, site, categories, products, preview }: { children: ReactNode; site: Site; categories: Category[]; products: Product[]; preview: boolean }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return children;
  return <ShopProvider>
    <a className="skip-link" href="#content">Skip to content</a>
    <Header site={site} categories={categories} products={products} />
    <main id="content">{children}</main>
    <Footer site={site} preview={preview} />
  </ShopProvider>;
}
