"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import "./landing.css";
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
import { useWallet } from "@/components/WalletContext";
import { MobileQr } from "@/components/MobileQr";
import { Reveal } from "@/components/Reveal";
import { BcfmChart } from "@/components/BcfmChart";
import { explorerAddressUrl, explorerTxUrl, shortenPubkey } from "@/lib/format";
import type { BcfmDataset, DevnetProofsManifest } from "@/lib/types";
import { LiveDemoShowcase } from "./LiveDemoShowcase";
import {
  COMPARISON,
  COMPARISON_SPECS,
  DEMO_PUBLIC_URL,
  FALLBACK_PROGRAM_ID,
  FAQ,
  GUARDS,
  HERO_METRICS,
  NAV_LINKS,
  REPO_URL,
  buildProofRows,
  type BadgeTone,
} from "./landing-data";

export interface PangramLandingProps {
  bcfm: BcfmDataset | null;
  proofs: DevnetProofsManifest | null;
  programId: string | null;
}

function Pill({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  return <span className={`pp-badge pp-badge-${tone}`}>{children}</span>;
}

function GridIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <rect x="1" y="1" width="5" height="5" rx="1.2" fill="currentColor" />
      <rect x="8" y="1" width="5" height="5" rx="1.2" fill="currentColor" />
      <rect x="1" y="8" width="5" height="5" rx="1.2" fill="currentColor" />
      <rect x="8" y="8" width="5" height="5" rx="1.2" fill="currentColor" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <rect x="1" y="2" width="12" height="1.8" rx="0.9" fill="currentColor" />
      <rect x="1" y="6.1" width="12" height="1.8" rx="0.9" fill="currentColor" />
      <rect x="1" y="10.2" width="12" height="1.8" rx="0.9" fill="currentColor" />
    </svg>
  );
}

function Header() {
  const { connected, publicKey, setModalOpen } = useWallet();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header className="pp-header">
      <div className="pp-container pp-header-inner">
        <Link href="/" className="pp-header-logo" aria-label="Saebyeok 홈">
          <SaebyeokLogo size="md" />
        </Link>

        <nav className="pp-header-nav" aria-label="주요 섹션">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>

        <div className="pp-header-actions">
          <button
            type="button"
            className="pp-wallet-btn tabular-nums"
            onClick={() => setModalOpen(true)}
          >
            {connected && publicKey ? shortenPubkey(publicKey) : "지갑 연결"}
          </button>
          <Link href="/demo" className="pp-pill pp-pill-solid">
            라이브 데모
          </Link>
          <button
            type="button"
            className="pp-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="pp-mobile-menu"
            aria-label={menuOpen ? "메뉴 닫기" : "메뉴 열기"}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className={`pp-menu-icon ${menuOpen ? "is-open" : ""}`} aria-hidden="true">
              <i />
              <i />
            </span>
          </button>
        </div>
      </div>

      <div id="pp-mobile-menu" className={`pp-mobile-menu ${menuOpen ? "is-open" : ""}`} hidden={!menuOpen}>
        <div className="pp-container">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setMenuOpen(false)}>
              {l.label}
            </a>
          ))}
        </div>
      </div>
    </header>
  );
}

function Hero({ programId }: { programId: string }) {
  return (
    <section className="pp-section pp-hero-section" aria-labelledby="pp-hero-title">
      <div className="pp-container">
        <div className="pp-hero">
          <div className="pp-hero-copy">
            <div>
              <span className="pp-hero-badge">Solana Devnet 실증 완료</span>
              <h1 id="pp-hero-title" className="pp-hero-title">
                부산 새벽 경매,
                <br />
                한도 넘는 외상을
                <br />
                낙찰 순간 막습니다
              </h1>
              <p className="pp-hero-sub">
                개인, 같은 돈줄, 시장 전체 3중 한도를 솔라나 원장이 낙찰 즉시 검사합니다.
              </p>
              <div className="pp-hero-ctas">
                <Link href="/demo" className="pp-pill pp-pill-white">
                  라이브 데모 체험하기
                </Link>
                <a href="#proofs" className="pp-pill pp-pill-ghost">
                  온체인 증빙 보기
                </a>
              </div>
            </div>

            <dl className="pp-hero-metrics">
              {HERO_METRICS.map((m) => (
                <div key={m.label}>
                  <dt className="tabular-nums">{m.value}</dt>
                  <dd>{m.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="pp-hero-demo">
            <LiveDemoShowcase programId={programId} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Guards() {
  const [view, setView] = useState<"card" | "list">("card");

  return (
    <section id="guards" className="pp-section" aria-labelledby="pp-guards-title">
      <div className="pp-container">
        <div className="pp-bar">
          <h2 id="pp-guards-title" className="pp-bar-title">
            핵심 안전 장치
          </h2>
          <p className="pp-bar-meta">4단계 자동 검증</p>
          <div className="pp-switch" role="group" aria-label="보기 방식">
            <button
              type="button"
              className={view === "card" ? "is-active" : ""}
              aria-pressed={view === "card"}
              onClick={() => setView("card")}
            >
              <GridIcon />
              카드 보기
            </button>
            <button
              type="button"
              className={view === "list" ? "is-active" : ""}
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <ListIcon />
              리스트 보기
            </button>
          </div>
          <div className="pp-bar-end">
            <Link href="/demo" className="pp-pill pp-pill-outline">
              데모에서 해보기
            </Link>
          </div>
        </div>

        {view === "card" ? (
          <div className="pp-guard-grid">
            {GUARDS.map((g, i) => (
              <Reveal key={g.key} delay={i * 70} className="pp-guard-cell">
                <article className="pp-guard-card" tabIndex={0}>
                  <span className="pp-guard-badge">
                    <Pill tone={g.tone}>{g.badge}</Pill>
                  </span>
                  <h3 className="pp-guard-title">{g.title}</h3>
                  <div className="pp-guard-reveal">
                    <p>{g.body}</p>
                    <Link href={`/demo?step=${g.step}`} className="pp-pill pp-pill-white pp-pill-sm">
                      {g.cta}
                    </Link>
                  </div>
                  <div className="pp-guard-metric tabular-nums">{g.metric}</div>
                </article>
              </Reveal>
            ))}
          </div>
        ) : (
          <ul className="pp-guard-list">
            {GUARDS.map((g) => (
              <li key={g.key} className="pp-guard-row">
                <div className="pp-guard-row-title">
                  <strong>{g.title}</strong>
                  <Pill tone={g.tone}>{g.badge}</Pill>
                </div>
                <p className="pp-guard-row-text">{g.oneLiner}</p>
                <div className="pp-guard-row-metric tabular-nums">{g.metric}</div>
                <div className="pp-bar-end">
                  <Link href={`/demo?step=${g.step}`} className="pp-pill pp-pill-outline">
                    확인하기
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Proofs({ proofs }: { proofs: DevnetProofsManifest | null }) {
  const rows = buildProofRows(proofs);

  return (
    <section id="proofs" className="pp-section" aria-labelledby="pp-proofs-title">
      <div className="pp-container">
        <div className="pp-bar pp-bar-3">
          <h2 id="pp-proofs-title" className="pp-bar-title">
            왜 낙찰 순간 막아야 하는가
          </h2>
          <p className="pp-bar-meta">Solana Devnet 검증 완료</p>
          <div className="pp-bar-end">
            <Link href="/demo?step=5" className="pp-pill pp-pill-outline">
              실시간 원장 열기
            </Link>
          </div>
        </div>

        <div className="pp-dual">
          <Reveal className="pp-dual-card pp-dark-card">
            <h3 className="pp-card-title">기존 사후 정산 vs Saebyeok 원장</h3>
            <div className="pp-compare">
              {COMPARISON.map((row) => (
                <div key={row.key} className={`pp-compare-row is-${row.tone}`}>
                  <span className={`pp-badge pp-badge-${row.tone}`}>{row.label}</span>
                  <ol className="pp-timeline">
                    {row.steps.map((s, i) => (
                      <li key={s}>
                        <span className="pp-timeline-bar" aria-hidden="true">
                          <span style={{ "--seg": i } as React.CSSProperties} />
                        </span>
                        <span className="pp-timeline-no tabular-nums">{i + 1}</span>
                        <span className="pp-timeline-text">{s}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            <dl className="pp-specs">
              {COMPARISON_SPECS.map((s) => (
                <div key={s.label}>
                  <dt className="tabular-nums">{s.value}</dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          </Reveal>

          <Reveal className="pp-dual-card pp-light-card" delay={80}>
            <h3 className="pp-card-title">Solana Devnet 실거래 기록 4건</h3>
            <ul className="pp-proof-list">
              {rows.map((r) => (
                <li key={r.key}>
                  <a
                    href={explorerTxUrl(r.signature, "devnet")}
                    target="_blank"
                    rel="noreferrer"
                    className="pp-proof-row"
                  >
                    <span className="pp-proof-main">
                      <strong>{r.title}</strong>
                      <span className="pp-proof-detail">{r.detail}</span>
                    </span>
                    <Pill tone={r.tone}>{r.badge}</Pill>
                    <span className="pp-proof-slot tabular-nums">
                      slot {r.slot != null ? r.slot.toLocaleString("en-US") : "확인 중"}
                    </span>
                    <span className="pp-proof-link">Explorer ↗</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="pp-caption">
              솔라나 시험망(Devnet)에 기록된 실제 거래이며 금액은 시험용 단위인 dKRW로
              표시합니다.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Market({ bcfm }: { bcfm: BcfmDataset | null }) {
  return (
    <section id="market" className="pp-section" aria-labelledby="pp-market-title">
      <div className="pp-container">
        <div className="pp-bar pp-bar-3">
          <h2 id="pp-market-title" className="pp-bar-title">
            부산 어시장 실측 데이터
          </h2>
          <p className="pp-bar-meta">공공데이터포털 월별 경매 금액</p>
          <div className="pp-bar-end">
            {bcfm ? (
              <a
                href={bcfm.source.portalUrl}
                target="_blank"
                rel="noreferrer"
                className="pp-pill pp-pill-outline"
              >
                원본 데이터 ↗
              </a>
            ) : null}
          </div>
        </div>
        {bcfm ? (
          <BcfmChart data={bcfm} />
        ) : (
          <div className="pp-empty">시장 데이터를 불러오지 못했습니다.</div>
        )}
      </div>
    </section>
  );
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="pp-section" aria-labelledby="pp-faq-title">
      <div className="pp-container">
        <div className="pp-bar pp-bar-3">
          <h2 id="pp-faq-title" className="pp-bar-title">
            자주 묻는 질문
          </h2>
          <p className="pp-bar-meta">{FAQ.length}가지 질문</p>
          <div className="pp-bar-end" />
        </div>
        <ul className="pp-faq">
          {FAQ.map((f, i) => {
            const isOpen = open === i;
            const id = `pp-faq-${i}`;
            return (
              <li key={f.q} className={`pp-faq-item ${isOpen ? "is-open" : ""}`}>
                <button
                  type="button"
                  className="pp-faq-q"
                  aria-expanded={isOpen}
                  aria-controls={id}
                  onClick={() => setOpen(isOpen ? null : i)}
                >
                  <span>{f.q}</span>
                  <span className="pp-faq-icon" aria-hidden="true" />
                </button>
                <div id={id} className="pp-faq-a" role="region">
                  <div>
                    <p>{f.a}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Launchpad() {
  return (
    <section className="pp-section" aria-labelledby="pp-launch-title">
      <div className="pp-container">
        <div className="pp-launch">
          <div className="pp-launch-copy">
            <h2 id="pp-launch-title">폰에서 바로 눌러 보세요</h2>
            <p>QR을 찍으면 설치나 가입 없이 다섯 단계 라이브 데모가 바로 열립니다.</p>
            <Link href="/demo" className="pp-pill pp-pill-white">
              라이브 데모 열기
            </Link>
          </div>
          <div className="pp-launch-qr">
            <div className="pp-qr-frame">
              <MobileQr value={DEMO_PUBLIC_URL} size={210} />
            </div>
            <span className="pp-qr-url">saebyeok.web-three.net/demo</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer({ programId }: { programId: string }) {
  return (
    <footer className="pp-footer-wrap">
      <div className="pp-container">
        <div className="pp-footer">
          <div className="pp-footer-brand">
            <SaebyeokLogo size="md" />
            <p>
              부산 수산물 새벽 경매의 외상 한도를 낙찰 순간 검사하고 15일 정산까지 지키는
              온체인 장부입니다.
            </p>
          </div>
          <div className="pp-footer-col">
            <h3>바로가기</h3>
            <a href="#guards">작동 방식</a>
            <a href="#proofs">실증 기록</a>
            <a href="#market">시장 데이터</a>
            <Link href="/demo">라이브 데모</Link>
          </div>
          <div className="pp-footer-col">
            <h3>온체인</h3>
            <a href={explorerAddressUrl(programId, "devnet")} target="_blank" rel="noreferrer">
              Solana Explorer {shortenPubkey(programId)} ↗
            </a>
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              GitHub 저장소 ↗
            </a>
          </div>
          <div className="pp-footer-col">
            <h3>검증 현황</h3>
            <span>Solana Devnet</span>
            <span className="tabular-nums">22/22 통과</span>
            <span className="tabular-nums">21개월(2024.01~2025.09) 누적 142,852톤</span>
          </div>
        </div>

        <p className="pp-footer-disclaimer">
          본 사이트와 라이브 데모는 Solana Devnet(시험 토큰 dKRW) 기반 실증 환경이며 실제 원화 예치나 투자 권유를 수행하지 않습니다. 상용 모델은 15일 만기 사모 단기사채(토큰증권 1단계 구조 검토 중)로 자본시장법 규율 체계 내 협의 및 검토를 전제로 합니다.
        </p>

        <div className="pp-utility">
          <button
            type="button"
            className="pp-totop"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            ↑ 맨 위로
          </button>
          <span>Saebyeok</span>
          <span>Busan RWA Track 01</span>
        </div>
      </div>
    </footer>
  );
}

export function PangramLanding({ bcfm, proofs, programId }: PangramLandingProps) {
  const pid = programId || proofs?.programId || FALLBACK_PROGRAM_ID;
  return (
    <div className="pp-landing">
      <Header />
      <Hero programId={pid} />
      <Guards />
      <Proofs proofs={proofs} />
      <Market bcfm={bcfm} />
      <Faq />
      <Launchpad />
      <Footer programId={pid} />
    </div>
  );
}
