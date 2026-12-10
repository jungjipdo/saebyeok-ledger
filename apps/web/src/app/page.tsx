import React from "react";
import { loadBcfmDataset, loadDeploymentManifest, loadDevnetProofs } from "@/lib/solana-server";
import { PangramLanding } from "@/components/landing/PangramLanding";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  const bcfm = loadBcfmDataset();
  const proofs = loadDevnetProofs();
  const deployment = loadDeploymentManifest();

  return (
    <PangramLanding
      bcfm={bcfm}
      proofs={proofs}
      programId={deployment?.programId ?? proofs?.programId ?? null}
    />
  );
}
