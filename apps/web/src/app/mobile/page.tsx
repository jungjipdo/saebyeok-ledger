import React from "react";
import { MobileFieldApp } from "@/components/MobileFieldApp";
import { loadDevnetProofs } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

export default function MobilePage() {
  const proofs = loadDevnetProofs();
  return (
    <MobileFieldApp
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
