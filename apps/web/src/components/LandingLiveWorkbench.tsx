"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import type {
  BcfmDataset,
  ChainStateResponse,
  ProofTxRecord,
} from "@/lib/types";
import { explorerTxUrl, sanitizeUiError } from "@/lib/format";
import {
  buildWalkthrough,
  CANONICAL_WATERFALL,
  REVERT_LABEL_KO,
  type WalkStep,
  type WaterfallNumbers,
} from "@/lib/walkthrough";
import { NoomoButton } from "./NoomoButton";
import { NoomoRender } from "./NoomoRender";
import { NoomoSculptCard } from "./NoomoSculptCard";
import { sortRevertProofs, useTwoPhaseGuideRun } from "./useTwoPhaseGuideRun";

export interface WalkProofSeed {
  normalE2E: ProofTxRecord[];
  revertProofs: ProofTxRecord[];
  waterfallSummary?: Partial<WaterfallNumbers> | null;
}

interface ProofsPayload {
  status: "VERIFIED" | "UNVERIFIED" | "PENDING_DEPLOY";
  proofs?: WalkProofSeed | null;
}

function mergeWaterfall(
  w: Partial<WaterfallNumbers> | null | undefined,
): WaterfallNumbers {
  return {
    juniorDepositKrw: w?.juniorDepositKrw ?? CANONICAL_WATERFALL.juniorDepositKrw,
    juniorAbsorbedKrw:
      w?.juniorAbsorbedKrw ?? CANONICAL_WATERFALL.juniorAbsorbedKrw,
    seniorPrincipalKrw:
      w?.seniorPrincipalKrw ?? CANONICAL_WATERFALL.seniorPrincipalKrw,
    seniorCouponKrw: w?.seniorCouponKrw ?? CANONICAL_WATERFALL.seniorCouponKrw,
    seniorRecoveredKrw:
      w?.seniorRecoveredKrw ?? CANONICAL_WATERFALL.seniorRecoveredKrw,
    finalVaultBalance:
      w?.finalVaultBalance ?? CANONICAL_WATERFALL.finalVaultBalance,
  };
}

const fetchJson = <T,>(url: string): Promise<T | null> =>
  fetch(url, { cache: "no-store" })
    .then((r) => r.json() as Promise<T>)
    .catch(() => null);

/** Shared hook: preloads proofs + chain state + bcfm in parallel. */
export function useWalkthroughData(seed?: WalkProofSeed | null) {
  const [proofs, setProofs] = useState<WalkProofSeed | null>(seed ?? null);
  const [verified, setVerified] = useState(false);
  const [chain, setChain] = useState<ChainStateResponse | null>(null);
  const [bcfm, setBcfm] = useState<BcfmDataset | null>(null);
  const [chainLoading, setChainLoading] = useState(true);

  const refreshChain = useCallback(async () => {
    setChainLoading(true);
    const c = await fetchJson<ChainStateResponse>(
      "/api/chain/state?seedTag=console",
    );
    if (c && "status" in c) setChain(c);
    setChainLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const json = fetchJson;

    Promise.all([
      json<ProofsPayload>("/api/proofs"),
      json<ChainStateResponse>("/api/chain/state?seedTag=console"),
      json<BcfmDataset>("/api/bcfm"),
    ]).then(([p, c, b]) => {
      if (!active) return;
      if (p?.proofs) setProofs(p.proofs);
      setVerified(p?.status === "VERIFIED");
      if (c && "status" in c) setChain(c);
      if (b && Array.isArray(b.monthly)) setBcfm(b);
      setChainLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const normalE2E = proofs?.normalE2E ?? [];
  const revertProofs = useMemo(
    () => sortRevertProofs(proofs?.revertProofs ?? []),
    [proofs?.revertProofs],
  );
  const waterfall = mergeWaterfall(proofs?.waterfallSummary);
  const steps = useMemo(
    () => buildWalkthrough(normalE2E, revertProofs, waterfall),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [proofs],
  );

  return {
    steps,
    normalE2E,
    revertProofs,
    verified,
    chain,
    chainLoading,
    refreshChain,
    bcfm,
  };
}

function TxLink({
  label,
  signature,
  verified,
  compact = false,
}: {
  label: string;
  signature: string;
  verified: boolean;
  compact?: boolean;
}) {
  return (
    <a
      href={explorerTxUrl(signature, "devnet")}
      target="_blank"
      rel="noreferrer"
      className={`group inline-flex items-center gap-2 text-[#181520] ${
        compact ? "text-[11px]" : "text-xs"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${
          verified ? "bg-[#181520]" : "bg-[#181520]/35"
        }`}
      />
      <span className="text-[#494B5C]">{label}</span>
      <span className="font-mono-tech font-medium underline decoration-[#181520]/30 underline-offset-4 transition-colors group-hover:decoration-[#181520]">
        {signature.slice(0, 8)}…
      </span>
      <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </a>
  );
}

export { TxLink };

function ResultPill({ step }: { step: WalkStep }) {
  const block = step.tone === "block";
  return (
    <div
      className={`inline-flex max-w-full items-center gap-2.5 rounded-full border px-4 py-2 text-sm font-medium ${
        block
          ? "border-[#ED544D]/70 bg-white/55 text-[#9B1C1C]"
          : "border-[#181520]/15 bg-white/55 text-[#181520]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${
          block ? "bg-[#ED544D]" : "bg-[#181520]"
        }`}
      />
      <span>{step.result}</span>
      {step.code && (
        <span className="font-mono-tech hidden text-[11px] text-[#494B5C] sm:inline">
          {step.code}
        </span>
      )}
    </div>
  );
}

export function LandingLiveWorkbench({
  initialProofs,
}: {
  initialProofs?: WalkProofSeed | null;
}) {
  const { steps, revertProofs, verified, chain } =
    useWalkthroughData(initialProofs);
  const [active, setActive] = useState(0);
  const twoPhase = useTwoPhaseGuideRun(14);
  const step = steps[active];

  const advance = useCallback(() => {
    setActive((i) => (i + 1) % steps.length);
  }, [steps.length]);

  return (
    <>
      <section
        id="live-workbench"
        aria-labelledby="walkthrough-title"
        className="relative scroll-mt-28 py-24 sm:py-32"
      >
        {/* Header — open floating type */}
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <h2
            id="walkthrough-title"
            className="font-display max-w-2xl text-[clamp(2rem,4.4vw,3.6rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[#181520]"
          >
            새벽 4시 30분,
            <br />
            경매장에서 일어나는 일
          </h2>
          <div className="flex items-center gap-3 text-xs text-[#494B5C]">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                verified ? "bg-[#181520]" : "bg-[#181520]/30"
              }`}
            />
            <span>
              {verified ? "Solana Devnet 실거래 확인됨" : "Solana Devnet 실거래"}
              {chain?.slot ? (
                <span className="font-mono-tech">
                  {" "}
                  · 슬롯 {chain.slot.toLocaleString("ko-KR")}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        {/* Step progress (jumpable) */}
        <nav
          aria-label="체험 단계"
          className="mt-14 grid grid-cols-4 gap-3 sm:gap-6"
        >
          {steps.map((s, i) => {
            const on = i === active;
            const done = i < active;
            return (
              <button
                key={s.no}
                type="button"
                onClick={() => setActive(i)}
                aria-current={on ? "step" : undefined}
                className="group text-left"
              >
                <span className="block h-px w-full overflow-hidden bg-[#181520]/15">
                  <span
                    className={`block h-full bg-[#181520] transition-transform duration-300 ease-out ${
                      on || done ? "translate-x-0" : "-translate-x-full"
                    }`}
                  />
                </span>
                <span
                  className={`font-mono-tech mt-3 block text-xs transition-colors ${
                    on ? "text-[#181520]" : "text-[#7E7F8F] group-hover:text-[#181520]"
                  }`}
                >
                  {String(s.no).padStart(2, "0")}
                </span>
                <span
                  className={`mt-0.5 hidden text-sm transition-colors sm:block ${
                    on ? "text-[#181520]" : "text-[#7E7F8F] group-hover:text-[#181520]"
                  }`}
                >
                  {s.title}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Stage */}
        <div
          key={step.no}
          className="noomo-stage-in mt-14 grid min-h-[440px] items-center gap-12 lg:grid-cols-12"
        >
          <div className="lg:col-span-6">
            <div className="font-display text-[clamp(4.5rem,9vw,8rem)] font-medium leading-none tracking-[-0.05em] text-[#181520]/[0.12]">
              {String(step.no).padStart(2, "0")}
            </div>
            <h3 className="font-display -mt-4 text-[clamp(1.75rem,3.2vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[#181520]">
              {step.title}
            </h3>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[#231B35]">
              {step.situation}
            </p>

            <div className="mt-7">
              <ResultPill step={step} />
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              {step.txs.map((tx) => (
                <TxLink
                  key={tx.signature}
                  label={tx.label}
                  signature={tx.signature}
                  verified={tx.verified}
                />
              ))}
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <NoomoButton onClick={advance} className="h-[52px] px-7 text-[13px]">
                {step.cta}
              </NoomoButton>
              {active === steps.length - 1 && (
                <button
                  type="button"
                  onClick={twoPhase.run}
                  disabled={twoPhase.running}
                  className="inline-flex h-[36px] items-center gap-2 rounded-full border border-[#181520]/25 px-4 text-xs font-medium text-[#181520] transition-colors hover:border-[#181520] disabled:opacity-60"
                >
                  {twoPhase.running && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {twoPhase.running
                    ? twoPhase.countdownSecs !== null
                      ? `새 회차 정산 대기 ${twoPhase.countdownSecs}초`
                      : "새 회차 실행 중"
                    : "실제 Devnet에 새 회차 직접 실행"}
                </button>
              )}
            </div>
          </div>

          <div className="relative lg:col-span-6">
            {step.render ? (
              <div className="relative">
                <NoomoRender
                  src={step.render}
                  alt={
                    step.no === 2
                      ? "세 겹의 한도 게이트와 잠금 링"
                      : "선순위·후순위 2단 정산 구조"
                  }
                  className="mx-auto w-full max-w-[560px]"
                />
                <dl className="mt-2 grid grid-cols-3 gap-4 sm:-mt-6">
                  {step.metrics.map((m) => (
                    <div key={m.label}>
                      <dt className="text-xs text-[#494B5C]">{m.label}</dt>
                      <dd className="font-mono-tech mt-1 text-lg font-medium text-[#181520] sm:text-xl">
                        {m.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <NoomoSculptCard className="mx-auto max-w-[440px] p-8 sm:p-10">
                <dl className="space-y-7">
                  {step.metrics.map((m) => (
                    <div key={m.label}>
                      <dt className="text-xs text-[#494B5C]">{m.label}</dt>
                      <dd className="font-display mt-1 text-[clamp(1.75rem,3vw,2.5rem)] font-medium leading-none tracking-[-0.03em] text-[#181520]">
                        {m.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </NoomoSculptCard>
            )}
          </div>
        </div>

        {/* Optional live run result — quiet, never blocks the walkthrough */}
        {(twoPhase.phaseLabel || twoPhase.result) && (
          <div className="mt-12 max-w-3xl border-t border-[#181520]/15 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#181520]">
                새 회차 직접 실행
              </span>
              {twoPhase.result && (
                <span className="font-mono-tech text-[#494B5C]">
                  {twoPhase.result.status === "COMPLETED"
                    ? "정산 마감 완료"
                    : twoPhase.result.status === "PHASE1_DONE"
                      ? "1단계 완료 · 만기 대기"
                      : "실행 실패"}
                </span>
              )}
            </div>
            {twoPhase.result?.error && (
              <p className="mt-3 text-xs text-[#9B1C1C]">
                {sanitizeUiError(twoPhase.result.error)}
              </p>
            )}
            {twoPhase.result && twoPhase.result.steps.length > 0 && (
              <ul className="noomo-dim-group mt-3">
                {twoPhase.result.steps.map((s) => (
                  <li
                    key={`${s.id}-${s.stepNumber}`}
                    className="noomo-dim-row flex flex-wrap items-center justify-between gap-2 border-b border-[#181520]/10 py-2 text-xs"
                  >
                    <span className="text-[#181520]">
                      <span className="font-mono-tech mr-2 text-[#7E7F8F]">
                        {String(s.stepNumber).padStart(2, "0")}
                      </span>
                      {s.titleKo}
                      {s.outcome === "EXPECTED_REVERT" && (
                        <span className="ml-2 text-[#9B1C1C]">차단</span>
                      )}
                    </span>
                    <a
                      href={explorerTxUrl(s.signature, "devnet")}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-tech text-[#181520] underline decoration-[#181520]/30 underline-offset-4"
                    >
                      {s.signature.slice(0, 8)}… ↗
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* R1–R8 — floating hairline rows on the open canvas */}
      <section
        aria-labelledby="proofs-title"
        className="grid gap-12 py-20 sm:py-28 lg:grid-cols-12"
      >
        <div className="lg:col-span-4">
          <h2
            id="proofs-title"
            className="font-display text-[clamp(1.75rem,3.4vw,3rem)] font-medium leading-[1.1] tracking-[-0.03em] text-[#181520]"
          >
            막아야 할 8가지,
            <br />
            전부 막혔습니다
          </h2>
          <p className="mt-4 text-sm text-[#494B5C]">
            차단된 거래는 자금 이동 0원. 수수료만 남습니다.
          </p>
        </div>

        <ul className="noomo-dim-group lg:col-span-8">
          {revertProofs.map((rv) => (
            <li key={rv.id} className="noomo-dim-row">
              <a
                href={explorerTxUrl(rv.signature, "devnet")}
                target="_blank"
                rel="noreferrer"
                className="group grid grid-cols-[3rem_1fr_auto] items-center gap-4 border-b border-[#181520]/12 py-4 sm:grid-cols-[3.5rem_1fr_14rem_auto]"
              >
                <span className="font-mono-tech text-sm font-medium text-[#181520]">
                  {rv.id}
                </span>
                <span className="text-base text-[#181520]">
                  {REVERT_LABEL_KO[rv.id] ?? rv.labelKo}
                </span>
                <span className="font-mono-tech hidden items-center gap-2 text-xs text-[#494B5C] sm:inline-flex">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[#ED544D]"
                  />
                  {rv.actualError || rv.expectedError}
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#181520] opacity-50 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
