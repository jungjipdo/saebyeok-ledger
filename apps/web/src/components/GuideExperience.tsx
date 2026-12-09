"use client";

import React, { useState } from "react";
import { explorerTxUrl, sanitizeUiError } from "@/lib/format";
import { useWalkthroughData, type WalkProofSeed } from "./useWalkthroughData";
import { useTwoPhaseGuideRun } from "./useTwoPhaseGuideRun";

const n = (v: number) => v.toLocaleString("ko-KR");

interface Screen {
  question: string;
  headline: string;
  detail: string;
  alert: boolean;
  code?: string;
}

/**
 * One screen, one step, one button. Steps 1–4 read preloaded Devnet proofs
 * (instant), step 5 runs a fresh isolated round on Devnet.
 */
export function GuideExperience({
  initialProofs,
}: {
  initialProofs?: WalkProofSeed | null;
}) {
  const { steps, waterfall } = useWalkthroughData(initialProofs, {
    chain: false,
  });
  const live = useTwoPhaseGuideRun(14);
  const [index, setIndex] = useState(0);

  const screens: Screen[] = [
    {
      question: "새벽 경매가 시작됐습니다",
      headline: "정상 낙찰, 당일 선지급",
      detail:
        "중도매인 A가 2,000을 낙찰받았습니다. 개인·자금주 합산·시장 전체 한도를 모두 통과해 어선에 당일 대금이 나갑니다.",
      alert: false,
    },
    {
      question: "같은 자금주가 명의를 쪼개 더 사려 합니다",
      headline: "0.4초 만에 차단, 자금 이동 0원",
      detail:
        "개인 한도는 남아 있어도 같은 자금주 합산 한도를 넘으면 낙찰 자체가 거절됩니다.",
      alert: true,
      code: "GroupLimitExceeded",
    },
    {
      question: "15일 만기에 대금이 들어오지 않았습니다",
      headline: "계좌 즉시 동결",
      detail:
        "미납이 확정되는 순간 중도매인 B의 계좌가 동결되고, 동결 계좌의 추가 경매는 거절됩니다.",
      alert: true,
      code: "LineFrozen",
    },
    {
      question: "손실은 누가 먼저 떠안을까요",
      headline: `선순위 ${n(waterfall.seniorRecoveredKrw)} 전액 회수`,
      detail: `어시장 후순위가 손실 ${n(waterfall.juniorAbsorbedKrw)}를 먼저 흡수하고, 금고는 ${n(waterfall.finalVaultBalance)}원으로 마감됩니다.`,
      alert: false,
    },
  ];

  const isLiveScreen = index >= steps.length;
  const total = steps.length;

  const goNext = () => setIndex((v) => Math.min(v + 1, total - 1));
  const restart = () => setIndex(0);
  const startLive = () => {
    setIndex(total);
    if (!live.running) void live.run();
  };

  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-xl flex-col px-5 pb-8 pt-28 sm:pt-36">
      {/* Progress: text and one hairline */}
      <div>
        <div className="flex items-baseline justify-between text-sm text-[#494B5C]">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => setIndex((v) => (isLiveScreen ? total - 1 : v - 1))}
              disabled={live.running && isLiveScreen}
              className="text-action text-sm"
            >
              이전
            </button>
          ) : (
            <span>새벽 체험</span>
          )}
          <span className="font-mono-tech">
            {isLiveScreen ? "Devnet 실행" : `${index + 1} / ${total}`}
          </span>
        </div>
        <div className="mt-3 h-px w-full bg-[#181520]/20">
          <div
            className="h-px origin-left bg-[#181520] transition-transform duration-500"
            style={{
              transform: `scaleX(${isLiveScreen ? 1 : (index + 1) / total})`,
            }}
          />
        </div>
      </div>

      {isLiveScreen ? (
        <LiveRun live={live} onRestart={restart} />
      ) : (
        <>
          <div key={index} className="stage-in flex flex-1 flex-col justify-center py-10">
            <p className="text-base text-[#494B5C] sm:text-lg">
              {screens[index].question}
            </p>
            <h1
              className={`font-display mt-4 text-[clamp(2.25rem,7vw,3.75rem)] font-medium leading-[1.08] tracking-[-0.04em] ${
                screens[index].alert ? "text-[#9B1C1C]" : "text-[#181520]"
              }`}
            >
              {screens[index].headline}
            </h1>
            {screens[index].code && (
              <p className="font-mono-tech mt-3 text-sm font-medium text-[#9B1C1C]">
                {screens[index].code}
              </p>
            )}
            <p className="mt-6 text-base leading-relaxed text-[#231B35]">
              {screens[index].detail}
            </p>

            <dl className="mt-10 border-t border-[#181520]/25">
              {steps[index].metrics.map((m) => (
                <div
                  key={m.label}
                  className="flex items-baseline justify-between border-b border-[#181520]/25 py-3.5"
                >
                  <dt className="text-sm text-[#494B5C]">{m.label}</dt>
                  <dd className="font-display text-xl font-medium tracking-[-0.02em] text-[#181520]">
                    {m.value}
                  </dd>
                </div>
              ))}
            </dl>

            <ul className="mt-5 space-y-2">
              {steps[index].txs.map((tx) => (
                <li
                  key={tx.signature}
                  className="flex items-baseline justify-between gap-4 text-sm"
                >
                  <span className="text-[#494B5C]">
                    {tx.label}
                    {tx.slot ? (
                      <span className="font-mono-tech text-xs">
                        {"  "}슬롯 {tx.slot.toLocaleString("ko-KR")}
                      </span>
                    ) : null}
                  </span>
                  <a
                    href={explorerTxUrl(tx.signature, "devnet")}
                    target="_blank"
                    rel="noreferrer"
                    className="text-action shrink-0"
                  >
                    Explorer 확인 ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="action-bar">
            {index < total - 1 ? (
              <button type="button" onClick={goNext} className="btn-primary">
                {steps[index].cta}
              </button>
            ) : (
              <>
                <button type="button" onClick={startLive} className="btn-primary">
                  직접 새 회차 Devnet에 실행하기
                </button>
                <div className="mt-4 text-center">
                  <button type="button" onClick={restart} className="text-action text-sm">
                    처음부터 다시 보기
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function LiveRun({
  live,
  onRestart,
}: {
  live: ReturnType<typeof useTwoPhaseGuideRun>;
  onRestart: () => void;
}) {
  const { running, phaseLabel, countdownSecs, result } = live;
  const done = !running && result?.status === "COMPLETED";
  const failed =
    !running &&
    result !== null &&
    (result.status === "FAILED" || result.status === "PENDING_DEPLOY");
  const wf = result?.waterfall;

  const headline = done
    ? "새 회차가 정산까지 끝났습니다"
    : failed
      ? "실행을 마치지 못했습니다"
      : countdownSecs !== null
        ? `만기까지 ${countdownSecs}초`
        : "새 회차를 실행하고 있습니다";

  return (
    <>
      <div className="stage-in flex flex-1 flex-col py-10">
        <p className="text-base text-[#494B5C] sm:text-lg">
          다른 회차와 섞이지 않는 새 시장을 Solana Devnet에 만들어 처음부터
          끝까지 실행합니다
        </p>
        <h1
          className={`font-display mt-4 text-[clamp(2.25rem,7vw,3.75rem)] font-medium leading-[1.08] tracking-[-0.04em] ${
            failed ? "text-[#9B1C1C]" : "text-[#181520]"
          }`}
          aria-live="polite"
        >
          {headline}
        </h1>
        {running && phaseLabel && (
          <p className="mt-4 text-base text-[#231B35]">{phaseLabel}</p>
        )}
        {failed && (
          <p className="mt-4 text-base text-[#9B1C1C]">
            {sanitizeUiError(result?.error)}
          </p>
        )}

        {done && wf && (
          <dl className="mt-8 border-t border-[#181520]/25">
            {[
              ["후순위 손실 흡수", n(wf.juniorAbsorbedKrw)],
              ["선순위 회수", n(wf.seniorRecoveredKrw)],
              ["최종 금고", `${n(wf.finalVaultBalance)}원`],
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
        )}

        {result && result.steps.length > 0 && (
          <ol className="mt-8 border-t border-[#181520]/25">
            {result.steps.map((s) => {
              const blocked = s.outcome === "EXPECTED_REVERT";
              return (
                <li
                  key={`${s.stepNumber}-${s.signature}`}
                  className="flex items-baseline justify-between gap-4 border-b border-[#181520]/25 py-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-mono-tech mr-3 text-xs text-[#494B5C]">
                      {String(s.stepNumber).padStart(2, "0")}
                    </span>
                    <span className="text-[#181520]">{s.titleKo}</span>
                    <span
                      className={`ml-2 text-xs font-medium ${
                        blocked ? "text-[#9B1C1C]" : "text-[#494B5C]"
                      }`}
                    >
                      {blocked ? `차단 ${s.errorCode ?? ""}` : "확정"}
                    </span>
                  </span>
                  <a
                    href={s.explorerUrl || explorerTxUrl(s.signature, "devnet")}
                    target="_blank"
                    rel="noreferrer"
                    className="text-action shrink-0"
                  >
                    <span className="font-mono-tech text-xs">
                      {s.signature.slice(0, 6)}
                    </span>{" "}
                    ↗
                  </a>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="action-bar">
        {running ? (
          <button type="button" disabled className="btn-primary">
            Devnet에서 실행 중
          </button>
        ) : failed ? (
          <button type="button" onClick={() => void live.run()} className="btn-primary">
            다시 실행하기
          </button>
        ) : (
          <button type="button" onClick={onRestart} className="btn-primary">
            처음부터 다시 보기
          </button>
        )}
      </div>
    </>
  );
}
