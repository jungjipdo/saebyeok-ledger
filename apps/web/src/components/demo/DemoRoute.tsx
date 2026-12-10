import React from "react";
import { loadDeploymentManifest, loadDevnetProofs } from "@/lib/solana-server";
import { TripfitSaebyeokDemo } from "./TripfitSaebyeokDemo";

/**
 * Server entry for /demo: seeds verified Devnet proofs + program id (zero wait),
 * then the client connects live to `/api/chain/state`, `/api/stage/check`, `/api/stage/reject`.
 */
export function DemoRoute({
  initialStep = 1,
  initialPresent = false,
}: {
  initialStep?: number;
  initialPresent?: boolean;
}) {
  const proofs = loadDevnetProofs();
  const deployment = loadDeploymentManifest();
  return (
    <TripfitSaebyeokDemo
      initialStep={initialStep}
      initialPresent={initialPresent}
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
