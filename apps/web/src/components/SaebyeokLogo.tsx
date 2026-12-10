import React from "react";

export interface SaebyeokLogoProps {
  size?: "sm" | "md" | "lg";
  showMark?: boolean;
  className?: string;
}

const SIZES = {
  sm: { icon: 16, text: "15px", gap: "7px" },
  md: { icon: 18, text: "17px", gap: "8px" },
  lg: { icon: 24, text: "22px", gap: "10px" },
} as const;

/**
 * Single English wordmark with a minimal geometric dawn-horizon emblem.
 * Monochrome by default (inherits currentColor) so it works on both light and dark surfaces.
 */
export function SaebyeokLogo({
  size = "md",
  showMark = true,
  className = "",
}: SaebyeokLogoProps) {
  const s = SIZES[size];
  return (
    <span
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: s.gap,
        fontFamily: "var(--font-sans)",
        fontSize: s.text,
        fontWeight: 600,
        letterSpacing: "-0.03em",
        lineHeight: 1,
        whiteSpace: "nowrap",
      }}
    >
      {showMark ? (
        <svg
          width={s.icon}
          height={s.icon}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          style={{ flexShrink: 0, display: "block" }}
        >
          <path
            d="M4 15.5C4 11.0817 7.58172 7.5 12 7.5C16.4183 7.5 20 11.0817 20 15.5H4Z"
            fill="currentColor"
          />
          <rect x="2.5" y="17.5" width="19" height="2.2" rx="1.1" fill="currentColor" />
          <rect x="7" y="21" width="10" height="1.8" rx="0.9" fill="currentColor" opacity="0.45" />
        </svg>
      ) : null}
      <span>Saebyeok</span>
    </span>
  );
}
