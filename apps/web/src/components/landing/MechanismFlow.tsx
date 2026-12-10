"use client";

import React, { useEffect, useRef, useState } from "react";
import { FLOW_STEPS } from "./landing-data";

const STEP_MS = 220;
const LAST = FLOW_STEPS.length - 1;

/** Render `identifier` segments as <code>. */
function Inline({ text }: { text: string }) {
  const parts = text.split("`");
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <code key={i}>{p}</code> : <React.Fragment key={i}>{p}</React.Fragment>))}
    </>
  );
}

export function MechanismFlow() {
  const [shown, setShown] = useState(-1);
  const target = useRef(-1);
  const listRef = useRef<HTMLOListElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof IntersectionObserver === "undefined" || reduce) {
      target.current = LAST;
      setShown(LAST);
      return;
    }

    const items = Array.from(el.querySelectorAll<HTMLLIElement>("li.pp-flow-step"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const idx = Number((e.target as HTMLElement).dataset.i ?? -1);
          if (idx > target.current) target.current = idx;
        }
      },
      { threshold: 0.35, rootMargin: "0px 0px -12% 0px" },
    );
    items.forEach((li) => io.observe(li));

    let current = -1;
    const timer = window.setInterval(() => {
      if (current >= target.current) return;
      current += 1;
      setShown(current);
      if (current >= LAST) {
        io.disconnect();
        window.clearInterval(timer);
      }
    }, STEP_MS);

    return () => {
      io.disconnect();
      window.clearInterval(timer);
    };
  }, []);

  return (
    <ol
      ref={listRef}
      className="pp-flow"
      style={{ "--flow": (shown + 1) / FLOW_STEPS.length } as React.CSSProperties}
    >
      {FLOW_STEPS.map((s, i) => (
        <li key={s.no} data-i={i} className={`pp-flow-step ${i <= shown ? "is-shown" : ""}`}>
          <span className="pp-flow-no tabular-nums">{s.no}</span>
          <h3>{s.title}</h3>
          <dl>
            <dt>프로덕트 동작</dt>
            <dd>{s.product}</dd>
            <dt>온체인 기록</dt>
            <dd>
              <ul>
                {s.onchain.map((o) => (
                  <li key={o}>
                    <Inline text={o} />
                  </li>
                ))}
              </ul>
            </dd>
          </dl>
        </li>
      ))}
    </ol>
  );
}
