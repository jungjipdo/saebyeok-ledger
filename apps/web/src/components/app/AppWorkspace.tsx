"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
import { useWallet } from "@/components/WalletContext";
import { useDemoChain } from "@/components/demo/useDemoChain";
import { shortenPubkey } from "@/lib/format";
import { LimitsDesk } from "./LimitsDesk";
import { InvestDesk } from "./InvestDesk";
import { LedgerAudit } from "./LedgerAudit";
import "./app.css";

export type AppTab = "limits" | "invest" | "ledger";

const TAB_LABEL: Record<AppTab, string> = {
  limits: "한도 현황",
  invest: "투자 청약",
  ledger: "원장 검증",
};
const TAB_ORDER: AppTab[] = ["limits", "invest", "ledger"];
const REFRESH_MS = 15_000;

export function AppWorkspace({
  programId,
  initialTab = "limits",
}: {
  programId: string | null;
  initialTab?: AppTab;
}) {
  const [tab, setTab] = useState<AppTab>(initialTab);
  const stage = useDemoChain("stage-v1");
  const consoleChain = useDemoChain("console");
  const { connected, publicKey, solBalance, dkrwBalance, setModalOpen, setDkrwMint, refreshBalances } =
    useWallet();

  const dkrwMint = stage.chain?.dkrwMint || consoleChain.chain?.dkrwMint || null;
  useEffect(() => {
    if (dkrwMint) setDkrwMint(dkrwMint);
  }, [dkrwMint, setDkrwMint]);

  useEffect(() => {
    if (connected) void refreshBalances();
  }, [connected, dkrwMint, refreshBalances]);

  const { refresh: refreshStage } = stage;
  const { refresh: refreshConsole } = consoleChain;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      void refreshStage();
      void refreshConsole();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [refreshStage, refreshConsole]);

  const selectTab = useCallback((t: AppTab) => {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
  }, []);

  const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = TAB_ORDER.indexOf(tab);
    if (e.key === "ArrowRight") selectTab(TAB_ORDER[(i + 1) % TAB_ORDER.length]);
    else if (e.key === "ArrowLeft") selectTab(TAB_ORDER[(i + TAB_ORDER.length - 1) % TAB_ORDER.length]);
    else return;
    e.preventDefault();
  };

  const slot = stage.chain?.slot ?? consoleChain.chain?.slot ?? null;
  const live = stage.live || consoleChain.live;
  const pid = programId || stage.chain?.programId || consoleChain.chain?.programId || null;

  return (
    <div className="sa-app">
      <header className="sa-header">
        <div className="sa-wrap sa-header-inner">
          <Link href="/" className="sa-logo" aria-label="Saebyeok 소개">
            <SaebyeokLogo size="md" />
          </Link>
          <div className="sa-net" aria-live="polite">
            <span className={`sa-net-dot ${live ? "is-live" : ""}`} aria-hidden="true" />
            <span>Solana Devnet</span>
            <span className="sa-net-slot tabular-nums">
              {slot ? `Slot #${slot.toLocaleString("en-US")}` : "연결 확인 중"}
            </span>
          </div>
          <nav className="sa-header-links" aria-label="사이트">
            <Link href="/">소개</Link>
            <Link href="/demo">데모</Link>
          </nav>
          <div className="sa-header-actions">
            {connected ? (
              <span className="sa-balance tabular-nums">
                {solBalance !== null ? `${solBalance.toFixed(3)} SOL` : "SOL 조회 중"}
                <i aria-hidden="true" />
                {dkrwBalance !== null ? `${Math.round(dkrwBalance).toLocaleString("ko-KR")} dKRW` : "dKRW 조회 중"}
              </span>
            ) : null}
            <button type="button" className="sa-btn sa-btn-primary sa-btn-sm" onClick={() => setModalOpen(true)}>
              {connected && publicKey ? shortenPubkey(publicKey, 4, 4) : "지갑 연결"}
            </button>
          </div>
        </div>
      </header>

      <div className="sa-wrap">
        <div className="sa-tabs" role="tablist" aria-label="서비스 메뉴" onKeyDown={onTabKey}>
          {TAB_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`sa-tab-${t}`}
              aria-selected={tab === t}
              aria-controls={`sa-panel-${t}`}
              tabIndex={tab === t ? 0 : -1}
              className={`sa-tab ${tab === t ? "is-active" : ""}`}
              onClick={() => selectTab(t)}
            >
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>

        <main
          className="sa-panel"
          role="tabpanel"
          id={`sa-panel-${tab}`}
          aria-labelledby={`sa-tab-${tab}`}
        >
          {tab === "limits" ? (
            <LimitsDesk chain={stage.chain} loading={stage.loading} refresh={stage.refresh} />
          ) : tab === "invest" ? (
            <InvestDesk chain={consoleChain.chain} live={consoleChain.live} refresh={consoleChain.refresh} />
          ) : (
            <LedgerAudit programId={pid} stage={stage.chain} consoleChain={consoleChain.chain} />
          )}
        </main>
      </div>

      <footer className="sa-footer">
        <div className="sa-wrap">Solana Devnet에서 시험 토큰 dKRW로 운영합니다.</div>
      </footer>
    </div>
  );
}
