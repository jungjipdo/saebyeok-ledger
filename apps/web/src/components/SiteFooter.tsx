import React from "react";
import Link from "next/link";
import { loadDeploymentManifest } from "@/lib/solana-server";
import { explorerAddressUrl, shortenPubkey } from "@/lib/format";
import { SiteFooterWrapper } from "./SiteFooterWrapper";

export function SiteFooter() {
  const deployment = loadDeploymentManifest();

  return (
    <SiteFooterWrapper>
      <footer className="relative z-10 border-t border-[#181520] px-5 py-16 sm:px-10 sm:py-20">
        <div className="mx-auto max-w-7xl space-y-14">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <div className="noomo-micro text-[#494B5C]">
                BUSAN COOPERATIVE FISH MARKET // RWA CREDIT INFRASTRUCTURE
              </div>
              <p className="max-w-md text-xs leading-relaxed text-[#494B5C]">
                Solana Devnet 테스트 환경 · 시험용 원화 토큰 dKRW(Token-2022)
                결제 · 부산공동어시장 도입 실증 구현
              </p>
            </div>

            <div className="space-y-2.5 lg:col-span-2">
              <div className="noomo-micro text-[#494B5C]">ROUTES</div>
              <ul className="space-y-2 text-sm font-medium text-[#181520]">
                <li>
                  <Link href="/" className="hover:underline">
                    개요 (Overview)
                  </Link>
                </li>
                <li>
                  <Link href="/guide" className="hover:underline">
                    검증 워크플로우
                  </Link>
                </li>
                <li>
                  <Link href="/console" className="hover:underline">
                    실무 콘솔
                  </Link>
                </li>
                <li>
                  <Link href="/mobile" className="hover:underline">
                    모바일 현장 단말
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 lg:col-span-3">
              <div className="noomo-micro text-[#494B5C]">PUBLIC SOURCES</div>
              <ul className="space-y-2 text-sm font-medium text-[#181520]">
                <li>
                  <a
                    href="https://www.data.go.kr/data/15130234/fileData.do"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    공공데이터포털 위판정보(15130234) ↗
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.newsis.com/view/NISX20260220_0003520521"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    뉴시스 보도 원문 (2026.02.20) ↗
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 lg:col-span-2">
              <div className="noomo-micro text-[#494B5C]">NETWORK</div>
              <div className="text-sm font-medium text-[#181520]">
                Solana Devnet
              </div>
              <div className="font-mono-tech text-xs text-[#494B5C]">
                Token-2022 · 6 decimals
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#181520]/20 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-display text-lg font-medium lowercase tracking-[-0.03em] text-[#181520]">
              saebyeok · 새벽장부
            </span>
            {deployment?.programId ? (
              <a
                href={explorerAddressUrl(deployment.programId, "devnet")}
                target="_blank"
                rel="noreferrer"
                className="font-mono-tech text-xs text-[#181520] hover:underline"
              >
                PROGRAM {shortenPubkey(deployment.programId, 6, 6)} (?cluster=devnet) ↗
              </a>
            ) : (
              <span className="font-mono-tech text-xs text-[#494B5C]">
                PROGRAM DEPLOYMENT PENDING
              </span>
            )}
          </div>
        </div>
      </footer>
    </SiteFooterWrapper>
  );
}
