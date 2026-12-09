import React from "react";
import Link from "next/link";
import { loadBcfmDataset, loadDeploymentManifest, loadDevnetProofs } from "@/lib/solana-server";
import { BcfmChart } from "@/components/BcfmChart";
import { CreditSchematic } from "@/components/CreditSchematic";
import { NoomoButton } from "@/components/NoomoButton";
import { HeroMobileQrSlab } from "@/components/HeroMobileQrSlab";
import { LandingLiveWorkbench } from "@/components/LandingLiveWorkbench";
import { shortenPubkey } from "@/lib/format";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  const bcfm = loadBcfmDataset();
  const deployment = loadDeploymentManifest();
  const proofs = loadDevnetProofs();

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-10">
      {/* SECTION 1 — Full-Viewport Editorial Hero + QR Mobile Handoff Slab + 3-Col HUD */}
      <section className="relative flex min-h-[92vh] flex-col justify-between pb-10 pt-28 sm:pt-32">
        <div
          aria-hidden="true"
          className="font-display pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 select-none overflow-hidden text-center text-[17vw] font-medium uppercase leading-none tracking-[-0.04em] text-[#181520]/[0.05]"
        >
          BUSAN RWA
        </div>

        <div className="relative z-10 my-auto grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <div className="noomo-micro mb-5 text-[#494B5C]">
              BUSAN COOPERATIVE FISH MARKET // CREDIT INFRASTRUCTURE
            </div>
            <h1 className="font-display text-[clamp(2.65rem,6.5vw,6rem)] font-medium leading-[1.03] tracking-[-0.03em] text-[#181520]">
              담보만큼만 열리는
              <br />
              부산 새벽 위판
              <br />
              외상 원장
            </h1>
          </div>

          <div className="relative lg:col-span-5">
            <div className="noomo-slab p-6 transition-transform duration-500 hover:-translate-y-1">
              <div className="flex items-center justify-between">
                <span className="noomo-micro text-[#494B5C]">
                  MARKET · CREDIT GATE
                </span>
                <span className="rounded-full border border-[#181520] px-2.5 py-0.5 font-mono-tech text-[10px] font-medium text-[#181520]">
                  {deployment?.programId ? "DEVNET LIVE" : "READY"}
                </span>
              </div>
              <div className="font-mono-tech mt-2 text-3xl font-medium tracking-tight text-[#181520]">
                3,800억 · 4억 / 88억
              </div>
              <div className="mt-1 text-xs text-[#231B35]">
                연간 위판 규모 · 1인 한도 4억 · 15일 회차 · 총한도 88억
              </div>
              <div className="font-mono-tech mt-3 border-t border-[#181520]/20 pt-2.5 text-[11px] text-[#494B5C]">
                {deployment?.programId
                  ? `PROGRAM ${shortenPubkey(deployment.programId, 5, 5)}`
                  : "PROGRAM DEPLOYMENT PENDING"}
                {proofs
                  ? ` · E2E ${proofs.normalE2E.length} · R1–R8 ${proofs.revertProofs.length}`
                  : ""}
              </div>
            </div>

            {/* Inline Mobile Field Terminal QR Slab */}
            <HeroMobileQrSlab />
          </div>
        </div>

        {/* Bottom 3-Column HUD Rail */}
        <div className="relative z-10 mt-10 grid gap-6 border-t border-[#181520] pt-6 md:grid-cols-12 md:items-end">
          <div className="space-y-2 md:col-span-4">
            <span className="noomo-micro inline-block rounded-full border border-[#181520] px-3.5 py-1 text-[#181520]">
              Busan RWA
            </span>
            <div className="font-mono-tech text-xs text-[#494B5C]">
              Solana / Token-2022 / Waterfall
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 md:col-span-5 md:justify-center">
            <NoomoButton href="#live-workbench">
              실시간 위판·정산 실행 →
            </NoomoButton>
            <Link
              href="/console"
              className="noomo-micro inline-flex h-[44px] items-center rounded-full border border-[#181520] px-5 font-medium text-[#181520] transition-colors hover:bg-[#181520] hover:text-white"
            >
              실무 콘솔 열기 →
            </Link>
          </div>

          <p className="max-w-[280px] text-xs leading-relaxed text-[#231B35] md:col-span-3 md:justify-self-end md:text-right">
            개인·연계·시장 3중 게이트가 초과 외상과 우회 분할 매수를 온체인에서
            사전 차단합니다.
          </p>
        </div>
      </section>

      {/* SECTION 2 — Instant Live E2E Field Workbench (5-Stage Gate + 2-Phase Runner + Waterfall + R1-R8) */}
      <LandingLiveWorkbench />

      {/* SECTION 3 — Compact Asymmetric Index (3 Columns) */}
      <section className="space-y-12 py-16 sm:py-24">
        <div className="grid gap-8 border-t border-[#181520] pt-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-display text-[clamp(1.75rem,3.4vw,3.1rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[#181520]">
              사후 형사 처벌로는 새벽 4시 외상 부실을 막지 못한다.
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-relaxed text-[#231B35] lg:col-span-5">
            <p>
              2024년 6월 부산공동어시장 약 20억 원 미수 사건과 2026년 2월 1심
              무죄 판결 보도는 사후 소송 대신 사전 온체인 한도 강제가 필수임을
              보여줍니다.
            </p>
          </div>
        </div>

        <div className="grid gap-10 md:grid-cols-3">
          <div className="space-y-4 border-t border-[#181520]/30 pt-5">
            <span className="noomo-micro inline-block rounded-full border border-[#181520] px-3.5 py-1 font-medium text-[#181520]">
              공공데이터 실측
            </span>
            <ul className="space-y-2 text-sm text-[#231B35]">
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>2024년 추적 어종</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  1,446.21억
                </span>
              </li>
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>2025년 1–9월</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  2,326.26억
                </span>
              </li>
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>2024년 6월 (보도 월)</span>
                <span className="font-mono-tech font-medium text-[#ED544D]">
                  28.25억
                </span>
              </li>
            </ul>
          </div>

          <div className="space-y-4 border-t border-[#181520]/30 pt-5">
            <span className="noomo-micro inline-block rounded-full border border-[#181520] px-3.5 py-1 font-medium text-[#181520]">
              온체인 강제 규칙
            </span>
            <ul className="space-y-2 text-sm text-[#231B35]">
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>개인 외상 한도</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  4억 원
                </span>
              </li>
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>연계 한도(동일 자금주)</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  그룹 합산 차단
                </span>
              </li>
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>어시장 총한도</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  88억 원 (85명)
                </span>
              </li>
            </ul>
          </div>

          <div className="space-y-4 border-t border-[#181520]/30 pt-5">
            <span className="noomo-micro inline-block rounded-full border border-[#181520] px-3.5 py-1 font-medium text-[#181520]">
              정산 아키텍처
            </span>
            <ul className="space-y-2 text-sm text-[#231B35]">
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>후순위 완충(어시장)</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  1차 손실 흡수
                </span>
              </li>
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>선순위 풀(기관)</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  원금+쿠폰 우선 회수
                </span>
              </li>
              <li className="flex justify-between border-b border-[#181520]/15 pb-2">
                <span>역할 분리 키</span>
                <span className="font-mono-tech font-medium text-[#181520]">
                  6 런타임 + 2 인프라
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* SECTION 4 — Real Public Data Frosted Glass Slab */}
      <section className="py-10 sm:py-16">
        {bcfm ? (
          <BcfmChart data={bcfm} />
        ) : (
          <div className="noomo-slab p-8 text-sm text-[#181520]">
            공공데이터포털 원천 파일(data/bcfm-real-2024-2025.json)을 불러오지
            못했습니다.
          </div>
        )}
      </section>

      {/* SECTION 5 — Hairline Accordion Architecture */}
      <section className="py-20 sm:py-24">
        <CreditSchematic />
      </section>
    </div>
  );
}
