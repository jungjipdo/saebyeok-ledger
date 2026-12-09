import React from "react";
import { GuideExperience } from "@/components/GuideExperience";
import { loadDevnetProofs } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

export default function GuidePage() {
  const proofs = loadDevnetProofs();
  return (
    <GuideExperience
      initialProofs={
        proofs
          ? {
              normalE2E: proofs.normalE2E,
              revertProofs: proofs.revertProofs,
              waterfallSummary: proofs.waterfallSummary ?? null,
            }
          : null
      }
    />
  );
}
