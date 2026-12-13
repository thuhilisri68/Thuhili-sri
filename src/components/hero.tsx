"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import { safeHref, type Campaign } from "@/lib/catalog";
import { Picture } from "./media";

export function Hero({ campaigns }: { campaigns: Campaign[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hasMedia, setHasMedia] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visibleVideo, setVisibleVideo] = useState("");
  const [failedVideo, setFailedVideo] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const active = campaigns[index] ?? campaigns[0];
  useEffect(() => {
    const query = window.matchMedia("(max-width: 700px)");
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    setHasMedia(!(connection?.saveData || connection?.effectiveType?.includes("2g")));
    const change = () => {
      setMobile(query.matches);
      setReduced(motionPreference.matches);
    };
    change();
    query.addEventListener("change", change);
    motionPreference.addEventListener("change", change);
    return () => {
      query.removeEventListener("change", change);
      motionPreference.removeEventListener("change", change);
    };
  }, []);
  useEffect(() => {
    if (campaigns.length < 2 || paused || reduced) return;
    const timer = window.setTimeout(() => setIndex(current => (current + 1) % campaigns.length), (active?.duration ?? 8) * 1000);
    return () => window.clearTimeout(timer);
  }, [active, campaigns.length, paused, reduced]);
  const source = active?.enabled !== false && hasMedia && !reduced
    ? safeHref(mobile ? active?.mobileVideo || active?.video : active?.video)
    : undefined;
  const video = source !== failedVideo ? source : undefined;
  useEffect(() => {
    const player = videoRef.current;
    if (!player) return;
    if (paused) {
      player.pause();
      return;
    }
    let current = true;
    player.play().catch(error => {
      if (current && error.name === "NotAllowedError") setPaused(true);
    });
    return () => { current = false; };
  }, [paused, video]);
  if (!active) return null;
  const splitHeadline = active.headline.replace(/\.$/, "") === "Tradition in Every Drape";
  const link = safeHref(active.link) ?? "/collection";
  return <section className={`hero ${active.position === "right" ? "hero-reverse" : ""}`} aria-label="Featured campaign" data-paused={paused}>
    <div className="hero-copy" key={active.headline}>
      <h1>{splitHeadline ? <>Tradition in <span>Every Drape{active.headline.endsWith(".") ? "." : ""}</span></> : active.headline}</h1>
      {active.supporting && <p>{active.supporting}</p>}
      <Link className="button primary hero-action" href={link}>{active.label}<ArrowRight size={15} /></Link>
    </div>
    <div className="hero-frame">
      <div className="hero-layer">
        <Picture media={active.poster} eager />
        {video && <video
          key={video}
          ref={videoRef}
          src={video}
          poster={safeHref(active.poster?.url)}
          autoPlay={!paused}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          data-visible={visibleVideo === video}
          onPlaying={() => setVisibleVideo(video)}
          onError={() => setFailedVideo(video)}
        />}
      </div>
    </div>
    {campaigns.length > 1 && <div className="hero-pager" role="group" aria-label="Campaigns">
      {campaigns.map((campaign, position) => (
        <button key={position} type="button" aria-label={`Show campaign ${position + 1}: ${campaign.headline}`} aria-pressed={index === position} onClick={() => setIndex(position)}><span /></button>
      ))}
    </div>}
    {!reduced && <button type="button" className="hero-playback" aria-label={paused ? "Play campaign" : "Pause campaign"} onClick={() => {
      if (paused) videoRef.current?.play().catch(() => undefined);
      setPaused(!paused);
    }}>{paused ? <Play size={14} /> : <Pause size={14} />}</button>}
  </section>;
}
