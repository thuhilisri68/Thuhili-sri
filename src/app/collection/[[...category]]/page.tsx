import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { groupName } from "@/lib/catalog";
import { getStore } from "@/lib/store";
import { Collection } from "@/components/collection";
type Props = { params: Promise<{ category?: string[] }> };
export async function generateMetadata({ params }: Props) {
  const group = (await params).category?.[0];
  return { title: group ? groupName(group) : "The Collection", alternates: { canonical: group ? `/collection/${group}` : "/collection" } };
}
export default async function CollectionPage({ params }: Props) {
  const slug = (await params).category;
  const group = slug?.[0], title = group ? groupName(group) : "The Collection";
  if (!title || (slug && slug.length !== 1)) notFound();
  const { categories, products } = await getStore();
  const visible = group ? categories.filter(category => category.group === group) : categories;
  return <div className="page-wrap"><header className="page-intro"><nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span>{group ? <><Link href="/collection">Collection</Link><span>/</span></> : null}<span>{title}</span></nav><h1>{title}</h1></header>
    <Suspense fallback={<p>Loading collection…</p>}><Collection group={group} categories={visible} products={group ? products.filter(product => visible.some(category => category.slug === product.category)) : products} /></Suspense>
  </div>;
}
