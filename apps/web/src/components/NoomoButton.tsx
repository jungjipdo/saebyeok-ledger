"use client";

import React from "react";
import Link from "next/link";

interface NoomoButtonProps {
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "solid" | "outline";
  type?: "button" | "submit";
  className?: string;
}

/**
 * Signature Noomo capsule pill button (`rounded-full`, `h-[44px]`)
 * with animated horizontal pixel-wipe hover fill (`#DAE2F2` inside `#181520`
 * or `#181520` inside outlined capsule) and shifting `→` arrow.
 */
export function NoomoButton({
  children,
  href,
  onClick,
  disabled = false,
  variant = "solid",
  type = "button",
  className = "",
}: NoomoButtonProps) {
  const isSolid = variant === "solid";

  const baseCls = [
    "group relative inline-flex h-[44px] items-center justify-center overflow-hidden rounded-full px-6 text-[12px] font-medium uppercase tracking-[0.06em] transition-colors duration-300",
    isSolid
      ? "bg-[#181520] text-white border border-[#181520]"
      : "bg-transparent text-[#181520] border border-[#181520]",
    disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer",
    className,
  ].join(" ");

  const inner = (
    <>
      {!disabled && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 origin-left -translate-x-full transition-transform duration-300 ease-out group-hover:translate-x-0 ${
            isSolid ? "bg-[#DAE2F2]" : "bg-[#181520]"
          }`}
        />
      )}
      <span
        className={`relative z-10 inline-flex items-center gap-2 transition-colors duration-300 ${
          !disabled
            ? isSolid
              ? "group-hover:text-[#181520]"
              : "group-hover:text-white"
            : ""
        }`}
      >
        {children}
      </span>
    </>
  );

  if (href && !disabled) {
    return (
      <Link href={href} className={baseCls}>
        {inner}
      </Link>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={baseCls}
    >
      {inner}
    </button>
  );
}
