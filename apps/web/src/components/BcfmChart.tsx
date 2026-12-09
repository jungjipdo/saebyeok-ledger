import React from "react";
import type { BcfmDataset } from "@/lib/types";
import { formatEok } from "@/lib/format";
import { Reveal } from "./Reveal";

const ACCIDENT_MONTH = "2024-06";
const EOK = 100_000_000;

const eok = (krw: number, digits = 2) =>
  (krw / EOK).toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/**
 * Static editorial bar chart of the public monthly auction totals.
 * No tabs, no selection: bars fill once on scroll and the accident month
 * is the only coloured column.
 */
export function BcfmChart({ data }: { data: BcfmDataset }) {
  const months = data.monthly;
  const sorted = months.map((m) => m.totalKrw).sort((a, b) => b - a);
  // One month dwarfs the rest; clip the axis just above the second highest.
  const clipped = sorted.length > 1 && sorted[0] > sorted[1] * 2;
  const axisMax = Math.max(1, clipped ? sorted[1] * 1.08 : sorted[0]);
  const outlier = clipped
    ? months.find((m) => m.totalKrw === sorted[0]) ?? null
    : null;
  const accident = months.find((m) => m.month === ACCIDENT_MONTH) ?? null;

  return (
    <section className="px-5 py-28 sm:px-10 sm:py-40">
      <Reveal>
        <h2 className="display-giant text-[clamp(2.6rem,9vw,9rem)] text-[#181520]">
          공공데이터
          <br />
          {months.length}개월 실측
        </h2>
      </Reveal>

      <div className="mt-14 grid gap-12 lg:grid-cols-12 lg:gap-10">
        <Reveal className="lg:col-span-4" delay={80}>
          {accident && (
            <div>
              <div className="text-sm text-[#494B5C]">
                2024년 6월, 미수 사고가 보도된 달
              </div>
              <div className="font-display mt-2 text-[clamp(3.2rem,7vw,6rem)] font-medium leading-none tracking-[-0.05em] text-[#ED544D]">
                {eok(accident.totalKrw)}억
              </div>
              <p className="mt-5 max-w-sm text-base leading-relaxed text-[#231B35]">
                한 달 위판액이 {eok(accident.totalKrw)}억 원이던 달에 약 20억
                원의 외상이 회수되지 못했습니다.
              </p>
            </div>
          )}

          <dl className="mt-10 border-t border-[#181520]/25">
            {[
              ["2024년 위판액", formatEok(data.source.total2024Krw, 0)],
              ["2025년 1–9월 위판액", formatEok(data.source.total2025JanSepKrw, 0)],
              [
                "검산한 위판 기록",
                `${data.source.cleanRowCount.toLocaleString("ko-KR")}건`,
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-baseline justify-between border-b border-[#181520]/25 py-3.5"
              >
                <dt className="text-sm text-[#494B5C]">{label}</dt>
                <dd className="font-display text-xl font-medium tracking-[-0.02em] text-[#181520]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-5 text-xs leading-relaxed text-[#494B5C]">
            출처{" "}
            <a
              href={data.source.portalUrl}
              target="_blank"
              rel="noreferrer"
              className="text-action"
            >
              공공데이터포털 부산공동어시장 위판정보 ↗
            </a>
            {" · "}
            <a
              href="https://www.newsis.com/view/NISX20260220_0003520521"
              target="_blank"
              rel="noreferrer"
              className="text-action"
            >
              미수 사고 보도 ↗
            </a>
          </p>
        </Reveal>

        <Reveal bare className="lg:col-span-8">
          <div
            role="img"
            aria-label={`부산공동어시장 월별 위판액 ${months.length}개월 막대 차트. 2024년 6월 ${accident ? eok(accident.totalKrw) : ""}억 원.`}
            className="flex h-[46vh] min-h-[300px] items-end gap-[3px] border-b border-[#181520] sm:gap-2"
          >
            {months.map((m, i) => {
              const isAccident = m.month === ACCIDENT_MONTH;
              const isOutlier = outlier?.month === m.month;
              const pct = Math.max(
                0.8,
                Math.min(1, m.totalKrw / axisMax) * 88,
              );
              return (
                <div
                  key={m.month}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                >
                  <span
                    className={`mb-1.5 whitespace-nowrap text-[10px] leading-none ${
                      isAccident
                        ? "font-semibold text-[#ED544D]"
                        : isOutlier
                          ? "font-medium text-[#181520]"
                          : "hidden text-[#494B5C] lg:block"
                    }`}
                  >
                    {isAccident || isOutlier
                      ? eok(m.totalKrw, isOutlier ? 0 : 2)
                      : eok(m.totalKrw, 0)}
                  </span>
                  <div
                    className={`bar-fill w-full ${
                      isAccident ? "bg-[#ED544D]" : "bg-[#181520]"
                    }`}
                    style={
                      {
                        height: `${pct}%`,
                        "--bar-delay": `${i * 45}ms`,
                      } as React.CSSProperties
                    }
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex gap-[3px] sm:gap-2">
            {months.map((m) => {
              const [year, month] = m.month.split("-");
              const isAccident = m.month === ACCIDENT_MONTH;
              return (
                <div
                  key={m.month}
                  className={`min-w-0 flex-1 text-center text-[10px] leading-tight ${
                    isAccident ? "font-semibold text-[#ED544D]" : "text-[#494B5C]"
                  }`}
                >
                  <div>{Number(month)}</div>
                  <div className="h-3">
                    {month === "01" || isAccident ? `'${year.slice(2)}` : ""}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[#494B5C]">
            단위 억 원, 월별 위판액
            {outlier
              ? `. ${Number(outlier.month.split("-")[0])}년 ${Number(outlier.month.split("-")[1])}월은 ${eok(outlier.totalKrw)}억 원으로 축을 넘어 상단에서 잘라 표시했습니다.`
              : "."}
          </p>
        </Reveal>
      </div>
    </section>
  );
}
