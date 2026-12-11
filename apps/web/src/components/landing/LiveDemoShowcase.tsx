"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Island, StatusBar } from "@/components/demo/primitives";
import {
  Step1,
  Step2,
  Step3,
  Step4,
  StepDone,
  StepFreeze,
  StepPayout,
  StepRepay,
} from "@/components/demo/steps";
import { STEP_COUNT, STEP_TABS } from "@/components/demo/demo-data";
import {
  SCENARIO_META,
  SCENARIO_MODES,
  calcNetAdvance,
  type ScenarioMode,
} from "@/components/demo/scenario";
import { AUTO_MS, useScenarioRun } from "@/components/demo/useScenarioRun";
import "@/components/demo/demo.css";

/**
 * Renders the exact same interactive iPhone stage as `/demo` inside the landing
 * Hero. Run-state comes from the shared `useScenarioRun` hook.
 */
export function LiveDemoShowcase({ programId: _programId }: { programId?: string | null }) {
  void _programId;
  const [reducedMotion, setReducedMotion] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const screenRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const run = useScenarioRun({ initialAutoplay: true, fxMs: 2600, autoplayAllowed: !reducedMotion });
  const { mode, step, autoplay, busy, setAutoplay } = run;
  const active = step - 1;
  const pause = () => setAutoplay(false);

  useEffect(() => {
    setScrolled(false);
    screenRef.current?.querySelector(".tf-scr")?.scrollTo({ top: 0 });
  }, [step, mode]);

  const selectStep = (idx: number) => {
    pause();
    run.go(idx + 1);
  };

  const selectMode = (m: ScenarioMode) => {
    pause();
    run.setMode(m);
  };

  const togglePlay = () => {
    if (autoplay) {
      pause();
      return;
    }
    if (step >= STEP_COUNT) {
      run.clearRun();
      run.go(1);
    }
    setAutoplay(true);
  };

  const next = () => {
    pause();
    run.go(step + 1);
  };

  const otherMode: ScenarioMode = mode === "success" ? "defense" : "success";

  const screen = (() => {
    if (step === 1) return <Step1 mode={mode} onMode={selectMode} onNext={next} />;
    if (step === STEP_COUNT) {
      return (
        <StepDone
          mode={mode}
          netAdvance={calcNetAdvance(run.amount)}
          onSwitch={() => {
            pause();
            run.setMode(otherMode, { step: 2 });
          }}
          onRestart={() => {
            pause();
            run.reset();
          }}
        />
      );
    }
    if (mode === "success") {
      if (step === 2) {
        return (
          <Step2
            amount={run.amount}
            setAmount={(v) => {
              pause();
              run.setAmount(v);
            }}
            approved={run.approved}
            approveMeta={run.approveMeta}
            stageChain={run.stage.chain}
            busy={busy}
            onApprove={() => {
              pause();
              void run.approve();
            }}
            onNext={next}
          />
        );
      }
      if (step === 3) {
        return (
          <StepRepay
            amount={run.amount}
            repaid={run.repaid}
            busy={busy}
            stageChain={run.stage.chain}
            proof={run.recorded.repay}
            onRepay={() => {
              pause();
              run.repay();
            }}
            onNext={next}
          />
        );
      }
      return <StepPayout wf={run.waterfall} proof={run.recorded.redeem} onNext={next} />;
    }
    if (step === 2) {
      const split = run.stops.split;
      return (
        <Step3
          stopped={split?.kind ?? null}
          stopMs={split?.ms ?? null}
          stopMeta={split?.meta ?? null}
          stageChain={run.stage.chain}
          busy={busy}
          onTry={(k) => {
            pause();
            void run.tryStop(k, "split");
          }}
          proofFor={run.proofFor}
          onNext={next}
        />
      );
    }
    if (step === 3) {
      return (
        <StepFreeze
          stop={run.stops.frozen}
          busy={busy}
          markProof={run.recorded.markDefault}
          onTry={() => {
            pause();
            void run.tryStop("R4", "frozen");
          }}
          onNext={next}
        />
      );
    }
    return (
      <Step4
        wf={run.waterfall}
        loss={run.loss}
        setLoss={(v) => {
          pause();
          run.setLoss(v);
        }}
        onNext={next}
      />
    );
  })();

  const tabs = STEP_TABS[mode];

  return (
    <div className="lds">
      <div
        className="tf-demo tf-embed"
        data-step={step}
        data-mode={mode}
        role="region"
        aria-label="라이브 데모 미리보기"
      >
        <div className={`tf-device ${run.shake ? "shake" : ""} ${run.fxOn ? "is-blocked" : ""}`}>
          <div className={`tf-screen ${scrolled ? "scrolled" : ""}`} ref={screenRef}>
            <StatusBar />
            <Island state={run.island} />
            <div
              className="tf-view"
              key={`${mode}-${step}`}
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
        <div className="lds-mode" role="radiogroup" aria-label="시나리오 선택">
          {SCENARIO_MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={mode === m ? "is-on" : ""}
              onClick={() => selectMode(m)}
            >
              {SCENARIO_META[m].label}
            </button>
          ))}
        </div>

        <div className="lds-tabs" role="tablist" aria-label="데모 단계">
          {tabs.map((label, i) => {
            const isActive = i === active;
            const no = String(i + 1).padStart(2, "0");
            return (
              <button
                key={`${mode}-${no}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`lds-tab ${isActive ? "is-active" : ""} ${isActive && run.fxOn ? "is-blocked" : ""}`}
                onClick={() => selectStep(i)}
              >
                {isActive ? (
                  autoplay ? (
                    <span
                      key={`fill-${mode}-${active}`}
                      className="lds-tab-fill is-animated"
                      style={{ animationDuration: `${AUTO_MS}ms` } as React.CSSProperties}
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="lds-tab-fill is-full" aria-hidden="true" />
                  )
                ) : null}
                <span className="lds-tab-label tabular-nums">
                  {no} {label}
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
              aria-label={autoplay ? "자동 넘김 멈춤" : "자동 넘김 재생"}
            >
              {autoplay ? (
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
          <Link href={`/demo?scenario=${mode}&step=${active + 1}`} className="lds-direct">
            이 단계 직접 눌러보기 ↗
          </Link>
        </div>
      </div>
    </div>
  );
}
