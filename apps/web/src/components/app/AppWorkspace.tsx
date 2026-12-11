"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Home, ReceiptText, TrendingUp, User, Wallet } from "lucide-react";
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
import { useWallet } from "@/components/WalletContext";
import { useDemoChain } from "@/components/demo/useDemoChain";
import { useTwoPhaseGuideRun } from "@/components/useTwoPhaseGuideRun";
import { useWalkthroughData } from "@/components/useWalkthroughData";
import { shortenPubkey } from "@/lib/format";
import { HomeTab } from "./HomeTab";
import { InvestTab } from "./InvestTab";
import { HistoryTab } from "./HistoryTab";
import { MyTab } from "./MyTab";
import { useSessionTxs } from "./session";
import "./app.css";

export type AppTab = "home" | "invest" | "history" | "my";

export const APP_TABS: AppTab[] = ["home", "invest", "history", "my"];

const TAB_META: Record<AppTab, { label: string; title: string; Icon: typeof Home }> = {
  home: { label: "홈", title: "새벽 경매", Icon: Home },
  invest: { label: "투자", title: "투자", Icon: TrendingUp },
  history: { label: "내역", title: "거래 내역", Icon: ReceiptText },
  my: { label: "마이", title: "마이", Icon: User },
};

const REFRESH_MS = 15_000;
const APP_URL = "https://saebyeok.web-three.net/app";

export function AppWorkspace({
  programId,
  initialTab = "home",
}: {
  programId: string | null;
  initialTab?: AppTab;
}) {
  const [tab, setTab] = useState<AppTab>(initialTab);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const stage = useDemoChain("stage-v1");
  const consoleChain = useDemoChain("console");
  const { connected, publicKey, setModalOpen, setDkrwMint, refreshBalances } = useWallet();

  // Lifted so switching tabs never drops an active on-chain run or session history.
  const guideRun = useTwoPhaseGuideRun(14);
  const { revertProofs } = useWalkthroughData(null, { chain: false });
  const session = useSessionTxs();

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
    bodyRef.current?.scrollTo({ top: 0 });
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
  }, []);

  const slot = stage.chain?.slot ?? consoleChain.chain?.slot ?? null;
  const live = stage.live || consoleChain.live;
  const pid = programId || stage.chain?.programId || consoleChain.chain?.programId || null;

  return (
    <div className="sa-app">
      <aside className="sa-rail" aria-label="사이트">
        <Link href="/" className="sa-rail-logo" aria-label="Saebyeok 소개">
          <SaebyeokLogo size="md" />
        </Link>
        <nav className="sa-rail-links">
          <Link href="/">소개</Link>
          <Link href="/demo">데모</Link>
        </nav>
        <div className="sa-rail-net" aria-live="polite">
          <span className={`sa-net-dot ${live ? "is-live" : ""}`} aria-hidden="true" />
          <span>Devnet Slot</span>
          <b className="tabular-nums">{slot ? `#${slot.toLocaleString("en-US")}` : "연결 중"}</b>
        </div>
        <div className="sa-rail-qr">
          <span className="sa-rail-qr-box">
            <QRCodeSVG value={APP_URL} size={112} bgColor="#FFFFFF" fgColor="#11182B" level="M" />
          </span>
          <span>폰으로 열기</span>
        </div>
      </aside>

      <div className="sa-frame">
        <header className="sa-bar">
          <Link href="/" className="sa-bar-logo" aria-label="Saebyeok 소개">
            <SaebyeokLogo size="sm" />
          </Link>
          <h1 className="sa-bar-title">{TAB_META[tab].title}</h1>
          <button
            type="button"
            className={`sa-wallet-pill ${connected ? "is-on" : ""}`}
            onClick={() => (connected ? selectTab("my") : setModalOpen(true))}
          >
            <Wallet size={14} aria-hidden="true" />
            <span className="tabular-nums">{connected && publicKey ? shortenPubkey(publicKey, 4, 4) : "지갑 연결"}</span>
          </button>
        </header>

        <main className="sa-body" ref={bodyRef} id={`sa-panel-${tab}`} role="tabpanel" aria-labelledby={`sa-tab-${tab}`}>
          {tab === "home" ? (
            <HomeTab
              chain={stage.chain}
              live={stage.live}
              loading={stage.loading}
              refresh={stage.refresh}
              onGoMy={() => selectTab("my")}
              addTx={session.add}
            />
          ) : tab === "invest" ? (
            <InvestTab chain={consoleChain.chain} live={consoleChain.live} refresh={consoleChain.refresh} addTx={session.add} />
          ) : tab === "history" ? (
            <HistoryTab
              programId={pid}
              stage={stage.chain}
              consoleChain={consoleChain.chain}
              sessionTxs={session.txs}
              revertProofs={revertProofs}
              guideRun={guideRun}
            />
          ) : (
            <MyTab programId={pid} stage={stage.chain} consoleChain={consoleChain.chain} sessionTxCount={session.txs.length} />
          )}
        </main>

        <nav className="sa-tabbar" role="tablist" aria-label="서비스 메뉴">
          {APP_TABS.map((t) => {
            const { Icon, label } = TAB_META[t];
            const on = tab === t;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                id={`sa-tab-${t}`}
                aria-selected={on}
                aria-controls={`sa-panel-${t}`}
                className={on ? "is-on" : ""}
                onClick={() => selectTab(t)}
              >
                <Icon size={22} strokeWidth={on ? 2.4 : 1.9} aria-hidden="true" />
                <span>{label}</span>
                {t === "history" && guideRun.running ? <i className="sa-tab-badge" aria-label="실행 중" /> : null}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
