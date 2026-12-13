"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";

export function AnnouncementStrip({ messages }: { messages: string[] }) {
  const [paused, setPaused] = useState(false);
  const items = messages.map(message => message.trim()).filter(Boolean);
  if (!items.length) return null;
  const line = items.length === 1 ? Array.from({ length: 3 }, () => items[0]) : items;

  return <div className="announcement-strip" role="region" aria-label="Store announcements" data-paused={paused}>
    <div className="announcement-viewport">
      <div className="announcement-track">
        {[false, true].map(copy => (
          <div key={String(copy)} className="announcement-group" aria-hidden={copy || undefined}>
            {line.map((message, index) => <span key={index} aria-hidden={index >= items.length || undefined}>{message}</span>)}
          </div>
        ))}
      </div>
    </div>
    <button type="button" className="announcement-toggle" onClick={() => setPaused(value => !value)}
      aria-label={paused ? "Play announcements" : "Pause announcements"}>
      {paused ? <Play size={14} /> : <Pause size={14} />}
    </button>
  </div>;
}
