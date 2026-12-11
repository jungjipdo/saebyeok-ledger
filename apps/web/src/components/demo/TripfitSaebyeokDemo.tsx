"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Cpu, Pause, Play } from "lucide-react";
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
import { useWallet } from "@/components/WalletContext";
import type { WalkProofSeed } from "@/components/useWalkthroughData";
import { EnginePanel, WalletChip } from "./EnginePanel";
import { useDemoChain } from "./useDemoChain";
import { Island, StatusBar } from "./primitives";
import { Step1, Step2, Step3, Step4, StepDone, StepFreeze, StepPayout, StepRepay } from "./steps";
import { STEP_COPY_BY_MODE, STEP_COUNT } from "./demo-data";
import { SCENARIO_META, SCENARIO_MODES, calcNetAdvance, type ScenarioMode } from "./scenario";
import { useScenarioRun } from "./useScenarioRun";
import "./demo.css";

const HEARTBEAT_MS = 15_000;
const RIG_W = 320 + 44 + 417 + 44 + 336;
const RIG_H = 876 + 34;

export interface TripfitSaebyeokDemoProps {
  /** 1-based step to open first. */
  initialStep?: number;
  initialPresent?: boolean;
  initialMode?: ScenarioMode;
  initialProofs?: WalkProofSeed | null;
  programId?: string | null;
}

export function TripfitSaebyeokDemo({
  initialStep = 1,
  initialPresent = false,
  initialMode = "success",
  initialProofs = null,
}: TripfitSaebyeokDemoProps) {
  const run = useScenarioRun({ initialMode, initialStep, proofsSeed: initialProofs });
  const { mode, step, go, autoplay, busy } = run;

  const [present, setPresent] = useState(initialPresent);
  useEffect(() => setPresent(initialPresent), [initialPresent]);

  const [engineOpen, setEngineOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [scrolled, setScrolled] = useState(false);
  const screenRef = useRef<HTMLDivElement | null>(null);

  const { setDkrwMint } = useWallet();
  const stage = run.stage;
  const consoleChain = useDemoChain("console");
  const live = stage.live || consoleChain.live;
  const loading = stage.loading && consoleChain.loading;
  const lastMs = stage.lastMs ?? consoleChain.lastMs;
  const lastSyncAt = stage.lastSyncAt ?? consoleChain.lastSyncAt;
  const activeSlot = stage.chain?.slot ?? consoleChain.chain?.slot ?? run.walk[0]?.txs[0]?.slot ?? null;

  useEffect(() => {
    const mint = stage.chain?.dkrwMint || consoleChain.chain?.dkrwMint;
    if (mint) setDkrwMint(mint);
  }, [stage.chain?.dkrwMint, consoleChain.chain?.dkrwMint, setDkrwMint]);

  /* ---------- fit-to-viewport scale (TripFit .rig) ---------- */
  useEffect(() => {
    const fit = () => {
      const s = Math.min(1, (window.innerWidth - 40) / RIG_W, (window.innerHeight - 28) / RIG_H);
      setScale(Math.max(0.4, s));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    setScrolled(false);
    setEngineOpen(false);
    screenRef.current?.querySelector(".tf-scr")?.scrollTo({ top: 0 });
  }, [step, mode]);

  // Silent background Devnet slot refresh every 15s (header-only, zero log spam).
  const refreshStage = stage.refresh;
  const refreshConsole = consoleChain.refresh;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || busy) return;
      void refreshStage();
      void refreshConsole();
    }, HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, [refreshStage, refreshConsole, busy]);

  /* ---------- keyboard ---------- */
  const { reset, toggleAutoplay } = run;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      // The hold button owns Enter / Space while focused.
      if (t?.classList?.contains("tf-hold")) return;
      // WalletModal (layout-level, z-50) owns the keyboard while open.
      if (document.querySelector(".fixed.inset-0.z-50")) return;
      const k = e.key;
      if (k === "Escape") {
        setEngineOpen(false);
        return;
      }
      if (k >= "1" && k <= String(STEP_COUNT)) {
        go(Number(k));
      } else if (k === "ArrowRight") {
        go(step + 1);
      } else if (k === "ArrowLeft") {
        go(step - 1);
      } else if (k === "a" || k === "A") {
        toggleAutoplay();
      } else if (k === "r" || k === "R") {
        reset();
      } else if (k === "e" || k === "E") {
        setEngineOpen((v) => !v);
      } else if (k === "p" || k === "P") {
        setPresent((v) => !v);
      } else {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, reset, step, toggleAutoplay]);

  const stepCopy = STEP_COPY_BY_MODE[mode];
  const copy = stepCopy[step - 1] ?? stepCopy[0];
  const next = () => go(step + 1);
  const otherMode: ScenarioMode = mode === "success" ? "defense" : "success";

  const screen = (() => {
    if (step === 1) {
      return <Step1 mode={mode} onMode={(m) => run.setMode(m)} onNext={next} />;
    }
    if (step === STEP_COUNT) {
      return (
        <StepDone
          mode={mode}
          netAdvance={calcNetAdvance(run.amount)}
          onSwitch={() => run.setMode(otherMode, { step: 2 })}
          onRestart={reset}
        />
      );
    }
    if (mode === "success") {
      if (step === 2) {
        return (
          <Step2
            amount={run.amount}
            setAmount={run.setAmount}
            approved={run.approved}
            approveMeta={run.approveMeta}
            stageChain={stage.chain}
            busy={busy}
            onApprove={() => void run.approve()}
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
            stageChain={stage.chain}
            proof={run.recorded.repay}
            onRepay={run.repay}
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
          stageChain={stage.chain}
          busy={busy}
          onTry={(k) => void run.tryStop(k, "split")}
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
          onTry={() => void run.tryStop("R4", "frozen")}
          onNext={next}
        />
      );
    }
    return <Step4 wf={run.waterfall} loss={run.loss} setLoss={run.setLoss} onNext={next} />;
  })();

  return (
    <div
      className={`tf-demo ${autoplay ? "is-auto" : ""} ${present ? "is-present" : ""}`}
      data-step={step}
      data-mode={mode}
    >
      <div className="tf-stage">
        <div className="tf-rig" style={present ? undefined : ({ "--tf-scale": scale } as React.CSSProperties)}>
          {/* left caption */}
          <section className="tf-cap" aria-live="polite">
            <div className="tf-cap-brand">
              <Link href="/" className="tf-brand">
                <SaebyeokLogo size="md" />
              </Link>
              <Link href="/" className="tf-back">
                <ArrowLeft size={13} /> 소개로
              </Link>
            </div>
            <div className="tf-mode" role="radiogroup" aria-label="시나리오 선택">
              {SCENARIO_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  className={mode === m ? "on" : ""}
                  onClick={() => run.setMode(m)}
                >
                  {SCENARIO_META[m].label}
                </button>
              ))}
            </div>
            <div className="tf-cap-n tf-gr">
              <b>{String(step).padStart(2, "0")}</b> / {String(STEP_COUNT).padStart(2, "0")}
            </div>
            <h1 className="tf-cap-t" key={`t${mode}${step}`}>
              {copy.title.map((l) => (
                <span key={l} className="tf-tl-line">
                  {l}
                </span>
              ))}
            </h1>
            <p className="tf-cap-s" key={`s${mode}${step}`}>
              {copy.body}
            </p>
            <nav className="tf-prog" aria-label="단계 이동">
              {stepCopy.map((s) => (
                <button
                  key={s.no}
                  type="button"
                  className={s.no === step ? "on" : s.no < step ? "done" : ""}
                  onClick={() => go(s.no)}
                  aria-label={`${s.no}단계 ${s.tag}`}
                  aria-current={s.no === step ? "step" : undefined}
                >
                  <i />
                  <span className="tf-gr">{String(s.no).padStart(2, "0")}</span>
                </button>
              ))}
            </nav>
            <button type="button" className={`tf-auto ${autoplay ? "on" : ""}`} onClick={toggleAutoplay}>
              {autoplay ? <Pause size={14} /> : <Play size={14} />}
              {autoplay ? "자동재생 멈추기" : "자동재생 (A)"}
            </button>
          </section>

          {/* phone */}
          <div className="tf-dev-wrap">
            <div className={`tf-device ${run.shake ? "shake" : ""} ${run.fxOn ? "is-blocked" : ""}`}>
              <div className={`tf-screen ${scrolled ? "scrolled" : ""}`} ref={screenRef}>
                <StatusBar />
                <Island state={run.island} />
                <div className="tf-m-head">
                  <Link href="/" className="tf-brand">
                    <SaebyeokLogo size="sm" />
                  </Link>
                  <Link href="/" className="tf-m-home">
                    소개로
                  </Link>
                  <span className="tf-m-n tf-gr">
                    {String(step).padStart(2, "0")}/{String(STEP_COUNT).padStart(2, "0")}
                  </span>
                  <WalletChip compact />
                  <button
                    type="button"
                    className="tf-eng-fab"
                    onClick={() => setEngineOpen(true)}
                    aria-label="솔라나 엔진 기록 열기"
                  >
                    <Cpu size={14} />
                    <span>엔진</span>
                  </button>
                </div>
                <nav className="tf-m-steps" aria-label="모바일 단계 이동">
                  {stepCopy.map((s) => (
                    <button
                      key={s.no}
                      type="button"
                      className={s.no === step ? "on" : s.no < step ? "done" : ""}
                      onClick={() => go(s.no)}
                      aria-label={`${s.no}단계 ${s.tag}`}
                      aria-current={s.no === step ? "step" : undefined}
                    >
                      <span className="tf-gr">{String(s.no).padStart(2, "0")}</span>
                    </button>
                  ))}
                </nav>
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
                {engineOpen ? (
                  <div className="tf-eng-drawer" role="dialog" aria-label="솔라나 엔진 기록">
                    <EnginePanel
                      slot={activeSlot}
                      latencyMs={lastMs}
                      live={live}
                      loading={loading}
                      logs={run.logs}
                      lastSyncAt={lastSyncAt}
                      onClose={() => setEngineOpen(false)}
                    />
                  </div>
                ) : null}
              </div>
            </div>
            <div className="tf-dots" role="navigation" aria-label="단계 도트">
              {stepCopy.map((s) => (
                <button
                  key={s.no}
                  type="button"
                  className={s.no === step ? "on" : ""}
                  onClick={() => go(s.no)}
                  aria-label={`${s.no}단계 ${s.tag}`}
                  aria-current={s.no === step ? "step" : undefined}
                />
              ))}
            </div>
            {run.fxOn ? (
              <div className="tf-fx-callout" key={run.blockFx} role="status">
                <b>{run.fxLabel}</b>
                <span>자금 이동 0원</span>
              </div>
            ) : null}
          </div>

          {/* engine */}
          <div className="tf-eng-col">
            <EnginePanel
              slot={activeSlot}
              latencyMs={lastMs}
              live={live}
              loading={loading}
              logs={run.logs}
              autoplay={autoplay}
              lastSyncAt={lastSyncAt}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default TripfitSaebyeokDemo;
