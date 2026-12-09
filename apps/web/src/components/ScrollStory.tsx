"use client";

import React, { useEffect, useRef } from "react";
import { explorerTxUrl } from "@/lib/format";
import { useWalkthroughData, type WalkProofSeed } from "./useWalkthroughData";

const BACK_LINES = ["04:30 BUSAN", "한도 넘으면", "경매 순간", "막습니다"];

/** Lead-in (in slab units) before the first slab reaches the centre. */
const LEAD = 0.62;
/** Scroll progress at which the last slab is centred; the rest is a short hold. */
const SETTLE = 0.92;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/**
 * Sticky scroll story: giant display type stays behind while four frosted
 * glass slabs drift across on a diagonal, driven only by scroll progress.
 * No tabs, no buttons — the only interactive elements are Explorer links.
 */
export function ScrollStory({
  initialProofs,
}: {
  initialProofs?: WalkProofSeed | null;
}) {
  const { steps, verified } = useWalkthroughData(initialProofs, {
    chain: false,
  });

  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const slabRefs = useRef<(HTMLElement | null)[]>([]);
  const lineRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const counterRef = useRef<HTMLSpanElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);

  const count = steps.length;

  useEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let raf = 0;

    const update = () => {
      raf = 0;
      const section = sectionRef.current;
      const track = trackRef.current;
      const slabs = slabRefs.current.filter(Boolean) as HTMLElement[];
      if (!section || !track || slabs.length === 0) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = section.getBoundingClientRect();
      const travel = rect.height - vh;
      const p = travel > 0 ? clamp(-rect.top / travel, 0, 1) : 0;

      const n = slabs.length;
      const focus = Math.min(n - 1, (p / SETTLE) * (n - 1 + LEAD) - LEAD);

      const slabW = slabs[0].offsetWidth;
      const gap = Math.max(28, vw * 0.06);
      const pitch = slabW + gap;

      slabs.forEach((slab, i) => {
        const d = i - focus;
        const near = clamp(Math.abs(d), 0, 1.5);
        const dx = d * pitch;
        const dy = d * vh * 0.055;
        const rz = reduce ? 0 : clamp(d, -1.5, 1.5) * 1.1;
        const scale = 1 - near * 0.045;
        // The slab itself carries backdrop-filter and is positioned with a plain
        // 2D transform (no perspective, no translate3d, no wrapper). No ancestor
        // up to the sticky stage has opacity/filter/mask/clip-path, so Chrome's
        // backdrop root is the page and BACK_LINES is always sampled + blurred.
        // Slab content is never faded: front text stays at opacity 1.
        slab.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) rotate(${rz.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      });

      if (!reduce) {
        lineRefs.current.forEach((line, k) => {
          if (!line) return;
          const dir = k % 2 === 0 ? -1 : 1;
          line.style.transform = `translate3d(${((p - 0.5) * dir * vw * 0.09).toFixed(1)}px,0,0)`;
        });
      }

      if (counterRef.current) {
        const idx = clamp(Math.round(focus), 0, n - 1);
        counterRef.current.textContent = String(idx + 1).padStart(2, "0");
      }
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [count]);

  return (
    <section
      ref={sectionRef}
      aria-label="한도 초과를 경매 순간에 막는 네 단계"
      className="relative"
      style={{ height: `${100 + count * 92}vh` }}
    >
      {/* isolate only scopes z-index; it is NOT a backdrop root (unlike
          opacity/filter/mask/clip-path), so the slabs still sample BACK_LINES. */}
      <div className="sticky top-0 isolate h-[100svh] overflow-hidden">
        {/* Giant display type that the glass slabs pass over (z-0, behind) */}
        <div
          aria-hidden="true"
          className="display-giant pointer-events-none absolute inset-0 z-0 flex select-none flex-col items-center justify-center whitespace-nowrap text-[min(17vw,21vh)] text-[rgba(24,21,32,0.75)]"
        >
          {BACK_LINES.map((line, k) => (
            <span
              key={line}
              ref={(el) => {
                lineRefs.current[k] = el;
              }}
              className="block will-change-transform"
            >
              {line}
            </span>
          ))}
        </div>

        {/* Slab stage (z-10). Never put transform/opacity/filter/overflow on
            this wrapper: it must not become a backdrop root or clip the glass. */}
        <div ref={trackRef} className="absolute inset-0 z-10">
          {steps.map((step, i) => {
            const block = step.tone === "block";
            return (
              <article
                key={step.no}
                ref={(el) => {
                  slabRefs.current[i] = el;
                }}
                style={{
                  transform: `translate(calc(-50% + ${(i + 1) * 65}vw), -50%)`,
                  WebkitBackdropFilter: "blur(26px) saturate(1.2)",
                  backdropFilter: "blur(26px) saturate(1.2)",
                }}
                className="slab absolute left-1/2 top-1/2 w-[min(82vw,420px)] md:w-[min(36vw,500px)]"
              >
                  <div className="flex min-h-[min(58vh,520px)] flex-col justify-between gap-8 p-6 sm:p-9">
                    <div>
                      <div className="font-display flex items-baseline justify-between text-[#181520]">
                        <span className="text-[clamp(3rem,6vw,5.25rem)] font-medium leading-none tracking-[-0.05em]">
                          {String(step.no).padStart(2, "0")}
                        </span>
                        {step.code && (
                          <span className="font-mono-tech text-xs font-medium text-[#9B1C1C]">
                            {step.code}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display mt-6 text-[clamp(1.35rem,2.1vw,1.9rem)] font-medium leading-[1.18] tracking-[-0.03em] text-[#181520]">
                        {step.title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#231B35]">
                        {step.situation}
                      </p>
                      <p
                        className={`mt-4 text-base font-semibold leading-snug ${
                          block ? "text-[#9B1C1C]" : "text-[#181520]"
                        }`}
                      >
                        {step.result}
                      </p>
                    </div>

                    <div>
                      <dl className="grid grid-cols-3 gap-3 border-t border-[#181520]/25 pt-4">
                        {step.metrics.map((m) => (
                          <div key={m.label} className="min-w-0">
                            <dt className="text-[11px] text-[#494B5C]">
                              {m.label}
                            </dt>
                            <dd className="mt-1 text-sm font-medium text-[#181520]">
                              {m.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <ul className="mt-4 space-y-1.5 border-t border-[#181520]/25 pt-4">
                        {step.txs.map((tx) => (
                          <li
                            key={tx.signature}
                            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-xs"
                          >
                            <span className="text-[#494B5C]">
                              {tx.label}
                              {tx.slot ? (
                                <span className="font-mono-tech">
                                  {" "}
                                  슬롯 {tx.slot.toLocaleString("ko-KR")}
                                </span>
                              ) : null}
                            </span>
                            <a
                              href={explorerTxUrl(tx.signature, "devnet")}
                              target="_blank"
                              rel="noreferrer"
                              className="text-action"
                            >
                              Explorer 확인 ↗
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
              </article>
            );
          })}
        </div>

        {/* Progress: plain numerals and one hairline */}
        <div className="absolute inset-x-5 bottom-6 z-20 sm:inset-x-10 sm:bottom-8">
          <div className="flex items-baseline justify-between text-xs text-[#181520]">
            <span className="font-mono-tech font-medium">
              <span ref={counterRef}>01</span> / {String(count).padStart(2, "0")}
            </span>
            <span className="text-[#494B5C]">
              {verified
                ? "Solana Devnet 실거래 확인됨"
                : "Solana Devnet 확정 기록"}
            </span>
          </div>
          <div className="mt-2 h-px w-full bg-[#181520]/20">
            <div
              ref={progressRef}
              className="h-px origin-left bg-[#181520]"
              style={{ transform: "scaleX(0)" }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
