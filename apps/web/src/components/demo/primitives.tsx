"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { BatteryFull, Check, ExternalLink, Signal, Wifi, X } from "lucide-react";
import { explorerTxUrl, shortenPubkey } from "@/lib/format";

/** Rolling odometer digits (TripFit `.odo`). Non-digits render static. */
export function Odo({ value, className }: { value: string; className?: string }) {
  return (
    <span className={`tf-odo ${className ?? ""}`} aria-label={value}>
      {Array.from(value).map((ch, i) => {
        const d = ch.charCodeAt(0) - 48;
        if (d >= 0 && d <= 9) {
          return (
            <span key={`${value.length - i}`} className="tf-od-c" aria-hidden>
              <span className="tf-od-s" style={{ transform: `translateY(${-d}em)` }}>
                {"0123456789".split("").map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </span>
            </span>
          );
        }
        return (
          <span key={`${value.length - i}x`} className="tf-od-x" aria-hidden>
            {ch}
          </span>
        );
      })}
    </span>
  );
}

/** iOS-style status bar with the dawn clock. */
export function StatusBar({ light }: { light?: boolean }) {
  return (
    <div className={`tf-sb ${light ? "lt" : ""}`} aria-hidden>
      <span>04:30</span>
      <span className="r">
        <Signal size={16} strokeWidth={2.4} />
        <Wifi size={16} strokeWidth={2.4} />
        <BatteryFull size={22} strokeWidth={2} />
      </span>
    </div>
  );
}

export type IslandTone = "pass" | "stop" | "busy" | "info";
export interface IslandState {
  open: boolean;
  tone: IslandTone;
  title: string;
  sub: string;
  right?: string;
}

export function Island({ state }: { state: IslandState }) {
  const icon =
    state.tone === "busy" ? (
      <span className="tf-spin" />
    ) : state.tone === "stop" ? (
      <X size={20} strokeWidth={3} />
    ) : (
      <Check size={20} strokeWidth={3} />
    );
  return (
    <div
      className={`tf-island ${state.open ? "open" : ""} tone-${state.tone}`}
      role="status"
      aria-live="polite"
    >
      <div className="tf-is-c">
        <span className="tf-is-ic">{icon}</span>
        <span className="tf-is-tx">
          <b>{state.title}</b>
          <small>{state.sub}</small>
        </span>
        {state.right ? <span className="tf-is-r">{state.right}</span> : null}
      </div>
    </div>
  );
}

export function TxLink({
  signature,
  label,
  className,
}: {
  signature: string;
  label?: string;
  className?: string;
}) {
  return (
    <a
      href={explorerTxUrl(signature, "devnet")}
      target="_blank"
      rel="noreferrer"
      className={`tf-txlink ${className ?? ""}`}
    >
      {label ?? shortenPubkey(signature, 6, 4)}
      <ExternalLink size={11} strokeWidth={2.4} />
    </a>
  );
}

const HOLD_MS = 1000;
const HINT_MS = 1400;
const HINT_TEXT = "1초 이상 꾹 눌러 주세요";
const DRIFT_PX = 16;

/**
 * TripFit `.hold`: a true continuous 1-second press confirms. No quick-tap or
 * instant Enter fallback. Keyboard users hold Enter or Space for 1 second.
 * Releasing early shows an inline hint inside the button (no layout shift).
 */
export function HoldButton({
  label,
  disabled,
  onConfirm,
  tone = "lime",
}: {
  label: string;
  disabled?: boolean;
  onConfirm: () => void;
  tone?: "lime" | "red";
}) {
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const src = useRef<"pointer" | "key" | null>(null);
  const confirmRef = useRef(onConfirm);

  useEffect(() => {
    confirmRef.current = onConfirm;
  }, [onConfirm]);

  const stop = useCallback((showHint: boolean) => {
    const wasHolding = src.current !== null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    src.current = null;
    setHolding(false);
    if (showHint && wasHolding) {
      if (hintTimer.current) clearTimeout(hintTimer.current);
      setHint(true);
      hintTimer.current = setTimeout(() => {
        hintTimer.current = null;
        setHint(false);
      }, HINT_MS);
    }
  }, []);

  const start = useCallback(
    (from: "pointer" | "key") => {
      if (disabled || src.current) return;
      src.current = from;
      if (hintTimer.current) clearTimeout(hintTimer.current);
      hintTimer.current = null;
      setHint(false);
      setHolding(true);
      timer.current = setTimeout(() => {
        timer.current = null;
        src.current = null;
        setHolding(false);
        confirmRef.current();
      }, HOLD_MS);
    },
    [disabled],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (disabled) stop(false);
  }, [disabled, stop]);

  const isKey = (k: string) => k === "Enter" || k === " " || k === "Spacebar";

  return (
    <button
      type="button"
      className={`tf-hold tone-${tone} ${holding ? "holding" : ""} ${hint ? "is-hint" : ""}`}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0 || disabled) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* capture unsupported: pointerleave still stops the hold */
        }
        start("pointer");
      }}
      onPointerUp={() => {
        if (src.current === "pointer") stop(true);
      }}
      onLostPointerCapture={() => {
        if (src.current === "pointer") stop(true);
      }}
      onPointerLeave={() => {
        if (src.current === "pointer") stop(true);
      }}
      onPointerMove={(e) => {
        if (src.current !== "pointer") return;
        const r = e.currentTarget.getBoundingClientRect();
        const out =
          e.clientX < r.left - DRIFT_PX ||
          e.clientX > r.right + DRIFT_PX ||
          e.clientY < r.top - DRIFT_PX ||
          e.clientY > r.bottom + DRIFT_PX;
        if (out) stop(true);
      }}
      onPointerCancel={() => stop(false)}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (!isKey(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) start("key");
      }}
      onKeyUp={(e) => {
        if (!isKey(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (src.current === "key") stop(true);
      }}
      onBlur={() => stop(false)}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <circle className="track" cx="12" cy="12" r="10" fill="none" />
        <circle className="progress" cx="12" cy="12" r="10" fill="none" />
      </svg>
      <span aria-live="polite">{hint ? HINT_TEXT : label}</span>
    </button>
  );
}
