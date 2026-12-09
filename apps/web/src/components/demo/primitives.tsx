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

/**
 * TripFit `.hold` — press & hold 1s to approve (ring fills). A plain click /
 * Enter also works as an instant fallback for keyboards and screen readers.
 */
export function HoldButton({
  label,
  doneLabel,
  disabled,
  done,
  onConfirm,
  tone = "lime",
}: {
  label: string;
  doneLabel?: string;
  disabled?: boolean;
  done?: boolean;
  onConfirm: () => void;
  tone?: "lime" | "red";
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  }, []);

  useEffect(() => clear, [clear]);

  const fire = useCallback(() => {
    if (fired.current) return;
    fired.current = true;
    clear();
    onConfirm();
    setTimeout(() => {
      fired.current = false;
    }, 400);
  }, [clear, onConfirm]);

  return (
    <button
      type="button"
      className={`tf-hold tone-${tone} ${holding ? "holding" : ""} ${done ? "done" : ""}`}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0 || disabled) return;
        setHolding(true);
        timer.current = setTimeout(fire, 1000);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          fire();
        }
      }}
      onClick={(e) => {
        // Quick tap fallback (pointer released before 1s): still confirm.
        if (e.detail > 0 && !fired.current && !timer.current) fire();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <circle className="track" cx="12" cy="12" r="10" fill="none" />
        <circle className="progress" cx="12" cy="12" r="10" fill="none" />
      </svg>
      <span>{done && doneLabel ? doneLabel : label}</span>
    </button>
  );
}
