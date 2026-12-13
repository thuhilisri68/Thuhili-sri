import Link from "next/link";
import { brand, safeHref, type Media } from "@/lib/catalog";

export function Wordmark({ logo, shine = false }: { logo?: Media; shine?: boolean }) {
  const url = safeHref(logo?.url);
  const className = shine ? "wordmark wordmark-shine" : "wordmark";
  const mark = url ? (
    <span className="wordmark-art">
      <img src={url} alt="" />
      {shine && <span className="wordmark-glint" style={{ maskImage: `url("${url.replaceAll('"', "%22")}")` }} />}
    </span>
  ) : (
    <>
      <span className="wordmark-name">Thuhili</span>
      <small>Sri Venkateshwara Silks</small>
    </>
  );

  return <Link className={className} href="/" aria-label={brand}>{mark}</Link>;
}
