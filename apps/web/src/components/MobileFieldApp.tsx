"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useWallet } from "./WalletContext";
import type { ChainStateResponse, ProofTxRecord } from "@/lib/types";
import {
  explorerAddressUrl,
  explorerTxUrl,
  formatDkrw,
  formatEok,
  formatKrw,
  sanitizeUiError,
  shortenPubkey,
} from "@/lib/format";
import { CreditGateVisualizer } from "./CreditGateVisualizer";
import { NoomoButton } from "./NoomoButton";
import { sortRevertProofs, useTwoPhaseGuideRun } from "./useTwoPhaseGuideRun";

type MobileTab = "status" | "run" | "proofs" | "wallet";

interface ProofsPayload {
  status: "VERIFIED" | "UNVERIFIED" | "PENDING_DEPLOY";
  deployment?: { programId?: string } | null;
  proofs?: {
    normalE2E: ProofTxRecord[];
    revertProofs: ProofTxRecord[];
    waterfallSummary?: {
      seedTag?: string;
      settlementSignature?: string;
      juniorDepositKrw?: number;
      seniorPrincipalKrw?: number;
      seniorCouponKrw?: number;
      juniorAbsorbedKrw?: number;
      seniorRecoveredKrw?: number;
      finalVaultBalance?: number;
      finalSeniorSupply?: number;
    };
  } | null;
}

const FAUCET_PRESETS = [
  { label: "1천만", value: 10_000_000 },
  { label: "5천만", value: 50_000_000 },
  { label: "1억", value: 100_000_000 },
];

export function MobileFieldApp() {
  const {
    connected,
    publicKey,
    walletName,
    solBalance,
    dkrwBalance,
    setDkrwMint,
    setModalOpen,
    refreshBalances,
  } = useWallet();

  const [tab, setTab] = useState<MobileTab>("status");
  const [chainState, setChainState] = useState<ChainStateResponse | null>(null);
  const [proofData, setProofData] = useState<ProofsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedProofId, setExpandedProofId] = useState<string | null>("R1");
  const [faucetAmount, setFaucetAmount] = useState<number>(50_000_000);
  const [faucetBusy, setFaucetBusy] = useState(false);
  const [faucetMsg, setFaucetMsg] = useState<{
    ok: boolean;
    text: string;
    sig?: string;
  } | null>(null);
  const [mobileUrl, setMobileUrl] = useState(
    "https://saebyeok-ledger.local/mobile",
  );

  const twoPhase = useTwoPhaseGuideRun(14);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setMobileUrl(`${window.location.origin}/mobile`);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        fetch("/api/chain/state?seedTag=console", { cache: "no-store" }),
        fetch("/api/proofs", { cache: "no-store" }),
      ]);
      const cJson = (await cRes.json()) as ChainStateResponse;
      const pJson = (await pRes.json()) as ProofsPayload;
      setChainState(cJson);
      setProofData(pJson);
      if (cJson.dkrwMint) setDkrwMint(cJson.dkrwMint);
    } catch {
      setChainState(null);
    } finally {
      setLoading(false);
    }
  }, [setDkrwMint]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const isLiveMarket =
    chainState?.status === "LIVE" && chainState.market !== null;
  const market = isLiveMarket ? chainState?.market ?? null : null;
  const seriesOne = isLiveMarket ? chainState?.series?.[0] ?? null : null;

  const normalE2E = proofData?.proofs?.normalE2E ?? [];
  const revertProofs = sortRevertProofs(proofData?.proofs?.revertProofs ?? []);
  const verifiedCount = revertProofs.filter((r) => r.rpcVerified).length;

  const handleFaucet = async () => {
    if (!isLiveMarket || !chainState?.dkrwMint) return;
    if (!publicKey) {
      setModalOpen(true);
      return;
    }
    setFaucetBusy(true);
    setFaucetMsg(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey, amount: faucetAmount }),
      });
      const data = (await res.json()) as {
        signature?: string;
        amountDkrw?: number;
        error?: string;
      };
      if (!res.ok) {
        setFaucetMsg({
          ok: false,
          text: sanitizeUiError(data.error || "발행 실패"),
        });
      } else {
        setFaucetMsg({
          ok: true,
          text: `${formatDkrw(data.amountDkrw)} 수령 확정`,
          sig: data.signature,
        });
        await refreshBalances();
      }
    } catch (err) {
      setFaucetMsg({
        ok: false,
        text: sanitizeUiError(
          err instanceof Error ? err.message : "요청 실패",
        ),
      });
    } finally {
      setFaucetBusy(false);
    }
  };

  const terminalShell = (
    <div className="relative flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-hidden bg-[#C9D2E7] md:min-h-[760px] md:border md:border-[#181520]">
      {/* Compact 54px Top Bar */}
      <header className="sticky top-0 z-30 flex h-[54px] shrink-0 items-center justify-between border-b border-[#181520]/15 bg-[#C9D2E7]/95 px-4 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="font-display text-base font-medium lowercase tracking-[-0.03em] text-[#181520]">
            saebyeok
          </span>
          <span className="rounded-full border border-[#181520]/40 px-2 py-0.5 font-mono-tech text-[10px] text-[#181520]">
            {chainState?.rpcConnected
              ? `SLOT #${chainState.slot?.toLocaleString("ko-KR") ?? "—"}`
              : "OFFLINE"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshAll}
            disabled={loading}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#181520]/30 text-[#181520]"
            aria-label="새로고침"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
          </button>
          <Link
            href="/"
            className="rounded-full border border-[#181520] px-2.5 py-1 font-mono-tech text-[10px] font-medium text-[#181520]"
          >
            PC
          </Link>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 px-4 pb-24 pt-4">
        {tab === "status" && (
          <>
            {/* Market Utilization Card */}
            <div className="noomo-slab space-y-3 p-4">
              <div className="flex items-center justify-between">
                <span className="noomo-micro text-[10px] text-[#494B5C]">
                  CONSOLE MARKET UTILIZATION
                </span>
                <span className="font-mono-tech text-[10px] font-semibold text-[#181520]">
                  {isLiveMarket ? "LIVE" : chainState?.status ?? "WAIT"}
                </span>
              </div>
              <div className="font-mono-tech text-2xl font-medium text-[#181520]">
                {market
                  ? `${formatEok(market.totalExposureKrw, 2)} / ${formatEok(market.totalLimitKrw, 0)}`
                  : "— / 88억"}
              </div>
              <div className="h-2 w-full bg-[#181520]/15">
                <div
                  style={{
                    width: `${
                      market && market.totalLimitKrw > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (market.totalExposureKrw / market.totalLimitKrw) *
                                100,
                            ),
                          )
                        : 0
                    }%`,
                  }}
                  className="h-full bg-[#181520]"
                />
              </div>
              <div className="flex justify-between font-mono-tech text-[11px] text-[#494B5C]">
                <span>
                  후순위{" "}
                  {seriesOne ? formatEok(seriesOne.juniorDepositedKrw, 1) : "—"}
                </span>
                <span>
                  선순위{" "}
                  {seriesOne
                    ? formatEok(seriesOne.seniorSubscribedKrw, 1)
                    : "—"}
                </span>
              </div>
            </div>

            {/* Live Buyer Credit Bars */}
            {isLiveMarket && chainState!.lines.length > 0 && (
              <div className="noomo-slab space-y-3 p-4">
                <div className="noomo-micro text-[10px] text-[#494B5C]">
                  BUYER CREDIT LINES
                </div>
                {chainState!.lines.map((line, i) => {
                  const matchedRole = chainState!.roles.find(
                    (r) => r.pubkey === line.buyer,
                  )?.role;
                  const buyerTag =
                    matchedRole === "buyerA"
                      ? "A"
                      : matchedRole === "buyerB"
                        ? "B"
                        : i === 0
                          ? "A"
                          : "B";
                  const nowSec =
                    chainState?.chainNowTs ?? Math.floor(Date.now() / 1000);
                  const expired =
                    line.overrideExpiry > 0 &&
                    nowSec > line.overrideExpiry &&
                    line.baseLimitKrw > 0;
                  const eff = expired ? line.baseLimitKrw : line.limitKrw;
                  const pct =
                    eff > 0
                      ? Math.min(100, Math.round((line.exposureKrw / eff) * 100))
                      : 0;
                  return (
                    <div
                      key={line.address}
                      className="space-y-1 border-t border-[#181520]/15 pt-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-tech font-medium text-[#181520]">
                          중도매인 {buyerTag} ({shortenPubkey(line.buyer, 4, 4)})
                        </span>
                        <span
                          className={`font-mono-tech text-[10px] ${
                            line.state === "Frozen"
                              ? "text-[#ED544D]"
                              : "text-[#494B5C]"
                          }`}
                        >
                          {formatEok(line.exposureKrw, 1)} /{" "}
                          {formatEok(eff, 1)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#181520]/15">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-[#181520]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Compact 5-Stage Gate Visualizer */}
            <div className="noomo-slab space-y-3 p-4">
              <div className="noomo-micro text-[10px] text-[#494B5C]">
                5-STAGE CREDIT GATE CHECK
              </div>
              <CreditGateVisualizer
                normalE2E={normalE2E}
                revertProofs={revertProofs}
                compact
              />
            </div>
          </>
        )}

        {tab === "run" && (
          <div className="space-y-4">
            <div className="noomo-slab-dense space-y-4 p-4">
              <div className="noomo-micro text-[10px] text-[#494B5C]">
                2-PHASE LIVE DEVNET E2E
              </div>
              <div className="text-base font-medium text-[#181520]">
                원터치 새 회차 Devnet 검증 실행
              </div>
              <p className="text-xs leading-relaxed text-[#231B35]">
                개설·낙찰·R1/R2 차단(Phase 1) 후 만기 경과와 R4·워터폴
                정산(Phase 2)을 연속 실행합니다.
              </p>
              <NoomoButton
                onClick={twoPhase.run}
                disabled={twoPhase.running}
                className="w-full"
              >
                {twoPhase.running ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {twoPhase.countdownSecs !== null
                        ? `대기 (${twoPhase.countdownSecs}s) · 정산 중`
                        : "Phase 1 실행 중..."}
                    </span>
                  </>
                ) : (
                  <span>새 회차 Devnet 실행 →</span>
                )}
              </NoomoButton>
            </div>

            {twoPhase.phaseLabel && (
              <div className="border-l-2 border-[#181520] bg-white/70 p-3 text-xs font-medium text-[#181520]">
                {twoPhase.phaseLabel}
              </div>
            )}

            {twoPhase.result && (
              <div className="noomo-slab space-y-3 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-tech text-[#494B5C]">
                    {twoPhase.result.seedTag}
                  </span>
                  <span className="rounded-full bg-[#181520] px-2.5 py-0.5 font-mono-tech text-[10px] text-white">
                    {twoPhase.result.status}
                  </span>
                </div>

                {twoPhase.result.error && (
                  <div className="text-xs text-[#ED544D]">
                    {sanitizeUiError(twoPhase.result.error)}
                  </div>
                )}

                {twoPhase.result.waterfall && (
                  <div className="border border-[#181520] bg-white/60 p-3 font-mono-tech text-[11px] text-[#181520]">
                    <div>
                      선순위{" "}
                      {twoPhase.result.waterfall.seniorPrincipalKrw.toLocaleString(
                        "ko-KR",
                      )}{" "}
                      →{" "}
                      {twoPhase.result.waterfall.seniorRecoveredKrw.toLocaleString(
                        "ko-KR",
                      )}{" "}
                      회수 (+{twoPhase.result.waterfall.seniorCouponKrw} 쿠폰)
                    </div>
                    <div className="mt-1">
                      Vault {twoPhase.result.waterfall.finalVaultBalance} ·
                      Supply {twoPhase.result.waterfall.finalSeniorSupply ?? 0}
                    </div>
                  </div>
                )}

                <div className="divide-y divide-[#181520]/15">
                  {twoPhase.result.steps.map((s) => (
                    <div
                      key={`${s.id}-${s.stepNumber}`}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#181520]">
                          {s.stepNumber}. {s.titleKo}
                        </div>
                        <div
                          className={`font-mono-tech text-[10px] ${
                            s.outcome === "EXPECTED_REVERT"
                              ? "text-[#ED544D]"
                              : "text-[#494B5C]"
                          }`}
                        >
                          {s.errorCode || s.confirmationStatus}
                        </div>
                      </div>
                      <a
                        href={explorerTxUrl(s.signature, "devnet")}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 font-mono-tech text-[11px] text-[#181520] underline"
                      >
                        ↗
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "proofs" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#181520] pb-2">
              <span className="noomo-micro text-[11px] text-[#181520]">
                R1 → R8 PROOFS
              </span>
              <span className="rounded-full bg-[#181520] px-2.5 py-0.5 font-mono-tech text-[10px] text-white">
                VERIFIED {normalE2E.filter((n) => n.rpcVerified).length}/
                {normalE2E.length} · {verifiedCount}/{revertProofs.length}
              </span>
            </div>

            {revertProofs.map((rv) => {
              const open = expandedProofId === rv.id;
              return (
                <div
                  key={rv.id}
                  className="noomo-slab border border-[#181520]/30 p-3.5"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedProofId(open ? null : rv.id)}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-tech mr-2 text-xs font-semibold text-[#181520]">
                        {rv.id}
                      </span>
                      <span className="text-xs font-medium text-[#181520]">
                        {rv.labelKo}
                      </span>
                    </div>
                    {open ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#181520]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#181520]" />
                    )}
                  </button>

                  {open && (
                    <div className="mt-3 space-y-2 border-t border-[#181520]/15 pt-2.5 text-[11px]">
                      <div className="flex justify-between font-mono-tech">
                        <span className="text-[#ED544D]">
                          Custom {rv.actualCode ?? rv.expectedCode} ·{" "}
                          {rv.actualError || rv.expectedError}
                        </span>
                        <span className="text-[#494B5C]">
                          {rv.slot ? `Slot #${rv.slot}` : "finalized"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tech text-[#494B5C]">
                          토큰 Δ = 0
                        </span>
                        <a
                          href={explorerTxUrl(rv.signature, "devnet")}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-[#181520] px-3 py-1 font-mono-tech text-[11px] text-white"
                        >
                          <span>Explorer ↗</span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === "wallet" && (
          <div className="space-y-4">
            <div className="noomo-slab space-y-3 p-4">
              <div className="flex items-center justify-between">
                <span className="noomo-micro text-[10px] text-[#494B5C]">
                  CONNECTED WALLET
                </span>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="rounded-full border border-[#181520] px-3 py-1 text-[11px] font-medium text-[#181520]"
                >
                  {connected ? "변경" : "연결"}
                </button>
              </div>
              <div className="font-mono-tech text-xs font-semibold text-[#181520]">
                {connected && publicKey
                  ? `${walletName} · ${shortenPubkey(publicKey, 6, 6)}`
                  : "브라우저 지갑 미연결"}
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-[#181520]/15 pt-3 font-mono-tech text-xs">
                <div>
                  <div className="text-[10px] text-[#494B5C]">SOL</div>
                  <div className="font-semibold text-[#181520]">
                    {solBalance !== null ? solBalance.toFixed(4) : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#494B5C]">dKRW</div>
                  <div className="font-semibold text-[#181520]">
                    {dkrwBalance !== null ? formatDkrw(dkrwBalance) : "—"}
                  </div>
                </div>
              </div>
            </div>

            <div className="noomo-slab space-y-3 p-4">
              <div className="text-xs font-semibold text-[#181520]">
                시험용 dKRW 수령 (실제 원화 아님)
              </div>
              <div className="flex gap-2">
                {FAUCET_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setFaucetAmount(p.value)}
                    className={`flex-1 rounded-full border border-[#181520] py-1.5 text-xs font-medium ${
                      faucetAmount === p.value
                        ? "bg-[#181520] text-white"
                        : "text-[#181520]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <NoomoButton
                variant="outline"
                disabled={faucetBusy || !isLiveMarket}
                onClick={handleFaucet}
                className="w-full"
              >
                {faucetBusy ? "발행 중..." : "시험용 dKRW 수령 →"}
              </NoomoButton>
              {faucetMsg && (
                <div
                  className={`text-xs ${
                    faucetMsg.ok ? "text-[#181520]" : "text-[#ED544D]"
                  }`}
                >
                  {faucetMsg.text}{" "}
                  {faucetMsg.sig && (
                    <a
                      href={explorerTxUrl(faucetMsg.sig, "devnet")}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      Explorer ↗
                    </a>
                  )}
                </div>
              )}
            </div>

            {seriesOne && (
              <div className="noomo-slab space-y-2 p-4 text-xs">
                <div className="noomo-micro text-[10px] text-[#494B5C]">
                  SERIES #{seriesOne.seriesId} ({seriesOne.stateKo})
                </div>
                <div className="font-mono-tech text-[#181520]">
                  선순위 {formatKrw(seriesOne.seniorSubscribedKrw)} · 후순위{" "}
                  {formatKrw(seriesOne.juniorDepositedKrw)}
                </div>
              </div>
            )}

            <NoomoButton href="/console" className="w-full">
              전체 실무 콘솔로 이동 →
            </NoomoButton>
          </div>
        )}
      </div>

      {/* 64px Native Thumb-Zone Bottom Bar */}
      <nav
        aria-label="모바일 현장 메뉴"
        className="fixed bottom-0 left-0 z-40 grid h-[64px] w-full grid-cols-4 border-t border-[#181520]/20 bg-[#CAD6EC]/96 backdrop-blur-md md:sticky"
      >
        {(
          [
            { id: "status", label: "현황", icon: Activity },
            { id: "run", label: "실행", icon: Play },
            { id: "proofs", label: "증빙", icon: ShieldCheck },
            { id: "wallet", label: "지갑", icon: Wallet },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                active
                  ? "bg-[#181520] text-white"
                  : "text-[#181520] opacity-75"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-[100dvh] md:mx-auto md:flex md:max-w-6xl md:items-center md:justify-between md:gap-12 md:px-10 md:py-12">
      {/* Mobile full-bleed / Desktop 410px Terminal */}
      <div className="w-full md:w-[410px] md:shrink-0 md:shadow-2xl">
        {terminalShell}
      </div>

      {/* Desktop Right Rail Showcase */}
      <aside className="hidden md:block md:flex-1 md:space-y-8">
        <div>
          <div className="noomo-micro text-[#494B5C]">
            BUSAN FIELD TERMINAL // MOBILE HANDOFF
          </div>
          <h1 className="font-display mt-2 text-4xl font-medium tracking-[-0.025em] text-[#181520]">
            새벽 위판 현장 모바일 단말
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#231B35]">
            폰 카메라로 QR 코드를 스캔하면 별도 앱 설치 없이 현장에서 실시간
            한도 현황, 2단계 Devnet 회차 실행, R1–R8 차단 증빙을 바로 확인할
            수 있습니다.
          </p>
        </div>

        <div className="noomo-slab flex items-center gap-6 p-6">
          <div className="border border-[#181520] bg-white p-3">
            <QRCodeSVG
              value={mobileUrl}
              size={140}
              bgColor="#FFFFFF"
              fgColor="#181520"
              level="M"
            />
          </div>
          <div className="space-y-2 text-xs">
            <div className="font-semibold text-[#181520]">
              폰 카메라로 스캔해 현장에서 바로 실행
            </div>
            <div className="font-mono-tech text-[#494B5C]">
              {chainState?.rpcConnected
                ? `LIVE DEVNET SLOT #${chainState.slot?.toLocaleString("ko-KR") ?? "—"}`
                : "DEVNET CONNECTING"}
            </div>
            {proofData?.deployment?.programId && (
              <a
                href={explorerAddressUrl(
                  proofData.deployment.programId,
                  "devnet",
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono-tech text-[#181520] underline underline-offset-4"
              >
                <span>
                  Program {shortenPubkey(proofData.deployment.programId, 5, 5)}
                </span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <NoomoButton href="/console">실무 콘솔로 이동 →</NoomoButton>
          <Link
            href="/"
            className="noomo-micro inline-flex h-[44px] items-center rounded-full border border-[#181520] px-5 font-medium text-[#181520] hover:bg-[#181520] hover:text-white"
          >
            개요 페이지로 →
          </Link>
        </div>
      </aside>
    </div>
  );
}
