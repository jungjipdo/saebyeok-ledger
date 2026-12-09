"use client";

import React, { useState } from "react";

interface NoomoRenderProps {
  src: string;
  alt: string;
  className?: string;
  /** Float animation phase offset in seconds. */
  delay?: number;
  priority?: boolean;
}

/**
 * Floating 3D render that melts into the #C9D2E7 ambient canvas through a
 * soft radial mask (no rectangular image edges). Hides itself if the asset
 * is not present yet so layout never shows a broken image frame.
 */
export function NoomoRender({
  src,
  alt,
  className = "",
  delay = 0,
  priority = false,
}: NoomoRenderProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <div
      className={`noomo-render-float pointer-events-none select-none ${className}`}
      style={{ animationDelay: `${delay}s` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={1152}
        height={864}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="noomo-render-mask block h-auto w-full"
      />
    </div>
  );
}
