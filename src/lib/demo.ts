import { defaultSite, type Category, type Media, type Product, type Site } from "./catalog";
export const demoMedia = {
  hero: { url: "/demo/hero.webp", alt: "Illustrative campaign portrait with burgundy silk" },
  homeHero: { url: "/demo/ivory-campaign.webp", alt: "Illustrative rose and gold silk saree in a sunlit colonnade" },
  editorial: { url: "/demo/editorial.webp", alt: "Illustrative saree editorial in a limestone passage" },
  detail: { url: "/demo/detail.webp", alt: "Illustrative silk and zari still life" }
};
const looks = [
  ["6-yard-sarees", "6-Yard Sarees", "traditional-sarees", "Aruna Zari Saree", "Vermilion", "Wedding", 749000, "6 yards"],
  ["10-yard-sarees", "10-Yard Sarees", "traditional-sarees", "Malar Rose Saree", "Dusty Rose", "Festival", 895000, "10 yards"],
  ["6-12-yard-sarees", "6–12-Yard Sarees", "traditional-sarees", "Maragatham Green Saree", "Forest Green", "Celebration", 985000, "6–12 yards"],
  ["contemporary-sarees", "Modern Sarees", "modern-sarees", "Neela Contemporary Saree", "Ink Blue", "Everyday", 549000, "6 yards"],
  ["4-cubit-vesti", "4-Cubit Vesti", "mens-vesti", "Ivory Gold Border Vesti", "Ivory", "Festival", 229000, "4 cubits"],
  ["8-cubit-vesti", "8-Cubit Vesti", "mens-vesti", "Ivory Maroon Border Vesti", "Ivory", "Wedding", 329000, "8 cubits"]
] as const;
const tile = (index: number, alt: string): Media => ({ url: "/demo/catalog.webp", alt, tile: index });
export const demoCategories: Category[] = looks.map(([slug, name, group], index) => ({
  slug, name, group,
  image: { url: "/demo/category-strip.webp", alt: name + " styling study", tile: index }
}));
export const demoProducts: Product[] = looks.map(([category, , , name, colour, occasion, price, length], index) => ({
  slug: name.toLowerCase().replaceAll(" ", "-"), name, category,
  description: "A development catalogue example for exploring the product gallery and shopping bag.",
  attributes: { Fabric: index <= 3 ? "Silk" : "Cotton", Colour: colour, Length: length, Occasion: occasion, Zari: "Gold-tone", Care: "See care guidance before laundering." },
  images: [tile(index, name + " illustrative styling"), demoMedia.detail],
  variants: [{ id: `00000000-0000-4000-8000-00000000000${index + 1}`, label: length, sku: `DEMO-00${index + 1}`, price, available: 8 }],
  featured: true, newest: index < 5, bestSeller: false
}));
export const demoSite: Site = {
  ...defaultSite,
  announcementMessages: ["50% off all collections. Use coupon code THUHILI50 at checkout."],
  reels: [
    { title: "Rose & Gold Zari", name: "rose-zari", link: "/collection/traditional-sarees" },
    { title: "Silk in Motion", name: "silk-in-motion", link: "/collection/traditional-sarees" },
    { title: "The Golden Border", name: "golden-border", link: "/collection" },
    { title: "Burgundy Draping Detail", name: "burgundy-detail", link: "/collection/traditional-sarees" }
  ].map(({ title, name, link }) => ({
    title, link, video: `/demo/reel-${name}.mp4`, poster: { url: `/demo/reel-${name}.webp`, alt: title }
  })),
  hero: [
    { ...defaultSite.hero[0], poster: demoMedia.homeHero, video: "/demo/ivory-campaign.mp4", mobileVideo: "/demo/ivory-campaign-mobile.mp4", duration: 24 },
    { headline: "Silks for the Occasion", supporting: "Traditional sarees in rich colour and fine zari.", label: "Shop Traditional Sarees", link: "/collection/traditional-sarees", poster: demoMedia.hero, video: "/demo/hero-film.mp4", mobileVideo: "/demo/hero-film-mobile.mp4", duration: 16 },
    { ...defaultSite.editorial, poster: demoMedia.editorial, position: "right" }
  ],
  editorial: { ...defaultSite.editorial, poster: demoMedia.editorial },
  occasions: defaultSite.occasions.map((item, index) => ({ ...item, image: tile([0, 4, 2, 3][index], item.name + " styling study") })),
  pages: {
    about: { ...defaultSite.pages.about, image: demoMedia.editorial, sections: defaultSite.pages.about.sections.map((section, index) => ({ ...section, image: [demoMedia.detail, demoMedia.hero, tile(4, "Vesti styling study")][index] })) },
    "why-us": { ...defaultSite.pages["why-us"], image: demoMedia.detail, sections: defaultSite.pages["why-us"].sections }
  }
};
