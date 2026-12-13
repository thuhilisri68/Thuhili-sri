"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Media } from "@/lib/catalog";

export type BagLine = { id: string; slug: string; name: string; label: string; price: number; quantity: number; available: number; image?: Media };
type ShopState = {
  lines: BagLine[]; wishlist: string[]; bagOpen: boolean; setBagOpen: (value: boolean) => void;
  setQuantity: (id: string, quantity: number) => void; add: (line: BagLine, open?: boolean) => void;
  toggleWishlist: (slug: string) => void; clear: () => void;
};
const Shop = createContext<ShopState | null>(null);
const initial = { lines: [] as BagLine[], wishlist: [] as string[] };
export function ShopProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  useEffect(() => {
    const sync = () => {
      try {
        const stored = JSON.parse(localStorage.getItem("thuhili-shopping") ?? "{}");
        setData({ lines: Array.isArray(stored.lines) ? stored.lines : [], wishlist: Array.isArray(stored.wishlist) ? stored.wishlist : [] });
      } catch { setData(initial); }
    };
    sync();
    setLoaded(true);
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (loaded) try { localStorage.setItem("thuhili-shopping", JSON.stringify(data)); } catch {}
  }, [data, loaded]);
  function setQuantity(id: string, quantity: number) {
    setData(previous => ({ ...previous, lines: previous.lines.flatMap(line => line.id !== id ? [line] : quantity <= 0 ? [] : [{ ...line, quantity: Math.min(quantity, line.available, 10) }]) }));
  }
  function add(line: BagLine, open = true) {
    if (line.available < 1) return;
    setData(previous => {
      const current = previous.lines.find(item => item.id === line.id);
      const next = { ...line, quantity: Math.min((current?.quantity ?? 0) + line.quantity, line.available, 10) };
      return { ...previous, lines: current ? previous.lines.map(item => item.id === line.id ? next : item) : [...previous.lines, next] };
    });
    if (open) setBagOpen(true);
  }
  function toggleWishlist(slug: string) {
    setData(previous => ({ ...previous, wishlist: previous.wishlist.includes(slug) ? previous.wishlist.filter(item => item !== slug) : [...previous.wishlist, slug] }));
  }
  return <Shop.Provider value={{ ...data, bagOpen, setBagOpen, add, setQuantity, toggleWishlist, clear: () => setData(previous => ({ ...previous, lines: [] })) }}>{children}</Shop.Provider>;
}
export function useShop() {
  const shop = useContext(Shop);
  if (!shop) throw new Error("ShopProvider is required");
  return shop;
}
