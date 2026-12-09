"use client";

import React, { useState } from "react";
import { ArrowRight } from "lucide-react";

const ACCORDION_ITEMS = [
  {
    index: "01",
    title: "개인·연계·시장 3중 한도 게이트",
    tag: "Pre-Trade Enforcement",
    summary:
      "중도매인 1인(4억), 동일 자금주 연계 그룹, 어시장 총한도(88억)를 매수 체결 직전 온체인에서 동시 검증합니다.",
    details: [
      "개인 한도 초과 시 LineLimitExceeded(6000) 코드로 즉시 거절되어 초과 외상 자체가 장부에 생성되지 않습니다.",
      "타인 명의로 분할 매수하더라도 동일 자금주 그룹 누적 노출이 상한을 넘기면 GroupLimitExceeded(6001)로 차단합니다.",
      "연체 발생 시 해당 중도매인 한도는 즉시 동결(Frozen)되며, 동결 한도 거래는 LineFrozen(6005)으로 거부됩니다.",
    ],
  },
  {
    index: "02",
    title: "원자적 할인 선지급과 금고 불변식",
    tag: "Atomic Settlement",
    summary:
      "위판 낙찰 기록과 동시에 어시장 운영 계좌로 할인 선지급액(액면가 − 할인 수수료)이 원자적으로 이체됩니다.",
    details: [
      "선지급 누적액은 회차에 예치된 후순위+선순위 가용 재원(J+S)을 초과할 수 없습니다(SeriesCapacityExceeded 6011).",
      "만기 정산 시점까지 금고 잔액은 항상 회계상 현금 불변식(J + S - A + R)을 충족해야 정산이 통과됩니다.",
      "결제 토큰(dKRW)과 선순위 증권(srToken)은 확장 없는 순수 Token-2022(6 decimals) 규격만 허용합니다.",
    ],
  },
  {
    index: "03",
    title: "선·후순위 워터폴과 제로 더스트 상환",
    tag: "Senior / Junior Waterfall",
    summary:
      "어시장이 후순위 자기자본을 먼저 예치하고, 부도 발생 시 후순위가 손실을 우선 흡수한 뒤 선순위 원리금을 보전합니다.",
    details: [
      "선순위 목표액(S + 약정 이자 상한)을 최우선으로 배정하고, 잔여 현금만 후순위 정산금으로 반환합니다.",
      "기관투자자가 선순위 지분을 전량 상환 청구하면 srToken은 전량 소각되고 금고 잔액과 유통 지분은 모두 0으로 닫힙니다.",
      "만기 및 유예 기간이 블록 시각 기준으로 경과하기 전에는 조기 부도(6007)나 정산 전 인출(6006)이 원천 불가능합니다.",
    ],
  },
  {
    index: "04",
    title: "8개 물리 분리 역할 키와 독립 검증",
    tag: "Duty Separation",
    summary:
      "운영자·경매사·청산관리인·중도매인 A/B·투자자·토큰발행자·배포자 8개 키를 물리적으로 분리해 단일 키 독단을 배제합니다.",
    details: [
      "낙찰 기록은 경매사와 매수 중도매인의 공동 서명을 요구하며, 상환은 채권 소유 중도매인 본인 서명만 허용합니다.",
      "부도 처리와 만기 정산은 청산 관리인 서명으로 분리되며, 시험용 토큰 발행 권한은 격리된 faucet 키에만 부여됩니다.",
      "모든 Devnet 정상 E2E 및 R1–R8 위반 차단 트랜잭션은 탐색기 링크와 함께 실시간 RPC 상태로 독립 검증할 수 있습니다.",
    ],
  },
];

export function CreditSchematic() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section className="space-y-10">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <div className="noomo-micro text-[#494B5C]">
            PROTOCOL ARCHITECTURE // DETERMINISTIC LEDGER
          </div>
          <h2 className="mt-2 text-3xl font-medium leading-[1.06] tracking-[-0.025em] text-[#181520] sm:text-5xl">
            재량을 대체하는
            <br />
            4단계 온체인 강제 구조
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-[#231B35] lg:col-span-5">
          새벽 4시 30분 위판 현장에서 구두 관행 대신 온체인 한도 검증과
          선·후순위 워터폴 정산이 어떻게 작동하는지 항목별로 확인할 수 있습니다.
        </p>
      </div>

      {/* Hairline Accordion with Sibling Dimming */}
      <div className="noomo-dim-group border-t border-[#181520]">
        {ACCORDION_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.index}
              className="noomo-dim-row border-b border-[#181520]"
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                className="group flex w-full items-center justify-between gap-4 py-6 text-left sm:py-7"
                aria-expanded={isOpen}
              >
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-8">
                  <span className="font-mono-tech text-xs text-[#494B5C]">
                    {item.index}
                  </span>
                  <span className="text-xl font-medium tracking-[-0.015em] text-[#181520] sm:text-2xl">
                    {item.title}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <span className="noomo-micro hidden rounded-full border border-[#181520]/40 px-3 py-1 text-[11px] text-[#231B35] md:inline-block">
                    {item.tag}
                  </span>
                  <ArrowRight
                    className={`h-5 w-5 text-[#181520] transition-transform duration-300 ${
                      isOpen ? "rotate-90" : "group-hover:translate-x-1"
                    }`}
                  />
                </div>
              </button>

              {isOpen && (
                <div className="grid gap-6 pb-8 pl-0 sm:grid-cols-12 sm:pl-12">
                  <p className="text-sm font-medium leading-relaxed text-[#181520] sm:col-span-5 sm:text-base">
                    {item.summary}
                  </p>
                  <ul className="space-y-2.5 text-sm leading-relaxed text-[#231B35] sm:col-span-7">
                    {item.details.map((d) => (
                      <li
                        key={d}
                        className="border-l border-[#181520]/35 pl-3.5"
                      >
                        {d}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
