import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useState } from "react";

export function Brand() {
  return (
    <div className="dt-logo">
      <img src="/donk-toss/mark.svg" alt="" width={64} height={59} />
      <div>
        <small>FURRY</small>DONK <em>TOSS</em>
      </div>
    </div>
  );
}

export function Expand() {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const change = () => setExpanded(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  return (
    <button
      type="button"
      className="dt-icon"
      aria-label={expanded ? "Exit fullscreen" : "Fullscreen"}
      onClick={() => {
        if (expanded) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.().catch(() => {});
      }}
    >
      {expanded ? <Minimize2 /> : <Maximize2 />}
    </button>
  );
}
