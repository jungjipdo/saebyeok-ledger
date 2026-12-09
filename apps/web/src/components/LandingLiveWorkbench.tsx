"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import type { ProofTxRecord } from "@/lib/types";
import { explorerTxUrl, sanitizeUiError, shortenPubkey } from "@/lib/format";
import { NoomoButton } from "./NoomoButton";
import { CreditGateVisualizer } from "./CreditGateVisualizer";
import { sortRevertProofs, useTwoPhaseGuideRun } from "./useTwoPhaseGuideRun";

interface ProofsPayload {
  status: "VERIFIED" | "UNVERIFIED" | "PENDING_DEPLOY";
  proofs?: {
    guideSeedTag?: string;
    settlementTxSignature?: string;
    normalE2E: ProofTxRecord[];
    revertProofs: ProofTxRecord[];
    waterfallSummary?: {
      seedTag?: string;
      settlementSignature?: string;
      juniorDepositKrw?: number;
      seniorPrincipalKrw?: number;
      seniorCouponKrw?: number;
      juniorAbsorbedKrw?: number;
      seniorRecoveredKrw?: number;
      finalVaultBalance?: number;
      finalSeniorSupply?: number;
    };
  } | null;
}

export function LandingLiveWorkbench() {
  const [proofData, setProofData] = useState<ProofsPayload | null>(null);
  const { running, phaseLabel, countdownSecs, result, run } =
    useTwoPhaseGuideRun(14);

  useEffect(() => {
    let active = true;
    fetch("/api/proofs", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: ProofsPayload) => {
        if (active) setProofData(json);
      })
      .catch(() => {
        if (active) setProofData(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const normalE2E = proofData?.proofs?.normalE2E ?? [];
  const revertProofs = sortRevertProofs(proofData?.proofs?.revertProofs ?? []);

  const verifiedWaterfall =
    result?.status === "COMPLETED" && result.waterfall
      ? {
          seedTag: result.waterfall.seedTag ?? result.seedTag,
          settlementSignature: result.waterfall.settlementSignature,
          juniorDepositKrw: result.waterfall.juniorDepositKrw,
          seniorPrincipalKrw: result.waterfall.seniorPrincipalKrw,
          seniorCouponKrw: result.waterfall.seniorCouponKrw,
          juniorAbsorbedKrw: result.waterfall.juniorAbsorbedKrw,
          seniorRecoveredKrw: result.waterfall.seniorRecoveredKrw,
          finalVaultBalance: result.waterfall.finalVaultBalance,
          finalSeniorSupply: result.waterfall.finalSeniorSupply ?? 0,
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
              proofData.proofs.waterfallSummary.juniorDepositKrw ?? 1_000,
            seniorPrincipalKrw:
              proofData.proofs.waterfallSummary.seniorPrincipalKrw ?? 3_000,
            seniorCouponKrw:
              proofData.proofs.waterfallSummary.seniorCouponKrw ?? 30,
            juniorAbsorbedKrw:
              proofData.proofs.waterfallSummary.juniorAbsorbedKrw ?? 925,
            seniorRecoveredKrw:
              proofData.proofs.waterfallSummary.seniorRecoveredKrw ?? 3_030,
            finalVaultBalance:
              proofData.proofs.waterfallSummary.finalVaultBalance ?? 0,
            finalSeniorSupply:
              proofData.proofs.waterfallSummary.finalSeniorSupply ?? 0,
          }
        : null;

  return (
    <section
      id="live-workbench"
      className="scroll-mt-28 space-y-12 border-t border-[#181520] py-20 sm:py-24"
    >
      {/* 1. Short-Circuiting 5-Stage Credit Gate Visualizer */}
      <div className="noomo-slab space-y-6 p-6 sm:p-9">
        <div className="flex flex-col gap-3 border-b border-[#181520] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="noomo-micro text-[#494B5C]">
              INSTANT ON-CHAIN FIELD WORKBENCH // 5-STAGE CREDIT GATE
            </div>
            <h2 className="mt-1.5 text-2xl font-medium tracking-[-0.02em] text-[#181520] sm:text-4xl">
              위판 체결 직전 5단계 온체인 한도 판정
            </h2>
          </div>
          <span className="noomo-micro w-fit rounded-full border border-[#181520] px-3.5 py-1 text-[11px] font-medium text-[#181520]">
            {proofData?.status === "VERIFIED"
              ? `RPC VERIFIED · E2E ${normalE2E.length} · R1–R8 ${revertProofs.length}`
              : "DEVNET RPC VERIFYING"}
          </span>
        </div>

        <CreditGateVisualizer
          normalE2E={normalE2E}
          revertProofs={revertProofs}
        />
      </div>

      {/* 2. 1-Click 2-Phase Live Devnet E2E Execution */}
      <div className="noomo-slab-dense space-y-6 p-6 sm:p-9">
        <div className="flex flex-col gap-4 border-b border-[#181520] pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="noomo-micro text-[#494B5C]">
              LIVE SOLANA DEVNET EXECUTION // ISOLATED CYCLE (14s TENOR)
            </div>
            <h3 className="mt-1.5 text-xl font-medium tracking-[-0.015em] text-[#181520] sm:text-2xl">
              새 회차 실시간 실행 (개설 → 낙찰 → 차단 → 부도 → 정산 → 0원 마감)
            </h3>
          </div>

          <NoomoButton onClick={run} disabled={running}>
            {running ? (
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

        {phaseLabel && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[#181520] bg-white/60 px-4 py-3 text-xs font-medium text-[#181520]">
            <span>{phaseLabel}</span>
            {countdownSecs !== null && (
              <span className="font-mono-tech font-semibold">
                {countdownSecs}초 남음
              </span>
            )}
          </div>
        )}

        {result && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono-tech text-[#494B5C]">
                SEED: {result.seedTag} · TENOR {result.tenorSecs}s
              </span>
              <span
                className={`noomo-micro rounded-full px-3 py-0.5 text-[10px] font-medium ${
                  result.status === "COMPLETED" ||
                  result.status === "PHASE1_DONE"
                    ? "bg-[#181520] text-white"
                    : "border border-[#ED544D] text-[#ED544D]"
                }`}
              >
                {result.status}
              </span>
            </div>

            {result.error && (
              <div className="border-l-2 border-[#ED544D] bg-[#ED544D]/10 p-3.5 text-xs text-[#ED544D]">
                {sanitizeUiError(result.error)}
              </div>
            )}

            {result.steps.length > 0 && (
              <div className="noomo-dim-group border-t border-[#181520]/25">
                {result.steps.map((step) => (
                  <div
                    key={`${step.id}-${step.stepNumber}`}
                    className="noomo-dim-row flex flex-col gap-1.5 border-b border-[#181520]/20 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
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
                      <span className="font-mono-tech text-[11px] text-[#494B5C]">
                        {step.roleLabelKo}
                      </span>
                    </div>
                    <a
                      href={explorerTxUrl(step.signature, "devnet")}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-mono-tech text-xs font-medium text-[#181520] underline underline-offset-4 hover:opacity-70"
                    >
                      <span>{shortenPubkey(step.signature, 6, 5)}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Compact Visual Waterfall + Sorted R1 -> R8 Proof Strip */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="noomo-slab space-y-5 p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#181520] pb-3">
            <span className="noomo-micro text-[#494B5C]">
              WATERFALL SETTLEMENT
            </span>
            {verifiedWaterfall?.settlementSignature ? (
              <a
                href={explorerTxUrl(
                  verifiedWaterfall.settlementSignature,
                  "devnet",
                )}
                target="_blank"
                rel="noreferrer"
                className="font-mono-tech text-[11px] font-medium text-[#181520] underline underline-offset-4"
              >
                정산 tx {shortenPubkey(verifiedWaterfall.settlementSignature, 5, 4)} ↗
              </a>
            ) : (
              <span className="font-mono-tech text-[11px] text-[#494B5C]">
                설계 기준
              </span>
            )}
          </div>

          {verifiedWaterfall ? (
            <div className="space-y-4">
              <div className="border-b border-[#181520]/15 pb-3">
                <div className="noomo-micro text-[10px] text-[#494B5C]">
                  01 후순위 손실 우선 흡수 (어시장)
                </div>
                <div className="font-mono-tech mt-1 text-lg font-medium text-[#181520]">
                  예치 {verifiedWaterfall.juniorDepositKrw.toLocaleString("ko-KR")} dKRW →{" "}
                  <span className="text-[#ED544D]">
                    손실 {verifiedWaterfall.juniorAbsorbedKrw.toLocaleString("ko-KR")} dKRW 흡수
                  </span>
                </div>
              </div>

              <div className="border-b border-[#181520]/15 pb-3">
                <div className="noomo-micro text-[10px] text-[#494B5C]">
                  02 선순위 원리금 100% 회수 (기관투자자)
                </div>
                <div className="font-mono-tech mt-1 text-lg font-medium text-[#181520]">
                  {verifiedWaterfall.seniorPrincipalKrw.toLocaleString("ko-KR")} dKRW 청약 →{" "}
                  {verifiedWaterfall.seniorRecoveredKrw.toLocaleString("ko-KR")} dKRW 전액 회수 (+
                  {verifiedWaterfall.seniorCouponKrw.toLocaleString("ko-KR")} 쿠폰)
                </div>
              </div>

              <div>
                <div className="noomo-micro text-[10px] text-[#494B5C]">
                  03 정산 마감 불변식
                </div>
                <div className="font-mono-tech mt-1 text-lg font-medium text-[#181520]">
                  Vault {verifiedWaterfall.finalVaultBalance} dKRW · Supply{" "}
                  {verifiedWaterfall.finalSeniorSupply} srToken
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#494B5C]">
              Devnet 정산 증명이 확인되면 실제 수치와 트랜잭션 링크가 표시됩니다.
            </div>
          )}
        </div>

        <div className="noomo-slab space-y-4 p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#181520] pb-3">
            <span className="noomo-micro text-[#494B5C]">
              R1 → R8 ON-CHAIN REVERT MATRIX
            </span>
            <span className="font-mono-tech text-[11px] font-medium text-[#181520]">
              {revertProofs.filter((r) => r.rpcVerified).length} /{" "}
              {revertProofs.length} VERIFIED
            </span>
          </div>

          {revertProofs.length > 0 ? (
            <div className="noomo-dim-group divide-y divide-[#181520]/15">
              {revertProofs.map((rv) => (
                <div
                  key={rv.id}
                  className="noomo-dim-row flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-tech font-semibold text-[#181520]">
                      {rv.id}
                    </span>
                    <span className="text-[#231B35]">{rv.labelKo}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tech text-[11px] font-medium text-[#ED544D]">
                      {rv.actualError || rv.expectedError} (
                      {rv.actualCode ?? rv.expectedCode})
                    </span>
                    <a
                      href={explorerTxUrl(rv.signature, "devnet")}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-tech text-[#181520] underline underline-offset-4 hover:opacity-70"
                    >
                      {shortenPubkey(rv.signature, 5, 4)} ↗
                    </a>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#494B5C]">
              Devnet 차단 증명을 조회하고 있습니다.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
