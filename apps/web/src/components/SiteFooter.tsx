import React from "react";
import { loadDeploymentManifest } from "@/lib/solana-server";
import { explorerAddressUrl, shortenPubkey } from "@/lib/format";
import { SaebyeokLogo } from "./SaebyeokLogo";
import { HideOnLanding } from "./noomo/HideOnLanding";
import { HideOnDemoRoutes } from "./demo/HideOnDemoRoutes";

/**
 * One line at the very bottom: brand + the single Devnet program link.
 * Hidden on "/" (the landing owns its footer) and on the unified demo routes
 * (/demo, /guide, /console, /mobile), which are a single full-viewport stage.
 */
export function SiteFooter() {
  const deployment = loadDeploymentManifest();

  return (
    <HideOnLanding>
      <HideOnDemoRoutes>
        <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 bg-[#fafafa] px-5 py-6 font-sans text-black sm:px-10">
          <SaebyeokLogo size="sm" />
          {deployment?.programId ? (
            <a
              href={explorerAddressUrl(deployment.programId, "devnet")}
              target="_blank"
              rel="noreferrer"
              className="text-sm tabular-nums text-[#666666] underline-offset-4 hover:text-black hover:underline"
            >
              Solana Devnet Program {shortenPubkey(deployment.programId, 4, 4)} ↗
            </a>
          ) : (
            <span className="text-sm text-[#666666]">Solana Devnet 배포 대기</span>
          )}
        </footer>
      </HideOnDemoRoutes>
    </HideOnLanding>
  );
}
