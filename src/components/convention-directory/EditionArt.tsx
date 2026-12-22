"use client";
import { useState } from "react";

export function EditionArt({
  images,
  logos,
}: {
  images: string[];
  logos: string[];
}) {
  const [index, setIndex] = useState(0);
  const src = images[index];
  return (
    <div
      className={
        "con-art " +
        (!src ? "con-night" : logos.includes(src) ? "con-logo" : "con-photo")
      }
      aria-hidden="true"
    >
      {src ? (
        <img
          key={src}
          src={src}
          alt=""
          fetchPriority="high"
          onError={() => setIndex((i) => i + 1)}
        />
      ) : (
        <>
          <svg viewBox="0 0 460 360" fill="none" aria-hidden="true">
            <defs>
              <path
                id="glint"
                d="M0 -12 Q1 0 9 0 Q1 1 0 12 Q-1 1 -9 0 Q-1 0 0 -12Z"
              />
            </defs>
            <circle
              cx="239"
              cy="182"
              r="142"
              stroke="#c5b5fe"
              strokeDasharray="3 11"
              opacity=".62"
            />
            <ellipse
              cx="238"
              cy="192"
              rx="212"
              ry="84"
              stroke="#b5f8ff"
              strokeWidth="1.4"
              opacity=".4"
              transform="rotate(-18 238 192)"
            />
            <g fill="#93f7f7">
              <use href="#glint" x="80" y="98" />
              <use href="#glint" x="403" y="212" />
              <use href="#glint" x="145" y="324" />
            </g>
            <g fill="#ffda95">
              <use href="#glint" x="310" y="35" />
              <use href="#glint" x="65" y="263" />
              <use href="#glint" x="385" y="75" />
            </g>
            <circle cx="412" cy="140" r="5" fill="#ff95c7" />
            <circle cx="155" cy="60" r="4" fill="#ff95c7" />
          </svg>
          <img src="/assets/sticker-eeepy.png" alt="" fetchPriority="high" />
        </>
      )}
    </div>
  );
}
