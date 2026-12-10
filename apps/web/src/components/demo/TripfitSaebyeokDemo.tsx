"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Cpu, Pause, Play } from "lucide-react";
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
import { useWallet } from "@/components/WalletContext";
import { useWalkthroughData, type WalkProofSeed } from "@/components/useWalkthroughData";
import { useTwoPhaseGuideRun } from "@/components/useTwoPhaseGuideRun";
import { EnginePanel, WalletChip, type LogEntry } from "./EnginePanel";
import { useDemoChain } from "./useDemoChain";
import { Island, StatusBar, type IslandState } from "./primitives";
import { Step1, Step2, Step3, Step4, Step5, type OnchainLogger, type StageCheckBadge, type StopKind } from "./steps";
import {
  FALLBACK_PROGRAM_ID,
  FALLBACK_REVERTS,
  REVERT_PLAIN,
  STEP_COPY,
  STEP_COUNT,
  eok,
} from "./demo-data";
import { ROLE_LABEL_SHORT, SCENARIO_ACTORS, calcNetAdvance } from "./scenario";
import "./demo.css";

const AUTOPLAY_MS = 3800;
const HEARTBEAT_MS = 15_000;
const RIG_W = 320 + 44 + 417 + 44 + 336;
const RIG_H = 876 + 34;

export interface TripfitSaebyeokDemoProps {
  /** 1-based step to open first (/demo → 1, /console redirect → 5). */
  initialStep?: number;
  initialPresent?: boolean;
  initialProofs?: WalkProofSeed | null;
  programId?: string | null;
}

const ISLAND_IDLE: IslandState = { open: false, tone: "info", title: "", sub: "" };

const clamp = (n: number) => Math.min(STEP_COUNT, Math.max(1, Math.round(n) || 1));

export function TripfitSaebyeokDemo({
  initialStep = 1,
  initialPresent = false,
  initialProofs = null,
  programId,
}: TripfitSaebyeokDemoProps) {
  const [step, setStep] = useState(() => clamp(initialStep));
  useEffect(() => setStep(clamp(initialStep)), [initialStep]);

  const [present, setPresent] = useState(initialPresent);
  useEffect(() => setPresent(initialPresent), [initialPresent]);

  const [autoplay, setAutoplay] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [shake, setShake] = useState(false);
  const [island, setIsland] = useState<IslandState>(ISLAND_IDLE);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [amount, setAmount] = useState(20_000_000);
  const [approved, setApproved] = useState(false);
  const [approveMeta, setApproveMeta] = useState<StageCheckBadge | null>(null);
  const [stopped, setStopped] = useState<StopKind | null>(null);
  const [stopMs, setStopMs] = useState<number | null>(null);
  const [stopMeta, setStopMeta] = useState<StageCheckBadge | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loss, setLoss] = useState(925);

  const logId = useRef(0);
  const islandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const activeStopReq = useRef(0);

  const { setDkrwMint } = useWallet();
  const { revertProofs, waterfall, steps: walk } = useWalkthroughData(initialProofs, { chain: false });
  const { chain: consoleChain, live: consoleLive, loading: consoleLoading, lastMs: consoleLastMs, lastSyncAt: consoleSyncAt, refresh: refreshConsole } =
    useDemoChain("console");
  const { chain: stageChain, live: stageLive, loading: stageLoading, lastMs: stageLastMs, lastSyncAt: stageSyncAt, refresh: refreshStage } =
    useDemoChain("stage-v1");
  const guideRun = useTwoPhaseGuideRun(14);
  const pid = programId || stageChain?.programId || consoleChain?.programId || FALLBACK_PROGRAM_ID;
  const live = stageLive || consoleLive;
  const loading = stageLoading && consoleLoading;
  const lastMs = stageLastMs ?? consoleLastMs;
  const lastSyncAt = stageSyncAt ?? consoleSyncAt;
  const activeSlot = stageChain?.slot ?? consoleChain?.slot ?? walk[0]?.txs[0]?.slot ?? null;

  useEffect(() => {
    const mint = stageChain?.dkrwMint || consoleChain?.dkrwMint;
    if (mint) setDkrwMint(mint);
  }, [stageChain?.dkrwMint, consoleChain?.dkrwMint, setDkrwMint]);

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

  /* ---------- engine log + island ---------- */
  const log: OnchainLogger = useCallback((e) => {
    logId.current += 1;
    const entry: LogEntry = { id: logId.current, kind: e.signature ? "live" : undefined, ...e };
    setLogs((prev) => [entry, ...prev].slice(0, 40));
  }, []);
  const logProof = useCallback(
    (src: string, text: string, signature: string, tone: LogEntry["tone"], right?: string) => {
      logId.current += 1;
      const entry: LogEntry = { id: logId.current, src, text, signature, tone, right, kind: "proof" };
      setLogs((prev) => [entry, ...prev].slice(0, 40));
    },
    [],
  );

  const popIsland = useCallback((s: Omit<IslandState, "open">, ms = 2800) => {
    if (islandTimer.current) clearTimeout(islandTimer.current);
    setIsland({ ...s, open: true });
    if (s.tone !== "busy") {
      islandTimer.current = setTimeout(() => setIsland((p) => ({ ...p, open: false })), ms);
    }
  }, []);
  useEffect(() => () => {
    if (islandTimer.current) clearTimeout(islandTimer.current);
  }, []);

  /* ---------- step 2: approve (real stage-v1 simulation) ---------- */
  const approve = useCallback(async () => {
    if (busy) return;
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
      const elapsed = typeof data.ms === "number" ? data.ms : Math.round(performance.now() - t0);
      const mode = data.mode ?? "RECORDED_PROOF";
      const net = calcNetAdvance(amount);
      setApproveMeta({ mode, slot: data.slot ?? null, signature: data.signature ?? null, ms: elapsed });
      log({
        src: "CHECK",
        text: `17번 ${eok(amount)}원 3중 한도 통과`,
        tone: "pass",
        kind: mode === "PRECHECK" ? "precheck" : "proof",
        signature: data.signature ?? undefined,
        right: `${elapsed}ms`,
        roleLabelKo: ROLE_LABEL_SHORT.buyerA,
      });
      log({
        src: "PAYOUT",
        text: `${SCENARIO_ACTORS.shipowner} 선지급 ${eok(net)}원 (정산계정 경유 당일 이체)`,
        tone: "info",
      });
      setApproved(true);
      popIsland({
        tone: "pass",
        title: "3중 한도 통과, 선지급 확정",
        sub: `${SCENARIO_ACTORS.shipowner} ${eok(net)}원 당일 이체`,
        right: `${(elapsed / 1000).toFixed(1)}s`,
      });
    } catch {
      const r = await refreshStage();
      const sale = walk[0]?.txs[0];
      const elapsed = Math.round(r.ms);
      setApproveMeta({
        mode: "RECORDED_PROOF",
        slot: sale?.slot ?? null,
        signature: sale?.signature ?? null,
        ms: elapsed,
      });
      if (sale) {
        logProof("SALE", "낙찰 대금 정산 확정", sale.signature, "pass", sale.slot ? `#${sale.slot}` : undefined);
      }
      setApproved(true);
      popIsland({
        tone: "pass",
        title: "3중 한도 통과 (기록 검증)",
        sub: `17번 개인, 연계, 시장 한도 모두 여유`,
        right: `${(elapsed / 1000).toFixed(1)}s`,
      });
    } finally {
      setBusy(false);
    }
  }, [busy, amount, popIsland, log, refreshStage, walk, logProof]);

  /* ---------- step 3: stop (hybrid: instant precheck + live background rejection) ---------- */
  const proofFor = useCallback(
    (id: StopKind) => {
      if (FALLBACK_REVERTS[id]) return FALLBACK_REVERTS[id];
      const hit = revertProofs.find((p) => p.id === id);
      if (hit) return { signature: hit.signature, slot: hit.slot ?? null };
      return null;
    },
    [revertProofs],
  );

  const tryStop = useCallback(
    async (k: StopKind) => {
      if (busy) return;
      const reqId = ++activeStopReq.current;
      setBusy(true);
      setStopped(null);
      setStopMeta(null);
      const plain = REVERT_PLAIN[k];
      popIsland({ tone: "busy", title: "3중 한도 검사 중", sub: plain.title });

      const t0 = performance.now();
      let checkMode: "PRECHECK" | "RECORDED_PROOF" = "RECORDED_PROOF";
      let checkSlot: number | null = null;
      let checkSig: string | null = null;
      let elapsed = 420;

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
        checkMode = data.mode ?? "RECORDED_PROOF";
        checkSlot = data.slot ?? null;
        checkSig = data.signature ?? null;
        elapsed = typeof data.ms === "number" ? data.ms : Math.round(performance.now() - t0);
      } catch {
        elapsed = Math.round(performance.now() - t0);
      }

      if (activeStopReq.current !== reqId) {
        setBusy(false);
        return;
      }

      const fallback = proofFor(k);
      setShake(true);
      setTimeout(() => setShake(false), 320);
      setStopped(k);
      setStopMs(elapsed);
      setStopMeta({
        mode: checkMode,
        slot: checkSlot ?? fallback?.slot ?? null,
        signature: checkSig ?? fallback?.signature ?? null,
        ms: elapsed,
      });
      setBusy(false);

      log({
        src: "REVERT",
        text: `${plain.code} (자금 이동 0원)`,
        tone: "stop",
        kind: checkMode === "PRECHECK" ? "precheck" : "proof",
        signature: (checkSig ?? fallback?.signature) || undefined,
        right: `${elapsed}ms`,
        roleLabelKo: k === "R2" ? ROLE_LABEL_SHORT.buyerB : ROLE_LABEL_SHORT.buyerA,
      });

      popIsland(
        {
          tone: "stop",
          title: k === "R2" ? "연계 한도 초과로 거래 자동 차단" : `${plain.title} (자동 차단)`,
          sub: `${plain.code} (자금 이동 0원)`,
          right: `${(elapsed / 1000).toFixed(1)}s`,
        },
        3400,
      );

      // Fire real Devnet failed transaction asynchronously for R2/R1 to upgrade badge to Devnet 확정.
      if (k === "R2" || k === "R1") {
        fetch("/api/stage/reject", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: k }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((rej) => {
            if (!rej || activeStopReq.current !== reqId) return;
            const confirmedMode = rej.mode === "DEVNET_CONFIRMED" ? "DEVNET_CONFIRMED" : "RECORDED_PROOF";
            setStopMeta({
              mode: confirmedMode,
              slot: rej.slot ?? checkSlot ?? fallback?.slot ?? null,
              signature: rej.signature ?? checkSig ?? fallback?.signature ?? null,
              ms: typeof rej.ms === "number" ? rej.ms : elapsed,
            });
            if (confirmedMode === "DEVNET_CONFIRMED" && rej.signature) {
              log({
                src: "TX",
                text: `${k} 거절 트랜잭션 온체인 확정`,
                tone: "stop",
                kind: "live",
                signature: rej.signature,
                right: rej.slot ? `#${rej.slot}` : undefined,
                roleLabelKo: k === "R2" ? ROLE_LABEL_SHORT.buyerB : ROLE_LABEL_SHORT.buyerA,
              });
            }
          })
          .catch(() => undefined);
      }
    },
    [busy, popIsland, proofFor, log],
  );

  /* ---------- guide run → engine log ---------- */
  const seenRunSteps = useRef(0);
  useEffect(() => {
    const steps = guideRun.result?.steps ?? [];
    if (steps.length < seenRunSteps.current) seenRunSteps.current = 0;
    for (const s of steps.slice(seenRunSteps.current)) {
      log({
        src: s.outcome === "EXPECTED_REVERT" ? "REVERT" : "TX",
        text: `${s.titleKo}${s.errorCode ? ` (${s.errorCode})` : ""}`,
        tone: s.outcome === "EXPECTED_REVERT" ? "stop" : "pass",
        signature: s.signature || undefined,
        right: s.slot ? `#${s.slot}` : undefined,
        kind: s.signature ? "live" : undefined,
        roleLabelKo: ROLE_LABEL_SHORT[s.role] ?? s.roleLabelKo,
      });
    }
    seenRunSteps.current = steps.length;
  }, [guideRun.result, log]);

  /* ---------- navigation ---------- */
  const go = useCallback((n: number) => {
    setStep(clamp(n));
    setEngineOpen(false);
  }, []);
  const reset = useCallback(() => {
    setApproved(false);
    setApproveMeta(null);
    setStopped(null);
    setStopMs(null);
    setStopMeta(null);
    setLoss(925);
    setAutoplay(false);
    go(1);
  }, [go]);

  useEffect(() => {
    setScrolled(false);
    screenRef.current?.querySelector(".tf-scr")?.scrollTo({ top: 0 });
  }, [step]);

  // Initial engine log + silent background Devnet slot refresh every 15s (header-only, zero log spam).
  useEffect(() => {
    log({ src: "BOOT", text: "Solana Devnet 엔진 연결됨", tone: "info" });
  }, [log]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || busy) return;
      void refreshStage();
      void refreshConsole();
    }, HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, [refreshStage, refreshConsole, busy]);

  /* ---------- continuous infinite autoplay (5-step cycle) ---------- */
  useEffect(() => {
    if (!autoplay) return;
    if (step === 2 && !approved) {
      const t = setTimeout(() => approve(), 750);
      return () => clearTimeout(t);
    }
    if (step === 3 && !stopped) {
      const t = setTimeout(() => tryStop("R2"), 750);
      return () => clearTimeout(t);
    }
    if (step === 4) {
      setLoss(0);
      const tSweep = setTimeout(() => setLoss(waterfall.juniorAbsorbedKrw), 900);
      const tNext = setTimeout(() => go(5), AUTOPLAY_MS);
      return () => {
        clearTimeout(tSweep);
        clearTimeout(tNext);
      };
    }
    if (step >= STEP_COUNT) {
      const scr = screenRef.current?.querySelector(".tf-scr");
      const tScroll = setTimeout(() => {
        scr?.scrollTo({ top: 420, behavior: "smooth" });
      }, 1100);
      const tLoop = setTimeout(() => {
        setApproved(false);
        setApproveMeta(null);
        setStopped(null);
        setStopMs(null);
        setStopMeta(null);
        setLoss(waterfall.juniorAbsorbedKrw);
        go(1);
      }, AUTOPLAY_MS + 900);
      return () => {
        clearTimeout(tScroll);
        clearTimeout(tLoop);
      };
    }
    const t = setTimeout(() => go(step + 1), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [autoplay, step, approved, stopped, approve, tryStop, go, waterfall.juniorAbsorbedKrw]);

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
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
        setAutoplay((v) => !v);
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
  }, [go, reset, step]);

  const copy = STEP_COPY[step - 1] ?? STEP_COPY[0];
  const next = () => go(step + 1);

  const screen = (() => {
    switch (step) {
      case 1:
        return <Step1 onNext={next} />;
      case 2:
        return (
          <Step2
            amount={amount}
            setAmount={(v) => {
              setAmount(v);
              setApproved(false);
              setApproveMeta(null);
            }}
            approved={approved}
            approveMeta={approveMeta}
            stageChain={stageChain}
            busy={busy}
            onApprove={approve}
            onNext={next}
          />
        );
      case 3:
        return (
          <Step3
            stopped={stopped}
            stopMs={stopMs}
            stopMeta={stopMeta}
            stageChain={stageChain}
            busy={busy}
            onTry={tryStop}
            proofFor={proofFor}
            onNext={next}
          />
        );
      case 4:
        return <Step4 wf={waterfall} loss={loss} setLoss={setLoss} chain={consoleChain} onLog={log} onNext={next} />;
      default:
        return (
          <Step5
            chain={stageChain ?? consoleChain}
            live={live}
            revertProofs={revertProofs}
            programId={pid}
            guideRun={guideRun}
            onRestart={reset}
          />
        );
    }
  })();

  const engine = (
    <EnginePanel
      slot={activeSlot}
      latencyMs={lastMs}
      live={live}
      loading={loading}
      logs={logs}
      autoplay={autoplay}
      lastSyncAt={lastSyncAt}
    />
  );

  return (
    <div className={`tf-demo ${autoplay ? "is-auto" : ""} ${present ? "is-present" : ""}`} data-step={step}>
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
            <div className="tf-cap-n tf-gr">
              <b>{String(step).padStart(2, "0")}</b> / {String(STEP_COUNT).padStart(2, "0")}
            </div>
            <h1 className="tf-cap-t" key={`t${step}`}>
              {copy.title.map((l) => (
                <span key={l} className="tf-tl-line">
                  {l}
                </span>
              ))}
            </h1>
            <p className="tf-cap-s" key={`s${step}`}>
              {copy.body}
            </p>
            <nav className="tf-prog" aria-label="단계 이동">
              {STEP_COPY.map((s) => (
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
            <button type="button" className={`tf-auto ${autoplay ? "on" : ""}`} onClick={() => setAutoplay((v) => !v)}>
              {autoplay ? <Pause size={14} /> : <Play size={14} />}
              {autoplay ? "자동재생 멈추기" : "자동재생 (A)"}
            </button>
          </section>

          {/* phone */}
          <div className="tf-dev-wrap">
            <div className={`tf-device ${shake ? "shake" : ""}`}>
              <div className={`tf-screen ${scrolled ? "scrolled" : ""}`} ref={screenRef}>
                <StatusBar />
                <Island state={island} />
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
                  {STEP_COPY.map((s) => (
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
                  key={step}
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
                      logs={logs}
                      lastSyncAt={lastSyncAt}
                      onClose={() => setEngineOpen(false)}
                    />
                  </div>
                ) : null}
              </div>
            </div>
            <div className="tf-dots" role="navigation" aria-label="단계 도트">
              {STEP_COPY.map((s) => (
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
          </div>

          {/* engine */}
          <div className="tf-eng-col">{engine}</div>
        </div>
      </div>
    </div>
  );
}

export default TripfitSaebyeokDemo;
