import React from "react";
import type { BcfmDataset } from "@/lib/types";
import { formatEok } from "@/lib/format";
import { Reveal } from "./Reveal";

const ACCIDENT_MONTH = "2024-06";
const EOK = 100_000_000;
const NEWS_URL = "https://www.newsis.com/view/NISX20260220_0003520521";

const eok = (krw: number, digits = 2) =>
  (krw / EOK).toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

const tons = (kg: number) =>
  (kg / 1000).toLocaleString("ko-KR", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });

/**
 * Pangram-style gallery card bar chart of the public monthly auction totals.
 * Flat #EDEDED card, black bars, the accident month is the only vermilion column.
 * Styles live in `components/landing/landing.css` under `.pp-landing .pp-chart`.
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
  const totalWeightKg = months.reduce((sum, m) => sum + m.weightKg, 0);

  const stats: [string, string][] = [
    ["2024년 경매 금액", formatEok(data.source.total2024Krw, 0)],
    ["2025년 1–9월 경매 금액", formatEok(data.source.total2025JanSepKrw, 0)],
    ["누적 거래 물량", `${tons(totalWeightKg)}톤`],
    ["검산한 경매 기록", `${data.source.cleanRowCount.toLocaleString("ko-KR")}건`],
  ];

  return (
    <div
      className="pp-chart"
      data-months={months.length}
      data-accident-month={ACCIDENT_MONTH}
      data-total-weight-kg={totalWeightKg}
    >
      <Reveal className="pp-chart-side">
        {accident && (
          <div className="pp-chart-accident">
            <div className="pp-chart-kicker">2024년 6월, 미수 사고가 보도된 달</div>
            <div className="pp-chart-big tabular-nums">{eok(accident.totalKrw)}억</div>
            <p>
              한 달 경매 금액이 {eok(accident.totalKrw)}억 원이던 달에 약 20억 원의 외상이
              회수되지 못했습니다.
            </p>
          </div>
        )}

        <dl className="pp-chart-stats">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="pp-chart-sources">
          <span>출처</span>
          <a href={data.source.portalUrl} target="_blank" rel="noreferrer">
            공공데이터포털 부산공동어시장 경매 정보 ↗
          </a>
          <a href={NEWS_URL} target="_blank" rel="noreferrer">
            미수 사고 보도 ↗
          </a>
        </div>
      </Reveal>

      <Reveal bare className="pp-chart-main">
        <div
          role="img"
          aria-label={`부산공동어시장 월별 경매 금액 ${months.length}개월 막대 차트. 2024년 6월 ${accident ? eok(accident.totalKrw) : ""}억 원.`}
          className="pp-chart-bars"
        >
          {months.map((m, i) => {
            const isAccident = m.month === ACCIDENT_MONTH;
            const isOutlier = outlier?.month === m.month;
            const pct = Math.max(0.8, Math.min(1, m.totalKrw / axisMax) * 88);
            return (
              <div
                key={m.month}
                className={`pp-chart-col ${isAccident ? "is-accident" : ""} ${isOutlier ? "is-outlier" : ""}`}
                data-month={m.month}
                data-total-krw={m.totalKrw}
                data-weight-kg={m.weightKg}
                data-lots={m.lots}
              >
                <span className="pp-chart-value tabular-nums">
                  {isAccident || isOutlier
                    ? eok(m.totalKrw, isOutlier ? 0 : 2)
                    : eok(m.totalKrw, 0)}
                </span>
                <div
                  className="bar-fill pp-chart-bar"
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

        <div className="pp-chart-axis">
          {months.map((m, idx) => {
            const [year, month] = m.month.split("-");
            const isAccident = m.month === ACCIDENT_MONTH;
            const isMajor =
              isAccident ||
              month === "01" ||
              month === "03" ||
              month === "09" ||
              month === "12" ||
              idx === 0 ||
              idx === months.length - 1;
            return (
              <div
                key={m.month}
                className={`${isAccident ? "is-accident" : ""} ${isMajor ? "is-major" : ""}`.trim()}
              >
                <div className="tabular-nums">{Number(month)}</div>
                <div className="pp-chart-year tabular-nums">
                  {month === "01" || isAccident || idx === 0 ? `'${year.slice(2)}` : ""}
                </div>
              </div>
            );
          })}
        </div>

        <p className="pp-chart-note">
          단위 억 원, 월별 경매 금액
          {outlier
            ? `. ${Number(outlier.month.split("-")[0])}년 ${Number(outlier.month.split("-")[1])}월은 ${eok(outlier.totalKrw)}억 원으로 축을 넘어 상단에서 잘라 표시했습니다.`
            : "."}
        </p>
      </Reveal>
    </div>
  );
}
