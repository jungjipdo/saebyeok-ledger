"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import "./landing.css";
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
import { useWallet } from "@/components/WalletContext";
import { MobileQr } from "@/components/MobileQr";
import { Reveal } from "@/components/Reveal";
import { BcfmChart } from "@/components/BcfmChart";
import { explorerAddressUrl, shortenPubkey } from "@/lib/format";
import type { BcfmDataset, DevnetProofsManifest } from "@/lib/types";
import { LiveDemoShowcase } from "./LiveDemoShowcase";
import { MechanismFlow } from "./MechanismFlow";
import {
  COMPARISON_ROWS,
  DEMO_PUBLIC_URL,
  FALLBACK_PROGRAM_ID,
  FAQ,
  GUARDS,
  HERO_METRICS,
  NAV_LINKS,
  REPO_URL,
} from "./landing-data";

export interface PangramLandingProps {
  bcfm: BcfmDataset | null;
  proofs?: DevnetProofsManifest | null;
  programId: string | null;
}

function Header() {
  const { connected, publicKey, setModalOpen } = useWallet();
  const [menuOpen, setMenuOpen] = useState(false);
  const [overHero, setOverHero] = useState(true);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    const sync = () => {
      const hero = document.getElementById("pp-hero-section");
      if (!hero) {
        setOverHero(false);
        return;
      }
      const rect = hero.getBoundingClientRect();
      setOverHero(rect.bottom > 56);
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  return (
    <header className={`pp-header ${overHero ? "is-over-hero" : ""}`}>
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
          <Link href="/demo" className="pp-pill pp-pill-outline">
            데모 체험
          </Link>
          <Link href="/app" className="pp-pill pp-pill-solid">
            서비스 시작하기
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
          <Link href="/app" onClick={() => setMenuOpen(false)}>
            서비스 시작하기
          </Link>
          <Link href="/demo" onClick={() => setMenuOpen(false)}>
            데모 체험
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero({ programId }: { programId: string }) {
  return (
    <section id="pp-hero-section" className="pp-section pp-hero-section" aria-labelledby="pp-hero-title">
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
                <Link href="/app" className="pp-pill pp-pill-white">
                  서비스 시작하기
                </Link>
                <Link href="/demo" className="pp-pill pp-pill-ghost">
                  데모 체험
                </Link>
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
  return (
    <section id="guards" className="pp-section" aria-labelledby="pp-guards-title">
      <div className="pp-container">
        <div className="pp-bar">
          <h2 id="pp-guards-title" className="pp-bar-title">
            새벽이 주는 4가지
          </h2>
          <p className="pp-bar-meta">선주, 어시장, 투자자 모두에게</p>
        </div>

        <div className="pp-guard-grid">
          {GUARDS.map((g, i) => (
            <Reveal key={g.key} delay={i * 70} className="pp-guard-cell">
              <article className="pp-guard-card">
                <span className="pp-tag">{g.tag}</span>
                <h3 className="pp-guard-title">{g.title}</h3>
                <p className="pp-guard-body">{g.body}</p>
                <div className="pp-guard-metric tabular-nums">{g.metric}</div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Proofs() {
  return (
    <section id="proofs" className="pp-section" aria-labelledby="pp-proofs-title">
      <div className="pp-container">
        <div className="pp-bar pp-bar-3">
          <h2 id="pp-proofs-title" className="pp-bar-title">
            무엇이 달라지나
          </h2>
          <p className="pp-bar-meta">낙찰부터 정산까지</p>
        </div>

        <div className="pp-dual">
          <Reveal className="pp-dual-card pp-dark-card">
            <h3 className="pp-card-title">기존 방식과 Saebyeok</h3>
            <div className="pp-vs">
              <div className="pp-vs-head" aria-hidden="true">
                <span>기존 방식</span>
                <span>Saebyeok</span>
              </div>
              <ol className="pp-vs-rows">
                {COMPARISON_ROWS.map((row, i) => (
                  <li key={row.key} style={{ "--i": i } as React.CSSProperties}>
                    <span className="pp-vs-moment">{row.moment}</span>
                    <div className="pp-vs-pair">
                      <span className="pp-vs-old">
                        <span className="sr-only">기존 방식: </span>
                        {row.old}
                      </span>
                      <span className="pp-vs-new">
                        <span className="sr-only">Saebyeok: </span>
                        {row.next}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </Reveal>

          <div className="pp-flow-col">
            <MechanismFlow />
          </div>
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
            <h2 id="pp-launch-title">지금 바로 시작하세요</h2>
            <p>
              지갑을 연결하면 한도 현황과 투자 청약을 바로 쓸 수 있습니다. 처음이라면 5단계 데모부터
              보세요.
            </p>
            <div className="pp-launch-ctas">
              <Link href="/app" className="pp-pill pp-pill-white">
                서비스 시작하기
              </Link>
              <Link href="/demo" className="pp-pill pp-pill-ghost">
                데모 체험
              </Link>
            </div>
          </div>
          <div className="pp-launch-qr">
            <div className="pp-qr-frame">
              <MobileQr value={DEMO_PUBLIC_URL} size={210} />
            </div>
            <span className="pp-qr-url">폰으로 열기</span>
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
            <a href="#guards">핵심 가치</a>
            <a href="#proofs">작동 구조</a>
            <a href="#market">시장 데이터</a>
            <Link href="/app">서비스 시작하기</Link>
            <Link href="/demo">데모 체험</Link>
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
            <h3>프로토콜</h3>
            <span>Solana Devnet</span>
            <span className="tabular-nums">15일 단기 정산</span>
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
      <Proofs />
      <Market bcfm={bcfm} />
      <Faq />
      <Launchpad />
      <Footer programId={pid} />
    </div>
  );
}
