"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWalkthroughData, type WalkProofSeed } from "@/components/useWalkthroughData";
import type { ProofTxRecord } from "@/lib/types";
import type { LogEntry } from "./EnginePanel";
import type { IslandState } from "./primitives";
import type { OnchainLogger, StageCheckBadge, StopKind } from "./steps";
import { useDemoChain } from "./useDemoChain";
import { FALLBACK_REVERTS, REVERT_PLAIN, STEP_COUNT, eok } from "./demo-data";
import { SCENARIO_ACTORS, calcNetAdvance, type ScenarioMode } from "./scenario";

export const AUTO_MS = 3800;
const ISLAND_IDLE: IslandState = { open: false, tone: "info", title: "", sub: "" };

/** Which on-screen slot a rejection belongs to (defense step 2 vs step 3). */
export type StopSlot = "split" | "frozen";

export interface StopResult {
  kind: StopKind;
  ms: number;
  meta: StageCheckBadge;
}

export interface RecordedProof {
  signature: string;
  slot: number | null;
}

const clampStep = (n: number) => Math.min(STEP_COUNT, Math.max(1, Math.round(n) || 1));

const STOP_TEXT: Record<StopKind, string> = {
  R2: "1억 원 낙찰 거절",
  R1: "7,000만 원 낙찰 거절",
  R4: "동결 계좌 낙찰 거절",
};

const STOP_ISLAND: Record<StopKind, string> = {
  R2: "합산 한도 초과로 거래 차단",
  R1: "개인 한도 초과로 거래 차단",
  R4: "동결 계좌라 거래 차단",
};

function findStep(list: ProofTxRecord[], needle: string): RecordedProof | null {
  const hit = list.find((p) => (p.step ?? "").includes(needle));
  return hit ? { signature: hit.signature, slot: hit.slot ?? null } : null;
}

export interface ScenarioRunOptions {
  initialMode?: ScenarioMode;
  initialStep?: number;
  initialAutoplay?: boolean;
  proofsSeed?: WalkProofSeed | null;
  /** How long the external block effect stays on (ms). */
  fxMs?: number;
  /** Disable autoplay entirely (reduced motion). */
  autoplayAllowed?: boolean;
}

/**
 * Shared run-state for the 5-step stage (used by `/demo` and the landing showcase).
 * Owns scenario mode, step, approve / repay / stop actions, island, engine log,
 * external block effect, and the one-shot autoplay.
 */
export function useScenarioRun({
  initialMode = "success",
  initialStep = 1,
  initialAutoplay = false,
  proofsSeed = null,
  fxMs = 2800,
  autoplayAllowed = true,
}: ScenarioRunOptions = {}) {
  const [mode, setModeState] = useState<ScenarioMode>(initialMode);
  const [step, setStep] = useState(() => clampStep(initialStep));
  const [autoplayOn, setAutoplay] = useState(initialAutoplay);
  const autoplay = autoplayOn && autoplayAllowed;

  const [amount, setAmountState] = useState(20_000_000);
  const [approved, setApproved] = useState(false);
  const [approveMeta, setApproveMeta] = useState<StageCheckBadge | null>(null);
  const [repaid, setRepaid] = useState(false);
  const [stops, setStops] = useState<Record<StopSlot, StopResult | null>>({ split: null, frozen: null });
  const [loss, setLoss] = useState(925);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [island, setIsland] = useState<IslandState>(ISLAND_IDLE);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [blockFx, setBlockFx] = useState(0);
  const [fxOn, setFxOn] = useState(false);
  const [fxKind, setFxKind] = useState<StopKind>("R2");

  const logId = useRef(0);
  const islandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqSeq = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => setModeState(initialMode), [initialMode]);
  useEffect(() => setStep(clampStep(initialStep)), [initialStep]);

  const { revertProofs, normalE2E, waterfall, steps: walk } = useWalkthroughData(proofsSeed, { chain: false });
  const stage = useDemoChain("stage-v1");
  const refreshStage = stage.refresh;

  const recorded = useMemo(
    () => ({
      repay: findStep(normalE2E, "repay lot1 full"),
      markDefault: findStep(normalE2E, "mark_default"),
      redeem: findStep(normalE2E, "redeem_senior"),
    }),
    [normalE2E],
  );

  useEffect(
    () => () => {
      if (islandTimer.current) clearTimeout(islandTimer.current);
      if (fxTimer.current) clearTimeout(fxTimer.current);
    },
    [],
  );

  /* ---------- engine log + island ---------- */
  // Upsert logger: a matching `key` updates the existing row in place.
  const log: OnchainLogger = useCallback((e) => {
    setLogs((prev) => {
      if (e.key) {
        const i = prev.findIndex((r) => r.key === e.key);
        if (i >= 0) {
          const next = prev.slice();
          next[i] = { ...prev[i], ...e, id: prev[i].id };
          return next;
        }
      }
      logId.current += 1;
      const entry: LogEntry = { id: logId.current, kind: e.signature ? "live" : undefined, ...e };
      return [entry, ...prev].slice(0, 40);
    });
  }, []);

  const popIsland = useCallback((s: Omit<IslandState, "open">, ms = 2800) => {
    if (islandTimer.current) clearTimeout(islandTimer.current);
    setIsland({ ...s, open: true });
    if (s.tone !== "busy") {
      islandTimer.current = setTimeout(() => setIsland((p) => ({ ...p, open: false })), ms);
    }
  }, []);

  const setBusyBoth = useCallback((v: boolean) => {
    busyRef.current = v;
    setBusy(v);
  }, []);

  // Toggle off for one frame first so a repeated block restarts the ring animation.
  const fireBlockFx = useCallback(
    (k: StopKind) => {
      if (fxTimer.current) clearTimeout(fxTimer.current);
      setFxOn(false);
      setFxKind(k);
      fxTimer.current = setTimeout(() => {
        setBlockFx((n) => n + 1);
        setFxOn(true);
        fxTimer.current = setTimeout(() => setFxOn(false), fxMs);
      }, 40);
    },
    [fxMs],
  );

  /* ---------- success step 2: approve (stage-v1 simulation) ---------- */
  const approve = useCallback(async () => {
    if (busyRef.current) return;
    const seq = ++reqSeq.current;
    setBusyBoth(true);
    setApproved(false);
    setApproveMeta(null);
    popIsland({ tone: "busy", title: "3중 한도 검사 중", sub: `낙찰 ${eok(amount)} 원` });
    const t0 = performance.now();
    const net = calcNetAdvance(amount);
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
      const m = data.mode ?? "RECORDED_PROOF";
      setApproveMeta({ mode: m, slot: data.slot ?? null, signature: data.signature ?? null, ms: elapsed });
      log({
        key: `approve-${seq}`,
        text: `${eok(amount)}원 낙찰 승인`,
        detail: `중도매인 17번, 선주 지급 ${eok(net)}원`,
        tone: "pass",
        kind: m === "PRECHECK" ? "precheck" : "proof",
        signature: data.signature ?? undefined,
        right: `${elapsed}ms`,
      });
      setApproved(true);
      popIsland({
        tone: "pass",
        title: "3중 한도 통과",
        sub: `${SCENARIO_ACTORS.shipowner} ${eok(net)}원 당일 지급`,
        right: `${(elapsed / 1000).toFixed(1)}s`,
      });
    } catch {
      if (reqSeq.current !== seq) return;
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
        log({
          key: `approve-${seq}`,
          text: `${eok(amount)}원 낙찰 승인`,
          detail: `중도매인 17번, 선주 지급 ${eok(net)}원`,
          tone: "pass",
          kind: "proof",
          signature: sale.signature,
          right: `${elapsed}ms`,
        });
      }
      setApproved(true);
      popIsland({
        tone: "pass",
        title: "3중 한도 통과",
        sub: "17번 개인, 연계, 시장 한도 모두 여유",
        right: `${(elapsed / 1000).toFixed(1)}s`,
      });
    } finally {
      if (reqSeq.current === seq) setBusyBoth(false);
    }
  }, [amount, popIsland, log, refreshStage, walk, setBusyBoth]);

  const setAmount = useCallback((v: number) => {
    setAmountState(v);
    setApproved(false);
    setApproveMeta(null);
    setRepaid(false);
  }, []);

  /* ---------- success step 3: full repayment at maturity ---------- */
  const repay = useCallback(() => {
    if (busyRef.current) return;
    const seq = ++reqSeq.current;
    setBusyBoth(true);
    popIsland({ tone: "busy", title: "만기 상환 처리 중", sub: `${eok(amount)}원 상환` });
    window.setTimeout(() => {
      if (reqSeq.current !== seq) return;
      setRepaid(true);
      setBusyBoth(false);
      log({
        key: `repay-${seq}`,
        text: `${eok(amount)}원 만기 완납`,
        detail: "중도매인 17번, 한도 100% 복원",
        tone: "pass",
        kind: recorded.repay ? "proof" : undefined,
        signature: recorded.repay?.signature,
      });
      popIsland({ tone: "pass", title: "만기 완납", sub: "17번 개인 한도 100% 복원" });
    }, 520);
  }, [amount, popIsland, log, recorded.repay, setBusyBoth]);

  /* ---------- defense: rejection (instant precheck + live background rejection) ---------- */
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
    async (k: StopKind, slotKey: StopSlot = k === "R4" ? "frozen" : "split") => {
      if (busyRef.current) return;
      const seq = ++reqSeq.current;
      setBusyBoth(true);
      setStops((p) => ({ ...p, [slotKey]: null }));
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
      if (reqSeq.current !== seq) return;

      const fallback = proofFor(k);
      setShake(true);
      window.setTimeout(() => setShake(false), 320);
      const meta: StageCheckBadge = {
        mode: checkMode,
        slot: checkSlot ?? fallback?.slot ?? null,
        signature: checkSig ?? fallback?.signature ?? null,
        ms: elapsed,
      };
      setStops((p) => ({ ...p, [slotKey]: { kind: k, ms: elapsed, meta } }));
      setBusyBoth(false);
      fireBlockFx(k);

      const stopKey = `stop-${seq}`;
      log({
        key: stopKey,
        text: STOP_TEXT[k],
        detail: plain.title,
        tone: "stop",
        kind: checkMode === "PRECHECK" ? "precheck" : "proof",
        signature: meta.signature || undefined,
        right: `${elapsed}ms`,
      });
      popIsland(
        { tone: "stop", title: STOP_ISLAND[k], sub: "자금 이동 0원", right: `${(elapsed / 1000).toFixed(1)}s` },
        3400,
      );

      // Real Devnet failed transaction in the background (R2/R1) upgrades the badge.
      if (k === "R2" || k === "R1") {
        fetch("/api/stage/reject", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: k }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((rej) => {
            if (!rej || reqSeq.current !== seq) return;
            const confirmed = rej.mode === "DEVNET_CONFIRMED" ? "DEVNET_CONFIRMED" : "RECORDED_PROOF";
            const nextMeta: StageCheckBadge = {
              mode: confirmed,
              slot: rej.slot ?? meta.slot,
              signature: rej.signature ?? meta.signature,
              ms: typeof rej.ms === "number" ? rej.ms : elapsed,
            };
            setStops((p) => {
              const cur = p[slotKey];
              if (!cur || cur.kind !== k) return p;
              return { ...p, [slotKey]: { ...cur, meta: nextMeta } };
            });
            if (confirmed === "DEVNET_CONFIRMED" && rej.signature) {
              log({
                key: stopKey,
                text: STOP_TEXT[k],
                detail: plain.title,
                tone: "stop",
                kind: "live",
                signature: rej.signature,
                right: undefined,
              });
            }
          })
          .catch(() => undefined);
      }
    },
    [popIsland, proofFor, log, fireBlockFx, setBusyBoth],
  );

  /* ---------- navigation ---------- */
  const go = useCallback((n: number) => setStep(clampStep(n)), []);

  const clearRun = useCallback(() => {
    reqSeq.current += 1;
    setBusyBoth(false);
    setApproved(false);
    setApproveMeta(null);
    setRepaid(false);
    setStops({ split: null, frozen: null });
    setLoss(925);
    setFxOn(false);
  }, [setBusyBoth]);

  const reset = useCallback(() => {
    clearRun();
    setAutoplay(false);
    setStep(1);
  }, [clearRun]);

  const setMode = useCallback(
    (m: ScenarioMode, opts?: { step?: number }) => {
      clearRun();
      setModeState(m);
      setStep(clampStep(opts?.step ?? 1));
    },
    [clearRun],
  );

  const toggleAutoplay = useCallback(() => {
    if (autoplayOn) {
      setAutoplay(false);
    } else if (step >= STEP_COUNT) {
      clearRun();
      setStep(1);
      setAutoplay(true);
    } else {
      setAutoplay(true);
    }
  }, [autoplayOn, step, clearRun]);

  /* ---------- one-shot autoplay (1 -> 5, then stop) ---------- */
  const splitDone = Boolean(stops.split);
  const frozenDone = Boolean(stops.frozen);
  const sweepTo = waterfall.juniorAbsorbedKrw;
  useEffect(() => {
    if (!autoplay) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

    if (step >= STEP_COUNT) {
      after(AUTO_MS, () => setAutoplay(false));
    } else if (mode === "success" && step === 2 && !approved) {
      after(750, () => void approve());
    } else if (mode === "success" && step === 3 && !repaid) {
      after(750, () => repay());
    } else if (mode === "defense" && step === 2 && !splitDone) {
      after(750, () => void tryStop("R2", "split"));
    } else if (mode === "defense" && step === 3 && !frozenDone) {
      after(750, () => void tryStop("R4", "frozen"));
    } else if (mode === "defense" && step === 4) {
      setLoss(0);
      after(900, () => setLoss(sweepTo));
      after(AUTO_MS, () => setStep((s) => clampStep(s + 1)));
    } else {
      after(AUTO_MS, () => setStep((s) => clampStep(s + 1)));
    }
    return () => timers.forEach(clearTimeout);
  }, [autoplay, mode, step, approved, repaid, splitDone, frozenDone, approve, repay, tryStop, sweepTo]);

  return {
    mode,
    setMode,
    step,
    go,
    autoplay,
    setAutoplay,
    toggleAutoplay,
    reset,
    clearRun,
    amount,
    setAmount,
    approved,
    approveMeta,
    approve,
    repaid,
    repay,
    stops,
    tryStop,
    proofFor,
    loss,
    setLoss,
    busy,
    shake,
    island,
    logs,
    log,
    blockFx,
    fxOn,
    fxLabel: fxKind === "R4" ? "동결 계좌 차단" : "한도 초과 차단",
    recorded,
    waterfall,
    revertProofs,
    normalE2E,
    walk,
    stage,
  };
}

export type ScenarioRun = ReturnType<typeof useScenarioRun>;
