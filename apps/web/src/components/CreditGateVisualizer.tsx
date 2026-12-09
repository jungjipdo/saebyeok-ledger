"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { ProofTxRecord } from "@/lib/types";
import { explorerTxUrl, shortenPubkey } from "@/lib/format";

const STAGES = [
  "01 서명 검증",
  "02 개인 한도(4억)",
  "03 자금주 연계",
  "04 시장 총한도(88억)",
  "05 회차 재원(J+S)",
] as const;

type ScenarioId = "PASS" | "R1" | "R2" | "R4";

interface ScenarioMeta {
  id: ScenarioId;
  chip: string;
  requestSummary: string;
  verdict: string;
  tokenDelta: string;
  passCount: number; // how many stages pass before halt
  haltStageIdx: number | null; // 0-based index of stage that halts in #ED544D
  errorLabel: string | null;
}

const SCENARIOS: ScenarioMeta[] = [
  {
    id: "PASS",
    chip: "정상 낙찰 승인",
    requestSummary: "중도매인 A · 2,000 dKRW 위판",
    verdict: "5/5 통과 · 할인 선지급 확정",
    tokenDelta: "+1,940 dKRW",
    passCount: 5,
    haltStageIdx: null,
    errorLabel: null,
  },
  {
    id: "R1",
    chip: "개인 한도 초과 · R1",
    requestSummary: "누적 2,000 + 신규 1,100 > 3,000",
    verdict: "02단계 즉시 차단 (Custom 6000)",
    tokenDelta: "0 dKRW",
    passCount: 1,
    haltStageIdx: 1,
    errorLabel: "LineLimitExceeded (6000)",
  },
  {
    id: "R2",
    chip: "동일 자금주 분할 · R2",
    requestSummary: "개인 내 +600 · 그룹 2,600 > 2,500",
    verdict: "03단계 즉시 차단 (Custom 6001)",
    tokenDelta: "0 dKRW",
    passCount: 2,
    haltStageIdx: 2,
    errorLabel: "GroupLimitExceeded (6001)",
  },
  {
    id: "R4",
    chip: "연체 동결 계좌 · R4",
    requestSummary: "만기 연체 후 동결된 B 라인 매수",
    verdict: "02단계 즉시 차단 (Custom 6005)",
    tokenDelta: "0 dKRW",
    passCount: 1,
    haltStageIdx: 1,
    errorLabel: "LineFrozen (6005)",
  },
];

export function CreditGateVisualizer({
  normalE2E,
  revertProofs,
  compact = false,
}: {
  normalE2E: ProofTxRecord[];
  revertProofs: ProofTxRecord[];
  compact?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<ScenarioId>("R1");

  const activeScenario = useMemo(
    () => SCENARIOS.find((s) => s.id === selectedId) ?? SCENARIOS[1],
    [selectedId],
  );

  const matchedProof = useMemo(() => {
    if (selectedId === "PASS") {
      return (
        normalE2E.find((t) => (t.step ?? t.labelKo).includes("record_sale")) ??
        normalE2E[0] ??
        null
      );
    }
    return revertProofs.find((r) => r.id === selectedId) ?? null;
  }, [normalE2E, revertProofs, selectedId]);

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      <div className="flex flex-wrap items-center gap-2">
        {SCENARIOS.map((sc) => {
          const active = selectedId === sc.id;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => setSelectedId(sc.id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? sc.haltStageIdx !== null
                    ? "border-[#ED544D] bg-[#ED544D] text-white"
                    : "border-[#181520] bg-[#181520] text-white"
                  : "border-[#181520] bg-transparent text-[#181520] hover:bg-[#181520]/10"
              }`}
            >
              {sc.chip}
            </button>
          );
        })}
      </div>

      {/* 5-Stage Short-Circuiting Credit Gate Bar */}
      <div
        className={`grid gap-2 ${
          compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
        }`}
      >
        {STAGES.map((label, idx) => {
          const isHalt = activeScenario.haltStageIdx === idx;
          const isPassed =
            activeScenario.haltStageIdx === null
              ? true
              : idx < activeScenario.passCount;
          const isSkipped =
            activeScenario.haltStageIdx !== null &&
            idx > activeScenario.haltStageIdx;

          return (
            <div
              key={label}
              className={`border p-3 transition-all ${
                isHalt
                  ? "border-[#ED544D] bg-[#ED544D]/12 text-[#ED544D]"
                  : isPassed
                    ? "border-[#181520] bg-[#181520] text-white"
                    : "border-[#181520]/25 bg-white/30 text-[#7E7F8F]"
              }`}
            >
              <div className="font-mono-tech text-[11px] font-medium">
                {label}
              </div>
              <div className="mt-1.5 font-mono-tech text-[10px] uppercase tracking-[0.04em]">
                {isHalt
                  ? activeScenario.errorLabel
                  : isPassed
                    ? "PASS"
                    : isSkipped
                      ? "앞 단계에서 차단"
                      : "WAIT"}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4-Column Visual Diff */}
      <div
        className={`grid border border-[#181520] bg-white/50 ${
          compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4"
        }`}
      >
        <div className="border-b border-r border-[#181520]/20 p-3.5 lg:border-b-0">
          <div className="noomo-micro text-[10px] text-[#494B5C]">
            위판 요청
          </div>
          <div className="mt-1 text-xs font-medium text-[#181520]">
            {activeScenario.requestSummary}
          </div>
        </div>
        <div className="border-b border-[#181520]/20 p-3.5 lg:border-b-0 lg:border-r">
          <div className="noomo-micro text-[10px] text-[#494B5C]">
            온체인 판정
          </div>
          <div
            className={`mt-1 text-xs font-semibold ${
              activeScenario.haltStageIdx !== null
                ? "text-[#ED544D]"
                : "text-[#181520]"
            }`}
          >
            {activeScenario.verdict}
          </div>
        </div>
        <div className="border-r border-[#181520]/20 p-3.5">
          <div className="noomo-micro text-[10px] text-[#494B5C]">
            토큰 변동
          </div>
          <div className="font-mono-tech mt-1 text-xs font-semibold text-[#181520]">
            {activeScenario.tokenDelta}
          </div>
        </div>
        <div className="p-3.5">
          <div className="noomo-micro text-[10px] text-[#494B5C]">
            DEVNET 증빙
          </div>
          {matchedProof ? (
            <a
              href={explorerTxUrl(matchedProof.signature, "devnet")}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 font-mono-tech text-xs font-semibold text-[#181520] underline underline-offset-4 hover:opacity-70"
            >
              <span>{shortenPubkey(matchedProof.signature, 6, 5)}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <div className="mt-1 font-mono-tech text-xs text-[#494B5C]">
              배포 증명 대기 중
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
