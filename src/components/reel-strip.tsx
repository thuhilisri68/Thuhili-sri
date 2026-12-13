"use client";

import { Play, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { safeHref, type Site } from "@/lib/catalog";
import { Picture } from "./media";

export function ReelStrip({ reels }: { reels: NonNullable<Site["reels"]> }) {
  const [active, setActive] = useState<number | null>(null);
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (active !== null) player.current?.play().catch(() => undefined);
  }, [active]);

  return <section id="shop-the-reels" className="section page-wrap reel-section" aria-label="Shop the Reels">
    <div className="reel-row">
      {reels.map((reel, index) => {
        const video = safeHref(reel.video);
        return <article className="reel-card" key={index}>
          <div className="reel-media">
            {active === index && video ? (
              <>
                <video ref={player} src={video} poster={safeHref(reel.poster?.url)} controls muted playsInline loop aria-label={reel.title} />
                <button className="reel-close" type="button" aria-label={`Close ${reel.title} reel`} onClick={() => setActive(null)}><X size={17} /></button>
              </>
            ) : (
              <>
                <Picture media={reel.poster} />
                {video && <button className="reel-play" type="button" aria-label={`Play ${reel.title}`} onClick={() => setActive(index)}>
                  <span><Play size={20} fill="currentColor" /></span>
                </button>}
              </>
            )}
          </div>
        </article>;
      })}
    </div>
  </section>;
}
