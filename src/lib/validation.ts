import { z } from "zod";
import { googleReviewHref, safeHref } from "./catalog";
const text = (max: number) => z.string().trim().max(max);
const nonempty = (max: number) => text(max).min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const path = text(1000).refine(value => Boolean(safeHref(value)), "Use an HTTPS URL or an internal path.");
export const token = z.string().regex(/^[a-f0-9]{64}$/);
export const pin = z.string().regex(/^[1-9][0-9]{5}$/);
export const coupon = text(24).toUpperCase().regex(/^[A-Z0-9_-]*$/).default("");
export const mobile = text(20).regex(/^\+?[\d\s-]{8,20}$/).refine(value => value.replace(/\D/g, "").length >= 8);
export const quote = z.object({
  items: z.array(z.object({ id: z.uuid(), quantity: z.int().min(1).max(10) })).min(1).max(30)
    .refine(items => new Set(items.map(item => item.id)).size === items.length, "Duplicate variants"),
  pin, coupon
});
export const checkout = quote.extend({ key: z.uuid(), customer: z.object({
  name: nonempty(120), mobile, email: z.email().max(180), door: nonempty(120), street: nonempty(120),
  landmark: text(120).default(""), city: nonempty(120), district: nonempty(120), state: nonempty(120),
  pin, instructions: text(500).default("")
}) }).refine(value => value.pin === value.customer.pin, "PIN codes must match");
export const enquiry = z.object({
  name: nonempty(120), mobile, email: z.email().max(180), category: z.enum(["Products", "Orders", "Store visit", "Other"]),
  reference: text(120).default(""), message: text(3000).min(8), "cf-turnstile-response": text(2048).optional()
});
export const media = z.object({ url: path, alt: nonempty(180) });
const campaign = z.object({ headline: nonempty(100), supporting: text(180), label: nonempty(44), link: path, poster: media.optional(),
  video: path.optional(), mobileVideo: path.optional(), enabled: z.boolean().optional(), duration: z.int().min(3).max(60).optional(), position: z.enum(["left","right"]).optional() });
const page = z.object({ title: nonempty(120), intro: text(500), image: media.optional(),
  sections: z.array(z.object({ title: nonempty(120), body: text(15000), image: media.optional() })).max(40) });
export const website = z.object({
  announcementMessages: z.array(text(180)).max(12).transform(messages => messages.filter(Boolean)).optional(),
  reels: z.array(z.object({ title: nonempty(90), video: path, poster: media.optional(), link: path.optional() })).max(12).optional(),
  serviceCards: z.array(z.object({ title: nonempty(60), body: nonempty(170) })).length(4).optional(),
  googleReviews: z.object({
    url: text(1000).refine(value => Boolean(googleReviewHref(value)), "Enter a Google review link.").optional(),
    entries: z.array(z.object({ author: nonempty(90), body: nonempty(1500), rating: z.int().min(1).max(5) })).max(15)
  }).optional(),
  logo: media.optional(), favicon: path.optional(), slogan: nonempty(100), announcement: text(180),
  hero: z.array(campaign).min(1).max(8), editorial: campaign,
  homepage: z.array(z.enum(["categories","new","editorial","signature","occasions","best","store","trust"])).max(8).refine(items => new Set(items).size === items.length),
  store: z.object({ address: text(500).optional(), hours: text(300).optional(), phone: mobile.optional(), whatsapp: mobile.optional(), email: z.email().optional(), mapQuery: text(500).optional(), gallery: z.array(media).max(24) }),
  occasions: z.array(z.object({ name: nonempty(90), image: media.optional() })).max(16),
  pages: z.record(slug, page),
  social: z.array(z.object({ name: nonempty(44), url: path })).max(12),
  seoTitle: text(120).optional(), seoDescription: text(220).optional()
});
export const productInput = z.object({
  slug, name: nonempty(160), category: slug, description: nonempty(6000), attributes: z.record(nonempty(55), text(1000)),
  images: z.array(media).max(20), video: path.optional(), variants: z.array(z.object({
    id: z.uuid().optional(), label: nonempty(90), sku: nonempty(70), price: z.int().min(100).max(1_000_000_000), originalPrice: z.int().min(100).max(1_000_000_000).optional(),
    stock: z.int().min(0).max(1_000_000).optional()
  })).min(1).max(40).refine(rows => new Set(rows.map(row => row.sku)).size === rows.length),
  status: z.enum(["draft","published","archived"]), featured: z.boolean().default(false), newest: z.boolean().default(false), bestSeller: z.boolean().default(false), seoTitle: text(120).optional(), seoDescription: text(220).optional()
}).refine(product => product.status !== "published" || product.images.length > 0, "Published products require an image.");
export const categoryInput = z.object({ slug, name: nonempty(90), group: z.enum(["traditional-sarees","modern-sarees","mens-vesti"]), image: media.optional(), active: z.boolean().default(true), position: z.int().min(0).max(1000).default(0) });
export const shippingInput = z.object({ name: nonempty(90), prefix: z.string().regex(/^[1-9][0-9]{0,5}$/), charge: z.int().min(0).max(1000000), freeThreshold: z.int().min(0).max(100000000).nullable(), taxBps: z.int().min(0).max(10000) });
export const couponInput = z.object({ code: coupon.refine(value => Boolean(value)), kind: z.enum(["fixed","percent"]), value: z.int().min(1).max(10000000), minimum: z.int().min(0).max(100000000), active: z.boolean(), maxUses: z.int().positive().nullable(), expiresAt: z.iso.datetime().nullable() }).refine(value => value.kind !== "percent" || value.value <= 100);
export const trackingInput = z.object({ token });
export const verification = trackingInput.extend({ razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]+$/), razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/), razorpay_signature: token });
