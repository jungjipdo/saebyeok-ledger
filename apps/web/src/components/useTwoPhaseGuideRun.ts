"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuideRunResponse, ProofTxRecord } from "@/lib/types";
import { sanitizeUiError } from "@/lib/format";

export function sortRevertProofs(items: ProofTxRecord[]): ProofTxRecord[] {
  return [...items].sort((a, b) => {
    const numA = Number.parseInt(a.id.replace(/\D/g, ""), 10);
    const numB = Number.parseInt(b.id.replace(/\D/g, ""), 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
    return a.id.localeCompare(b.id);
  });
}

export interface TwoPhaseState {
  running: boolean;
  phaseLabel: string | null;
  countdownSecs: number | null;
  result: GuideRunResponse | null;
  run: () => Promise<void>;
}

export function useTwoPhaseGuideRun(tenorSecs = 14): TwoPhaseState {
  const [running, setRunning] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState<string | null>(null);
  const [countdownSecs, setCountdownSecs] = useState<number | null>(null);
  const [result, setResult] = useState<GuideRunResponse | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => stopTimer, [stopTimer]);

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    setCountdownSecs(null);
    setPhaseLabel("PHASE 1 // 시장 개설 · 위판 기록 · R1/R2 차단 검증 중");

    try {
      const res1 = await fetch("/api/guide/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: "phase1", tenorSecs }),
      });
      const p1 = (await res1.json()) as GuideRunResponse;

      if (!res1.ok || p1.status !== "PHASE1_DONE") {
        setResult({
          ...p1,
          status: p1.status === "PENDING_DEPLOY" ? "PENDING_DEPLOY" : "FAILED",
          error: sanitizeUiError(p1.error),
        });
        setPhaseLabel(null);
        setRunning(false);
        return;
      }

      // Immediately expose Phase 1 verified steps & Explorer links
      setResult(p1);
      const waitTarget = Math.max(
        3,
        (p1.dueTs && p1.graceSecs
          ? p1.dueTs + p1.graceSecs - Math.floor(Date.now() / 1000) + 2
          : tenorSecs + 2),
      );
      setCountdownSecs(waitTarget);
      setPhaseLabel("PHASE 2 // 만기·유예 경과 대기 및 R4·워터폴 정산 실행 중");

      stopTimer();
      timerRef.current = setInterval(() => {
        setCountdownSecs((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
      }, 1000);

      const res2 = await fetch("/api/guide/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: "phase2", seedTag: p1.seedTag }),
      });
      const p2 = (await res2.json()) as GuideRunResponse;
      stopTimer();
      setCountdownSecs(null);

      const mergedSteps = [...(p1.steps ?? []), ...(p2.steps ?? [])].map(
        (step, idx) => ({
          ...step,
          stepNumber: idx + 1,
        }),
      );

      setResult({
        ...p2,
        seedTag: p1.seedTag,
        tenorSecs: p1.tenorSecs,
        startedAt: p1.startedAt,
        steps: mergedSteps,
        error: p2.error ? sanitizeUiError(p2.error) : undefined,
      });
      setPhaseLabel(null);
    } catch (err) {
      stopTimer();
      setCountdownSecs(null);
      setPhaseLabel(null);
      setResult({
        status: "FAILED",
        seedTag: "guide-error",
        tenorSecs,
        startedAt: new Date().toISOString(),
        steps: [],
        error: sanitizeUiError(
          err instanceof Error
            ? err.message
            : "실시간 Devnet 회차 실행에 실패했습니다.",
        ),
      });
    } finally {
      setRunning(false);
    }
  }, [stopTimer, tenorSecs]);

  return { running, phaseLabel, countdownSecs, result, run };
}
