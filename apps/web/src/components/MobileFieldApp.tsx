"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Loader2,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useWallet } from "./WalletContext";
import type { OnChainCreditLine } from "@/lib/types";
import {
  explorerTxUrl,
  formatDkrw,
  formatEok,
  sanitizeUiError,
  shortenPubkey,
} from "@/lib/format";
import { REVERT_LABEL_KO } from "@/lib/walkthrough";
import { useWalkthroughData, type WalkProofSeed } from "./useWalkthroughData";
import { useTwoPhaseGuideRun } from "./useTwoPhaseGuideRun";

type MobileTab = "status" | "walk" | "proofs" | "wallet";

const TABS = [
  { id: "status", label: "현황", icon: Activity },
  { id: "walk", label: "체험", icon: PlayCircle },
  { id: "proofs", label: "증빙", icon: ShieldCheck },
  { id: "wallet", label: "지갑", icon: Wallet },
] as const;

const FAUCET_AMOUNT = 100_000_000;
const REVERT_IDS = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8"];

/* ---------- small shared bits ---------- */

function ExplorerLink({ sig, label = "Solana Explorer" }: { sig: string; label?: string }) {
  return (
    <a
      href={explorerTxUrl(sig, "devnet")}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#181520] underline decoration-[#181520]/30 underline-offset-4"
    >
      <span>{label}</span>
      <span className="font-mono-tech text-[11px] text-[#494B5C]">
        {sig.slice(0, 8)}…
      </span>
      <ArrowUpRight className="h-3 w-3" />
    </a>
  );
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`slab ${className}`}>
      {children}
    </div>
  );
}

/* ---------- main ---------- */

export function MobileFieldApp({
  initialProofs,
}: {
  initialProofs?: WalkProofSeed | null;
}) {
  const {
    connected,
    publicKey,
    walletName,
    solBalance,
    dkrwBalance,
    setDkrwMint,
    setModalOpen,
    refreshBalances,
    isDemoWallet,
    connectDemoWallet,
    disconnect,
    connecting,
    demoFundingNote,
  } = useWallet();

  const { steps, revertProofs, verified, chain, chainLoading, refreshChain } =
    useWalkthroughData(initialProofs);

  const [tab, setTab] = useState<MobileTab>("status");
  const [mobileUrl, setMobileUrl] = useState("https://saebyeok.web-three.net/mobile");

  useEffect(() => {
    setMobileUrl(`${window.location.origin}/mobile`);
  }, []);

  useEffect(() => {
    if (chain?.dkrwMint) setDkrwMint(chain.dkrwMint);
  }, [chain?.dkrwMint, setDkrwMint]);

  const isLive = chain?.status === "LIVE" && chain.market !== null;

  const shell = (
    <div className="flex h-[100dvh] w-full flex-col justify-between overflow-hidden md:h-[min(760px,90dvh)] md:w-[390px] md:shrink-0 md:rounded-[4px] md:border md:border-[#181520]/15 md:bg-[#CDD5EA]/80 md:shadow-2xl md:backdrop-blur-xl">
      {/* Top bar */}
      <header className="flex h-[48px] shrink-0 items-center justify-between px-3.5">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[15px] font-medium lowercase tracking-[-0.03em] text-[#181520]">
            saebyeok
          </span>
          <span className="text-[11px] text-[#494B5C]">새벽</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`font-mono-tech text-[11px] ${
              chain?.rpcConnected || chainLoading ? "text-[#494B5C]" : "font-medium text-[#9B1C1C]"
            }`}
          >
            {chain?.rpcConnected && chain.slot
              ? `Devnet ${chain.slot.toLocaleString("ko-KR")}`
              : chainLoading
                ? "연결 중"
                : "오프라인"}
          </span>
          <button
            type="button"
            onClick={refreshChain}
            disabled={chainLoading}
            className="inline-flex h-8 w-8 items-center justify-center text-[#181520]"
            aria-label="새로고침"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${chainLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* Body — fixed height, never scrolls */}
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden px-3.5 pb-2">
        {tab === "status" && (
          <StatusTab chain={chain} isLive={isLive} revertProofs={revertProofs} steps={steps} />
        )}
        {tab === "walk" && <WalkTab steps={steps} />}
        {tab === "proofs" && <ProofsTab revertProofs={revertProofs} verified={verified} />}
        {tab === "wallet" && (
          <WalletTab
            connected={connected}
            publicKey={publicKey}
            walletName={walletName}
            solBalance={solBalance}
            dkrwBalance={dkrwBalance}
            isLive={isLive}
            chain={chain}
            openModal={() => setModalOpen(true)}
            refreshBalances={refreshBalances}
            isDemoWallet={isDemoWallet}
            connectDemoWallet={connectDemoWallet}
            disconnect={disconnect}
            connecting={connecting}
            demoFundingNote={demoFundingNote}
          />
        )}
      </main>

      {/* Thumb-zone tab bar */}
      <nav
        aria-label="모바일 메뉴"
        className="grid shrink-0 grid-cols-4 gap-1 border-t border-[#181520]/15 px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex h-[50px] flex-col items-center justify-center gap-0.5 border-t-2 text-[11px] transition-colors ${
                active
                  ? "border-[#181520] font-semibold text-[#181520]"
                  : "border-transparent font-medium text-[#181520]/55"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="mobile-app-root md:mx-auto md:flex md:min-h-[100dvh] md:max-w-6xl md:items-center md:justify-center md:gap-20 md:px-10 md:py-10">
      {shell}

      {/* Desktop editorial side — open type + QR, no box */}
      <aside className="hidden max-w-md md:block">
        <h1 className="font-display text-[clamp(2.25rem,3.6vw,3.25rem)] font-medium leading-[1.1] tracking-[-0.03em] text-[#181520]">
          경매장 바닥에서
          <br />
          폰 하나로 확인합니다
        </h1>
        <p className="mt-5 text-base leading-relaxed text-[#231B35]">
          한도 사용량, 차단 증빙, 15일 정산까지. 앱 설치 없이 QR로 엽니다.
        </p>

        <div className="mt-10 flex items-center gap-5">
          <div className="rounded-[2px] bg-white p-2.5">
            <QRCodeSVG value={mobileUrl} size={120} bgColor="#FFFFFF" fgColor="#181520" level="M" />
          </div>
          <div className="space-y-1.5 text-sm">
            <div className="font-medium text-[#181520]">폰 카메라로 스캔</div>
            <div className="font-mono-tech text-xs text-[#494B5C]">
              {chain?.rpcConnected && chain.slot
                ? `Devnet 슬롯 ${chain.slot.toLocaleString("ko-KR")}`
                : "Devnet 연결 중"}
            </div>
          </div>
        </div>

        <div className="mt-10 flex items-center gap-6 text-sm font-medium text-[#181520]">
          <Link href="/" className="noomo-nav-link">
            개요로
          </Link>
          <Link href="/console" className="noomo-nav-link">
            실무 콘솔
          </Link>
        </div>
      </aside>
    </div>
  );
}

/* ---------- Tab 1: 현황 ---------- */

type Chain = ReturnType<typeof useWalkthroughData>["chain"];
type Steps = ReturnType<typeof useWalkthroughData>["steps"];
type Reverts = ReturnType<typeof useWalkthroughData>["revertProofs"];

function buyerTagFor(line: OnChainCreditLine, chain: NonNullable<Chain>, idx: number) {
  const role = chain.roles.find((r) => r.pubkey === line.buyer)?.role;
  if (role === "buyerA") return "A";
  if (role === "buyerB") return "B";
  return idx === 0 ? "A" : "B";
}

function StatusTab({
  chain,
  isLive,
  revertProofs,
  steps,
}: {
  chain: Chain;
  isLive: boolean;
  revertProofs: Reverts;
  steps: Steps;
}) {
  const market = isLive ? chain?.market ?? null : null;
  const series = isLive ? chain?.series?.[0] ?? null : null;
  const pct =
    market && market.totalLimitKrw > 0
      ? Math.min(100, (market.totalExposureKrw / market.totalLimitKrw) * 100)
      : 0;

  const lines = useMemo(() => {
    if (!isLive || !chain) return [];
    return chain.lines
      .map((l, i) => ({ line: l, tag: buyerTagFor(l, chain, i) }))
      .sort((a, b) => a.tag.localeCompare(b.tag))
      .slice(0, 2);
  }, [chain, isLive]);

  const nowSec = chain?.chainNowTs ?? Math.floor(Date.now() / 1000);

  const sims = useMemo(() => {
    const byId = (id: string) => revertProofs.find((r) => r.id === id);
    return [
      {
        name: "정상 낙찰",
        pass: true,
        result: "3중 한도 통과 · 선지급",
        code: "",
        sig: steps[0]?.txs[0]?.signature ?? "",
      },
      { name: "개인 한도 초과", tag: "R1", pass: false, result: "낙찰 거절 · 자금 이동 0원", code: "LineLimitExceeded", sig: byId("R1")?.signature ?? "" },
      { name: "자금주 쪼개기", tag: "R2", pass: false, result: "합산 한도 초과 차단", code: "GroupLimitExceeded", sig: byId("R2")?.signature ?? steps[1]?.txs[0]?.signature ?? "" },
      { name: "연체 동결", tag: "R4", pass: false, result: "동결 계좌 경매 불가", code: "LineFrozen", sig: byId("R4")?.signature ?? "" },
    ];
  }, [revertProofs, steps]);
  const [simIdx, setSimIdx] = useState(0);
  const sim = sims[simIdx];

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-3 pt-1">
      {/* Market usage — open */}
      <div>
        <div className="flex items-center justify-between text-[11px] text-[#494B5C]">
          <span>어시장 외상 사용</span>
          <span className={isLive ? "font-medium text-[#181520]" : ""}>
            {isLive ? "실시간" : "대기"}
          </span>
        </div>
        <div className="font-display mt-1 text-[clamp(1.75rem,8.5vw,2.25rem)] font-medium leading-none tracking-[-0.03em] text-[#181520]">
          {market ? formatEok(market.totalExposureKrw, 2) : "0.00억"}
          <span className="text-[#7E7F8F]">
            {" "}/ {market ? formatEok(market.totalLimitKrw, 0) : "88억"}
          </span>
        </div>
        <div className="mt-2.5 h-px w-full bg-[#181520]/15">
          <div style={{ width: `${pct}%` }} className="h-px bg-[#181520]" />
        </div>
        <div className="mt-1.5 flex justify-between font-mono-tech text-[11px] text-[#494B5C]">
          <span>후순위 {series ? formatEok(series.juniorDepositedKrw, 0) : "—"}</span>
          <span>선순위 {series ? formatEok(series.seniorSubscribedKrw, 0) : "—"}</span>
        </div>
      </div>

      {/* Buyer strip A → B */}
      <div className="space-y-2">
        {(lines.length > 0
          ? lines
          : [
              { line: null, tag: "A" },
              { line: null, tag: "B" },
            ]
        ).map(({ line, tag }) => {
          const expired =
            line && line.overrideExpiry > 0 && nowSec > line.overrideExpiry && line.baseLimitKrw > 0;
          const eff = line ? (expired ? line.baseLimitKrw : line.limitKrw) : 0;
          const p = line && eff > 0 ? Math.min(100, (line.exposureKrw / eff) * 100) : 0;
          const frozen = line?.state === "Frozen";
          return (
            <div key={tag}>
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#181520]">중도매인 {tag}</span>
                <span className="inline-flex items-center gap-2 font-mono-tech text-[11px] text-[#494B5C]">
                  {line ? `${formatEok(line.exposureKrw, 1)} / ${formatEok(eff, 1)}` : "—"}
                  {frozen && (
                    <span className="font-sans font-semibold text-[#9B1C1C]">동결</span>
                  )}
                </span>
              </div>
              <div className="mt-1 h-[3px] w-full overflow-hidden bg-[#181520]/10">
                <div
                  style={{ width: `${p}%` }}
                  className={`h-full ${frozen ? "bg-[#ED544D]" : "bg-[#181520]"}`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 1-tap gate simulator */}
      <Panel className="p-3.5">
        <div className="flex items-center justify-between text-[11px] text-[#494B5C]">
          <span>한도 게이트 시뮬레이터</span>
          <span className="font-mono-tech">{simIdx + 1}/4</span>
        </div>
        <div key={simIdx} className="stage-in mt-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[17px] font-medium text-[#181520]">
              {sim.name}
              {sim.tag && <span className="font-mono-tech ml-1.5 text-[12px] text-[#7E7F8F]">{sim.tag}</span>}
            </span>
            <span
              className={`text-[15px] font-semibold ${
                sim.pass ? "text-[#181520]" : "text-[#9B1C1C]"
              }`}
            >
              {sim.pass ? "통과" : "차단"}
            </span>
          </div>
          <div className="mt-1 text-[13px] text-[#231B35]">{sim.result}</div>
          <div className="mt-2 flex min-h-[18px] items-center justify-between gap-2">
            <span className="font-mono-tech truncate text-[10px] text-[#494B5C]">{sim.code || "finalized"}</span>
            {sim.sig && <ExplorerLink sig={sim.sig} label="증빙" />}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSimIdx((i) => (i + 1) % sims.length)}
          className="mt-3 h-[44px] w-full rounded-[3px] bg-[#181520] text-[13px] font-medium text-white active:scale-[0.99]"
        >
          다음: {sims[(simIdx + 1) % sims.length].name}
        </button>
      </Panel>
    </div>
  );
}

/* ---------- Tab 2: 체험 ---------- */

function WalkTab({ steps }: { steps: Steps }) {
  const [i, setI] = useState(0);
  const twoPhase = useTwoPhaseGuideRun(14);
  const step = steps[i];
  const last = i === steps.length - 1;
  const block = step.tone === "block";

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-3 pt-1">
      <div>
        <div className="flex items-center justify-between">
          <span className="font-mono-tech text-[12px] text-[#181520]">
            {String(step.no).padStart(2, "0")}/04
          </span>
          <div className="ml-4 h-px flex-1 bg-[#181520]/15">
            <div
              className="h-px origin-left bg-[#181520] transition-transform duration-300"
              style={{ transform: `scaleX(${(i + 1) / steps.length})` }}
            />
          </div>
        </div>

        <div key={step.no} className="stage-in mt-3">
          <h2 className="font-display text-[clamp(1.5rem,7vw,1.85rem)] font-medium leading-[1.15] tracking-[-0.025em] text-[#181520]">
            {step.title}
          </h2>
          <p className="mt-2 line-clamp-2 text-[14px] leading-snug text-[#231B35]">{step.situation}</p>

          <p
            className={`mt-3 text-[16px] font-semibold leading-snug ${
              block ? "text-[#9B1C1C]" : "text-[#181520]"
            }`}
          >
            {step.result}
          </p>
        </div>
      </div>

      <Panel className="p-3.5">
        <dl className="grid grid-cols-3 gap-2 [@media(max-height:600px)]:hidden">
          {step.metrics.map((m) => (
            <div key={m.label} className="min-w-0">
              <dt className="truncate text-[10px] text-[#494B5C]">{m.label}</dt>
              <dd className="font-mono-tech mt-0.5 truncate text-[13px] font-medium text-[#181520]">{m.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex flex-col gap-1.5 border-t border-[#181520]/10 pt-2.5 [@media(max-height:600px)]:mt-0 [@media(max-height:600px)]:border-t-0 [@media(max-height:600px)]:pt-0">
          {step.txs.map((tx) => (
            <ExplorerLink key={tx.signature} sig={tx.signature} label={tx.label} />
          ))}
        </div>
      </Panel>

      <div className="space-y-2">
        {last && (
          <button
            type="button"
            onClick={twoPhase.run}
            disabled={twoPhase.running}
            className="mx-auto flex h-[30px] items-center gap-1.5 px-3 text-[12px] font-medium text-[#181520] underline decoration-[#181520]/30 underline-offset-4 disabled:no-underline"
          >
            {twoPhase.running && <Loader2 className="h-3 w-3 animate-spin" />}
            {twoPhase.running
              ? twoPhase.countdownSecs !== null
                ? `새 회차 정산 대기 ${twoPhase.countdownSecs}초`
                : "새 회차 실행 중"
              : twoPhase.result?.status === "COMPLETED"
                ? "새 회차 정산 마감 완료"
                : twoPhase.result?.error
                  ? sanitizeUiError(twoPhase.result.error).slice(0, 28)
                  : "실제 Devnet에 새 회차 직접 실행"}
          </button>
        )}
        <button
          type="button"
          onClick={() => setI((v) => (v + 1) % steps.length)}
          className="h-[54px] w-full rounded-[3px] bg-[#181520] text-[15px] font-medium text-white active:scale-[0.99]"
        >
          {step.cta}
        </button>
      </div>
    </div>
  );
}

/* ---------- Tab 3: 증빙 ---------- */

function ProofsTab({ revertProofs, verified }: { revertProofs: Reverts; verified: boolean }) {
  const [sel, setSel] = useState("R1");
  const rv = revertProofs.find((r) => r.id === sel);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 pt-0.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[17px] font-medium text-[#181520]">차단 증빙 8건</h2>
        <span className="text-[11px] text-[#494B5C]">
          {verified ? "Devnet 확인됨" : "Devnet 확정 기록"}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="차단 시나리오">
        {REVERT_IDS.map((id) => {
          const on = id === sel;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSel(id)}
              className={`h-[34px] border-b-2 font-mono-tech text-[14px] transition-colors ${
                on
                  ? "border-[#181520] font-semibold text-[#181520]"
                  : "border-transparent font-medium text-[#181520]/50"
              }`}
            >
              {id}
            </button>
          );
        })}
      </div>

      <Panel className="flex min-h-0 flex-1 flex-col justify-between p-3" key={sel}>
        <dl className="stage-in space-y-2">
          <div>
            <dt className="text-[11px] text-[#494B5C]">시나리오</dt>
            <dd className="mt-0.5 text-[17px] font-medium leading-snug text-[#181520]">
              {REVERT_LABEL_KO[sel] ?? rv?.labelKo ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#494B5C]">거절 코드</dt>
            <dd className="mt-0.5 font-mono-tech text-[13px] font-medium text-[#9B1C1C]">
              {rv ? `${rv.actualCode ?? rv.expectedCode} ${rv.actualError || rv.expectedError}` : "—"}
            </dd>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-[11px] text-[#494B5C]">확정 슬롯</dt>
              <dd className="mt-0.5 font-mono-tech text-[13px] text-[#181520]">
                {rv?.slot ? rv.slot.toLocaleString("ko-KR") : "finalized"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#494B5C]">자금 이동</dt>
              <dd className="mt-0.5 font-mono-tech text-[13px] text-[#181520]">0원</dd>
            </div>
          </div>
        </dl>
        {rv ? (
          <a
            href={explorerTxUrl(rv.signature, "devnet")}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex h-[44px] w-full items-center justify-center gap-1.5 rounded-[3px] bg-[#181520] text-[14px] font-medium text-white"
          >
            Solana Explorer <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        ) : (
          <div className="mt-3 text-center text-[12px] text-[#494B5C]">증빙을 불러오는 중</div>
        )}
      </Panel>
    </div>
  );
}

/* ---------- Tab 4: 지갑 ---------- */

function WalletTab({
  connected,
  publicKey,
  walletName,
  solBalance,
  dkrwBalance,
  isLive,
  chain,
  openModal,
  refreshBalances,
  isDemoWallet,
  connectDemoWallet,
  disconnect,
  connecting,
  demoFundingNote,
}: {
  connected: boolean;
  publicKey: string | null;
  walletName: string | null;
  solBalance: number | null;
  dkrwBalance: number | null;
  isLive: boolean;
  chain: Chain;
  openModal: () => void;
  refreshBalances: () => Promise<void> | void;
  isDemoWallet: boolean;
  connectDemoWallet: () => Promise<void>;
  disconnect: () => Promise<void>;
  connecting: boolean;
  demoFundingNote: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const series = isLive ? chain?.series?.[0] ?? null : null;

  const claim = async () => {
    if (!isLive || !chain?.dkrwMint) return;
    if (!publicKey) {
      openModal();
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey, amount: FAUCET_AMOUNT }),
      });
      const data = (await res.json()) as {
        signature?: string;
        amountDkrw?: number;
        error?: string;
        sol?: { status?: string; amountSol?: number };
      };
      if (!res.ok) {
        setMsg({ ok: false, text: sanitizeUiError(data.error || "발행 실패") });
      } else {
        const solNote =
          data.sol?.status === "CONFIRMED" ? ` + ${data.sol.amountSol ?? 0.02} SOL` : "";
        setMsg({ ok: true, text: `${formatDkrw(data.amountDkrw)}${solNote} 받음`, sig: data.signature });
        await refreshBalances();
      }
    } catch (err) {
      setMsg({ ok: false, text: sanitizeUiError(err instanceof Error ? err.message : "요청 실패") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-3 pt-1">
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[#494B5C]">내 지갑</span>
          <div className="flex items-center gap-4">
            {connected ? (
              <>
                <button
                  type="button"
                  onClick={openModal}
                  className="text-action h-[30px] text-[12px]"
                >
                  변경
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMsg(null);
                    void disconnect();
                  }}
                  className="text-action h-[30px] text-[12px]"
                >
                  연결 해제
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void connectDemoWallet()}
                  disabled={connecting}
                  className="text-action h-[30px] text-[12px]"
                >
                  {connecting ? "연결 중" : "데모 지갑 연결"}
                </button>
                <button
                  type="button"
                  onClick={openModal}
                  className="text-action h-[30px] text-[12px]"
                >
                  다른 지갑
                </button>
              </>
            )}
          </div>
        </div>
        <div className="mt-1 font-mono-tech text-[14px] font-medium text-[#181520]">
          {connected && publicKey ? `${walletName ?? "지갑"} · ${shortenPubkey(publicKey, 5, 5)}` : "연결 안 됨"}
        </div>
        {isDemoWallet && (
          <div className="mt-0.5 truncate text-[11px] text-[#494B5C]">
            {demoFundingNote ?? "확장 없이 쓰는 Devnet 체험 키 · 이 브라우저에만 저장"}
          </div>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <dt className="text-[11px] text-[#494B5C]">SOL</dt>
            <dd className="font-display mt-0.5 text-[26px] font-medium leading-none tracking-[-0.02em] text-[#181520]">
              {solBalance !== null ? solBalance.toFixed(3) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#494B5C]">dKRW</dt>
            <dd className="font-display mt-0.5 truncate text-[26px] font-medium leading-none tracking-[-0.02em] text-[#181520]">
              {dkrwBalance !== null ? formatEok(dkrwBalance, 2) : "—"}
            </dd>
          </div>
        </dl>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={claim}
          disabled={busy || !isLive}
          className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[3px] bg-[#181520] text-[15px] font-medium text-white disabled:opacity-40"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {busy ? "받는 중" : connected ? "1억 dKRW 받기" : "지갑 연결 후 1억 dKRW 받기"}
        </button>
        <div className="flex min-h-[18px] items-center justify-center gap-2 text-[12px]">
          {msg ? (
            <>
              <span className={msg.ok ? "text-[#181520]" : "text-[#9B1C1C]"}>{msg.text}</span>
              {msg.sig && <ExplorerLink sig={msg.sig} label="증빙" />}
            </>
          ) : (
            <span className="text-[#494B5C]">시험용 원화 토큰 · 실제 돈이 아닙니다</span>
          )}
        </div>
      </div>

      <Panel className="p-3.5">
        <div className="flex items-center justify-between text-[11px] text-[#494B5C]">
          <span>15일 회차 {series ? `#${series.seriesId}` : "#1"}</span>
          <span className={series ? "font-medium text-[#181520]" : ""}>
            {series ? series.stateKo : "대기"}
          </span>
        </div>
        <dl className="mt-2 grid grid-cols-3 gap-2">
          <div>
            <dt className="text-[10px] text-[#494B5C]">선순위</dt>
            <dd className="font-mono-tech text-[13px] font-medium text-[#181520]">
              {series ? formatEok(series.seniorSubscribedKrw, 0) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] text-[#494B5C]">후순위</dt>
            <dd className="font-mono-tech text-[13px] font-medium text-[#181520]">
              {series ? formatEok(series.juniorDepositedKrw, 0) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] text-[#494B5C]">선지급</dt>
            <dd className="font-mono-tech text-[13px] font-medium text-[#181520]">
              {series ? formatEok(series.totalAdvancedKrw, 2) : "—"}
            </dd>
          </div>
        </dl>
        <Link
          href="/console"
          className="mt-3 flex items-center justify-between border-t border-[#181520]/10 pt-2.5 text-[12px] font-medium text-[#181520]"
        >
          <span>실무 콘솔에서 전체 보기</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </Panel>
    </div>
  );
}
