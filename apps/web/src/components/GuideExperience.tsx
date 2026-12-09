"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type {
  DeploymentManifest,
  DevnetProofsManifest,
  RoleKeyInfo,
} from "@/lib/types";
import {
  explorerAddressUrl,
  explorerTxUrl,
  formatKrw,
  sanitizeUiError,
  shortenPubkey,
} from "@/lib/format";
import { NoomoButton } from "./NoomoButton";
import { CreditGateVisualizer } from "./CreditGateVisualizer";
import { sortRevertProofs, useTwoPhaseGuideRun } from "./useTwoPhaseGuideRun";

interface ProofsApiPayload {
  status: "VERIFIED" | "UNVERIFIED" | "PENDING_DEPLOY";
  deployment: DeploymentManifest | null;
  proofs: DevnetProofsManifest | null;
  roles: RoleKeyInfo[];
  rpcVerifiedAt: string | null;
  rpcError?: string | null;
  message?: string;
}

const REPLAY_STAGES = [
  {
    chip: "04:32",
    lot: "04:32 KST · 1차 위판",
    tag: "재구성 시나리오 가정",
    desc: "중도매인 A 갈고등어 낙찰 (2.0억 원)",
    legacyExposure: 2,
    dawnExposure: 2,
    dawnStatus: "승인 · 외상 채권 기록 (2억 / 4억)",
    blocked: false,
  },
  {
    chip: "04:55",
    lot: "04:55 KST · 2차 위판",
    tag: "재구성 시나리오 가정",
    desc: "중도매인 A 방어류·살오징어 추가 낙찰 (2.0억 원)",
    legacyExposure: 4,
    dawnExposure: 4,
    dawnStatus: "승인 · 개인 한도 상한 도달 (4억 / 4억)",
    blocked: false,
  },
  {
    chip: "05:18",
    lot: "05:18 KST · 3차 위판",
    tag: "재구성 시나리오 가정 (20억 미수 보도 규모 반영)",
    desc: "중도매인 A 한도 초과 물량 추가 매수 시도 (+8.0억 원)",
    legacyExposure: 12,
    dawnExposure: 4,
    dawnStatus: "차단 · 개인 외상 한도 초과 (LineLimitExceeded 6000)",
    blocked: true,
  },
  {
    chip: "05:40",
    lot: "05:40 KST · 우회 분할 매수",
    tag: "재구성 시나리오 가정 (연계 한도 차단 모델)",
    desc: "동일 자금주 소속 중도매인 B 명의 우회 매수 시도 (+8.0억 원)",
    legacyExposure: 20,
    dawnExposure: 4,
    dawnStatus: "차단 · 연계 한도(동일 자금주) 합산 초과 (GroupLimitExceeded 6001)",
    blocked: true,
  },
];

const CANONICAL_REVERT_INVARIANTS = [
  {
    id: "R1",
    code: "LineLimitExceeded",
    customCode: 6000,
    titleKo: "개인 외상 한도 초과 차단",
    detailKo: "중도매인 1인 누적 노출이 승인 한도(4억)를 초과하면 즉시 거부",
  },
  {
    id: "R2",
    code: "GroupLimitExceeded",
    customCode: 6001,
    titleKo: "연계 한도(동일 자금주) 초과 차단",
    detailKo: "개인 한도 내라도 동일 자금주 합산 한도를 넘기면 즉시 거부",
  },
  {
    id: "R3",
    code: "BuyerMismatch",
    customCode: 6003,
    titleKo: "위판 매수자-라인 당사자 불일치 차단",
    detailKo: "타인이 자신의 서명으로 다른 중도매인 한도에 위판 기록 시 거부",
  },
  {
    id: "R4",
    code: "LineFrozen",
    customCode: 6005,
    titleKo: "연체 동결 한도 거래 차단",
    detailKo: "부도 처리로 동결된 외상 한도에서는 신규 위판 채권 발행 불가",
  },
  {
    id: "R5",
    code: "NotYetDefaultable",
    customCode: 6007,
    titleKo: "만기·유예 경과 전 조기 부도 차단",
    detailKo: "온체인 블록 시각이 회차 만기+유예 경과 전 부도 선언 거부",
  },
  {
    id: "R6",
    code: "SeriesCapacityExceeded",
    customCode: 6011,
    titleKo: "회차 선지급 재원(J+S) 초과 차단",
    detailKo: "회차에 예치된 후순위+선순위 가용 재원을 초과한 선지급 거부",
  },
  {
    id: "R7",
    code: "RepayExceedsOutstanding",
    customCode: 6010,
    titleKo: "미상환 잔액 초과 상환 차단",
    detailKo: "미상환 채권 잔액보다 큰 금액의 초과 상환 트랜잭션 거부",
  },
  {
    id: "R8",
    code: "SeriesNotSettled",
    customCode: 6006,
    titleKo: "정산 확정 전 선순위 조기 상환 차단",
    detailKo: "새벽 회차 정산 완료 전 투자자 임의 금고 인출 시도 차단",
  },
];

export function GuideExperience() {
  const [proofData, setProofData] = useState<ProofsApiPayload | null>(null);
  const [loadingProofs, setLoadingProofs] = useState(true);
  const [verifyingRpc, setVerifyingRpc] = useState(false);

  const [replayStep, setReplayStep] = useState(3);
  const {
    running: runningLive,
    phaseLabel,
    countdownSecs,
    result: liveResult,
    run: handleRunLiveGuide,
  } = useTwoPhaseGuideRun(14);
  const [qrMode, setQrMode] = useState<"mobile" | "program">("mobile");
  const [originUrl, setOriginUrl] = useState(
    "https://saebyeok-ledger.local/mobile",
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(`${window.location.origin}/mobile`);
    }
  }, []);

  const fetchProofs = useCallback(async (isManualReverify = false) => {
    if (isManualReverify) setVerifyingRpc(true);
    else setLoadingProofs(true);
    try {
      const res = await fetch("/api/proofs", { cache: "no-store" });
      const json = (await res.json()) as ProofsApiPayload;
      setProofData(json);
    } catch {
      setProofData(null);
    } finally {
      setLoadingProofs(false);
      setVerifyingRpc(false);
    }
  }, []);

  useEffect(() => {
    fetchProofs(false);
  }, [fetchProofs]);

  const currentStage = REPLAY_STAGES[replayStep];
  const normalE2E = proofData?.proofs?.normalE2E ?? [];
  const sortedReverts = sortRevertProofs(proofData?.proofs?.revertProofs ?? []);

  const verifiedWaterfall =
    liveResult?.status === "COMPLETED" && liveResult.waterfall
      ? {
          seedTag: liveResult.waterfall.seedTag ?? liveResult.seedTag,
          settlementSignature: liveResult.waterfall.settlementSignature,
          juniorDepositKrw: liveResult.waterfall.juniorDepositKrw,
          seniorPrincipalKrw: liveResult.waterfall.seniorPrincipalKrw,
          seniorCouponKrw: liveResult.waterfall.seniorCouponKrw,
          seniorRecoveredKrw: liveResult.waterfall.seniorRecoveredKrw,
          juniorPayoutKrw: liveResult.waterfall.juniorPayoutKrw,
          juniorAbsorbedKrw: liveResult.waterfall.juniorAbsorbedKrw,
          finalVaultBalance: liveResult.waterfall.finalVaultBalance,
          finalSeniorSupply: liveResult.waterfall.finalSeniorSupply ?? 0,
        }
      : proofData?.status === "VERIFIED" && proofData.proofs?.waterfallSummary
        ? {
            seedTag:
              proofData.proofs.waterfallSummary.seedTag ??
              proofData.proofs.guideSeedTag ??
              "guide-canonical",
            settlementSignature:
              proofData.proofs.waterfallSummary.settlementSignature ??
              proofData.proofs.settlementTxSignature,
            juniorDepositKrw:
              proofData.proofs.waterfallSummary.juniorDepositKrw,
            seniorPrincipalKrw:
              proofData.proofs.waterfallSummary.seniorPrincipalKrw,
            seniorCouponKrw:
              proofData.proofs.waterfallSummary.seniorCouponKrw,
            seniorRecoveredKrw:
              proofData.proofs.waterfallSummary.seniorRecoveredKrw,
            juniorAbsorbedKrw:
              proofData.proofs.waterfallSummary.juniorAbsorbedKrw,
            finalVaultBalance:
              proofData.proofs.waterfallSummary.finalVaultBalance,
            finalSeniorSupply:
              proofData.proofs.waterfallSummary.finalSeniorSupply,
          }
        : null;

  const qrValue =
    qrMode === "program" && proofData?.deployment?.programId
      ? explorerAddressUrl(proofData.deployment.programId, "devnet")
      : originUrl;

  return (
    <div className="mx-auto max-w-7xl px-5 pb-28 pt-28 sm:px-10 sm:pt-36">
      {/* Editorial Hero Header */}
      <section className="space-y-8 border-b border-[#181520] pb-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="noomo-micro text-[#494B5C]">
            ROUTE 02 // SETTLEMENT ARCHITECTURE & LIVE VERIFICATION WORKFLOW
          </span>
          <span className="noomo-micro rounded-full border border-[#181520] px-3.5 py-1 text-[#181520]">
            ISOLATED SEED (guide-*)
          </span>
        </div>

        <h1 className="font-display text-[clamp(2.4rem,5.4vw,5rem)] font-medium leading-[1.03] tracking-[-0.03em] text-[#181520]">
          위판·정산 아키텍처 및
          <br />
          실시간 검증 워크플로우
        </h1>

        <p className="max-w-2xl text-sm leading-relaxed text-[#231B35] sm:text-base">
          실무 콘솔 원장과 분리된 전용 시드(guide-*)에서 사건 재구성, 5단계
          한도 판정, 2단계 Solana Devnet 전 과정 실행, R1–R8 차단 증명을
          실시간 검증합니다.
        </p>
      </section>

      {/* 01 // Factual vs Modeling Editorial Split */}
      <section id="timeline" className="scroll-mt-28 space-y-10 py-20">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="noomo-micro text-[#494B5C]">
              01 // PUBLIC NEWS & DATA RECONSTRUCTION
            </div>
            <h2 className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#181520] sm:text-4xl">
              보도 사실과 설계 해석의 분리
            </h2>
          </div>
          <span className="noomo-micro w-fit rounded-full border border-[#181520] px-3.5 py-1 text-[#181520]">
            비식별화 · 직접 출처 명시
          </span>
        </div>

        <div className="grid gap-8 border-t border-[#181520] pt-8 md:grid-cols-3">
          <div className="space-y-3 border-b border-[#181520]/20 pb-6 md:border-b-0 md:border-r md:pr-6">
            <span className="noomo-micro inline-block rounded-full border border-[#181520] px-3 py-0.5 text-[11px] font-medium text-[#181520]">
              보도 사실
            </span>
            <div className="font-mono-tech text-sm font-semibold text-[#181520]">
              2024년 6월 · 약 20억 원 미수 보도
            </div>
            <p className="text-sm leading-relaxed text-[#231B35]">
              공공데이터(15130234) 기준 2024년 6월 추적 품목 월 위판액은 28.25억
              원입니다. 같은 시기 부산공동어시장 위판 대금 약 20억 원 규모의
              미수 사건이 언론에 보도되었습니다.
            </p>
          </div>

          <div className="space-y-3 border-b border-[#181520]/20 pb-6 md:border-b-0 md:border-r md:pr-6">
            <span className="noomo-micro inline-block rounded-full border border-[#ED544D] px-3 py-0.5 text-[11px] font-medium text-[#ED544D]">
              재구성 가정 / 설계 해석
            </span>
            <div className="font-mono-tech text-sm font-semibold text-[#181520]">
              재량 승인 & 분할 매수 누적 모델
            </div>
            <p className="text-sm leading-relaxed text-[#231B35]">
              개별 한도와 동일 자금주 합산 통제가 원장 수준에서 사전 강제되지
              않아 재량 승인이나 타인 명의 분할 매수가 누적될 수 있고, 사후
              형사 절차만으로는 사전 차단이 어렵다는 설계 해석을 반영했습니다.
            </p>
          </div>

          <div className="space-y-3">
            <span className="noomo-micro inline-block rounded-full border border-[#181520] px-3 py-0.5 text-[11px] font-medium text-[#181520]">
              보도 사실
            </span>
            <div className="font-mono-tech text-sm font-semibold text-[#181520]">
              2026년 2월 · 1심 무죄 판결 보도
            </div>
            <p className="text-sm leading-relaxed text-[#231B35]">
              2026년 2월 해당 부산공동어시장 미수 사건 관련 형사 재판에서 1심
              무죄 판결이 선고되었다고 보도되었습니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 border-t border-[#181520]/20 pt-4 text-xs text-[#231B35]">
          <span className="noomo-micro text-[#494B5C]">DIRECT SOURCES:</span>
          <a
            href="https://www.data.go.kr/data/15130234/fileData.do"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#181520] underline underline-offset-4 hover:opacity-70"
          >
            <span>공공데이터포털(15130234)</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="https://www.newsis.com/view/NISX20260220_0003520521"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#181520] underline underline-offset-4 hover:opacity-70"
          >
            <span>뉴시스 보도 원문 (2026.02.20)</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </section>

      {/* 02 // Same-Dawn Replay + 5-Stage Gate + 2-Phase Live Devnet Execution */}
      <section
        id="live-run"
        className="scroll-mt-28 space-y-10 border-t border-[#181520] py-20"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="noomo-micro text-[#494B5C]">
              02 // SAME-DAWN REPLAY & 2-PHASE DEVNET EXECUTION
            </div>
            <h2 className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#181520] sm:text-4xl">
              같은 새벽, 새벽장부가 있었다면
            </h2>
          </div>

          <NoomoButton onClick={handleRunLiveGuide} disabled={runningLive}>
            {runningLive ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {countdownSecs !== null
                    ? `만기·유예 대기 (${countdownSecs}s) · 정산 중...`
                    : "Devnet 실행 중..."}
                </span>
              </>
            ) : (
              <span>새 회차 실시간 실행 (Solana Devnet) →</span>
            )}
          </NoomoButton>
        </div>

        {/* 5-Stage Credit Gate Visualizer */}
        <div className="noomo-slab space-y-4 p-6 sm:p-8">
          <div className="noomo-micro text-[#494B5C]">
            SHORT-CIRCUITING 5-STAGE CREDIT GATE
          </div>
          <CreditGateVisualizer
            normalE2E={normalE2E}
            revertProofs={sortedReverts}
          />
        </div>

        {/* Capsule Step Switcher */}
        <div className="flex flex-wrap gap-2">
          {REPLAY_STAGES.map((stage, idx) => (
            <button
              key={stage.lot}
              type="button"
              onClick={() => setReplayStep(idx)}
              className={`rounded-full border border-[#181520] px-4 py-1.5 font-mono-tech text-xs font-medium transition-colors ${
                replayStep === idx
                  ? "bg-[#181520] text-white"
                  : "bg-transparent text-[#181520] hover:bg-[#181520]/10"
              }`}
            >
              {stage.chip} · {idx < 2 ? "정상" : "초과 차단"}
            </button>
          ))}
        </div>

        <div className="noomo-slab p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[#181520]/20 pb-4">
            <div>
              <span className="font-mono-tech text-xs text-[#494B5C]">
                {currentStage.lot}
              </span>
              <div className="mt-1 text-lg font-medium text-[#181520]">
                {currentStage.desc}
              </div>
            </div>
            <span className="noomo-micro rounded-full border border-[#181520] px-3 py-1 text-[10px] text-[#181520]">
              {currentStage.tag}
            </span>
          </div>

          <div className="grid gap-8 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="noomo-micro font-medium text-[#ED544D]">
                  LEGACY DISCRETIONARY FLOW
                </span>
                <span className="font-mono-tech text-base font-semibold text-[#ED544D]">
                  관행 외상 {currentStage.legacyExposure}억 / 20억
                </span>
              </div>
              <div className="h-3 w-full bg-[#181520]/10">
                <div
                  style={{
                    width: `${(currentStage.legacyExposure / 20) * 100}%`,
                  }}
                  className="h-full bg-[#ED544D] transition-all duration-300"
                />
              </div>
              <p className="text-xs leading-relaxed text-[#231B35]">
                {currentStage.legacyExposure > 4
                  ? "재량 승인 및 타인 명의 분할 매수로 미수 노출이 20억 원까지 누적됩니다."
                  : "초기 위판 구간으로 아직 한도 초과 전 상태입니다."}
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="noomo-micro font-medium text-[#181520]">
                  DAWNLEDGER DETERMINISTIC GATE
                </span>
                <span className="font-mono-tech text-base font-semibold text-[#181520]">
                  새벽장부 차단 {currentStage.dawnExposure}억 / 4억 상한
                </span>
              </div>
              <div className="h-3 w-full bg-[#181520]/10">
                <div
                  style={{
                    width: `${(currentStage.dawnExposure / 20) * 100}%`,
                  }}
                  className="h-full bg-[#181520] transition-all duration-300"
                />
              </div>
              <p
                className={`text-xs font-medium ${
                  currentStage.blocked ? "text-[#ED544D]" : "text-[#181520]"
                }`}
              >
                {currentStage.dawnStatus}
              </p>
            </div>
          </div>
        </div>

        {/* 2-Phase Live Devnet Execution Output */}
        {(phaseLabel || liveResult) && (
          <div className="noomo-slab-dense border border-[#181520] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#181520] pb-4">
              <div>
                <div className="noomo-micro text-[#494B5C]">
                  ACCELERATED CLOCK RUN // {liveResult?.seedTag ?? "INITIALIZING"}
                </div>
                <div className="mt-1 text-base font-semibold text-[#181520]">
                  가속 시간 회차 · 실제 온체인 블록 시각 검증 (만기{" "}
                  {liveResult?.tenorSecs ?? 14}초)
                </div>
              </div>
              {liveResult && (
                <span
                  className={`noomo-micro rounded-full px-3.5 py-1 text-[11px] font-medium ${
                    liveResult.status === "COMPLETED" ||
                    liveResult.status === "PHASE1_DONE"
                      ? "bg-[#181520] text-white"
                      : "border border-[#ED544D] text-[#ED544D]"
                  }`}
                >
                  {liveResult.status}
                </span>
              )}
            </div>

            {phaseLabel && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-l-2 border-[#181520] bg-white/70 px-4 py-3 text-xs font-medium text-[#181520]">
                <span>{phaseLabel}</span>
                {countdownSecs !== null && (
                  <span className="font-mono-tech font-semibold">
                    {countdownSecs}초 남음
                  </span>
                )}
              </div>
            )}

            {liveResult?.error && (
              <div className="mt-4 border-l-2 border-[#ED544D] bg-[#ED544D]/10 p-4 text-xs text-[#181520]">
                <div className="font-semibold text-[#ED544D]">
                  실행 상태: {liveResult.status}
                </div>
                <p className="mt-1 text-[#231B35]">
                  {sanitizeUiError(liveResult.error)}
                </p>
              </div>
            )}

            {liveResult && liveResult.steps.length > 0 && (
              <div className="noomo-dim-group mt-4 border-t border-[#181520]/20">
                {liveResult.steps.map((step) => (
                  <div
                    key={`${step.id}-${step.stepNumber}`}
                    className="noomo-dim-row flex flex-col gap-2 border-b border-[#181520]/20 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-[11px] text-[#494B5C]">
                          {String(step.stepNumber).padStart(2, "0")}
                        </span>
                        <span className="font-medium text-[#181520]">
                          {step.titleKo}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] ${
                            step.outcome === "EXPECTED_REVERT"
                              ? "border border-[#ED544D] text-[#ED544D]"
                              : "bg-[#181520] text-white"
                          }`}
                        >
                          {step.errorCode || step.confirmationStatus}
                        </span>
                      </div>
                      <div className="font-mono-tech text-[11px] text-[#494B5C]">
                        서명: {step.roleLabelKo} (
                        {shortenPubkey(step.signerPubkey, 5, 5)})
                      </div>
                    </div>

                    <a
                      href={explorerTxUrl(step.signature, "devnet")}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-mono-tech text-xs font-medium text-[#181520] underline underline-offset-4 hover:opacity-70"
                    >
                      <span>{shortenPubkey(step.signature, 6, 6)}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 03 // Frosted Waterfall Slabs Over Giant 0 dKRW Backdrop */}
      <section
        id="waterfall"
        className="relative scroll-mt-28 overflow-hidden border-t border-[#181520] py-20"
      >
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="noomo-micro text-[#494B5C]">
              03 // WATERFALL RECOVERY
            </div>
            <h2 className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#181520] sm:text-4xl">
              후순위 손실 흡수 후 선순위 100% 회수
            </h2>
          </div>

          {verifiedWaterfall ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-[#181520] px-3.5 py-1 font-mono-tech text-[11px] text-white">
                VERIFIED · {verifiedWaterfall.seedTag}
              </span>
              {verifiedWaterfall.settlementSignature && (
                <a
                  href={explorerTxUrl(
                    verifiedWaterfall.settlementSignature,
                    "devnet",
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[#181520] px-3 py-1 font-mono-tech text-[11px] text-[#181520] hover:bg-[#181520] hover:text-white"
                >
                  <span>
                    정산 tx{" "}
                    {shortenPubkey(verifiedWaterfall.settlementSignature, 5, 5)}
                  </span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ) : (
            <span className="noomo-micro w-fit rounded-full border border-[#181520] px-3.5 py-1 text-[11px] text-[#181520]">
              설계 목표 (검증된 정산 tx 대기 중)
            </span>
          )}
        </div>

        <div
          aria-hidden="true"
          className="font-display pointer-events-none select-none text-center text-[17vw] font-medium leading-none tracking-[-0.04em] text-[#181520]/[0.06] sm:text-[13vw]"
        >
          0 dKRW
        </div>

        <div className="noomo-slab relative -mt-6 grid gap-6 p-6 sm:-mt-14 sm:p-8 md:grid-cols-3">
          <div className="space-y-2 border-b border-[#181520]/20 pb-5 md:border-b-0 md:border-r md:pr-6">
            <div className="noomo-micro text-[#494B5C]">
              STEP 01 · JUNIOR ABSORPTION
            </div>
            <div className="font-mono-tech text-2xl font-medium text-[#181520]">
              {verifiedWaterfall?.juniorDepositKrw !== undefined
                ? `${formatKrw(verifiedWaterfall.juniorDepositKrw).replace("원", "")} dKRW 예치`
                : "후순위 예치금 1차 손실 흡수 (설계)"}
            </div>
            {verifiedWaterfall?.juniorAbsorbedKrw !== undefined && (
              <div className="font-mono-tech text-xs font-medium text-[#ED544D]">
                실측 후순위 손실 흡수:{" "}
                {verifiedWaterfall.juniorAbsorbedKrw.toLocaleString("ko-KR")}{" "}
                dKRW
              </div>
            )}
            <p className="text-xs leading-relaxed text-[#231B35]">
              미수 부도가 발생하면 어시장이 먼저 예치한 후순위 자기자본에서
              손실을 최우선으로 차감합니다.
            </p>
          </div>

          <div className="space-y-2 border-b border-[#181520]/20 pb-5 md:border-b-0 md:border-r md:pr-6">
            <div className="noomo-micro text-[#494B5C]">
              STEP 02 · SENIOR RECOVERY
            </div>
            <div className="font-mono-tech text-xl font-medium text-[#181520] sm:text-2xl">
              {verifiedWaterfall?.seniorRecoveredKrw !== undefined &&
              verifiedWaterfall?.seniorPrincipalKrw !== undefined
                ? `${verifiedWaterfall.seniorPrincipalKrw.toLocaleString("ko-KR")} dKRW 청약 → ${verifiedWaterfall.seniorRecoveredKrw.toLocaleString("ko-KR")} dKRW 전액 회수 (+${(verifiedWaterfall.seniorCouponKrw ?? 0).toLocaleString("ko-KR")} 쿠폰)`
                : "선순위 원금 + 쿠폰 우선 상환 (설계)"}
            </div>
            <p className="text-xs leading-relaxed text-[#231B35]">
              후순위 완충재에서 보전된 현금으로 기관투자자 선순위 원금과 약정
              이자를 만기 정산 시 우선 배정합니다.
            </p>
          </div>

          <div className="space-y-2">
            <div className="noomo-micro text-[#494B5C]">
              STEP 03 · ZERO DUST CLOSURE
            </div>
            <div className="font-mono-tech text-2xl font-medium text-[#181520]">
              {verifiedWaterfall?.finalVaultBalance !== undefined
                ? `Vault ${verifiedWaterfall.finalVaultBalance} · Supply ${verifiedWaterfall.finalSeniorSupply ?? 0}`
                : "금고 0 · 공급량 0 마감 목표"}
            </div>
            <p className="text-xs leading-relaxed text-[#231B35]">
              전액 상환 및 선순위 증권 소각이 끝나면 회차 금고 잔액과 유통
              지분이 모두 0으로 종결됩니다.
            </p>
          </div>
        </div>
      </section>

      {/* 04 // Sorted R1 -> R8 Proofs Hairline Directory */}
      <section
        id="proofs"
        className="scroll-mt-28 space-y-8 border-t border-[#181520] py-20"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="noomo-micro text-[#494B5C]">
              04 // DEVNET VERIFIED PROOFS · R1 → R8 & E2E
            </div>
            <h2 className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#181520] sm:text-4xl">
              온체인 위반 차단 증명 디렉터리
            </h2>
          </div>

          <button
            type="button"
            onClick={() => fetchProofs(true)}
            disabled={verifyingRpc}
            className="noomo-micro inline-flex h-[38px] w-fit items-center gap-2 rounded-full border border-[#181520] px-4 font-medium text-[#181520] transition-colors hover:bg-[#181520] hover:text-white disabled:opacity-45"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${verifyingRpc ? "animate-spin" : ""}`}
            />
            <span>실시간 RPC 재검증</span>
          </button>
        </div>

        {loadingProofs ? (
          <div className="flex items-center gap-2 py-6 text-xs text-[#231B35]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Solana Devnet RPC에서 증명을 대조하고 있습니다...</span>
          </div>
        ) : proofData?.proofs ? (
          <div className="space-y-12">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#181520]/20 pb-3 text-xs">
              <span className="font-mono-tech text-[#231B35]">
                {proofData.rpcError
                  ? `RPC 대조 실패: ${sanitizeUiError(proofData.rpcError)}`
                  : `GENESIS VERIFIED · CHECKED AT ${proofData.rpcVerifiedAt ?? "N/A"}`}
              </span>
              <span
                className={`noomo-micro rounded-full px-3 py-0.5 text-[10px] font-medium ${
                  proofData.status === "VERIFIED"
                    ? "bg-[#181520] text-white"
                    : "border border-[#ED544D] text-[#ED544D]"
                }`}
              >
                {proofData.status}
              </span>
            </div>

            <div>
              <div className="noomo-micro mb-3 text-[#494B5C]">
                R1 → R8 ON-CHAIN REVERT PROOFS ({sortedReverts.length})
              </div>
              <div className="noomo-dim-group border-t border-[#181520]">
                {sortedReverts.map((rv) => (
                  <div
                    key={rv.id}
                    className="noomo-dim-row flex flex-col gap-3 border-b border-[#181520] py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-6">
                      <span className="font-mono-tech text-xs font-semibold text-[#181520]">
                        {rv.id}
                      </span>
                      <span className="text-base font-medium text-[#181520]">
                        {rv.labelKo}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono-tech text-xs font-medium text-[#ED544D]">
                        Custom {rv.actualCode ?? rv.expectedCode ?? "—"} ·{" "}
                        {rv.actualError || rv.expectedError}
                      </span>
                      {rv.slot && (
                        <span className="font-mono-tech text-[11px] text-[#494B5C]">
                          Slot #{rv.slot.toLocaleString("ko-KR")}
                        </span>
                      )}
                      <span
                        className={`noomo-micro rounded-full px-2.5 py-0.5 text-[10px] ${
                          rv.rpcVerified
                            ? "bg-[#181520] text-white"
                            : "border border-[#ED544D] text-[#ED544D]"
                        }`}
                      >
                        {rv.rpcVerified ? "VERIFIED" : rv.rpcStatus}
                      </span>
                      <a
                        href={explorerTxUrl(rv.signature, "devnet")}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono-tech inline-flex items-center gap-1 text-xs text-[#181520] underline underline-offset-4 hover:opacity-70"
                      >
                        <span>{shortenPubkey(rv.signature, 6, 5)} ↗</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="noomo-micro mb-3 text-[#494B5C]">
                CANONICAL E2E TRANSACTIONS ({normalE2E.length})
              </div>
              <div className="noomo-dim-group border-t border-[#181520]">
                {normalE2E.map((tx) => (
                  <div
                    key={tx.id}
                    className="noomo-dim-row flex flex-col gap-2 border-b border-[#181520]/30 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-medium text-[#181520]">
                        {tx.labelKo}
                      </span>
                      <span className="font-mono-tech text-[11px] text-[#494B5C]">
                        {tx.role || "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`noomo-micro rounded-full px-2.5 py-0.5 text-[10px] ${
                          tx.rpcVerified
                            ? "bg-[#181520] text-white"
                            : "border border-[#ED544D] text-[#ED544D]"
                        }`}
                      >
                        {tx.rpcVerified ? "VERIFIED" : tx.rpcStatus}
                      </span>
                      <a
                        href={explorerTxUrl(tx.signature, "devnet")}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono-tech text-[#181520] underline underline-offset-4 hover:opacity-70"
                      >
                        {shortenPubkey(tx.signature, 6, 5)} ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="border-l-2 border-[#181520] bg-white/40 p-4 text-xs text-[#231B35]">
              <div className="font-semibold text-[#181520]">
                PENDING_DEPLOY · 온체인 배포 및 검증 해시 대기 중
              </div>
              <p className="mt-1">
                {proofData?.message ||
                  "아직 Devnet 검증 증명(data/devnet-proofs.json)이 생성되지 않았습니다."}
              </p>
            </div>

            <div className="noomo-dim-group border-t border-[#181520]">
              {CANONICAL_REVERT_INVARIANTS.map((inv) => (
                <div
                  key={inv.id}
                  className="noomo-dim-row flex flex-col gap-2 border-b border-[#181520] py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-6">
                    <span className="font-mono-tech text-xs font-semibold text-[#181520]">
                      {inv.id}
                    </span>
                    <span className="text-base font-medium text-[#181520]">
                      {inv.titleKo}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[#231B35]">
                      {inv.detailKo}
                    </span>
                    <span className="font-mono-tech text-xs font-medium text-[#ED544D]">
                      {inv.code} ({inv.customCode})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 05 // Independent Mobile QR Slab */}
      <section id="qr" className="scroll-mt-28 border-t border-[#181520] pt-20">
        <div className="noomo-slab grid gap-8 p-6 sm:p-10 md:grid-cols-12 md:items-center">
          <div className="space-y-4 md:col-span-8">
            <div className="noomo-micro text-[#494B5C]">
              05 // MOBILE FIELD TERMINAL QR
            </div>
            <h2 className="text-2xl font-medium tracking-[-0.02em] text-[#181520] sm:text-3xl">
              모바일 현장 단말 즉시 연결
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#231B35]">
              스마트폰 카메라로 QR을 스캔하면 현장용 모바일 단말 또는 Solana
              Devnet 프로그램 탐색기로 즉시 이동해 모든 서명 내역을 확인할 수
              있습니다.
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQrMode("mobile")}
                className={`rounded-full border border-[#181520] px-4 py-1.5 text-xs font-medium transition-colors ${
                  qrMode === "mobile"
                    ? "bg-[#181520] text-white"
                    : "bg-transparent text-[#181520]"
                }`}
              >
                모바일 단말
              </button>
              <button
                type="button"
                onClick={() => setQrMode("program")}
                disabled={!proofData?.deployment?.programId}
                className={`rounded-full border border-[#181520] px-4 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                  qrMode === "program"
                    ? "bg-[#181520] text-white"
                    : "bg-transparent text-[#181520]"
                }`}
              >
                프로그램
              </button>
            </div>

            <div className="font-mono-tech break-all text-xs text-[#494B5C]">
              {qrValue}
            </div>
          </div>

          <div className="flex justify-center md:col-span-4 md:justify-end">
            <div className="border border-[#181520] bg-white p-4">
              <QRCodeSVG
                value={qrValue}
                size={156}
                bgColor="#FFFFFF"
                fgColor="#181520"
                level="M"
              />
              <div className="noomo-micro mt-2.5 text-center text-[10px] text-[#494B5C]">
                SCAN TO LAUNCH
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Fixed Bottom Section Anchor Bar (opaque frosted backdrop prevents text bleed-through) */}
      <nav
        aria-label="워크플로우 섹션 이동"
        className="noomo-anchor-bar fixed bottom-0 left-0 z-30 w-full px-4 py-3 sm:px-10"
      >
        <div className="telemetry-scroll mx-auto flex max-w-7xl items-center justify-between gap-4 overflow-x-auto whitespace-nowrap text-xs font-medium text-[#181520]">
          {[
            { href: "#timeline", label: "01 사건 재구성" },
            { href: "#live-run", label: "02 실시간 실행" },
            { href: "#waterfall", label: "03 워터폴 정산" },
            { href: "#proofs", label: "04 R1–R8 증빙" },
            { href: "#qr", label: "05 모바일 QR" },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="noomo-nav-link font-mono-tech text-[11px] tracking-[0.03em] text-[#181520]"
            >
              {item.label}
            </a>
          ))}
        </div>
      </nav>
    </div>
  );
}
