"use client";

import React, { useEffect, useRef } from "react";
import { ChevronRight, X } from "lucide-react";

/**
 * Mobile app primitives for `/app` (scoped under `.sa-app`).
 * No wide tables: everything is cards, rows and meters.
 */

export function Card({
  title,
  right,
  tone,
  className,
  children,
  id,
}: {
  title?: React.ReactNode;
  right?: React.ReactNode;
  tone?: "lime" | "mint" | "sky" | "navy" | "cream";
  className?: string;
  children?: React.ReactNode;
  id?: string;
}) {
  return (
    <section className={`sa-card ${tone ? `is-${tone}` : ""} ${className ?? ""}`} aria-labelledby={title && id ? id : undefined}>
      {title || right ? (
        <div className="sa-card-head">
          {title ? <h2 id={id}>{title}</h2> : <span />}
          {right ? <span className="sa-card-right">{right}</span> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Pill({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone?: "pass" | "stop" | "muted" | "navy";
}) {
  return <span className={`sa-pill ${tone ? `is-${tone}` : ""}`}>{children}</span>;
}

export function Meter({
  label,
  used,
  limit,
  value,
  frozen,
}: {
  label: React.ReactNode;
  used: number;
  limit: number;
  value: React.ReactNode;
  frozen?: boolean;
}) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className={`sa-meter ${frozen ? "is-stop" : ""}`}>
      <div className="sa-meter-head">
        <span className="sa-meter-label">
          {label}
          {frozen ? <Pill tone="stop">동결</Pill> : null}
        </span>
        <span className="sa-meter-value tabular-nums">{value}</span>
      </div>
      <span className="sa-meter-track" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

export function ListRow({
  title,
  sub,
  right,
  dot,
  href,
  onClick,
  chevron,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  dot?: "pass" | "stop";
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
}) {
  const inner = (
    <>
      {dot ? <span className={`sa-dot is-${dot}`} aria-hidden="true" /> : null}
      <span className="sa-row-main">
        <span className="sa-row-title">{title}</span>
        {sub ? <span className="sa-row-sub">{sub}</span> : null}
      </span>
      {right ? <span className="sa-row-right">{right}</span> : null}
      {chevron ? <ChevronRight size={16} className="sa-row-chev" aria-hidden="true" /> : null}
    </>
  );
  if (href) {
    const external = /^https?:/.test(href);
    return (
      <a
        className="sa-row is-link"
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noreferrer" : undefined}
      >
        {inner}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" className="sa-row is-link" onClick={onClick}>
        {inner}
      </button>
    );
  }
  return <div className="sa-row">{inner}</div>;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="sa-seg" role="radiogroup" aria-label={label} style={{ "--n": options.length } as React.CSSProperties}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? "is-on" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`sa-toggle ${checked ? "is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <i aria-hidden="true" />
    </button>
  );
}

/** In-frame bottom sheet. Must render inside `.sa-frame` (positioned ancestor). */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sa-sheet-layer">
      <button type="button" className="sa-sheet-scrim" aria-label="닫기" onClick={onClose} />
      <div className="sa-sheet" role="dialog" aria-modal="true" aria-label={title} ref={panelRef} tabIndex={-1}>
        <span className="sa-sheet-grip" aria-hidden="true" />
        <div className="sa-sheet-head">
          <h3>{title}</h3>
          <button type="button" className="sa-icon-btn" onClick={onClose} aria-label="닫기">
            <X size={18} />
          </button>
        </div>
        <div className="sa-sheet-body">{children}</div>
      </div>
    </div>
  );
}
