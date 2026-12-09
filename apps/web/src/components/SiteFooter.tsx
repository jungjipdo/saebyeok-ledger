import React from "react";
import { loadDeploymentManifest } from "@/lib/solana-server";
import { explorerAddressUrl, shortenPubkey } from "@/lib/format";

/** One line at the very bottom: brand + the single Devnet program link. */
export function SiteFooter() {
  const deployment = loadDeploymentManifest();

  return (
    <footer className="site-footer relative z-10 flex items-baseline justify-between gap-4 px-5 py-6 sm:px-10">
      <span className="font-display text-base font-medium lowercase tracking-[-0.03em] text-[#181520]">
        saebyeok · 새벽
      </span>
      {deployment?.programId ? (
        <a
          href={explorerAddressUrl(deployment.programId, "devnet")}
          target="_blank"
          rel="noreferrer"
          className="noomo-nav-link font-mono-tech text-xs text-[#181520]"
        >
          Solana Devnet Program {shortenPubkey(deployment.programId, 4, 4)} ↗
        </a>
      ) : (
        <span className="text-xs text-[#494B5C]">Solana Devnet 배포 대기</span>
      )}
    </footer>
  );
}
