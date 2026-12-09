"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { NOOMO_CONTENT, type NoomoCaseItem } from "@/lib/noomo-content";
import type { BcfmDataset, DevnetProofsManifest, ProofTxRecord } from "@/lib/types";
import { explorerAddressUrl, explorerTxUrl, shortenPubkey } from "@/lib/format";
import { BcfmChart } from "@/components/BcfmChart";
import { MobileQr } from "@/components/MobileQr";
import { useWallet } from "@/components/WalletContext";
import type { EngineHandle, ProofCardView, RevertRow } from "./types";
import "./noomo-home.css";

export interface NoomoLandingProps {
  bcfm: BcfmDataset | null;
  reverts: RevertRow[];
  proofs: DevnetProofsManifest | null;
  programId: string | null;
}

type Mode = "pending" | "desktop" | "mobile";

const NAV = [
  { href: "/", label: "OVERVIEW", ko: "개요" },
  { href: "/guide", label: "WORKFLOW", ko: "체험" },
  { href: "/console", label: "CONSOLE", ko: "실무 콘솔" },
  { href: "/mobile", label: "MOBILE", ko: "모바일 단말" },
] as const;

const CASE_CLASS: Record<NoomoCaseItem["id"], string> = {
  auction: "orcad-text",
  blocked: "middle-text",
  waterfall: "space-text",
  terminal: "bunny-text",
};

/* ------------------------------------------------------------- icons */

function SmallArrow({ className = "arrow" }: { className?: string }) {
  return (
    <svg className={className} width="12" height="13" viewBox="0 0 12 13" fill="none" aria-hidden="true">
      <path d="M5.6 1L11.2 6.6M11.2 6.6L5.6 12.2M11.2 6.6L0 6.6" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}

function PixelArrow() {
  // 12 x 18 pixel-art down arrow (replaces arrowpixel.svg)
  const px = [
    [5, 0], [6, 0], [5, 2], [6, 2], [5, 4], [6, 4], [5, 6], [6, 6], [5, 8], [6, 8],
    [1, 10], [10, 10], [3, 12], [8, 12], [5, 14], [6, 14],
    [2, 11], [9, 11], [4, 13], [7, 13], [5, 15], [6, 15],
  ];
  return (
    <svg className="icon" width="12" height="18" viewBox="0 0 12 18" aria-hidden="true" shapeRendering="crispEdges">
      {px.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height={y < 10 ? 2 : 1} fill="#181520" />
      ))}
    </svg>
  );
}

function CtaInner({ label }: { label: string }) {
  return (
    <>
      <span>{label}</span>
      <SmallArrow />
      <i className="hover-mask" aria-hidden="true">
        <span>{label}</span>
        <SmallArrow />
      </i>
    </>
  );
}

/* --------------------------------------------------------- data helpers */

function enrichProofCards(proofs: DevnetProofsManifest | null): ProofCardView[] {
  const records: ProofTxRecord[] = [...(proofs?.normalE2E ?? []), ...(proofs?.revertProofs ?? [])];
  return NOOMO_CONTENT.proofsSection.cards.map((card) => {
    const slots = (card.meta.match(/\d{6,}/g) ?? []).map(Number);
    const rid = card.meta.match(/\bR\d\b/)?.[0];
    const rec =
      records.find((r) => r.slot != null && slots.includes(Number(r.slot))) ??
      (rid ? records.find((r) => r.id === rid) : undefined);
    return {
      ...card,
      slot: rec?.slot ?? (slots[0] || null),
      signature: rec?.signature ?? null,
      explorerUrl: rec?.signature ? explorerTxUrl(rec.signature, "devnet") : null,
    };
  });
}

function isModified(e: React.MouseEvent) {
  return e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
}

/* ------------------------------------------------------------ component */

export function NoomoLanding({ bcfm, reverts, proofs, programId }: NoomoLandingProps) {
  const C = NOOMO_CONTENT;
  const router = useRouter();
  const { connected, publicKey, isDemoWallet, setModalOpen } = useWallet();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<EngineHandle | null>(null);
  const [mode, setMode] = useState<Mode>("pending");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeService, setActiveService] = useState<string | null>(null);

  const proofCards = useMemo(() => enrichProofCards(proofs), [proofs]);
  const monthly = useMemo(
    () => (bcfm?.monthly ?? []).map((m) => ({ month: m.month, totalKrw: m.totalKrw, weightKg: m.weightKg })),
    [bcfm],
  );
  const pid = programId || C.footer.programId;

  // decide the branch once on the client, then follow the 1024px boundary
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let cleanupResize = () => {};
    void import("./engine/lib").then(({ canUseWebGL, detectDevice, DESKTOP_MIN_WIDTH }) => {
      if (cancelled) return;
      const webgl = canUseWebGL();
      const device = detectDevice();
      const decide = (): Mode => (device.isDesktop && webgl && window.innerWidth > DESKTOP_MIN_WIDTH ? "desktop" : "mobile");
      setMode(decide());
      const onResize = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setMode((m) => (m === "pending" ? m : decide())), 250);
      };
      window.addEventListener("resize", onResize);
      cleanupResize = () => window.removeEventListener("resize", onResize);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanupResize();
    };
  }, []);

  useEffect(() => {
    for (const r of ["/guide", "/console", "/mobile"]) router.prefetch(r);
  }, [router]);

  // mount / unmount the scene + choreography for the current branch
  useEffect(() => {
    if (mode === "pending" || !rootRef.current) return;
    const root = rootRef.current;
    let cancelled = false;
    let handle: EngineHandle | null = null;
    root.querySelectorAll("video").forEach((v) => {
      v.muted = true;
      if (mode === "mobile") v.play().catch(() => undefined);
    });
    void import("./engine").then(({ mountNoomoScene }) => {
      if (cancelled) return;
      handle = mountNoomoScene(root, {
        mode,
        content: C,
        proofCards,
        monthly,
        navigate: (href) => router.push(href),
        onFallback: () => setMode("mobile"),
      });
      handleRef.current = handle;
    });
    return () => {
      cancelled = true;
      handle?.destroy();
      handleRef.current = null;
      document.body.style.pointerEvents = "";
      document.body.classList.remove("cursor-active");
    };
  }, [mode, C, proofCards, monthly, router]);

  const go = useCallback(
    (href: string) => (e: React.MouseEvent) => {
      if (isModified(e)) return;
      e.preventDefault();
      setMenuOpen(false);
      if (href === "/") {
        if (handleRef.current) handleRef.current.scrollToTop();
        else window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const h = handleRef.current;
      if (h) h.leaveTo(href, "");
      else router.push(href);
    },
    [router],
  );

  const goCase = useCallback(
    (c: NoomoCaseItem) => () => {
      const h = handleRef.current;
      if (h) h.triggerCaseExit(c.id, c.href);
      else router.push(c.href);
    },
    [router],
  );

  const walletLabel = connected && publicKey ? `${isDemoWallet ? "DEMO " : ""}${shortenPubkey(publicKey, 4, 4)}` : "WALLET";
  const desktop = mode === "desktop";
  const mobile = mode === "mobile";

  return (
    <div ref={rootRef} className={`index noomo-home is-${mode}${menuOpen ? " menu-open" : ""}`}>
      {/* ---------------------------------------------------------- header */}
      <header className="noomo-header">
        <div className="back" />
        <div className="wrapper">
          <div className="left">
            <a href="/" className="for-logo" onClick={go("/")} aria-label="saebyeok 새벽 — 처음으로">
              <span className="logo">
                saebyeok <em>·</em> 새벽
              </span>
              <span className="logo logo-alt" aria-hidden="true">
                04:30 <em>·</em> busan
              </span>
            </a>
          </div>
          <nav className="right" aria-label="주 메뉴">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className={`font-12-dark${n.href === "/" ? " is-current" : ""}`} onClick={go(n.href)}>
                {n.label}
              </a>
            ))}
            <button type="button" className="font-12-dark wallet-link" onClick={() => setModalOpen(true)}>
              {walletLabel}
            </button>
          </nav>
          <button
            type="button"
            className="burger"
            aria-expanded={menuOpen}
            aria-controls="noomo-mobile-menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="font-14-dark">{menuOpen ? "Close" : "Menu"}</span>
          </button>
        </div>
      </header>

      <div className="mobile-menu" id="noomo-mobile-menu" aria-hidden={!menuOpen} inert={!menuOpen}>
        <div className="mobile-links">
          {NAV.map((n, i) => (
            <a key={n.href} href={n.href} onClick={go(n.href)} style={{ transitionDelay: menuOpen ? `${0.2 + i * 0.05}s` : "0s" }}>
              <small>{n.ko}</small>
              <span>{n.label}</span>
            </a>
          ))}
        </div>
        <div className="mobile-menu-foot">
          <span>Solana Devnet · 새벽</span>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setModalOpen(true);
            }}
          >
            {connected && publicKey ? walletLabel : "지갑 연결"}
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------ scroll story */}
      <div className="index-page">
        <div className="home-page-wrapper" id="smooth-wrapper">
          {desktop && <div id="main-scene" />}
          <div className="custom-l-back-image" aria-hidden="true" />
          <div id="smooth-content">
            <div className="home-page">
              {/* mobile hero + cases (touch / narrow branch) */}
              <div className={`mobile-hero${mobile ? " active-b" : ""}`}>
                <div className="wrapper">
                  <span className="hero-object hero-ring" aria-hidden="true" />
                  <p className="kicker">{C.heroKicker}</p>
                  <h1>
                    {C.heroTitleLines.map((l) => (
                      <span key={l}>{l}</span>
                    ))}
                  </h1>
                  <div className="intro">
                    <span className="hero-object hero-prism" aria-hidden="true" />
                    <h2>{C.heroDescription}</h2>
                  </div>
                </div>
              </div>

              <div className={`home-mobile-cases${mobile ? " active-b" : ""}`}>
                <div className="wrapper">
                  {C.cases.map((c, i) => (
                    <div className="case" key={c.id}>
                      <div className="image-block">
                        <p className={`title title-${i}`}>{c.sceneTitle}</p>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className="case-thumb" src={c.mobileThumb} alt={c.title} loading="lazy" decoding="async" width={720} height={480} />
                      </div>
                      <p className="tagline">
                        <span>{c.mainTag}</span> {c.tags}
                      </p>
                      <p className="name">{c.title}</p>
                      <p className="desc">{c.description}</p>
                      <a href={c.href} className="view-project-link" onClick={go(c.href)}>
                        <CtaInner label={c.ctaLabel} />
                      </a>
                    </div>
                  ))}
                </div>
              </div>

              {/* info block (absolute, 1020vh down on desktop) */}
              <div className="home-info-block">
                <div className="wrapper">
                  <div className="top">
                    <div className="left">
                      <h2 className="font-machina-60 title-1">{C.infoBlock.mainText}</h2>
                      <h3 className="font-machina-60">{C.infoBlock.mainDescription}</h3>
                    </div>
                    <div className="right">
                      <p className="font-neue-roman-16">{C.infoBlock.rightDescription}</p>
                    </div>
                  </div>
                  <div className="bottom">
                    <div className="left">
                      <div className="bottom-item">
                        <p className="tag">{C.infoBlock.col1Title}</p>
                        <p className="font-neue-roman-16 line">
                          {C.infoBlock.col1Lines.map((l) => (
                            <span key={l}>{l}</span>
                          ))}
                        </p>
                      </div>
                    </div>
                    <div className="right">
                      <div className="bottom-item">
                        <p className="tag">{C.infoBlock.col2Title}</p>
                        <p className="font-neue-roman-16 line">
                          {C.infoBlock.col2Lines.map((l) => (
                            <span key={l}>{l}</span>
                          ))}
                        </p>
                      </div>
                      <div className="bottom-item item-margin">
                        <p className="tag">{C.infoBlock.col3Title}</p>
                        <p className="font-neue-roman-16 line">
                          {C.infoBlock.col3Lines.map((l) => (
                            <span key={l}>{l}</span>
                          ))}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* showreel source (3D plane texture on desktop, inline player on mobile) */}
              <div className="home-real">
                <video
                  src={C.showreel.videoSrc}
                  muted
                  loop
                  playsInline
                  autoPlay={mobile}
                  preload="auto"
                  aria-label={C.showreel.caption}
                />
                <p className="caption">{C.showreel.caption}</p>
              </div>

              {desktop && (
                <div className="scene-awards">
                  <div className="wrapper">
                    <div className="left">
                      <h2 className="font-machina-120 title">{C.milestonesSection.title}</h2>
                    </div>
                    <div className="right">
                      <p className="font-neue-roman-18 desc">{C.milestonesSection.description}</p>
                    </div>
                  </div>
                </div>
              )}

              <section className="mobile-digital-human" aria-labelledby="noomo-milestones-title">
                <h2 id="noomo-milestones-title" className="font-machina-60">
                  {C.milestonesSection.title}
                </h2>
                <p className="font-neue-roman-18">{C.milestonesSection.description}</p>
                <div className="mobile-awards-list">
                  {C.milestonesSection.items.map((m) => (
                    <div className="item" key={m.id}>
                      <p className="font-machina-54">{m.headline}</p>
                      <p className="sub">{m.subline}</p>
                    </div>
                  ))}
                </div>
              </section>

              <div className="mobile-rev">
                <div className="wrapper">
                  <h2 className="font-machina-60">{C.proofsSection.titleLines.join(" ")}</h2>
                  <p className="desc font-neue-roman-16">{C.proofsSection.description}</p>
                </div>
                <div className="swiper">
                  <div className="swiper-wrapper">
                    {proofCards.map((card) => (
                      <div className={`swiper-slide slide${card.tone === "block" ? " is-block" : ""}`} key={card.id}>
                        <div>
                          <div className="company">
                            <span className="slide-tag">{card.tag}</span>
                            <span className="slide-state">{card.tone === "block" ? "BLOCKED" : "PASSED"}</span>
                          </div>
                          <p className="slide-title">{card.title}</p>
                          <p className="desc font-neue-roman-16">{card.quote}</p>
                        </div>
                        <div>
                          <p className="metric">{card.metric}</p>
                          <p className="name font-12-dark">{card.meta}</p>
                          {card.explorerUrl ? (
                            <a className="position" href={card.explorerUrl} target="_blank" rel="noreferrer">
                              {card.signature ? `${card.signature.slice(0, 8)}… Explorer ↗` : "Explorer ↗"}
                            </a>
                          ) : (
                            <p className="position">Solana Devnet</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* services accordion */}
              <section className="home-services" aria-labelledby="noomo-services-title">
                <div className="wrapper">
                  <h2 id="noomo-services-title" className="font-machina-60">
                    {C.servicesSection.titleLines.map((l) => (
                      <span className="title-line" key={l}>
                        {l}{" "}
                      </span>
                    ))}
                  </h2>
                  <div className={`service-list${activeService ? " has-active" : ""}`}>
                    {C.servicesSection.items.map((s) => {
                      const on = activeService === s.id;
                      return (
                        <div className={`service-item${on ? " is-active" : ""}`} key={s.id}>
                          <span className="service-line" aria-hidden="true" />
                          <h3>
                            <button
                              type="button"
                              className="service-trigger"
                              id={`service-trigger-${s.id}`}
                              aria-controls={`service-panel-${s.id}`}
                              aria-expanded={on}
                              onClick={() => {
                                setActiveService((a) => (a === s.id ? null : s.id));
                                handleRef.current?.refresh();
                              }}
                            >
                              <span>{s.title}</span>
                              <SmallArrow />
                            </button>
                          </h3>
                          <div
                            className="service-panel"
                            id={`service-panel-${s.id}`}
                            role="region"
                            aria-labelledby={`service-trigger-${s.id}`}
                            aria-hidden={!on}
                            onTransitionEnd={(e) => {
                              if (e.target === e.currentTarget && e.propertyName === "grid-template-rows") handleRef.current?.refresh();
                            }}
                          >
                            <div className="service-panel-content">
                              <p>{s.description}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <span className="service-line" aria-hidden="true" />
                    {C.servicesSection.hoverImages.length > 0 && (
                      <div className="slide-wrapper" aria-hidden="true">
                        {C.servicesSection.hoverImages.map((src) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={src} src={src} alt="" loading="lazy" decoding="async" />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* real data + eight on-chain rejections (.home-news architecture) */}
              <div className="home-news">
                <div className="wrapper">
                  <div className="bcfm-embed">
                    {bcfm ? (
                      <BcfmChart data={bcfm} />
                    ) : (
                      <p className="font-neue-roman-16 empty">공공데이터 원천 파일을 불러오지 못했습니다.</p>
                    )}
                  </div>
                  <div className="top">
                    <h2 className="font-machina-120">{C.insightsSection.title}</h2>
                    <p className="font-14-dark top-sub">{C.insightsSection.subtitle}</p>
                    <div className="anim-line anim-line-bottom" />
                  </div>
                  <div className="reverts-head">
                    <h3 className="font-neue-roman-28">{C.insightsSection.revertsTitle}</h3>
                    <p className="font-neue-roman-16">{C.insightsSection.revertsDescription}</p>
                  </div>
                  {reverts.length > 0 ? (
                    <ol className="parent">
                      {reverts.map((r) => (
                        <li key={r.id}>
                          <a className="item" href={r.explorerUrl} target="_blank" rel="noreferrer">
                            <div className="anim-line" />
                            <div className="rid">{r.id}</div>
                            <div className="info">
                              <h3 className="font-neue-roman-28">{r.label}</h3>
                              <div className="bottom">
                                <p className="tag font-neue-roman-16">{r.code}</p>
                                <p className="date font-neue-roman-16">
                                  {r.slot ? `SLOT ${r.slot.toLocaleString("en-US")}` : "Devnet"} · {r.signature.slice(0, 8)}
                                </p>
                              </div>
                            </div>
                            <div className="hover-icon">
                              <span>Explorer</span>
                              <SmallArrow />
                            </div>
                          </a>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="font-neue-roman-16 empty">차단 증빙 기록을 불러오지 못했습니다.</p>
                  )}
                </div>
              </div>

              {/* launchpad (replaces the contact form) */}
              <div className="home-contact-form">
                <div className="wrapper">
                  <div className="top">
                    <h2 className="font-machina-60">{C.launchpad.title}</h2>
                  </div>
                  <div className="bottom">
                    <div className="info-text">
                      <p className="font-14-dark">{C.launchpad.description}</p>
                      <div className="qr-block">
                        <MobileQr size={104} />
                        <p className="font-14-dark">
                          폰으로 현장 단말 열기
                          <br />
                          <span className="whitespace-nowrap">saebyeok.web-three.net/mobile</span>
                        </p>
                      </div>
                    </div>
                    <div className="launchpad-list">
                      {C.launchpad.items.map((item) => (
                        <div className="launch-row" key={item.id}>
                          <div className="anim-line" />
                          <p className="label font-12-dark">{item.label}</p>
                          <div className="copy">
                            <h3 className="font-neue-roman-28">{item.title}</h3>
                            <p className="font-neue-roman-16">{item.description}</p>
                          </div>
                          <a href={item.href} className="view-project-link" onClick={go(item.href)}>
                            <CtaInner label={item.ctaLabel} />
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* footer */}
              <footer className="home-footer">
                <div className="wrapper">
                  <div className="col-1">
                    <div>
                      <p className="font-neue-roman-14-500 small-title">Menu.</p>
                      {NAV.map((n) => (
                        <a key={n.href} href={n.href} className="font-neue-roman-16 link" onClick={go(n.href)}>
                          {n.label}
                        </a>
                      ))}
                    </div>
                  </div>
                  <div className="col-2">
                    <p className="font-neue-roman-16">{C.footer.tagline}</p>
                  </div>
                  <div className="col-3">
                    <div>
                      <p className="font-neue-roman-14-500 small-title">On-chain.</p>
                      <a className="font-neue-roman-16 link" href={explorerAddressUrl(pid, "devnet")} target="_blank" rel="noreferrer">
                        Program {shortenPubkey(pid, 4, 4)} ↗
                      </a>
                      <a className="font-neue-roman-16 link" href={C.footer.githubUrl} target="_blank" rel="noreferrer">
                        GitHub ↗
                      </a>
                    </div>
                  </div>
                  <div className="col-4">
                    <p className="font-neue-roman-16">{C.footer.brand}</p>
                    <p className="font-neue-roman-16 desc">{C.footer.location}</p>
                  </div>
                </div>
                <div className="mobile-copy">
                  <div className="left">
                    <a href="/" onClick={go("/")} className="footer-mark">
                      saebyeok · 새벽
                    </a>
                  </div>
                  <span className="font-neue-roman-16 devnet">Solana Devnet</span>
                </div>
              </footer>
            </div>
          </div>

          {/* fixed overlays (desktop 3D branch) */}
          {desktop && (
            <>
              <div className="testimonails-text">
                <div className="wrapper">
                  <div className="texts">
                    <p className="font-neue-roman-18">{C.proofsSection.description}</p>
                  </div>
                </div>
              </div>
              <div className="proxy-parent" aria-hidden="true">
                <div className="proxy-test" />
                <div className="proxy-test-2" />
                <div className="proxy-test-3" />
                <div className="proxy-test-4" />
              </div>
              <div className="hero-text">
                <p className="kicker">{C.heroKicker}</p>
                <p className="desc">
                  <span>{C.heroDescription}</span>
                </p>
              </div>
              <div className="cases-texts">
                {C.cases.map((c) => (
                  <div className={`item ${CASE_CLASS[c.id]}`} key={c.id}>
                    <div className="left">
                      <div className="tags">
                        <span className="year tag font-10-black stag-tag">
                          <span>{c.mainTag}</span>
                        </span>
                        <span className="tag font-10-black stag-tag">{c.tags}</span>
                      </div>
                    </div>
                    <div className="center stag-tag">
                      <button type="button" className="view-project-link" onClick={goCase(c)}>
                        <CtaInner label={c.ctaLabel} />
                      </button>
                    </div>
                    <div className="right">
                      <div>
                        <p className="name font-neue-roman-14-bold">
                          <strong className="stag-tag">{c.title}</strong>
                        </p>
                        <p className="desc font-14-dark stag-tag">{c.description}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="bottom-fix">
            <div className="scroll-down">
              <p className="scroll-text">Scroll</p>
              <PixelArrow />
            </div>
          </div>
        </div>
      </div>

      <div id="transition" className="noomo-curtain" aria-hidden="true">
        <div className="logo-image">
          <div className="parent">
            <svg viewBox="0 0 45 45" width="45" height="45" aria-hidden="true" shapeRendering="crispEdges">
              <rect x="6" y="30" width="33" height="3" fill="#181520" />
              <rect x="15" y="21" width="15" height="3" fill="#ed544d" />
              <rect x="12" y="24" width="21" height="6" fill="#ed544d" />
              <rect x="10" y="36" width="25" height="2" fill="#181520" />
            </svg>
          </div>
        </div>
        <div className="transition-text" />
      </div>

      <div className="preloader noomo-preloader" aria-hidden="true">
        <div className="logo-wrapper">
          <div className="logo-reel">
            <span>saebyeok · 새벽</span>
            <span>04:30 · busan</span>
            <span>saebyeok · 새벽</span>
          </div>
        </div>
      </div>
    </div>
  );
}
