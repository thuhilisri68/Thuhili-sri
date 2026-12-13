"use client";

import { useState } from "react";
import { defaultServiceCards, type Campaign, type Media, type Site } from "@/lib/catalog";

type ProductDraft = {
  slug: string; name: string; category: string; description: string; status: string;
  featured: boolean; newest: boolean; bestSeller: boolean; images: Media[]; video?: string;
  attributes: Record<string, string>; seoTitle?: string; seoDescription?: string;
  variants: { id?: string; label: string; sku: string; price: number; stock?: number; originalPrice?: number }[];
};
const blankCampaign: Campaign = { headline: "", supporting: "", label: "Explore collection", link: "/collection", duration: 8, position: "left" };
const sections = { categories: "Categories", new: "New arrivals", editorial: "Shop by Price Range", signature: "Signature collections", occasions: "Occasions", best: "Best sellers", store: "Service cards and Google reviews", trust: "Shopping links" };
function ordered<T>(items: T[], index: number, offset: number) {
  const target = index + offset;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
function MediaFields({ asset, label, onChange }: { asset?: Media; label: string; onChange: (asset?: Media) => void }) {
  return <><label className="form-field">{label} URL<input value={asset?.url ?? ""} onChange={event => onChange(event.target.value ? { url: event.target.value, alt: asset?.alt || label } : undefined)} /></label>
    <label className="form-field">{label} alt text<input disabled={!asset?.url} value={asset?.alt ?? ""} onChange={event => asset && onChange({ ...asset, alt: event.target.value })} /></label></>;
}
function CampaignFields({ campaign, update }: { campaign: Campaign; update: (campaign: Campaign) => void }) {
  return <div className="form-grid">
    <label className="form-field">Headline<input maxLength={100} value={campaign.headline} onChange={event => update({ ...campaign, headline: event.target.value })} /></label>
    <label className="form-field">Supporting text<input maxLength={180} value={campaign.supporting} onChange={event => update({ ...campaign, supporting: event.target.value })} /></label>
    <label className="form-field">Button label<input value={campaign.label} onChange={event => update({ ...campaign, label: event.target.value })} /></label>
    <label className="form-field">Button destination<input value={campaign.link} onChange={event => update({ ...campaign, link: event.target.value })} /></label>
    <MediaFields asset={campaign.poster} label="Poster image" onChange={poster => update({ ...campaign, poster })} />
    <label className="form-field">Desktop video URL<input value={campaign.video ?? ""} onChange={event => update({ ...campaign, video: event.target.value || undefined })} /></label>
    <label className="form-field">Mobile video URL<input value={campaign.mobileVideo ?? ""} onChange={event => update({ ...campaign, mobileVideo: event.target.value || undefined })} /></label>
    <label className="form-field">Headline position<select value={campaign.position ?? "left"} onChange={event => update({ ...campaign, position: event.target.value as "left" | "right" })}><option value="left">Left</option><option value="right">Right</option></select></label>
    <label className="form-field">Display duration (seconds)<input type="number" min={3} max={60} value={campaign.duration ?? 8} onChange={event => update({ ...campaign, duration: Number(event.target.value) })} /></label>
    <label><input type="checkbox" checked={campaign.enabled !== false} onChange={event => update({ ...campaign, enabled: event.target.checked })} /> Enable video playback</label>
  </div>;
}
export function SiteFields({ value, onChange }: { value: Site; onChange: (value: Site) => void }) {
  const [current, setCurrent] = useState(0);
  const index = Math.min(current, value.hero.length - 1);
  const active = value.hero[index];
  const serviceCards = value.serviceCards ?? defaultServiceCards;
  const reviews: NonNullable<Site["googleReviews"]> = value.googleReviews ?? { entries: [] };
  const reels = value.reels ?? [];
  const updateReviews = (changes: Partial<NonNullable<Site["googleReviews"]>>) => onChange({ ...value, googleReviews: { ...reviews, ...changes } });
  function setCampaign(item: Campaign) { onChange({ ...value, hero: value.hero.map((existing, position) => position === index ? item : existing) }); }
  return <div className="form-stack">
    <fieldset className="admin-fieldset"><legend>Brand and announcement</legend><div className="form-grid">
      <label className="form-field">Slogan<input value={value.slogan} onChange={event => onChange({ ...value, slogan: event.target.value })} /></label>
      <label className="form-field wide">Announcement strip messages (one per line)
        <textarea rows={4} value={value.announcementMessages?.join("\n") ?? value.announcement}
          onChange={event => onChange({ ...value, announcementMessages: event.target.value.split("\n") })} />
      </label>
      <MediaFields asset={value.logo} label="Wordmark" onChange={logo => onChange({ ...value, logo })} />
      <label className="form-field">Favicon URL<input value={value.favicon ?? ""} onChange={event => onChange({ ...value, favicon: event.target.value || undefined })} /></label>
      <label className="form-field">SEO title<input value={value.seoTitle ?? ""} onChange={event => onChange({ ...value, seoTitle: event.target.value || undefined })} /></label>
    </div></fieldset>
    <fieldset className="admin-fieldset"><legend>Hero campaigns</legend>
      <div className="product-actions">{value.hero.map((item, itemIndex) => <button key={itemIndex} type="button" className={`button ${index === itemIndex ? "primary" : "outline"}`} onClick={() => setCurrent(itemIndex)}>{item.headline || `Campaign ${itemIndex + 1}`}</button>)}</div>
      {active && <CampaignFields campaign={active} update={setCampaign} />}
      <div className="product-actions">
        <button type="button" className="button outline" disabled={value.hero.length >= 8} onClick={() => { onChange({ ...value, hero: [...value.hero, blankCampaign] }); setCurrent(value.hero.length); }}>Add campaign</button>
        <button type="button" className="button outline" disabled={index < 1} onClick={() => { onChange({ ...value, hero: ordered(value.hero, index, -1) }); setCurrent(index - 1); }}>Move earlier</button>
        <button type="button" className="button outline" disabled={index >= value.hero.length - 1} onClick={() => { onChange({ ...value, hero: ordered(value.hero, index, 1) }); setCurrent(index + 1); }}>Move later</button>
        <button type="button" className="button outline" disabled={value.hero.length < 2} onClick={() => onChange({ ...value, hero: value.hero.filter((_, itemIndex) => index !== itemIndex) })}>Remove campaign</button>
      </div>
    </fieldset>
    <details className="admin-fieldset"><summary>Shop the Reels</summary>
      <div className="form-stack">
        {reels.map((reel, index) => {
          const updateReel = (changes: Partial<typeof reel>) => onChange({
            ...value, reels: reels.map((item, position) => position === index ? { ...item, ...changes } : item)
          });
          return <fieldset key={index} className="admin-fieldset form-stack">
            <legend>Reel {index + 1}</legend>
            <label className="form-field">Reel title<input maxLength={90} value={reel.title} onChange={event => updateReel({ title: event.target.value })} /></label>
            <label className="form-field">Video file URL<input value={reel.video} onChange={event => updateReel({ video: event.target.value })} /></label>
            <MediaFields asset={reel.poster} label="Reel poster" onChange={poster => updateReel({ poster })} />
            <button type="button" className="button outline" onClick={() => onChange({ ...value, reels: reels.filter((_, position) => position !== index) })}>Remove reel</button>
          </fieldset>;
        })}
        <button type="button" className="button outline" disabled={reels.length >= 12} onClick={() => onChange({ ...value, reels: [...reels, { title: "", video: "" }] })}>Add reel</button>
      </div>
    </details>
    <details className="admin-fieldset"><summary>Service cards and Google reviews</summary>
      <div className="form-stack">
        {serviceCards.map((card, index) => <div className="form-grid" key={index}>
          <label className="form-field">Service {index + 1} title<input maxLength={60} value={card.title} onChange={event => onChange({ ...value, serviceCards: serviceCards.map((item, position) => position === index ? { ...item, title: event.target.value } : item) })} /></label>
          <label className="form-field">Service {index + 1} text<input maxLength={170} value={card.body} onChange={event => onChange({ ...value, serviceCards: serviceCards.map((item, position) => position === index ? { ...item, body: event.target.value } : item) })} /></label>
        </div>)}
        <label className="form-field">Google review link<input type="url" value={reviews.url ?? ""} onChange={event => updateReviews({ url: event.target.value || undefined })} /></label>
        {reviews.entries.map((review, index) => {
          const updateReview = (changes: Partial<typeof review>) => updateReviews({
            entries: reviews.entries.map((item, position) => position === index ? { ...item, ...changes } : item)
          });
          return <fieldset className="admin-fieldset form-stack" key={index}>
            <legend>Review {index + 1}</legend>
            <label className="form-field">Author<input maxLength={90} value={review.author} onChange={event => updateReview({ author: event.target.value })} /></label>
            <label className="form-field">Review text<textarea maxLength={1500} value={review.body} onChange={event => updateReview({ body: event.target.value })} /></label>
            <label className="form-field">Star rating<select value={review.rating} onChange={event => updateReview({ rating: Number(event.target.value) })}>
              {[1, 2, 3, 4, 5].map(stars => <option key={stars} value={stars}>{stars}</option>)}
            </select></label>
            <button type="button" className="button outline" onClick={() => updateReviews({ entries: reviews.entries.filter((_, position) => position !== index) })}>Remove review</button>
          </fieldset>;
        })}
        <button type="button" className="button outline" disabled={reviews.entries.length >= 15} onClick={() => updateReviews({ entries: [...reviews.entries, { author: "", body: "", rating: 5 }] })}>Add review</button>
      </div>
    </details>
    <details className="admin-fieldset"><summary>Editorial campaign</summary><CampaignFields campaign={value.editorial} update={editorial => onChange({ ...value, editorial })} /></details>
    <details className="admin-fieldset"><summary>Store, contact and homepage sections</summary>
      <div className="form-grid">{(["address","hours","phone","email","whatsapp","mapQuery"] as const).map(key => <label className="form-field" key={key}>{key === "mapQuery" ? "Google Maps query" : key}<input value={value.store[key] ?? ""} onChange={event => onChange({ ...value, store: { ...value.store, [key]: event.target.value || undefined } })} /></label>)}</div>
      {value.homepage.map((section, position) => <div className="admin-order-row" key={section}><span>{sections[section as keyof typeof sections]}</span>
        <button type="button" className="icon-button" disabled={!position} aria-label={`Move ${section} earlier`} onClick={() => onChange({ ...value, homepage: ordered(value.homepage, position, -1) })}>↑</button>
        <button type="button" className="icon-button" disabled={position === value.homepage.length - 1} aria-label={`Move ${section} later`} onClick={() => onChange({ ...value, homepage: ordered(value.homepage, position, 1) })}>↓</button>
        <button type="button" className="icon-button" aria-label={`Hide ${section}`} onClick={() => onChange({ ...value, homepage: value.homepage.filter(item => item !== section) })}>×</button>
      </div>)}
      {Object.entries(sections).filter(([key]) => !value.homepage.includes(key)).map(([key, label]) => <button key={key} type="button" className="button outline" onClick={() => onChange({ ...value, homepage: [...value.homepage, key] })}>Show {label}</button>)}
    </details>
  </div>;
}
export function ProductFields({ value, onChange }: { value: ProductDraft; onChange: (value: ProductDraft) => void }) {
  return <div className="form-stack">
    <div className="form-grid">
      {(["name","slug","category","seoTitle","seoDescription","video"] as const).map(key => <label className="form-field" key={key}>{{ name: "Product name", slug: "Product slug", category: "Category slug", seoTitle: "SEO title", seoDescription: "SEO description", video: "Product video URL" }[key]}<input value={value[key] ?? ""} onChange={event => onChange({ ...value, [key]: event.target.value || (["name","slug","category"].includes(key) ? "" : undefined) })} /></label>)}
      <label className="form-field wide">Description<textarea value={value.description} onChange={event => onChange({ ...value, description: event.target.value })} /></label>
      <label className="form-field">Publication<select value={value.status} onChange={event => onChange({ ...value, status: event.target.value })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
      <div>{(["featured","newest","bestSeller"] as const).map(key => <label key={key} style={{ display: "block" }}><input type="checkbox" checked={value[key]} onChange={event => onChange({ ...value, [key]: event.target.checked })} /> {{ featured: "Featured", newest: "New arrival", bestSeller: "Best seller" }[key]}</label>)}</div>
    </div>
    <fieldset className="admin-fieldset"><legend>Photos</legend>
      {value.images.map((asset, index) => <div className="form-grid" key={index}>
        <MediaFields asset={asset} label={index === 0 ? "Primary image" : `Photo ${index + 1}`} onChange={image => onChange({ ...value, images: value.images.map((existing, position) => position === index ? image ?? { ...asset, url: "" } : existing) })} />
        <div className="wide product-actions"><button type="button" className="button outline" disabled={!index} onClick={() => onChange({ ...value, images: ordered(value.images, index, -1) })}>Move photo earlier</button><button type="button" className="button outline" onClick={() => onChange({ ...value, images: value.images.filter((_, position) => position !== index) })}>Remove photo</button></div>
      </div>)}
      <button type="button" className="button outline" onClick={() => onChange({ ...value, images: [...value.images, { url: "", alt: "" }] })}>Add photo</button>
    </fieldset>
    <fieldset className="admin-fieldset"><legend>Variants</legend>
      {value.variants.map((variant, index) => <div className="form-grid" key={index}>
        {(["label","sku","price","originalPrice","stock"] as const).map(key => <label className="form-field" key={key}>{{ label: "Variant name", sku: "SKU", price: "Price (paise)", originalPrice: "Original price (paise)", stock: "Starting stock" }[key]}<input disabled={key === "stock" && Boolean(variant.id)} type={key === "label" || key === "sku" ? "text" : "number"} value={variant[key] ?? ""} onChange={event => {
          const text = event.target.value;
          const field = key === "label" || key === "sku" ? text : text ? Number(text) : undefined;
          onChange({ ...value, variants: value.variants.map((item, position) => position === index ? { ...item, [key]: field } : item) });
        }} /></label>)}
        <button type="button" className="button outline" disabled={value.variants.length < 2} onClick={() => onChange({ ...value, variants: value.variants.filter((_, position) => position !== index) })}>Remove variant</button>
      </div>)}
      <button type="button" className="button outline" onClick={() => onChange({ ...value, variants: [...value.variants, { label: "", sku: "", price: 100, stock: 0 }] })}>Add variant</button>
    </fieldset>
    <details className="admin-fieldset"><summary>Fabric and product attributes</summary><div className="form-grid">
      {Object.entries(value.attributes).map(([key, detail]) => <label className="form-field" key={key}>{key}<input value={detail} onChange={event => onChange({ ...value, attributes: { ...value.attributes, [key]: event.target.value } })} /></label>)}
    </div></details>
  </div>;
}
