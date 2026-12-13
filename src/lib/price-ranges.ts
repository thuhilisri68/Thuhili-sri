export const priceRanges = [
  { id: "under-2000", title: "Everyday Finds", label: "Under ₹2,000", min: 0, max: 199999 },
  { id: "2000-5000", title: "Wardrobe Essentials", label: "₹2,000 – ₹5,000", min: 200000, max: 500000 },
  { id: "5000-10000", title: "Occasion Favourites", label: "₹5,000 – ₹10,000", min: 500000, max: 1000000 },
  { id: "above-20000", title: "The Exclusive Edit", label: "Above ₹20,000", min: 2000001, max: Infinity }
] as const;

export function inPriceRange(price: number, range: (typeof priceRanges)[number]) {
  return price >= range.min && price <= range.max;
}
