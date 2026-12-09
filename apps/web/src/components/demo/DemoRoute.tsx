import React from "react";
import { loadDeploymentManifest, loadDevnetProofs } from "@/lib/solana-server";
import { TripfitSaebyeokDemo } from "./TripfitSaebyeokDemo";

/**
 * Server entry shared by /demo, /guide, /console, /mobile: seeds the verified
 * Devnet proofs + program id (zero wait), then the client goes live.
 */
export function DemoRoute({ initialStep = 1 }: { initialStep?: number }) {
  const proofs = loadDevnetProofs();
  const deployment = loadDeploymentManifest();
  return (
    <TripfitSaebyeokDemo
      initialStep={initialStep}
      programId={deployment?.programId ?? proofs?.programId ?? null}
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
