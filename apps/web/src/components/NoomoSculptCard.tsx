import React from "react";

interface NoomoSculptCardProps {
  children: React.ReactNode;
  className?: string;
  /** Disable the resting perspective tilt (e.g. inside tight mobile layouts). */
  flat?: boolean;
  as?: "div" | "article" | "section" | "li";
}

/**
 * Matte-ceramic sculpt card: 20px soft corners, subtle porcelain thickness
 * (bright top/left rim + diffused ambient shadow) and a resting perspective
 * tilt that flattens smoothly on hover. Use sparingly with open whitespace.
 */
export function NoomoSculptCard({
  children,
  className = "",
  flat = false,
  as: Tag = "div",
}: NoomoSculptCardProps) {
  return (
    <Tag
      className={`noomo-sculpt ${flat ? "noomo-sculpt-flat" : ""} ${className}`}
    >
      {children}
    </Tag>
  );
}
