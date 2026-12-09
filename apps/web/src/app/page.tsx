import React from "react";
import { loadBcfmDataset, loadDeploymentManifest, loadDevnetProofs } from "@/lib/solana-server";
import { explorerTxUrl } from "@/lib/format";
import { REVERT_LABEL_KO } from "@/lib/walkthrough";
import { NoomoLanding } from "@/components/noomo/NoomoLanding";
import type { RevertRow } from "@/components/noomo/types";

export const dynamic = "force-dynamic";

const revertOrder = (id: string) => Number.parseInt(id.replace(/\D/g, ""), 10) || 0;

export default function LandingPage() {
  const bcfm = loadBcfmDataset();
  const proofs = loadDevnetProofs();
  const deployment = loadDeploymentManifest();

  const reverts: RevertRow[] = [...(proofs?.revertProofs ?? [])]
    .sort((a, b) => revertOrder(a.id) - revertOrder(b.id))
    .map((r) => ({
      id: r.id,
      label: REVERT_LABEL_KO[r.id] ?? r.labelKo,
      code: [r.actualCode ?? r.expectedCode ?? "", r.actualError || r.expectedError || ""].join(" ").trim(),
      slot: r.slot ?? null,
      signature: r.signature,
      explorerUrl: explorerTxUrl(r.signature, "devnet"),
    }));

  return (
    <NoomoLanding
      bcfm={bcfm}
      reverts={reverts}
      proofs={proofs}
      programId={deployment?.programId ?? proofs?.programId ?? null}
    />
  );
}
