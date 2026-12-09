import React from "react";
import { loadDeploymentManifest } from "@/lib/solana-server";
import { explorerAddressUrl, shortenPubkey } from "@/lib/format";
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
      </HideOnDemoRoutes>
    </HideOnLanding>
  );
}
