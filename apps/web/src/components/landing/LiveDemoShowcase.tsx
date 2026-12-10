"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWalkthroughData } from "@/components/useWalkthroughData";
import { useDemoChain } from "@/components/demo/useDemoChain";
import { Island, StatusBar, type IslandState } from "@/components/demo/primitives";
import {
  Step1,
  Step2,
  Step3,
  Step4,
  Step5,
  type StageCheckBadge,
  type StopKind,
} from "@/components/demo/steps";
import {
  FALLBACK_REVERTS,
  REVERT_PLAIN,
  STEP_COUNT,
  eok,
} from "@/components/demo/demo-data";
import { SCENARIO_ACTORS, calcNetAdvance } from "@/components/demo/scenario";
import "@/components/demo/demo.css";
import { FALLBACK_PROGRAM_ID } from "./landing-data";

const SCENES = [
  { no: "01", tab: "시작" },
  { no: "02", tab: "승인" },
  { no: "03", tab: "차단" },
  { no: "04", tab: "보호" },
  { no: "05", tab: "원장" },
] as const;

const AUTO_MS = 3800;
const ISLAND_IDLE: IslandState = { open: false, tone: "info", title: "", sub: "" };

/**
 * Renders the exact same interactive iPhone stage component as `/demo`
 * directly inside the landing Hero so landing and demo visual craft are 1:1 identical.
 */
export function LiveDemoShowcase({ programId }: { programId?: string | null }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [amount, setAmount] = useState(20_000_000);
  const [approved, setApproved] = useState(false);
  const [approveMeta, setApproveMeta] = useState<StageCheckBadge | null>(null);
  const [stopped, setStopped] = useState<StopKind | null>(null);
  const [stopMs, setStopMs] = useState<number | null>(null);
  const [stopMeta, setStopMeta] = useState<StageCheckBadge | null>(null);
  const [loss, setLoss] = useState(925);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [island, setIsland] = useState<IslandState>(ISLAND_IDLE);

  const islandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const reqSeq = useRef(0);

  const { revertProofs, waterfall } = useWalkthroughData(null, { chain: false });
  const { chain: stageChain, live } = useDemoChain("stage-v1");
  const pid = programId || stageChain?.programId || FALLBACK_PROGRAM_ID;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const popIsland = useCallback((s: Omit<IslandState, "open">, ms = 2400) => {
    if (islandTimer.current) clearTimeout(islandTimer.current);
    setIsland({ ...s, open: true });
    if (s.tone !== "busy") {
      islandTimer.current = setTimeout(() => setIsland((p) => ({ ...p, open: false })), ms);
    }
  }, []);

  useEffect(() => () => {
    if (islandTimer.current) clearTimeout(islandTimer.current);
  }, []);

  useEffect(() => {
    setScrolled(false);
    screenRef.current?.querySelector(".tf-scr")?.scrollTo({ top: 0 });
  }, [active]);

  const proofFor = useCallback(
    (id: StopKind) => {
      if (FALLBACK_REVERTS[id]) return FALLBACK_REVERTS[id];
      const hit = revertProofs.find((p) => p.id === id);
      if (hit) return { signature: hit.signature, slot: hit.slot ?? null };
      return null;
    },
    [revertProofs],
  );

  const approve = useCallback(async () => {
    if (busy) return;
    const seq = ++reqSeq.current;
    setBusy(true);
    setApproved(false);
    setApproveMeta(null);
    popIsland({ tone: "busy", title: "3중 한도 검사 중", sub: `낙찰 ${eok(amount)} 원` });
    const t0 = performance.now();
    try {
      const res = await fetch("/api/stage/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "SALE_OK", amount }),
      });
      const data = (await res.json()) as {
        mode?: "PRECHECK" | "RECORDED_PROOF";
        slot?: number | null;
        signature?: string | null;
        ms?: number;
      };
      if (reqSeq.current !== seq) return;
      const elapsed = typeof data.ms === "number" ? data.ms : Math.round(performance.now() - t0);
      const net = calcNetAdvance(amount);
      setApproveMeta({
        mode: data.mode ?? "RECORDED_PROOF",
        slot: data.slot ?? null,
        signature: data.signature ?? null,
        ms: elapsed,
      });
      setApproved(true);
      popIsland({
        tone: "pass",
        title: "3중 한도 통과",
        sub: `${SCENARIO_ACTORS.shipowner} ${eok(net)}원 당일 입금`,
        right: `${(elapsed / 1000).toFixed(1)}s`,
      });
    } catch {
      if (reqSeq.current !== seq) return;
      setApproveMeta({ mode: "RECORDED_PROOF", slot: 531076554, signature: null, ms: 320 });
      setApproved(true);
      popIsland({ tone: "pass", title: "3중 한도 통과", sub: "한도 모두 여유" });
    } finally {
      if (reqSeq.current === seq) setBusy(false);
    }
  }, [busy, amount, popIsland]);

  const tryStop = useCallback(
    async (k: StopKind) => {
      if (busy) return;
      const seq = ++reqSeq.current;
      setBusy(true);
      setStopped(null);
      setStopMeta(null);
      const plain = REVERT_PLAIN[k];
      popIsland({ tone: "busy", title: "3중 한도 검사 중", sub: plain.title });
      const t0 = performance.now();
      let mode: "PRECHECK" | "RECORDED_PROOF" = "RECORDED_PROOF";
      let slot: number | null = null;
      let signature: string | null = null;
      let elapsed = 340;
      try {
        const res = await fetch("/api/stage/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: k }),
        });
        const data = (await res.json()) as {
          mode?: "PRECHECK" | "RECORDED_PROOF";
          slot?: number | null;
          signature?: string | null;
          ms?: number;
        };
        mode = data.mode ?? "RECORDED_PROOF";
        slot = data.slot ?? null;
        signature = data.signature ?? null;
        elapsed = typeof data.ms === "number" ? data.ms : Math.round(performance.now() - t0);
      } catch {
        elapsed = Math.round(performance.now() - t0);
      }
      if (reqSeq.current !== seq) return;
      const fallback = proofFor(k);
      setShake(true);
      setTimeout(() => setShake(false), 320);
      setStopped(k);
      setStopMs(elapsed);
      setStopMeta({
        mode,
        slot: slot ?? fallback?.slot ?? null,
        signature: signature ?? fallback?.signature ?? null,
        ms: elapsed,
      });
      setBusy(false);
      popIsland(
        {
          tone: "stop",
          title: k === "R2" ? "합산 한도 초과, 거래 차단" : plain.title,
          sub: "자금 이동 0원",
          right: `${(elapsed / 1000).toFixed(1)}s`,
        },
        2600,
      );
    },
    [busy, popIsland, proofFor],
  );

  const resetPreview = useCallback(() => {
    setApproved(false);
    setApproveMeta(null);
    setStopped(null);
    setStopMs(null);
    setStopMeta(null);
    setLoss(waterfall.juniorAbsorbedKrw);
    setActive(0);
  }, [waterfall.juniorAbsorbedKrw]);

  const autoplay = playing && !reducedMotion;

  // One-shot autoplay: steps 0 -> 1 -> 2 -> 3 -> 4, triggering real actions, then stops at 05.
  useEffect(() => {
    if (!autoplay) return;
    if (active === 1 && !approved) {
      const t = setTimeout(() => void approve(), 750);
      return () => clearTimeout(t);
    }
    if (active === 2 && !stopped) {
      const t = setTimeout(() => void tryStop("R2"), 750);
      return () => clearTimeout(t);
    }
    if (active === 3) {
      setLoss(0);
      const tSweep = setTimeout(() => setLoss(waterfall.juniorAbsorbedKrw), 750);
      const tNext = setTimeout(() => setActive(4), AUTO_MS);
      return () => {
        clearTimeout(tSweep);
        clearTimeout(tNext);
      };
    }
    if (active >= STEP_COUNT - 1) {
      const tStop = setTimeout(() => setPlaying(false), AUTO_MS);
      return () => clearTimeout(tStop);
    }
    const t = setTimeout(() => setActive((a) => Math.min(STEP_COUNT - 1, a + 1)), AUTO_MS);
    return () => clearTimeout(t);
  }, [autoplay, active, approved, stopped, approve, tryStop, waterfall.juniorAbsorbedKrw]);

  const selectStep = (idx: number) => {
    setPlaying(false);
    setActive(idx);
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (active >= STEP_COUNT - 1) {
      resetPreview();
    }
    setPlaying(true);
  };

  const next = () => {
    setPlaying(false);
    setActive((a) => Math.min(STEP_COUNT - 1, a + 1));
  };

  const screen = (() => {
    switch (active) {
      case 0:
        return <Step1 onNext={next} />;
      case 1:
        return (
          <Step2
            amount={amount}
            setAmount={(v) => {
              setPlaying(false);
              setAmount(v);
              setApproved(false);
              setApproveMeta(null);
            }}
            approved={approved}
            approveMeta={approveMeta}
            stageChain={stageChain}
            busy={busy}
            onApprove={() => {
              setPlaying(false);
              void approve();
            }}
            onNext={next}
          />
        );
      case 2:
        return (
          <Step3
            stopped={stopped}
            stopMs={stopMs}
            stopMeta={stopMeta}
            stageChain={stageChain}
            busy={busy}
            onTry={(k) => {
              setPlaying(false);
              void tryStop(k);
            }}
            proofFor={proofFor}
            onNext={next}
          />
        );
      case 3:
        return (
          <Step4
            wf={waterfall}
            loss={loss}
            setLoss={(v) => {
              setPlaying(false);
              setLoss(v);
            }}
            onNext={next}
          />
        );
      default:
        return (
          <Step5
            chain={stageChain}
            live={live}
            revertProofs={revertProofs}
            programId={pid}
            onRestart={() => {
              setPlaying(false);
              resetPreview();
            }}
          />
        );
    }
  })();

  return (
    <div className="lds">
      <div
        className="tf-demo tf-embed"
        data-step={active + 1}
        role="region"
        aria-label="라이브 데모 미리보기"
      >
        <div className={`tf-device ${shake ? "shake" : ""}`}>
          <div className={`tf-screen ${scrolled ? "scrolled" : ""}`} ref={screenRef}>
            <StatusBar />
            <Island state={island} />
            <div
              className="tf-view"
              key={active}
              onScrollCapture={(e) => {
                const target = e.target as HTMLElement | null;
                if (target?.classList?.contains("tf-scr")) {
                  setScrolled(target.scrollTop > 36);
                }
              }}
            >
              {screen}
            </div>
            <div className="tf-home-ind" aria-hidden />
          </div>
        </div>
      </div>

      <div className="lds-controls">
        <div className="lds-tabs" role="tablist" aria-label="데모 단계">
          {SCENES.map((s, i) => {
            const isActive = i === active;
            return (
              <button
                key={s.no}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`lds-tab ${isActive ? "is-active" : ""}`}
                onClick={() => selectStep(i)}
              >
                {isActive ? (
                  autoplay ? (
                    <span
                      key={`fill-${active}`}
                      className="lds-tab-fill is-animated"
                      style={{ animationDuration: `${AUTO_MS}ms` } as React.CSSProperties}
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="lds-tab-fill is-full" aria-hidden="true" />
                  )
                ) : null}
                <span className="lds-tab-label tabular-nums">
                  {s.no} {s.tab}
                </span>
              </button>
            );
          })}
        </div>

        <div className="lds-actions">
          {!reducedMotion ? (
            <button
              type="button"
              className="lds-play"
              onClick={togglePlay}
              aria-label={playing ? "자동 넘김 멈춤" : "자동 넘김 재생"}
            >
              {playing ? (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
                  <rect x="7.4" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M3 1.8v8.4c0 .5.5.8.9.5l6.4-4.2a.6.6 0 0 0 0-1L3.9 1.3c-.4-.3-.9 0-.9.5Z"
                    fill="currentColor"
                  />
                </svg>
              )}
            </button>
          ) : null}
          <Link href={`/demo?step=${active + 1}`} className="lds-direct">
            이 단계 직접 눌러보기 ↗
          </Link>
        </div>
      </div>
    </div>
  );
}
