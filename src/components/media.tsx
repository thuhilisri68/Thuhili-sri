import { safeHref, type Media } from "@/lib/catalog";

export function Picture({ media, className = "", eager = false }: { media?: Media; className?: string; eager?: boolean }) {
  const src = safeHref(media?.url);
  if (!media || !src) return <span className={`picture picture-empty ${className}`} />;
  if (media.tile !== undefined) return <span className={`picture picture-tile ${className}`}>
    <span className="picture-tile-crop"><img src={src} alt={media.alt} loading={eager ? "eager" : "lazy"} style={{ left: `${-(media.tile % 3) * 100}%`, top: media.tile < 3 ? 0 : "-100%" }} /></span>
  </span>;
  return <img className={`picture ${className}`} src={src} alt={media.alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} />;
}
