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
import { Step1, Step2, Step3, Step4, Step5, Step6, type OnchainLogger, type StopKind } from "./steps";
import {
  FALLBACK_PROGRAM_ID,
  FALLBACK_REVERTS,
  LIMITS,
  REVERT_PLAIN,
  STEP_COPY,
  STEP_COUNT,
  eok,
} from "./demo-data";
import "./demo.css";

const AUTOPLAY_MS = 3800;
const HEARTBEAT_MS = 6500;
const RIG_W = 320 + 44 + 417 + 44 + 336;
const RIG_H = 876 + 34;

export interface TripfitSaebyeokDemoProps {
  /** 1-based step to open first (/guide → 1, /console → 4, /mobile → 1). */
  initialStep?: number;
  initialProofs?: WalkProofSeed | null;
  programId?: string | null;
}

const ISLAND_IDLE: IslandState = { open: false, tone: "info", title: "", sub: "" };

const clamp = (n: number) => Math.min(STEP_COUNT, Math.max(1, Math.round(n) || 1));

export function TripfitSaebyeokDemo({ initialStep = 1, initialProofs = null, programId }: TripfitSaebyeokDemoProps) {
  const [step, setStep] = useState(() => clamp(initialStep));
  useEffect(() => setStep(clamp(initialStep)), [initialStep]);

  const [autoplay, setAutoplay] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [shake, setShake] = useState(false);
  const [island, setIsland] = useState<IslandState>(ISLAND_IDLE);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [amount, setAmount] = useState(20_000_000);
  const [approved, setApproved] = useState(false);
  const [stopped, setStopped] = useState<StopKind | null>(null);
  const [stopMs, setStopMs] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loss, setLoss] = useState(925);

  const logId = useRef(0);
  const islandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);

  const { setDkrwMint } = useWallet();
  const { revertProofs, waterfall, steps: walk } = useWalkthroughData(initialProofs, { chain: false });
  const { chain, live, loading, lastMs, refresh } = useDemoChain();
  const guideRun = useTwoPhaseGuideRun(14);
  const pid = programId || chain?.programId || FALLBACK_PROGRAM_ID;

  useEffect(() => {
    if (chain?.dkrwMint) setDkrwMint(chain.dkrwMint);
  }, [chain?.dkrwMint, setDkrwMint]);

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

  const rpcPing = useCallback(async () => {
    const r = await refresh();
    const ok = r.chain?.status === "LIVE";
    log({
      src: "RPC",
      text: ok ? `getSlot 시장 장부 조회 #${(r.chain?.slot ?? 0).toLocaleString("en-US")}` : "Devnet 응답이 없어 검증 기록을 표시합니다",
      tone: ok ? "rpc" : "info",
      right: `${Math.round(r.ms)}ms`,
    });
    return r;
  }, [refresh, log]);

  /* ---------- step 2: approve ---------- */
  const approve = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setApproved(false);
    popIsland({ tone: "busy", title: "3중 한도 검사 중", sub: `낙찰 ${eok(amount)} 원` });
    const r = await rpcPing();
    log({ src: "LIMIT", text: `개인 한도 ${eok(amount)} / 4억 통과`, tone: "pass" });
    log({ src: "LIMIT", text: `합산 한도 ${eok(amount)} / 10억 통과`, tone: "pass" });
    log({ src: "LIMIT", text: `시장 총한도 ${eok(LIMITS.marketUsed + amount)} / 88억 통과`, tone: "pass" });
    const sale = walk[0]?.txs[0];
    if (sale) logProof("SALE", "낙찰 대금 당일 입금 확정", sale.signature, "pass", sale.slot ? `#${sale.slot}` : undefined);
    setApproved(true);
    setBusy(false);
    popIsland({
      tone: "pass",
      title: "3중 한도 통과, 어선 당일 입금 완료",
      sub: `개인, 합산, 시장 한도 모두 여유`,
      right: `${(r.ms / 1000).toFixed(1)}s`,
    });
  }, [busy, amount, popIsland, rpcPing, log, logProof, walk]);

  /* ---------- step 3: stop ---------- */
  const proofFor = useCallback(
    (id: StopKind) => {
      const hit = revertProofs.find((p) => p.id === id);
      if (hit) return { signature: hit.signature, slot: hit.slot ?? null };
      return FALLBACK_REVERTS[id] ?? null;
    },
    [revertProofs],
  );

  const tryStop = useCallback(
    async (k: StopKind) => {
      if (busy) return;
      setBusy(true);
      setStopped(null);
      const plain = REVERT_PLAIN[k];
      popIsland({ tone: "busy", title: "한도 검사 중", sub: plain.title });
      const r = await rpcPing();
      setShake(true);
      setTimeout(() => setShake(false), 320);
      setStopped(k);
      setStopMs(r.ms);
      setBusy(false);
      log({ src: "REVERT", text: `${plain.code} (자금 이동 0원)`, tone: "stop" });
      const p = proofFor(k);
      if (p) logProof("PROOF", `${k} 거절 기록`, p.signature, "stop", p.slot ? `#${p.slot}` : undefined);
      popIsland(
        {
          tone: "stop",
          title: k === "R2" ? "합산 한도 초과로 거래 자동 차단" : `${plain.title} (자동 차단)`,
          sub: `${plain.code} (자금 이동 0원)`,
          right: `${(r.ms / 1000).toFixed(1)}s`,
        },
        3400,
      );
    },
    [busy, popIsland, rpcPing, log, logProof, proofFor],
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
    setStopped(null);
    setStopMs(null);
    setLoss(925);
    setAutoplay(false);
    go(1);
  }, [go]);

  useEffect(() => {
    setScrolled(false);
    screenRef.current?.querySelector(".tf-scr")?.scrollTo({ top: 0 });
  }, [step]);

  // Initial engine log line + gentle live Devnet slot stream so the right engine
  // keeps flowing naturally even while the left side stays still.
  const lastLoggedSlot = useRef<number | null>(null);
  useEffect(() => {
    log({ src: "BOOT", text: "Solana Devnet 엔진 연결됨", tone: "info" });
  }, [log]);

  useEffect(() => {
    const id = window.setInterval(async () => {
      if (document.hidden || busy) return;
      const r = await refresh();
      const s = r.chain?.slot ?? null;
      if (r.chain?.status === "LIVE" && s && s !== lastLoggedSlot.current) {
        lastLoggedSlot.current = s;
        log({
          src: "SYNC",
          text: `최신 슬롯 확인 #${s.toLocaleString("en-US")}`,
          tone: "rpc",
          right: `${Math.round(r.ms)}ms`,
        });
      }
    }, HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, [refresh, busy, log]);

  /* ---------- continuous infinite autoplay ---------- */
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
    if (step === 5) {
      const scr = screenRef.current?.querySelector(".tf-scr");
      const tScroll = setTimeout(() => {
        scr?.scrollTo({ top: 340, behavior: "smooth" });
      }, 1100);
      const tNext = setTimeout(() => go(6), AUTOPLAY_MS + 600);
      return () => {
        clearTimeout(tScroll);
        clearTimeout(tNext);
      };
    }
    if (step >= STEP_COUNT) {
      const tLoop = setTimeout(() => {
        setApproved(false);
        setStopped(null);
        setStopMs(null);
        setLoss(waterfall.juniorAbsorbedKrw);
        go(1);
      }, AUTOPLAY_MS);
      return () => clearTimeout(tLoop);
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
      } else {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, reset, step]);

  const copy = STEP_COPY[step - 1];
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
            }}
            approved={approved}
            busy={busy}
            onApprove={approve}
            onNext={next}
          />
        );
      case 3:
        return <Step3 stopped={stopped} stopMs={stopMs} busy={busy} onTry={tryStop} proofFor={proofFor} onNext={next} />;
      case 4:
        return <Step4 wf={waterfall} loss={loss} setLoss={setLoss} chain={chain} onLog={log} onNext={next} />;
      case 5:
        return (
          <Step5 chain={chain} live={live} revertProofs={revertProofs} programId={pid} guideRun={guideRun} onNext={next} />
        );
      default:
        return <Step6 onRestart={reset} />;
    }
  })();

  const engine = (
    <EnginePanel
      slot={chain?.slot ?? walk[0]?.txs[0]?.slot ?? null}
      latencyMs={lastMs}
      live={live}
      loading={loading}
      logs={logs}
      autoplay={autoplay}
    />
  );

  return (
    <div className={`tf-demo ${autoplay ? "is-auto" : ""}`} data-step={step}>
      <div className="tf-stage">
        <div className="tf-rig" style={{ "--tf-scale": scale } as React.CSSProperties}>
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
                      slot={chain?.slot ?? null}
                      latencyMs={lastMs}
                      live={live}
                      loading={loading}
                      logs={logs}
                      onClose={() => setEngineOpen(false)}
                    />
                  </div>
                ) : null}
              </div>
            </div>
            <div className="tf-dots" aria-hidden>
              {STEP_COPY.map((s) => (
                <i key={s.no} className={s.no === step ? "on" : ""} onClick={() => go(s.no)} />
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
