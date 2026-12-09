import React from "react";
import Link from "next/link";
import { loadBcfmDataset, loadDevnetProofs } from "@/lib/solana-server";
import { explorerTxUrl } from "@/lib/format";
import { REVERT_LABEL_KO } from "@/lib/walkthrough";
import { BcfmChart } from "@/components/BcfmChart";
import { MobileQr } from "@/components/MobileQr";
import { Reveal } from "@/components/Reveal";
import { ScrollStory } from "@/components/ScrollStory";

export const dynamic = "force-dynamic";

const KEY_NUMBERS = [
  { value: "연 3,800억", label: "부산공동어시장 위판 규모" },
  { value: "1인 4억", label: "중도매인 외상 한도" },
  { value: "총 88억", label: "어시장 전체 한도" },
  { value: "15일 정산", label: "어대금 회차 만기" },
];

const revertOrder = (id: string) => Number.parseInt(id.replace(/\D/g, ""), 10) || 0;

export default function LandingPage() {
  const bcfm = loadBcfmDataset();
  const proofs = loadDevnetProofs();
  const reverts = [...(proofs?.revertProofs ?? [])].sort(
    (a, b) => revertOrder(a.id) - revertOrder(b.id),
  );

  return (
    <div>
      {/* HERO — type only */}
      <section className="flex min-h-[100svh] flex-col justify-between px-5 pb-8 pt-28 sm:px-10 sm:pb-10 sm:pt-36">
        <div>
          <p className="text-sm text-[#494B5C]">새벽 · 부산공동어시장 외상 한도 원장</p>
          <h1 className="display-giant mt-6 text-[clamp(2.9rem,10.4vw,11rem)] text-[#181520]">
            새벽 04:30
            <br />
            외상은 한도까지만
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-relaxed text-[#231B35] sm:text-xl">
            부산 새벽 어시장의 외상 한도를 경매 순간에 확인해 넘으면 그 자리에서
            막고, 15일 뒤 어대금을 자동으로 정산합니다.
          </p>
        </div>

        <div className="mt-14 flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-8 border-t border-[#181520] pt-6 sm:grid-cols-4 lg:max-w-5xl">
            {KEY_NUMBERS.map((k) => (
              <div key={k.value}>
                <dd className="font-display text-[clamp(1.6rem,3vw,2.75rem)] font-medium leading-none tracking-[-0.04em] text-[#181520]">
                  {k.value}
                </dd>
                <dt className="mt-2 text-xs text-[#494B5C]">{k.label}</dt>
              </div>
            ))}
          </dl>

          <div className="flex items-end gap-4">
            <MobileQr size={88} />
            <div className="pb-1 text-sm leading-snug text-[#181520]">
              <div className="font-medium">폰으로 현장 화면 열기</div>
              <div className="font-mono-tech mt-1 text-xs text-[#494B5C]">
                saebyeok.web-three.net/mobile
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SCROLL 1 — problem, then four steps on glass slabs */}
      <section className="px-5 pb-24 pt-28 sm:px-10 sm:pb-32 sm:pt-40">
        <Reveal>
          <p className="text-sm text-[#494B5C]">2024년 6월</p>
          <h2 className="display-giant mt-5 text-[clamp(2.6rem,9vw,9rem)] text-[#181520]">
            약 20억 원
            <br />
            미수
          </h2>
          <p className="mt-8 max-w-xl text-base leading-relaxed text-[#231B35] sm:text-lg">
            사고가 난 뒤 소송으로는 새벽 외상을 되찾지 못합니다. 새벽은 낙찰
            순간에 한도를 먼저 확인합니다.
          </p>
        </Reveal>
      </section>
      <ScrollStory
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

      {/* SCROLL 2 — public data */}
      {bcfm ? (
        <BcfmChart data={bcfm} />
      ) : (
        <p className="px-5 py-28 text-sm text-[#494B5C] sm:px-10">
          공공데이터 원천 파일을 불러오지 못했습니다.
        </p>
      )}

      {/* SCROLL 3 — eight on-chain rejections */}
      <section className="px-5 py-28 sm:px-10 sm:py-40">
        <Reveal>
          <h2 className="display-giant text-[clamp(2.6rem,9vw,9rem)] text-[#181520]">
            막힌 거래
            <br />
            여덟 가지
          </h2>
          <p className="mt-8 max-w-xl text-base leading-relaxed text-[#231B35] sm:text-lg">
            규칙을 어긴 거래는 Solana Devnet에서 실제로 거절됐습니다. 여덟 건
            모두 자금 이동은 0원이고, 거절 기록은 누구나 열어 볼 수 있습니다.
          </p>
        </Reveal>

        {reverts.length > 0 ? (
          <ol className="mt-14 border-t border-[#181520]">
            {reverts.map((r, i) => (
              <Reveal
                as="li"
                key={r.id}
                delay={i * 50}
                className="grid grid-cols-[3.25rem_1fr] items-baseline gap-x-4 gap-y-1 border-b border-[#181520]/25 py-5 sm:grid-cols-[5rem_1.3fr_1.3fr_auto] sm:py-6"
              >
                <span className="font-display text-xl font-medium tracking-[-0.03em] text-[#181520] sm:text-2xl">
                  {r.id}
                </span>
                <span className="font-display text-xl font-medium tracking-[-0.03em] text-[#181520] sm:text-2xl">
                  {REVERT_LABEL_KO[r.id] ?? r.labelKo}
                </span>
                <span className="font-mono-tech col-start-2 text-xs text-[#9B1C1C] sm:col-start-auto sm:text-sm">
                  {r.actualCode ?? r.expectedCode ?? ""}{" "}
                  {r.actualError || r.expectedError || ""}
                  {r.slot ? (
                    <span className="text-[#494B5C]">
                      {"  "}슬롯 {r.slot.toLocaleString("ko-KR")}
                    </span>
                  ) : null}
                </span>
                <a
                  href={explorerTxUrl(r.signature, "devnet")}
                  target="_blank"
                  rel="noreferrer"
                  className="text-action col-start-2 text-sm sm:col-start-auto sm:text-right"
                >
                  <span className="font-mono-tech">{r.signature.slice(0, 8)}</span>{" "}
                  Explorer 확인 ↗
                </a>
              </Reveal>
            ))}
          </ol>
        ) : (
          <p className="mt-10 text-sm text-[#494B5C]">
            차단 증빙 기록을 불러오지 못했습니다.
          </p>
        )}
      </section>

      {/* CTA — two giant type links */}
      <section className="px-5 pb-24 pt-10 sm:px-10 sm:pb-32">
        <Reveal>
          <p className="text-sm text-[#494B5C]">직접 확인하기</p>
          <div className="mt-6 border-t border-[#181520]">
            <Link
              href="/guide"
              className="group flex items-baseline justify-between gap-6 border-b border-[#181520] py-7 text-[#181520] sm:py-10"
            >
              <span className="display-giant text-[clamp(2.6rem,9vw,9rem)]">
                체험 시작
              </span>
              <span className="font-display text-[clamp(1.5rem,4vw,4rem)] transition-transform duration-500 group-hover:translate-x-3">
                →
              </span>
            </Link>
            <Link
              href="/console"
              className="group flex items-baseline justify-between gap-6 border-b border-[#181520] py-7 text-[#181520] sm:py-10"
            >
              <span className="display-giant text-[clamp(2.6rem,9vw,9rem)]">
                실무 콘솔
              </span>
              <span className="font-display text-[clamp(1.5rem,4vw,4rem)] transition-transform duration-500 group-hover:translate-x-3">
                →
              </span>
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
