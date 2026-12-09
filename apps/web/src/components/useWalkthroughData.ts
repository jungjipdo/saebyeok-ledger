"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  BcfmDataset,
  ChainStateResponse,
  ProofTxRecord,
} from "@/lib/types";
import {
  buildWalkthrough,
  CANONICAL_WATERFALL,
  type WaterfallNumbers,
} from "@/lib/walkthrough";
import { sortRevertProofs } from "./useTwoPhaseGuideRun";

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

interface Options {
  /** Also preload the live console chain state (default true). */
  chain?: boolean;
  /** Also preload the public auction dataset (default false). */
  bcfm?: boolean;
}

/**
 * SSR seed first (zero wait), then proofs / chain state / public data are
 * preloaded in parallel and swapped in when they arrive.
 */
export function useWalkthroughData(
  seed?: WalkProofSeed | null,
  { chain: wantChain = true, bcfm: wantBcfm = false }: Options = {},
) {
  const [proofs, setProofs] = useState<WalkProofSeed | null>(seed ?? null);
  const [verified, setVerified] = useState(false);
  const [chain, setChain] = useState<ChainStateResponse | null>(null);
  const [bcfm, setBcfm] = useState<BcfmDataset | null>(null);
  const [chainLoading, setChainLoading] = useState(wantChain);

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

    Promise.all([
      fetchJson<ProofsPayload>("/api/proofs"),
      wantChain
        ? fetchJson<ChainStateResponse>("/api/chain/state?seedTag=console")
        : Promise.resolve(null),
      wantBcfm ? fetchJson<BcfmDataset>("/api/bcfm") : Promise.resolve(null),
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
  }, [wantChain, wantBcfm]);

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
    waterfall,
    verified,
    chain,
    chainLoading,
    refreshChain,
    bcfm,
  };
}
