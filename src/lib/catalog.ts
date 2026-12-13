export type Media = { url: string; alt: string; tile?: number };
export type Category = { slug: string; name: string; group: string; image?: Media };
export type Variant = { id: string; label: string; sku: string; price: number; originalPrice?: number; available: number };
export type Product = { slug: string; name: string; category: string; description: string; attributes: Record<string, string>; images: Media[]; video?: string; variants: Variant[]; featured: boolean; newest: boolean; bestSeller: boolean; sales?: number; seoTitle?: string; seoDescription?: string };
export type Campaign = { headline: string; supporting: string; label: string; link: string; poster?: Media; video?: string; mobileVideo?: string; enabled?: boolean; duration?: number; position?: "left" | "right" };
export type PageContent = { title: string; intro: string; image?: Media; sections: { title: string; body: string; image?: Media }[] };
export type Site = {
  announcementMessages?: string[];
  reels?: { title: string; video: string; poster?: Media; link?: string }[];
  serviceCards?: { title: string; body: string }[];
  googleReviews?: { url?: string; entries: { author: string; body: string; rating: number }[] };
  logo?: Media; favicon?: string; slogan: string; announcement: string;
  hero: Campaign[]; editorial: Campaign; homepage: string[];
  store: { address?: string; hours?: string; phone?: string; whatsapp?: string; email?: string; mapQuery?: string; gallery: Media[] };
  occasions: { name: string; image?: Media }[];
  pages: Record<string, PageContent>; social: { name: string; url: string }[];
  seoTitle?: string; seoDescription?: string;
};

export const defaultServiceCards = [
  { title: "Customer service", body: "Get help with your order or choosing a drape." },
  { title: "Shipping", body: "Check delivery options at checkout." },
  { title: "Returns", body: "See our returns and refund policy." },
  { title: "Secure payment", body: "Pay through our secure checkout." }
];

export function googleReviewHref(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    const allowed = ["g.page", "maps.app.goo.gl", "google.com", "www.google.com", "maps.google.com", "search.google.com", "www.google.co.in"];
    if (url.protocol === "https:" && !url.username && !url.password && !url.port && allowed.includes(url.hostname)) return url.href;
  } catch {}
  return undefined;
}
export const brand = "Thuhili Sri Venkateshwara Silks";
export const groups = [
  { slug: "traditional-sarees", name: "Traditional Sarees" },
  { slug: "modern-sarees", name: "Modern Sarees" },
  { slug: "mens-vesti", name: "Men’s Vesti" }
];
export const legal = [
  ["privacy-policy", "Privacy Policy"], ["terms-and-conditions", "Terms and Conditions"],
  ["shipping-policy", "Shipping Policy"], ["return-and-refund-policy", "Returns & Refunds"]
];
export const navigation = [
  ["/", "Home"], ["/about", "About Us"], ["/collection", "Collection"],
  ["/store-location", "Store Location"], ["/why-us", "Why Us"], ["/contact", "Contact"]
];
export const defaultSite: Site = {
  slogan: "Grace in Every Thread.",
  announcement: "Grace in Every Thread · Sarees & Traditional Wear",
  hero: [{ headline: "Tradition in Every Drape", supporting: "Exquisite Silk Sarees & Traditional Wear for Every Occasion", label: "Explore Collection", link: "/collection" }],
  editorial: { headline: "Elegance, Redefined.", supporting: "", label: "Shop modern sarees", link: "/collection/modern-sarees" },
  homepage: ["categories", "new", "editorial", "signature", "occasions", "best", "store", "trust"],
  store: { gallery: [] },
  occasions: ["Weddings", "Festivals", "Celebrations", "Everyday Elegance"].map(name => ({ name })),
  social: [],
  pages: {
    about: {
      title: "A Legacy of Silk & Trust", intro: "Traditional sarees, contemporary drapes and vesti for the moments you dress for.",
      sections: [
        { title: "Our collections", body: "Explore traditional sarees in 6-yard, 10-yard and 6–12-yard lengths, modern sarees, and men’s vesti in 4-cubit and 8-cubit lengths." },
        { title: "Choosing a textile", body: "Start with the drape, the occasion or a shade you love. Product pages bring together fabric, length, border and care information to help you choose." },
        { title: "The store experience", body: "Explore the collection in person to see colour and texture up close." }
      ]
    },
    "why-us": {
      title: "The Thuhili Difference", intro: "A wardrobe of sarees and traditional wear, from everyday drapes to occasion pieces.",
      sections: [
        { title: "Find your drape", body: "Browse across saree and vesti lengths, occasions, fabrics and colours." },
        { title: "See the details", body: "Compare fabric, border, zari and care information before choosing a piece." },
        { title: "Shop at your pace", body: "Save pieces to your wishlist, or reach out for help with a product." }
      ]
    }
  }
};
export const money = (p: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: p % 100 ? 2 : 0 }).format(p / 100);
export const categoryLink = (category: Category) => `/collection/${category.group}?category=${encodeURIComponent(category.slug)}`;
export const firstPrice = (product: Product) => Math.min(...product.variants.map(variant => variant.price));
export const groupName = (key: string) => groups.find(group => group.slug === key)?.name;
export function safeHref(value?: string) {
  return value && (/^\/(?![\\/])[^\\\u0000-\u001f]*$/.test(value) || /^https:\/\/[^\s]+$/i.test(value)) ? value : undefined;
}
export const whatsappLink = (number?: string, text?: string) => {
  const digits = number?.replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}` : undefined;
};
