"use client";

import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { categoryLink, type Category } from "@/lib/catalog";
import { Picture } from "./media";

const pixelsPerSecond = 42;

export function CategoryStrip({ categories }: { categories: Category[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const firstSetRef = useRef<HTMLDivElement>(null);
  const cycleWidth = useRef(0);
  const touching = useRef(false);
  const resumeAfter = useRef(0);
  const [canLoop, setCanLoop] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const viewport = viewportRef.current;
    const firstSet = firstSetRef.current;
    if (!viewport || !firstSet) return;

    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const measure = () => {
      cycleWidth.current = firstSet.getBoundingClientRect().width;
      setCanLoop(!preference.matches && categories.length > 1 && cycleWidth.current >= viewport.clientWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(firstSet);
    preference.addEventListener("change", measure);
    measure();
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", measure);
    };
  }, [categories.length]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!canLoop || paused || !viewport) return;

    const hover = matchMedia("(hover: hover)");
    let frame = 0;
    let previous = 0;
    let remainder = 0;

    const advance = (now: number) => {
      const elapsed = previous ? Math.min(now - previous, 40) : 0;
      previous = now;
      if (!touching.current && now >= resumeAfter.current &&
          !viewport.matches(":focus-within") && !(hover.matches && viewport.matches(":hover"))) {
        const distance = remainder + elapsed * pixelsPerSecond / 1000;
        const pixels = Math.floor(distance);
        remainder = distance - pixels;
        if (pixels > 0) viewport.scrollLeft = (viewport.scrollLeft + pixels) % cycleWidth.current;
      }
      frame = requestAnimationFrame(advance);
    };

    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      previous = 0;
      if (entry.isIntersecting) frame = requestAnimationFrame(advance);
    });
    observer.observe(viewport);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [canLoop, paused]);

  const waitAfterInteraction = () => {
    touching.current = false;
    resumeAfter.current = performance.now() + 1200;
  };

  const cards = (isRepeated = false) => categories.map(category => {
    const breakAt = category.name.lastIndexOf(" ");
    const title = breakAt > 0 ? category.name.slice(0, breakAt) : category.name;
    const suffix = breakAt > 0 ? category.name.slice(breakAt + 1) : null;
    return (
      <Link
        className="hero-category"
        key={category.slug}
        href={categoryLink(category)}
        aria-label={category.name}
        tabIndex={isRepeated ? -1 : undefined}
        prefetch={isRepeated ? false : undefined}
        onMouseDown={isRepeated ? event => { if (event.button === 0) event.preventDefault(); } : undefined}
      >
        <span className="hero-category-image"><Picture media={category.image} /></span>
        <span className="hero-category-label">
          <strong>{title}</strong>
          {suffix && <span>{suffix}</span>}
          <ArrowRight size={14} />
        </span>
      </Link>
    );
  });

  return (
    <nav className="hero-categories" aria-label="Shop by category">
      <div
        className="hero-category-window"
        ref={viewportRef}
        onTouchStart={() => { touching.current = true; }}
        onTouchEnd={waitAfterInteraction}
        onTouchCancel={waitAfterInteraction}
        onWheel={waitAfterInteraction}
      >
        <div className="hero-category-set" ref={firstSetRef}>{cards()}</div>
        {canLoop && <div className="hero-category-set" aria-hidden="true">{cards(true)}</div>}
      </div>
      {canLoop && (
        <button
          type="button"
          className="hero-category-toggle"
          aria-label={paused ? "Play category motion" : "Pause category motion"}
          onClick={() => setPaused(value => !value)}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      )}
    </nav>
  );
}
