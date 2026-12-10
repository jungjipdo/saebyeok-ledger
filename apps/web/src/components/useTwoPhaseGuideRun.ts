"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuideRunResponse, ProofTxRecord } from "@/lib/types";
import { sanitizeUiError } from "@/lib/format";

const STORAGE_KEY = "saebyeok_guide_resume_v1";

interface SavedGuidePhase1 {
  seedTag: string;
  tenorSecs: number;
  graceSecs: number;
  dueTs: number | null;
  startedAt: string;
  steps: GuideRunResponse["steps"];
}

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
  resumableSeedTag: string | null;
  result: GuideRunResponse | null;
  run: () => Promise<void>;
  resumePhase2: () => Promise<void>;
}

function readSavedPhase1(): SavedGuidePhase1 | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGuidePhase1;
    if (!parsed?.seedTag || !Array.isArray(parsed.steps)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function savePhase1(data: SavedGuidePhase1 | null) {
  if (typeof window === "undefined") return;
  try {
    if (!data) window.sessionStorage.removeItem(STORAGE_KEY);
    else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* ignore storage limits */
  }
}

export function useTwoPhaseGuideRun(tenorSecs = 14): TwoPhaseState {
  const [running, setRunning] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState<string | null>(null);
  const [countdownSecs, setCountdownSecs] = useState<number | null>(null);
  const [resumableSeedTag, setResumableSeedTag] = useState<string | null>(null);
  const [result, setResult] = useState<GuideRunResponse | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const saved = readSavedPhase1();
    if (saved) {
      setResumableSeedTag(saved.seedTag);
      setResult({
        status: "PHASE1_DONE",
        phase: "phase1",
        seedTag: saved.seedTag,
        tenorSecs: saved.tenorSecs,
        graceSecs: saved.graceSecs,
        dueTs: saved.dueTs ?? undefined,
        startedAt: saved.startedAt,
        steps: saved.steps,
      });
    }
    return stopTimer;
  }, [stopTimer]);

  const executePhase2 = useCallback(
    async (p1: SavedGuidePhase1) => {
      setRunning(true);
      const waitTarget = Math.max(
        3,
        p1.dueTs && p1.graceSecs
          ? p1.dueTs + p1.graceSecs - Math.floor(Date.now() / 1000) + 2
          : p1.tenorSecs + 2,
      );
      setCountdownSecs(waitTarget);
      setPhaseLabel("만기 경과 후 연체 동결과 정산 2단계를 실행하고 있습니다");

      stopTimer();
      timerRef.current = setInterval(() => {
        setCountdownSecs((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
      }, 1000);

      try {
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

        if (res2.ok && p2.status === "COMPLETED") {
          savePhase1(null);
          setResumableSeedTag(null);
        }

        setResult({
          ...p2,
          seedTag: p1.seedTag,
          tenorSecs: p1.tenorSecs,
          startedAt: p1.startedAt,
          steps: mergedSteps,
          error: p2.error ? sanitizeUiError(p2.error) : undefined,
        });
      } catch (err) {
        stopTimer();
        setCountdownSecs(null);
        setResult({
          status: "FAILED",
          seedTag: p1.seedTag,
          tenorSecs: p1.tenorSecs,
          startedAt: p1.startedAt,
          steps: p1.steps,
          error: sanitizeUiError(
            err instanceof Error
              ? err.message
              : "2단계 정산 실행에 실패했습니다. 이어서 다시 시도해 주세요.",
          ),
        });
      } finally {
        setPhaseLabel(null);
        setRunning(false);
      }
    },
    [stopTimer],
  );

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    setCountdownSecs(null);
    setResumableSeedTag(null);
    savePhase1(null);
    setPhaseLabel("시장 개설, 낙찰 기록, 한도 차단을 실행하고 있습니다");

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

      const saved: SavedGuidePhase1 = {
        seedTag: p1.seedTag,
        tenorSecs: p1.tenorSecs,
        graceSecs: p1.graceSecs ?? 2,
        dueTs: p1.dueTs ?? null,
        startedAt: p1.startedAt,
        steps: p1.steps ?? [],
      };
      savePhase1(saved);
      setResumableSeedTag(saved.seedTag);
      setResult(p1);

      await executePhase2(saved);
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
      setRunning(false);
    }
  }, [executePhase2, stopTimer, tenorSecs]);

  const resumePhase2 = useCallback(async () => {
    const saved = readSavedPhase1();
    if (!saved || running) return;
    await executePhase2(saved);
  }, [executePhase2, running]);

  return { running, phaseLabel, countdownSecs, resumableSeedTag, result, run, resumePhase2 };
}
