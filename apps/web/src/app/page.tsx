import React from "react";
import Link from "next/link";
import { loadBcfmDataset, loadDevnetProofs } from "@/lib/solana-server";
import { BcfmChart } from "@/components/BcfmChart";
import { NoomoButton } from "@/components/NoomoButton";
import { NoomoRender } from "@/components/NoomoRender";
import { NoomoSculptCard } from "@/components/NoomoSculptCard";
import { HeroMobileQrSlab } from "@/components/HeroMobileQrSlab";
import { LandingLiveWorkbench } from "@/components/LandingLiveWorkbench";

export const dynamic = "force-dynamic";

const KEY_NUMBERS = [
  { value: "연 3,800억", label: "부산공동어시장 위판 규모" },
  { value: "1인 4억", label: "중도매인 외상 한도" },
  { value: "총 88억", label: "어시장 전체 한도" },
  { value: "15일 정산", label: "어대금 회차 만기" },
];

export default function LandingPage() {
  const bcfm = loadBcfmDataset();
  const proofs = loadDevnetProofs();

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-10">
      {/* HERO — display type behind a floating 3D terminal, no boxes */}
      <section className="relative flex min-h-[100svh] flex-col justify-center pb-16 pt-28 sm:pt-32">
        <div
          aria-hidden="true"
          className="font-display pointer-events-none absolute inset-x-0 top-[44%] -translate-y-1/2 select-none text-center text-[34vw] font-medium leading-none tracking-[-0.06em] text-[#181520]/[0.07] lg:text-[26vw]"
        >
          04:30
        </div>

        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-sm text-[#494B5C]">
              새벽장부 · 부산공동어시장 외상 한도 원장
            </p>
            <h1 className="font-display mt-5 text-[clamp(2.4rem,5.4vw,5rem)] font-medium leading-[1.08] tracking-[-0.035em] text-[#181520]">
              어시장 외상,
              <br />
              한도 넘으면 경매 순간 막습니다
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#231B35] sm:text-lg">
              부산공동어시장 1인 4억·쪼개기 우회를 실시간 차단하고, 15일 어대금을
              자동 정산합니다.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <NoomoButton href="#live-workbench" className="h-[52px] px-7 text-[13px]">
                30초 체험 시작 →
              </NoomoButton>
              <Link
                href="/console"
                className="noomo-nav-link text-sm font-medium text-[#181520]"
              >
                실무 콘솔 열기
              </Link>
            </div>
          </div>

          <div className="relative lg:col-span-6">
            <NoomoRender
              src="/renders/hero-terminal-3d.png"
              alt="반광 화이트 경매 단말기 3D 렌더"
              className="mx-auto w-full max-w-[640px]"
              priority
            />
          </div>
        </div>

        <div className="relative z-10 mt-14 flex flex-col gap-10 md:flex-row md:items-end md:justify-between">
          <dl className="grid grid-cols-2 gap-x-10 gap-y-6 sm:grid-cols-4">
            {KEY_NUMBERS.map((k) => (
              <div key={k.value}>
                <dt className="sr-only">{k.label}</dt>
                <dd className="font-display text-2xl font-medium tracking-[-0.02em] text-[#181520] sm:text-[1.75rem]">
                  {k.value}
                </dd>
                <dd className="mt-1 text-xs text-[#494B5C]">{k.label}</dd>
              </div>
            ))}
          </dl>
          <HeroMobileQrSlab className="hidden md:flex" />
        </div>
      </section>

      {/* WHY — one sentence + one floating sculpt card */}
      <section className="grid items-center gap-12 py-24 sm:py-32 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 className="font-display text-[clamp(1.9rem,3.8vw,3.25rem)] font-medium leading-[1.15] tracking-[-0.03em] text-[#181520]">
            사고가 난 뒤 소송으로는
            <br />
            새벽 외상을 되찾지 못합니다
          </h2>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-[#231B35]">
            2024년 6월 약 20억 원 미수가 발생했습니다. 새벽장부는 낙찰 순간에
            한도를 먼저 확인합니다.
          </p>
        </div>
        <div className="lg:col-span-5">
          <NoomoSculptCard className="mx-auto max-w-[380px] p-8">
            <div className="text-xs text-[#494B5C]">2024년 6월 미수 사고</div>
            <div className="font-display mt-2 text-5xl font-medium tracking-[-0.04em] text-[#181520]">
              약 20억
            </div>
            <div className="mt-6 flex items-center gap-2 text-sm text-[#181520]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#ED544D]"
              />
              한도 초과 낙찰은 그 자리에서 거절
            </div>
          </NoomoSculptCard>
        </div>
      </section>

      {/* 4-STEP INSTANT WALKTHROUGH + R1–R8 */}
      <LandingLiveWorkbench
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

      {/* REAL PUBLIC DATA */}
      <section className="py-20 sm:py-28">
        {bcfm ? (
          <BcfmChart data={bcfm} />
        ) : (
          <p className="text-sm text-[#494B5C]">
            공공데이터 원천 파일을 불러오지 못했습니다.
          </p>
        )}
      </section>
    </div>
  );
}
