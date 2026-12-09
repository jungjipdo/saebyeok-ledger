"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { BcfmDataset } from "@/lib/types";
import { formatEok, formatKrw, formatWeightTon } from "@/lib/format";

type ViewMode = "monthly" | "june2024" | "species";

export function BcfmChart({ data }: { data: BcfmDataset }) {
  const [mode, setMode] = useState<ViewMode>("monthly");
  const [selectedIdx, setSelectedIdx] = useState<number>(() => {
    const juneIdx = data.monthly.findIndex((m) => m.month === "2024-06");
    return juneIdx >= 0 ? juneIdx : 0;
  });

  const maxMonthly = useMemo(
    () => Math.max(...data.monthly.map((m) => m.totalKrw), 1),
    [data.monthly],
  );

  const maxJune = useMemo(
    () => Math.max(...data.june2024Daily.map((d) => d.totalKrw), 1),
    [data.june2024Daily],
  );

  const maxSpecies = useMemo(
    () => Math.max(...data.speciesSummary.map((s) => s.totalKrw), 1),
    [data.speciesSummary],
  );

  const activeMonthly =
    data.monthly[Math.min(selectedIdx, data.monthly.length - 1)] ??
    data.monthly[0];
  const activeJune =
    data.june2024Daily[Math.min(selectedIdx, data.june2024Daily.length - 1)] ??
    data.june2024Daily[0];

  const handleModeChange = (next: ViewMode) => {
    setMode(next);
    if (next === "monthly") {
      const juneIdx = data.monthly.findIndex((m) => m.month === "2024-06");
      setSelectedIdx(juneIdx >= 0 ? juneIdx : 0);
    } else {
      setSelectedIdx(0);
    }
  };

  return (
    <section className="relative">
      <div className="relative">
        <div className="flex flex-col gap-6 pb-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-[clamp(1.9rem,3.8vw,3.25rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#181520]">
              공공데이터로 본
              <br />
              부산공동어시장 21개월
            </h2>
            <p className="mt-3 text-sm text-[#494B5C]">
              data.go.kr 15130234 ·{" "}
              {data.source.cleanRowCount.toLocaleString("ko-KR")}건 실측
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "monthly", label: "월별 추이 (21개월)" },
                { id: "june2024", label: "2024년 6월 일별" },
                {
                  id: "species",
                  label: `어종별 합산 (${data.speciesSummary.length}종)`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeChange(tab.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                  mode === tab.id
                    ? "bg-[#181520] text-white"
                    : "bg-white/40 text-[#181520] hover:bg-white/70"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Minimalist KPI Strip */}
        <div className="grid grid-cols-2 gap-y-6 border-t border-[#181520]/12 pt-6 sm:grid-cols-4">
          <div className="pr-4">
            <div className="text-xs text-[#494B5C]">
              2024년 추적 어종
            </div>
            <div className="font-mono-tech mt-1 text-2xl font-medium text-[#181520] sm:text-3xl">
              {formatEok(data.source.total2024Krw, 2)}
            </div>
            <div className="font-mono-tech mt-0.5 text-[11px] text-[#494B5C]">
              {formatKrw(data.source.total2024Krw)}
            </div>
          </div>

          <div className="pr-4">
            <div className="text-xs text-[#494B5C]">
              2025년 1–9월
            </div>
            <div className="font-mono-tech mt-1 text-2xl font-medium text-[#181520] sm:text-3xl">
              {formatEok(data.source.total2025JanSepKrw, 2)}
            </div>
            <div className="font-mono-tech mt-0.5 text-[11px] text-[#494B5C]">
              {formatKrw(data.source.total2025JanSepKrw)}
            </div>
          </div>

          <div className="pr-4">
            <div className="text-xs text-[#494B5C]">
              연간 위판
            </div>
            <div className="font-mono-tech mt-1 text-2xl font-medium text-[#181520] sm:text-3xl">
              3,800억
            </div>
            <div className="mt-0.5 text-[11px] text-[#494B5C]">
              연간 시장 규모 · 85명
            </div>
          </div>

          <div>
            <div className="text-xs text-[#494B5C]">
              외상 한도
            </div>
            <div className="font-mono-tech mt-1 text-2xl font-medium text-[#181520] sm:text-3xl">
              4억 / 88억
            </div>
            <div className="mt-0.5 text-[11px] text-[#494B5C]">
              1인 한도 4억 · 총한도 88억
            </div>
          </div>
        </div>

        {/* Monochrome Chart Views (min-w-0 prevents desktop 1440px clipping AND enables 390px horizontal swipe) */}
        {mode === "monthly" && (
          <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-xs text-[#494B5C]">
                  월별 위판액
                </span>
                <span className="inline-flex items-center gap-2 text-xs text-[#181520]">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#ED544D]" />
                  24.06 미수 사고 보도 월
                </span>
              </div>
              <div className="telemetry-scroll w-full min-w-0 overflow-x-auto pb-2">
                <div className="flex h-56 min-w-[600px] items-end gap-1 border-b border-[#181520]/20 pb-2 lg:min-w-0 lg:gap-1.5">
                  {data.monthly.map((m, idx) => {
                    const pct = Math.max(
                      4,
                      Math.round((m.totalKrw / maxMonthly) * 100),
                    );
                    const isJune2024 = m.month === "2024-06";
                    const isSelected = idx === selectedIdx;
                    return (
                      <button
                        key={m.month}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        onMouseEnter={() => setSelectedIdx(idx)}
                        className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end focus:outline-none"
                        title={`${m.month}: ${formatEok(m.totalKrw, 2)}`}
                      >
                        <div className="relative flex w-full flex-1 items-end justify-center">
                          <div
                            style={{ height: `${pct}%` }}
                            className={`w-full rounded-t-[3px] transition-all duration-200 ${
                              isJune2024
                                ? "bg-[#ED544D]"
                                : isSelected
                                  ? "bg-[#181520]"
                                  : "bg-[#181520]/20 group-hover:bg-[#181520]/55"
                            }`}
                          />
                        </div>
                        <span
                          className={`font-mono-tech mt-2 text-[8px] xl:text-[9px] ${
                            isJune2024
                              ? "font-semibold text-[#181520]"
                              : isSelected
                                ? "font-semibold text-[#181520]"
                                : "text-[#494B5C]"
                          }`}
                        >
                          {m.month.slice(2).replace("-", ".")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-4">
              <div className="flex h-full flex-col justify-between lg:border-l lg:border-[#181520]/12 lg:pl-8">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#494B5C]">
                      선택한 달
                    </span>
                    {activeMonthly.month === "2024-06" && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9B1C1C]">
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#ED544D]" />
                        사고 보도 월
                      </span>
                    )}
                  </div>
                  <div className="font-mono-tech mt-2 text-3xl font-medium text-[#181520]">
                    {activeMonthly.month}
                  </div>

                  <dl className="mt-5 space-y-2.5 border-t border-[#181520]/20 pt-3 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="text-[#494B5C]">월간 위판액</dt>
                      <dd className="font-mono-tech font-semibold text-[#181520]">
                        {formatEok(activeMonthly.totalKrw, 2)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#494B5C]">정밀 합계</dt>
                      <dd className="font-mono-tech text-[#231B35]">
                        {formatKrw(activeMonthly.totalKrw)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#494B5C]">위판 중량</dt>
                      <dd className="font-mono-tech text-[#231B35]">
                        {formatWeightTon(activeMonthly.weightKg)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#494B5C]">집계 건수</dt>
                      <dd className="font-mono-tech text-[#231B35]">
                        {activeMonthly.lots.toLocaleString("ko-KR")}건
                      </dd>
                    </div>
                  </dl>
                </div>

                <p className="mt-5 border-t border-[#181520]/20 pt-3 text-xs leading-relaxed text-[#231B35]">
                  {activeMonthly.month === "2024-06"
                    ? "2024년 6월 추적 품목 위판액은 28.25억 원입니다."
                    : "표본 CSV 어종별 위판 중량과 kg당 단가를 곱해 산출한 실측 총액입니다."}
                </p>
              </div>
            </div>
          </div>
        )}

        {mode === "june2024" && (
          <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-xs text-[#494B5C]">
                  2024년 6월 일별 ({data.june2024Daily.length}일)
                </span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  합계 28.25억 원
                </span>
              </div>
              <div className="telemetry-scroll w-full min-w-0 overflow-x-auto pb-2">
                <div className="flex h-52 min-w-[500px] items-end gap-1 border-b border-[#181520]/20 pb-2 lg:min-w-0">
                  {data.june2024Daily.map((d, idx) => {
                    const pct = Math.max(
                      4,
                      Math.round((d.totalKrw / maxJune) * 100),
                    );
                    const isSelected = idx === selectedIdx;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                        title={`${d.date}: ${formatKrw(d.totalKrw)}`}
                      >
                        <div className="flex w-full flex-1 items-end">
                          <div
                            style={{ height: `${pct}%` }}
                            className={`w-full rounded-t-[3px] transition-all ${
                              isSelected
                                ? "bg-[#181520]"
                                : "bg-[#181520]/20 group-hover:bg-[#181520]/55"
                            }`}
                          />
                        </div>
                        <span
                          className={`font-mono-tech mt-2 text-[9px] ${
                            isSelected
                              ? "font-bold text-[#181520]"
                              : "text-[#494B5C]"
                          }`}
                        >
                          {d.date.slice(8)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-5">
              <div className="lg:border-l lg:border-[#181520]/12 lg:pl-8">
                <div className="flex items-center justify-between border-b border-[#181520]/20 pb-3">
                  <div>
                    <span className="text-xs text-[#494B5C]">
                      일별 위판
                    </span>
                    <div className="font-mono-tech text-xl font-medium text-[#181520]">
                      {activeJune.date}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-tech text-sm font-semibold text-[#181520]">
                      {formatKrw(activeJune.totalKrw)}
                    </div>
                    <div className="font-mono-tech text-[11px] text-[#494B5C]">
                      {formatWeightTon(activeJune.weightKg)}
                    </div>
                  </div>
                </div>

                <div className="telemetry-scroll mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
                  {activeJune.lots.map((lot, i) => (
                    <div
                      key={`${lot.species}-${i}`}
                      className="flex items-center justify-between border-b border-[#181520]/15 pb-1.5 text-xs"
                    >
                      <div>
                        <span className="font-medium text-[#181520]">
                          {lot.species}
                        </span>
                        <span className="font-mono-tech ml-2 text-[11px] text-[#494B5C]">
                          {lot.weightKg.toLocaleString("ko-KR")}kg ×{" "}
                          {lot.unitPriceKrw.toLocaleString("ko-KR")}원
                        </span>
                      </div>
                      <span className="font-mono-tech font-medium text-[#181520]">
                        {formatKrw(lot.totalKrw)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {mode === "species" && (
          <div className="mt-8">
            <div className="mb-4 flex items-center justify-between text-xs">
              <span className="text-xs text-[#494B5C]">
                어종별 위판액
              </span>
              <span className="font-mono-tech text-[#181520]">
                {data.speciesSummary.length}개 표본 어종
              </span>
            </div>
            <div className="space-y-3">
              {data.speciesSummary.map((sp) => {
                const pct = Math.max(
                  2,
                  Math.round((sp.totalKrw / maxSpecies) * 100),
                );
                return (
                  <div key={sp.species} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#181520]">
                          {sp.species}
                        </span>
                        <span className="font-mono-tech text-[11px] text-[#494B5C]">
                          {formatWeightTon(sp.weightKg)} ·{" "}
                          {sp.lots.toLocaleString("ko-KR")}건
                        </span>
                      </div>
                      <span className="font-mono-tech font-semibold text-[#181520]">
                        {formatEok(sp.totalKrw, 2)}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#181520]/10">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full bg-[#181520]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Source & Formula Disclosure */}
        <div className="mt-10 flex flex-col gap-2 text-xs text-[#494B5C] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-medium text-[#181520]">계산 방식 </span>
            <span>{data.source.formulaNote}</span>
          </div>
          <a
            href={data.source.portalUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-medium text-[#181520] underline underline-offset-4 hover:opacity-70"
          >
            <span>공공데이터포털 원문</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </section>
  );
}
