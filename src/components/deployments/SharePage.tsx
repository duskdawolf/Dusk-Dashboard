"use client";

import { useState } from "react";
import { Share } from "lucide-react";

export function SharePage({ title, href }: { title: string; href: string }) {
  const [result, setResult] = useState("");
  return (
    <div className="con-share">
      <button
        type="button"
        onClick={async () => {
          const url = new URL(href, window.location.origin).href;
          setResult("");
          if (navigator.share) {
            try {
              await navigator.share({ title, url });
              return;
            } catch (error) {
              if (error instanceof Error && error.name === "AbortError") return;
            }
          }
          try {
            await navigator.clipboard.writeText(url);
            setResult("Link copied");
          } catch {
            setResult("Copy the link from the address bar.");
          }
        }}
      >
        <Share size={18} aria-hidden /> Share
      </button>
      <span role="status">{result}</span>
    </div>
  );
}
