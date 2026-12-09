"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { useWallet } from "./WalletContext";
import type { ChainStateResponse, ProofTxRecord } from "@/lib/types";
import {
  explorerAddressUrl,
  explorerTxUrl,
  formatDkrw,
  formatEok,
  formatKrw,
  formatTimestampKst,
  sanitizeUiError,
  shortenPubkey,
} from "@/lib/format";
import { NoomoButton } from "./NoomoButton";
import { sortRevertProofs } from "./useTwoPhaseGuideRun";

type ConsoleTab = "operator" | "broker" | "investor" | "audit";

const AMOUNT_PRESETS = [
  { label: "5천만", value: "50000000" },
  { label: "1억", value: "100000000" },
  { label: "2억", value: "200000000" },
  { label: "4억", value: "400000000" },
];

const FAUCET_PRESETS = [
  { label: "1천만", value: "10000000" },
  { label: "5천만", value: "50000000" },
  { label: "1억", value: "100000000" },
];

const SPECIES_PRESETS = [
  { code: "101", label: "갈고등어" },
  { code: "102", label: "살오징어" },
  { code: "103", label: "고등어" },
  { code: "104", label: "방어류" },
];

export function ConsoleWorkspace() {
  const {
    connected,
    publicKey,
    walletName,
    solBalance,
    dkrwBalance,
    setDkrwMint,
    setModalOpen,
    refreshBalances,
    signAndSendBase64Tx,
  } = useWallet();

  const [activeTab, setActiveTab] = useState<ConsoleTab>("operator");
  const [chainState, setChainState] = useState<ChainStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchFailed, setFetchFailed] = useState(false);

  const [canonicalProofs, setCanonicalProofs] = useState<ProofTxRecord[]>([]);
  const [proofStatus, setProofStatus] = useState<string>("LOADING");

  const [seriesIdInput, setSeriesIdInput] = useState("1");
  const [juniorAmount, setJuniorAmount] = useState("50000000");
  const [tenorSecsInput, setTenorSecsInput] = useState("1296000");
  const [overrideBuyerRole, setOverrideBuyerRole] = useState("buyerA");
  const [overrideNewCap, setOverrideNewCap] = useState("300000000");
  const [overrideReason, setOverrideReason] = useState("");

  const [saleBuyerRole, setSaleBuyerRole] = useState("buyerA");
  const [saleLotId, setSaleLotId] = useState("101");
  const [saleSpeciesCode, setSaleSpeciesCode] = useState("101");
  const [saleWeightKg, setSaleWeightKg] = useState("20000");
  const [saleUnitPrice, setSaleUnitPrice] = useState("5000");
  const [repayLotId, setRepayLotId] = useState("101");
  const [defaultLotId, setDefaultLotId] = useState("101");
  const [repayAmount, setRepayAmount] = useState("100000000");
  const [repayBuyerRole, setRepayBuyerRole] = useState<"buyerA" | "buyerB">(
    "buyerA",
  );

  const [faucetAmount, setFaucetAmount] = useState("50000000");
  const [subscribeSeriesId, setSubscribeSeriesId] = useState("1");
  const [subscribeAmount, setSubscribeAmount] = useState("50000000");

  const [operatorToken, setOperatorToken] = useState("");
  const [authPanelOpen, setAuthPanelOpen] = useState(false);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    kind: "ok" | "err" | "warn";
    text: string;
    signature?: string;
  } | null>(null);

  const loadChainState = useCallback(async () => {
    setLoading(true);
    setFetchFailed(false);
    try {
      const res = await fetch("/api/chain/state?seedTag=console", {
        cache: "no-store",
      });
      const json = (await res.json()) as ChainStateResponse;
      setChainState(json);
      if (json.dkrwMint) {
        setDkrwMint(json.dkrwMint);
      }
      if (json.series.length > 0) {
        setSubscribeSeriesId(String(json.series[0].seriesId));
      }
      if (res.status >= 500 && json.status === "RPC_ERROR") {
        setFetchFailed(false);
      }
    } catch {
      setFetchFailed(true);
      setChainState(null);
    } finally {
      setLoading(false);
    }
  }, [setDkrwMint]);

  const loadCanonicalProofs = useCallback(async () => {
    try {
      const res = await fetch("/api/proofs", { cache: "no-store" });
      const json = (await res.json()) as {
        status?: string;
        proofs?: {
          normalE2E?: ProofTxRecord[];
          revertProofs?: ProofTxRecord[];
        } | null;
      };
      setProofStatus(json.status ?? "UNVERIFIED");
      if (json.proofs) {
        setCanonicalProofs([
          ...(json.proofs.normalE2E ?? []),
          ...sortRevertProofs(json.proofs.revertProofs ?? []),
        ]);
      } else {
        setCanonicalProofs([]);
      }
    } catch {
      setProofStatus("UNVERIFIED");
      setCanonicalProofs([]);
    }
  }, []);

  useEffect(() => {
    loadChainState();
    loadCanonicalProofs();
  }, [loadChainState, loadCanonicalProofs]);

  const rpcBlocked = fetchFailed || chainState?.status === "RPC_ERROR";
  const isLiveMarket =
    !rpcBlocked && chainState?.status === "LIVE" && chainState.market !== null;

  const runAction = async (
    action: string,
    role: string,
    params: Record<string, unknown>,
  ) => {
    if (!isLiveMarket) return;
    setActionBusy(true);
    setActionFeedback(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (operatorToken.trim()) {
        headers["x-operator-token"] = operatorToken.trim();
      }
      const enrichedParams =
        connected && publicKey && !params.wallet
          ? { ...params, wallet: publicKey }
          : params;

      const res = await fetch("/api/console/action", {
        method: "POST",
        headers,
        body: JSON.stringify({ action, role, params: enrichedParams }),
      });
      const data = (await res.json()) as {
        status?: string;
        signature?: string;
        txBase64?: string;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        setActionFeedback({
          kind: res.status === 503 ? "warn" : "err",
          text: sanitizeUiError(
            data.error || "온체인 작업 실행에 실패했습니다.",
          ),
          signature: data.signature,
        });
        return;
      }

      if (data.txBase64) {
        const sig = await signAndSendBase64Tx(data.txBase64);
        setActionFeedback({
          kind: "ok",
          text: "연결된 브라우저 지갑으로 서명 및 Devnet 전송이 완료되었습니다.",
          signature: sig,
        });
      } else {
        setActionFeedback({
          kind: "ok",
          text: data.message || "Devnet 트랜잭션이 확정되었습니다.",
          signature: data.signature,
        });
      }

      await loadChainState();
      await refreshBalances();
    } catch (err) {
      setActionFeedback({
        kind: "err",
        text: sanitizeUiError(
          err instanceof Error
            ? err.message
            : "실행 중 예기치 않은 오류가 발생했습니다.",
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleFaucet = async () => {
    if (!isLiveMarket || !chainState?.dkrwMint) return;
    if (!publicKey) {
      setModalOpen(true);
      return;
    }
    setActionBusy(true);
    setActionFeedback(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: publicKey,
          amount: Number(faucetAmount) || 50_000_000,
        }),
      });
      const data = (await res.json()) as {
        signature?: string;
        amountDkrw?: number;
        error?: string;
      };
      if (!res.ok) {
        setActionFeedback({
          kind: res.status === 503 ? "warn" : "err",
          text: sanitizeUiError(
            data.error || "시험용 dKRW 수령에 실패했습니다.",
          ),
          signature: data.signature,
        });
        return;
      }
      setActionFeedback({
        kind: "ok",
        text: `시험용 원화 토큰(실제 원화 아님) ${formatDkrw(data.amountDkrw)} 수령이 확정되었습니다.`,
        signature: data.signature,
      });
      await refreshBalances();
    } catch (err) {
      setActionFeedback({
        kind: "err",
        text: sanitizeUiError(
          err instanceof Error ? err.message : "토큰 수령 요청에 실패했습니다.",
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const market = isLiveMarket ? chainState?.market ?? null : null;
  const marketUtilizationPct =
    market && market.totalLimitKrw > 0
      ? Math.min(
          100,
          Math.round((market.totalExposureKrw / market.totalLimitKrw) * 100),
        )
      : 0;
  const totalJuniorDeposited = isLiveMarket
    ? (chainState?.series ?? []).reduce((sum, s) => sum + s.juniorDepositedKrw, 0)
    : null;
  const totalJuniorLoss = isLiveMarket
    ? (chainState?.series ?? []).reduce((sum, s) => sum + s.juniorLossKrw, 0)
    : null;

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-5 pb-28 pt-28 sm:px-10 sm:pt-36">
      {/* Header & Live Telemetry Strip */}
      <section className="space-y-6 border-b border-[#181520] pb-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="noomo-micro text-[#494B5C]">
              ROUTE 03 // LIVE SOLANA DEVNET CONSOLE (SEED: console)
            </div>
            <h1 className="font-display mt-2 text-[clamp(2.3rem,5vw,4.5rem)] font-medium leading-[1.04] tracking-[-0.03em] text-[#181520]">
              새벽장부 실무 콘솔
            </h1>
            <p className="mt-2 text-sm text-[#231B35]">
              가상 수치 없이 Solana Devnet 실시간 계정 상태와 서명만 처리합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono-tech rounded-full border border-[#181520] px-4 py-1.5 text-xs font-medium text-[#181520]">
              {chainState?.rpcConnected
                ? `DEVNET SLOT #${chainState.slot?.toLocaleString("ko-KR") ?? "—"}`
                : "DEVNET DISCONNECTED"}
            </span>
            <button
              type="button"
              onClick={loadChainState}
              disabled={loading}
              className="noomo-micro inline-flex h-[36px] items-center gap-1.5 rounded-full bg-[#181520] px-4 text-xs font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-45"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span>새로고침</span>
            </button>
          </div>
        </div>

        {/* Sharp 0px Frosted Telemetry Header Strip */}
        <div className="noomo-slab grid grid-cols-2 border border-[#181520]/20 sm:grid-cols-4">
          <div className="border-b border-r border-[#181520]/15 p-4 sm:border-b-0">
            <div className="noomo-micro text-[10px] text-[#494B5C]">
              CONSOLE MARKET
            </div>
            <div className="font-mono-tech mt-1 text-sm font-semibold text-[#181520]">
              {market ? shortenPubkey(market.address, 5, 5) : "미연결/미초기화"}
            </div>
          </div>
          <div className="border-b border-[#181520]/15 p-4 sm:border-b-0 sm:border-r">
            <div className="noomo-micro text-[10px] text-[#494B5C]">
              MARKET EXPOSURE
            </div>
            <div className="font-mono-tech mt-1 text-lg font-medium text-[#181520]">
              {market ? formatEok(market.totalExposureKrw, 2) : "—"}
            </div>
          </div>
          <div className="border-r border-[#181520]/15 p-4">
            <div className="noomo-micro text-[10px] text-[#494B5C]">
              MARKET CEILING
            </div>
            <div className="font-mono-tech mt-1 text-lg font-medium text-[#181520]">
              {market
                ? `${formatEok(market.totalLimitKrw, 2)} (${marketUtilizationPct}%)`
                : "—"}
            </div>
          </div>
          <div className="p-4">
            <div className="noomo-micro text-[10px] text-[#494B5C]">
              JUNIOR DEPOSITED
            </div>
            <div className="font-mono-tech mt-1 text-lg font-medium text-[#181520]">
              {totalJuniorDeposited !== null
                ? formatKrw(totalJuniorDeposited)
                : "—"}
            </div>
          </div>
        </div>
      </section>

      {/* STRICT RPC FAILURE / UNINITIALIZED BANNERS */}
      {rpcBlocked && (
        <div
          role="alert"
          className="border-l-4 border-[#ED544D] bg-white/75 p-5 text-xs text-[#181520]"
        >
          <div className="font-mono-tech text-sm font-semibold text-[#9B1C1C]">
            BLOCKED · Devnet RPC 연결 확인 필요
          </div>
          <p className="mt-1.5 leading-relaxed text-[#231B35]">
            {sanitizeUiError(chainState?.error) ||
              "Solana Devnet RPC 노드로부터 실시간 계정 상태를 가져오지 못했습니다. 임의 추정치나 캐시된 모의 데이터를 표시하지 않으며, 모든 실거래 실행 버튼이 잠겼습니다."}
          </p>
          <p className="font-mono-tech mt-1 text-[11px] text-[#494B5C]">
            RPC: {chainState?.rpcUrl || "https://api.devnet.solana.com"}
          </p>
        </div>
      )}

      {!rpcBlocked && chainState?.status === "PENDING_DEPLOY" && (
        <div className="border-l-4 border-[#ED544D] bg-white/70 p-5 text-xs text-[#181520]">
          <div className="font-mono-tech text-sm font-semibold text-[#9B1C1C]">
            PENDING_DEPLOY · 프로그램 배포 대기 (슬롯 #
            {chainState.slot?.toLocaleString("ko-KR")})
          </div>
          <p className="mt-1.5 text-[#231B35]">
            Solana Devnet RPC는 정상 연결되어 있으나, 배포
            매니페스트(data/deployment.json)가 아직 생성되지 않았습니다.
          </p>
        </div>
      )}

      {!rpcBlocked && chainState?.status === "UNINITIALIZED" && (
        <div className="border-l-4 border-[#ED544D] bg-white/70 p-5 text-xs text-[#181520]">
          <div className="font-mono-tech text-sm font-semibold text-[#9B1C1C]">
            UNINITIALIZED · console 시드 시장 계정 미초기화
          </div>
          <p className="mt-1.5 text-[#231B35]">
            프로그램({shortenPubkey(chainState.programId, 5, 5)})은 확인되었으나
            seed_tag=&quot;console&quot; 시장 계정이 아직 초기화되지 않았습니다.
          </p>
        </div>
      )}

      {/* Action Feedback Banner */}
      {actionFeedback && (
        <div
          className={`flex flex-col gap-2 border-l-4 p-4 text-xs sm:flex-row sm:items-center sm:justify-between ${
            actionFeedback.kind === "ok"
              ? "border-[#181520] bg-white/75 text-[#181520]"
              : "border-[#ED544D] bg-white/80 text-[#9B1C1C]"
          }`}
        >
          <span className="font-medium">{actionFeedback.text}</span>
          {actionFeedback.signature && (
            <a
              href={explorerTxUrl(actionFeedback.signature, "devnet")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 font-mono-tech text-[11px] text-[#181520] underline underline-offset-4"
            >
              <span>{shortenPubkey(actionFeedback.signature, 6, 6)}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {/* Signing Authority Disclosure & Optional Operator Token */}
      <section className="noomo-slab p-5 text-xs text-[#181520]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="font-semibold">
              서명 권한 안내 · 투자자(지갑 직접 서명) / 운영·경매·청산(역할
              지갑 또는 권한 인증 토큰)
            </div>
            <p className="text-[#231B35]">
              선순위 투자자 청약·상환은 연결된 Phantom/Solflare 지갑으로 직접
              서명합니다. 운영·경매·청산 서버 서명은 인증 토큰이 필요하며,
              전체 자동 흐름은 격리된 /guide 페이지에서 원클릭으로 실행할 수
              있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthPanelOpen((v) => !v)}
            className="noomo-micro inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#181520] px-4 py-1.5 text-[11px] font-medium text-[#181520] hover:bg-[#181520] hover:text-white"
          >
            <span>운영자 인증 토큰</span>
            {authPanelOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {authPanelOpen && (
          <div className="mt-4 flex flex-col gap-3 border-t border-[#181520]/20 pt-4 sm:flex-row sm:items-center">
            <input
              id="console-operator-token"
              name="operatorToken"
              type="password"
              value={operatorToken}
              onChange={(e) => setOperatorToken(e.target.value)}
              placeholder="운영자 인증 토큰 입력 (브라우저 메모리에만 임시 유지)"
              className="font-mono-tech flex-1 border-0 border-b border-[#181520] bg-transparent pb-2 text-xs text-[#181520] placeholder:text-[#494B5C] focus:outline-none"
            />
            <span className="font-mono-tech text-[11px] text-[#494B5C]">
              {operatorToken.trim() ? "TOKEN SET" : "NO TOKEN"}
            </span>
          </div>
        )}
      </section>

      {/* Noomo Bare Uppercase Role Tabs */}
      <div className="telemetry-scroll flex items-center gap-6 overflow-x-auto border-b border-[#181520]/25 sm:gap-10">
        {(
          [
            { id: "operator", label: "01 운영자" },
            { id: "broker", label: "02 중도매인" },
            { id: "investor", label: "03 투자자" },
            { id: "audit", label: "04 감사 원장" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 border-b-2 pb-3.5 text-sm font-medium tracking-[0.02em] transition-colors sm:text-base ${
                active
                  ? "border-[#181520] text-[#181520]"
                  : "border-transparent text-[#494B5C] hover:text-[#181520]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OPERATOR */}
      {activeTab === "operator" && (
        <section className="space-y-10">
          <div className="noomo-slab p-6 sm:p-8">
            <div className="flex flex-col gap-2 border-b border-[#181520] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="noomo-micro text-[#494B5C]">
                  ROLE 01 // MARKET OPERATOR & LIQUIDATOR
                </div>
                <h2 className="mt-1 text-xl font-medium text-[#181520]">
                  {rpcBlocked
                    ? "Devnet RPC 연결 차단 — 시장 실시간 계측 중단"
                    : isLiveMarket
                      ? "시장 총노출액 vs 총한도 실시간 계측"
                      : "시장 총노출액 및 한도 계측 (초기화 대기)"}
                </h2>
              </div>
              <div className="font-mono-tech text-xs text-[#494B5C]">
                {totalJuniorLoss !== null
                  ? `누적 후순위 손실: ${formatKrw(totalJuniorLoss)}`
                  : "실계정 조회 대기"}
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-[#231B35]">
                <span>시장 총한도 점유율</span>
                <span className="font-mono-tech font-semibold text-[#181520]">
                  {market ? `${marketUtilizationPct}%` : "N/A"}
                </span>
              </div>
              <div className="mt-2 h-2 w-full bg-[#181520]/12">
                <div
                  style={{ width: `${marketUtilizationPct}%` }}
                  className="h-full bg-[#181520] transition-all"
                />
              </div>
            </div>

            {/* Bottom-Border-Only Forms */}
            <div className="mt-10 grid gap-10 lg:grid-cols-3">
              {/* 1. 후순위 예치 */}
              <div className="space-y-5 border-t border-[#181520]/25 pt-5">
                <div className="text-base font-medium text-[#181520]">
                  어시장 후순위 예치 (operator)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AMOUNT_PRESETS.map((p) => (
                    <button
                      key={`jr-${p.value}`}
                      type="button"
                      onClick={() => setJuniorAmount(p.value)}
                      className={`rounded-full border border-[#181520] px-3 py-1 text-[11px] font-medium transition-colors ${
                        juniorAmount === p.value
                          ? "bg-[#181520] text-white"
                          : "text-[#181520]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <label className="block" htmlFor="jr-series-id">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      SERIES ID
                    </span>
                    <input
                      id="jr-series-id"
                      name="juniorSeriesId"
                      type="number"
                      value={seriesIdInput}
                      onChange={(e) => setSeriesIdInput(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                  <label className="block" htmlFor="jr-amount">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      AMOUNT (dKRW)
                    </span>
                    <input
                      id="jr-amount"
                      name="juniorAmount"
                      type="number"
                      value={juniorAmount}
                      onChange={(e) => setJuniorAmount(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                </div>
                <NoomoButton
                  disabled={actionBusy || !isLiveMarket}
                  onClick={() =>
                    runAction("deposit_junior", "operator", {
                      seriesId: Number(seriesIdInput),
                      amount: Number(juniorAmount),
                    })
                  }
                  className="w-full"
                >
                  후순위 예치 실행 →
                </NoomoButton>
              </div>

              {/* 2. 새벽 회차 개설 / 활성화 */}
              <div className="space-y-5 border-t border-[#181520]/25 pt-5">
                <div className="text-base font-medium text-[#181520]">
                  새벽 회차 개설·활성화 (operator)
                </div>
                <div className="space-y-4">
                  <label className="block" htmlFor="op-series-id">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      SERIES ID (u32)
                    </span>
                    <input
                      id="op-series-id"
                      name="openSeriesId"
                      type="number"
                      value={seriesIdInput}
                      onChange={(e) => setSeriesIdInput(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                  <label className="block" htmlFor="op-tenor-secs">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      TENOR SECONDS (MIN 10s)
                    </span>
                    <input
                      id="op-tenor-secs"
                      name="tenorSecs"
                      type="number"
                      value={tenorSecsInput}
                      onChange={(e) => setTenorSecsInput(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <NoomoButton
                    variant="outline"
                    disabled={actionBusy || !isLiveMarket}
                    onClick={() =>
                      runAction("open_series", "operator", {
                        seriesId: Number(seriesIdInput),
                        tenorSecs: Number(tenorSecsInput),
                      })
                    }
                  >
                    회차 개설
                  </NoomoButton>
                  <NoomoButton
                    disabled={actionBusy || !isLiveMarket}
                    onClick={() =>
                      runAction("activate_series", "operator", {
                        seriesId: Number(seriesIdInput),
                      })
                    }
                  >
                    활성화 →
                  </NoomoButton>
                </div>
              </div>

              {/* 3. 한도 재량 조정 */}
              <div className="space-y-5 border-t border-[#181520]/25 pt-5">
                <div className="text-base font-medium text-[#181520]">
                  한도 재량 조정 (감사 사유 기록)
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["buyerA", "buyerB"] as const).map((r) => (
                    <button
                      key={`ov-${r}`}
                      type="button"
                      onClick={() => setOverrideBuyerRole(r)}
                      className={`rounded-full border border-[#181520] px-3.5 py-1 font-mono-tech text-[11px] font-medium ${
                        overrideBuyerRole === r
                          ? "bg-[#181520] text-white"
                          : "text-[#181520]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <div className="space-y-4">
                  <label className="block" htmlFor="ov-new-cap">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      NEW LIMIT (KRW)
                    </span>
                    <input
                      id="ov-new-cap"
                      name="overrideNewCap"
                      type="number"
                      value={overrideNewCap}
                      onChange={(e) => setOverrideNewCap(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                  <label className="block" htmlFor="ov-reason">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      AUDIT REASON (REQUIRED)
                    </span>
                    <input
                      id="ov-reason"
                      name="overrideReason"
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="조정 사유 입력"
                      className="mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] placeholder:text-[#494B5C] focus:outline-none"
                    />
                  </label>
                </div>
                <NoomoButton
                  disabled={
                    actionBusy || !isLiveMarket || !overrideReason.trim()
                  }
                  onClick={() =>
                    runAction("override_limit", "operator", {
                      buyerRole: overrideBuyerRole,
                      newLimitKrw: Number(overrideNewCap),
                      reason: overrideReason.trim(),
                    })
                  }
                  className="w-full"
                >
                  재량 조정 및 감사 기록 →
                </NoomoButton>
              </div>
            </div>

            {/* 4. 만기 부도 처리 및 워터폴 정산 */}
            <div className="mt-10 flex flex-col gap-5 border-t border-[#181520] pt-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="text-base font-medium text-[#181520]">
                  만기 부도 처리 및 워터폴 정산 (liquidator)
                </div>
                <p className="mt-1 text-xs text-[#231B35]">
                  만기·유예가 경과한 미상환 채권 부도 처리 또는 회차 워터폴
                  정산을 실행합니다.
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex flex-col gap-2" htmlFor="liq-default-lot">
                  <span className="noomo-micro text-[10px] text-[#494B5C]">
                    LOT ID
                  </span>
                  <input
                    id="liq-default-lot"
                    name="defaultLotId"
                    type="number"
                    value={defaultLotId}
                    onChange={(e) => setDefaultLotId(e.target.value)}
                    className="font-mono-tech w-24 border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                  />
                </label>
                <NoomoButton
                  variant="outline"
                  disabled={actionBusy || !isLiveMarket}
                  onClick={() =>
                    runAction("mark_default", "liquidator", {
                      seriesId: Number(seriesIdInput),
                      lotId: Number(defaultLotId),
                    })
                  }
                >
                  부도 처리
                </NoomoButton>
                <NoomoButton
                  disabled={actionBusy || !isLiveMarket}
                  onClick={() =>
                    runAction("settle_series", "liquidator", {
                      seriesId: Number(seriesIdInput),
                    })
                  }
                >
                  회차 정산 →
                </NoomoButton>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: BROKER */}
      {activeTab === "broker" && (
        <section className="space-y-10">
          <div className="noomo-slab space-y-8 p-6 sm:p-8">
            <div className="border-b border-[#181520] pb-4">
              <div className="noomo-micro text-[#494B5C]">
                ROLE 02 // BROKER LINES & LINKED GROUPS
              </div>
              <h2 className="mt-1 text-xl font-medium text-[#181520]">
                중도매인 개인 한도 및 연계 한도(동일 자금주) 합산 현황
              </h2>
            </div>

            {isLiveMarket &&
            (chainState!.lines.length > 0 || chainState!.groups.length > 0) ? (
              <div className="grid gap-6 md:grid-cols-2">
                {chainState!.groups.map((grp) => {
                  const pct =
                    grp.limitKrw > 0
                      ? Math.min(
                          100,
                          Math.round((grp.exposureKrw / grp.limitKrw) * 100),
                        )
                      : 0;
                  return (
                    <div
                      key={grp.address}
                      className="border border-[#181520] bg-white/45 p-5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="noomo-micro text-[#181520]">
                          연계 한도(동일 자금주)
                        </span>
                        <span className="font-mono-tech text-xs text-[#494B5C]">
                          GROUP #{grp.groupId}
                        </span>
                      </div>
                      <div className="font-mono-tech mt-2 flex items-center justify-between text-xs">
                        <span>합산 노출 {formatKrw(grp.exposureKrw)}</span>
                        <span className="font-semibold">
                          상한 {formatKrw(grp.limitKrw)}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full bg-[#181520]/15">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-[#181520]"
                        />
                      </div>
                    </div>
                  );
                })}

                {chainState!.lines.map((line) => {
                  const nowSec =
                    chainState?.chainNowTs ?? Math.floor(Date.now() / 1000);
                  const isOverrideExpired =
                    line.overrideExpiry > 0 &&
                    nowSec > line.overrideExpiry &&
                    line.baseLimitKrw > 0;
                  const effectiveLimitKrw = isOverrideExpired
                    ? line.baseLimitKrw
                    : line.limitKrw;
                  const pct =
                    effectiveLimitKrw > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (line.exposureKrw / effectiveLimitKrw) * 100,
                          ),
                        )
                      : 0;
                  return (
                    <div
                      key={line.address}
                      className="border border-[#181520] bg-white/45 p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-tech text-sm font-semibold text-[#181520]">
                          {shortenPubkey(line.buyer, 5, 5)}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isOverrideExpired && (
                            <span className="rounded-full border border-[#181520] px-2.5 py-0.5 text-[10px] font-medium text-[#181520]">
                              한시 증액 만료 → 기본 한도 적용
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] ${
                              line.state === "Frozen"
                                ? "border border-[#ED544D] text-[#9B1C1C]"
                                : "bg-[#181520] text-white"
                            }`}
                          >
                            {line.state === "Frozen"
                              ? "동결됨"
                              : "정상 거래 가능"}
                          </span>
                        </div>
                      </div>
                      <div className="font-mono-tech mt-2 flex items-center justify-between text-xs">
                        <span>현재 외상 {formatKrw(line.exposureKrw)}</span>
                        <span className="font-semibold">
                          실효 한도 {formatKrw(effectiveLimitKrw)}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full bg-[#181520]/15">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-[#181520]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="border-l-2 border-[#181520] bg-white/35 p-4 text-xs text-[#231B35]">
                {rpcBlocked
                  ? "Devnet RPC 연결 차단으로 중도매인 한도 계정을 조회할 수 없습니다."
                  : "현재 Devnet에서 조회된 중도매인 외상 한도 계정이 없습니다."}
              </div>
            )}

            {/* Auction Record & Repay Forms */}
            <div className="grid gap-10 border-t border-[#181520] pt-8 md:grid-cols-2">
              <div className="space-y-5">
                <div className="text-base font-medium text-[#181520]">
                  위판 낙찰 외상 채권 기록 (auctioneer)
                </div>

                <div className="flex flex-wrap gap-2">
                  {(["buyerA", "buyerB"] as const).map((r) => (
                    <button
                      key={`sale-${r}`}
                      type="button"
                      onClick={() => setSaleBuyerRole(r)}
                      className={`rounded-full border border-[#181520] px-3.5 py-1 font-mono-tech text-xs font-medium ${
                        saleBuyerRole === r
                          ? "bg-[#181520] text-white"
                          : "text-[#181520]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                  {SPECIES_PRESETS.map((sp) => (
                    <button
                      key={sp.code}
                      type="button"
                      onClick={() => setSaleSpeciesCode(sp.code)}
                      className={`rounded-full border border-[#181520] px-3 py-1 text-xs font-medium ${
                        saleSpeciesCode === sp.code
                          ? "bg-[#181520] text-white"
                          : "text-[#181520]"
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <label className="block" htmlFor="sale-lot-id">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      LOT ID
                    </span>
                    <input
                      id="sale-lot-id"
                      name="saleLotId"
                      type="number"
                      value={saleLotId}
                      onChange={(e) => setSaleLotId(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                  <label className="block" htmlFor="sale-weight-kg">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      WEIGHT (KG)
                    </span>
                    <input
                      id="sale-weight-kg"
                      name="saleWeightKg"
                      type="number"
                      value={saleWeightKg}
                      onChange={(e) => setSaleWeightKg(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                  <label className="block" htmlFor="sale-unit-price">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      UNIT PRICE (KRW)
                    </span>
                    <input
                      id="sale-unit-price"
                      name="saleUnitPrice"
                      type="number"
                      value={saleUnitPrice}
                      onChange={(e) => setSaleUnitPrice(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between border-b border-[#181520]/25 pb-2 text-xs">
                  <span className="text-[#494B5C]">
                    자동 산출 위판액 (중량 × 단가)
                  </span>
                  <span className="font-mono-tech text-sm font-semibold text-[#181520]">
                    {formatKrw(
                      (Number(saleWeightKg) || 0) *
                        (Number(saleUnitPrice) || 0),
                    )}
                  </span>
                </div>

                <NoomoButton
                  disabled={actionBusy || !isLiveMarket}
                  onClick={() =>
                    runAction("record_sale", "auctioneer", {
                      seriesId: Number(seriesIdInput),
                      buyerRole: saleBuyerRole,
                      lotId: Number(saleLotId),
                      speciesCode: Number(saleSpeciesCode),
                      weightKg: Number(saleWeightKg),
                      unitPrice: Number(saleUnitPrice),
                    })
                  }
                  className="w-full"
                >
                  낙찰 채권 온체인 기록 →
                </NoomoButton>
              </div>

              <div className="space-y-5">
                <div className="text-base font-medium text-[#181520]">
                  시험용 dKRW 외상 상환 (buyer)
                </div>

                <div className="flex flex-wrap gap-2">
                  {(["buyerA", "buyerB"] as const).map((r) => (
                    <button
                      key={`rep-${r}`}
                      type="button"
                      onClick={() => setRepayBuyerRole(r)}
                      className={`rounded-full border border-[#181520] px-3.5 py-1 font-mono-tech text-xs font-medium ${
                        repayBuyerRole === r
                          ? "bg-[#181520] text-white"
                          : "text-[#181520]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                  {AMOUNT_PRESETS.slice(0, 3).map((p) => (
                    <button
                      key={`repa-${p.value}`}
                      type="button"
                      onClick={() => setRepayAmount(p.value)}
                      className={`rounded-full border border-[#181520] px-3 py-1 text-xs font-medium ${
                        repayAmount === p.value
                          ? "bg-[#181520] text-white"
                          : "text-[#181520]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <label className="block" htmlFor="repay-lot-id">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      LOT ID
                    </span>
                    <input
                      id="repay-lot-id"
                      name="repayLotId"
                      type="number"
                      value={repayLotId}
                      onChange={(e) => setRepayLotId(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                  <label className="block" htmlFor="repay-amount">
                    <span className="noomo-micro text-[10px] text-[#494B5C]">
                      REPAY AMOUNT (dKRW)
                    </span>
                    <input
                      id="repay-amount"
                      name="repayAmount"
                      type="number"
                      value={repayAmount}
                      onChange={(e) => setRepayAmount(e.target.value)}
                      className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                    />
                  </label>
                </div>

                <NoomoButton
                  disabled={actionBusy || !isLiveMarket}
                  onClick={() =>
                    runAction("repay", repayBuyerRole, {
                      seriesId: Number(seriesIdInput),
                      lotId: Number(repayLotId),
                      amountKrw: Number(repayAmount),
                    })
                  }
                  className="w-full"
                >
                  dKRW 상환 실행 →
                </NoomoButton>
              </div>
            </div>

            {/* Receivables List */}
            {isLiveMarket && chainState!.receivables.length > 0 && (
              <div className="telemetry-scroll overflow-x-auto border-t border-[#181520] pt-6">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="border-b border-[#181520] text-[11px] uppercase text-[#494B5C]">
                    <tr>
                      <th className="py-2.5 pr-3">Lot</th>
                      <th className="px-3 py-2.5">매수 중도매인</th>
                      <th className="px-3 py-2.5">액면 금액</th>
                      <th className="px-3 py-2.5">상환액</th>
                      <th className="py-2.5 pl-3">상태</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#181520]/15">
                    {chainState!.receivables.map((rec) => (
                      <tr key={rec.address}>
                        <td className="font-mono-tech py-2.5 pr-3 font-medium text-[#181520]">
                          #{rec.lotId}
                        </td>
                        <td className="font-mono-tech px-3 py-2.5 text-[#231B35]">
                          {shortenPubkey(rec.buyer, 5, 5)}
                        </td>
                        <td className="font-mono-tech px-3 py-2.5 text-[#181520]">
                          {formatKrw(rec.faceAmountKrw)}
                        </td>
                        <td className="font-mono-tech px-3 py-2.5 text-[#181520]">
                          {formatKrw(rec.paidKrw)}
                        </td>
                        <td className="py-2.5 pl-3 font-medium text-[#181520]">
                          {rec.statusKo}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: INVESTOR */}
      {activeTab === "investor" && (
        <section className="noomo-slab space-y-8 p-6 sm:p-8">
          <div className="flex flex-col gap-3 border-b border-[#181520] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="noomo-micro text-[#494B5C]">
                ROLE 03 // INSTITUTIONAL SENIOR INVESTOR
              </div>
              <h2 className="mt-1 text-xl font-medium text-[#181520]">
                브라우저 지갑 직접 서명 선순위 청약 및 상환
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="noomo-micro inline-flex h-[38px] items-center rounded-full border border-[#181520] px-4 font-medium text-[#181520] hover:bg-[#181520] hover:text-white"
            >
              {connected && publicKey
                ? `${walletName}: ${shortenPubkey(publicKey, 5, 5)}`
                : "Phantom / Solflare 연결"}
            </button>
          </div>

          <div className="grid grid-cols-1 border-b border-[#181520]/20 pb-6 sm:grid-cols-3">
            <div className="border-b border-[#181520]/15 pb-4 sm:border-b-0 sm:border-r sm:pr-5">
              <div className="noomo-micro text-[10px] text-[#494B5C]">
                WALLET
              </div>
              <div className="font-mono-tech mt-1 text-sm font-semibold text-[#181520]">
                {connected && publicKey
                  ? shortenPubkey(publicKey, 6, 6)
                  : "지갑 미연결"}
              </div>
            </div>
            <div className="border-b border-[#181520]/15 py-4 sm:border-b-0 sm:border-r sm:px-5 sm:py-0">
              <div className="noomo-micro text-[10px] text-[#494B5C]">
                DEVNET SOL
              </div>
              <div className="font-mono-tech mt-1 text-xl font-medium text-[#181520]">
                {solBalance !== null ? `${solBalance.toFixed(4)} SOL` : "—"}
              </div>
            </div>
            <div className="pt-4 sm:pl-5 sm:pt-0">
              <div className="noomo-micro text-[10px] text-[#494B5C]">
                TEST dKRW (실제 원화 아님)
              </div>
              <div className="font-mono-tech mt-1 text-xl font-medium text-[#181520]">
                {dkrwBalance !== null ? formatDkrw(dkrwBalance) : "—"}
              </div>
            </div>
          </div>

          <div className="grid gap-10 md:grid-cols-2">
            {/* Faucet */}
            <div className="space-y-5">
              <div className="text-base font-medium text-[#181520]">
                시험용 원화 토큰(dKRW) 수령
              </div>
              <p className="text-xs leading-relaxed text-[#231B35]">
                시험용 원화 토큰(실제 원화 아님)을 격리된 faucet 키 서명으로
                연결된 Devnet 지갑에 발행합니다.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {FAUCET_PRESETS.map((p) => (
                  <button
                    key={`fau-${p.value}`}
                    type="button"
                    onClick={() => setFaucetAmount(p.value)}
                    className={`rounded-full border border-[#181520] px-3 py-1 text-xs font-medium ${
                      faucetAmount === p.value
                        ? "bg-[#181520] text-white"
                        : "text-[#181520]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <label className="block" htmlFor="faucet-amount">
                <span className="noomo-micro text-[10px] text-[#494B5C]">
                  FAUCET AMOUNT (MAX 100M)
                </span>
                <input
                  id="faucet-amount"
                  name="faucetAmount"
                  type="number"
                  value={faucetAmount}
                  onChange={(e) => setFaucetAmount(e.target.value)}
                  className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                />
              </label>
              <NoomoButton
                variant="outline"
                disabled={actionBusy || !isLiveMarket}
                onClick={handleFaucet}
                className="w-full"
              >
                {connected ? "시험용 dKRW 수령 →" : "지갑 연결 후 수령"}
              </NoomoButton>
            </div>

            {/* Subscribe / Redeem */}
            <div className="space-y-5">
              <div className="text-base font-medium text-[#181520]">
                선순위 새벽 회차 청약 및 만기 상환
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AMOUNT_PRESETS.map((p) => (
                  <button
                    key={`sub-${p.value}`}
                    type="button"
                    onClick={() => setSubscribeAmount(p.value)}
                    className={`rounded-full border border-[#181520] px-3 py-1 text-xs font-medium ${
                      subscribeAmount === p.value
                        ? "bg-[#181520] text-white"
                        : "text-[#181520]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <label className="block" htmlFor="sub-series-id">
                  <span className="noomo-micro text-[10px] text-[#494B5C]">
                    SERIES ID
                  </span>
                  <input
                    id="sub-series-id"
                    name="subscribeSeriesId"
                    type="number"
                    value={subscribeSeriesId}
                    onChange={(e) => setSubscribeSeriesId(e.target.value)}
                    className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                  />
                </label>
                <label className="block" htmlFor="sub-amount">
                  <span className="noomo-micro text-[10px] text-[#494B5C]">
                    AMOUNT (dKRW)
                  </span>
                  <input
                    id="sub-amount"
                    name="subscribeAmount"
                    type="number"
                    value={subscribeAmount}
                    onChange={(e) => setSubscribeAmount(e.target.value)}
                    className="font-mono-tech mt-1 w-full border-0 border-b border-[#181520] bg-transparent pb-2 text-sm text-[#181520] focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <NoomoButton
                  disabled={actionBusy || !isLiveMarket || !connected}
                  onClick={() =>
                    runAction("subscribe_senior", "investor", {
                      wallet: publicKey,
                      seriesId: Number(subscribeSeriesId),
                      amount: Number(subscribeAmount),
                    })
                  }
                >
                  선순위 청약 →
                </NoomoButton>
                <NoomoButton
                  variant="outline"
                  disabled={actionBusy || !isLiveMarket || !connected}
                  onClick={() =>
                    runAction("redeem_senior", "investor", {
                      wallet: publicKey,
                      seriesId: Number(subscribeSeriesId),
                      amount: Number(subscribeAmount),
                    })
                  }
                >
                  만기 상환 청구
                </NoomoButton>
              </div>
            </div>
          </div>

          {isLiveMarket && chainState!.series.length > 0 && (
            <div className="telemetry-scroll overflow-x-auto border-t border-[#181520] pt-6">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-[#181520] text-[11px] uppercase text-[#494B5C]">
                  <tr>
                    <th className="py-2.5 pr-3">회차</th>
                    <th className="px-3 py-2.5">상태</th>
                    <th className="px-3 py-2.5">선순위 / 후순위</th>
                    <th className="px-3 py-2.5">약정 금리</th>
                    <th className="py-2.5 pl-3">만기 시각 (KST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181520]/15">
                  {chainState!.series.map((s) => (
                    <tr key={s.address}>
                      <td className="font-mono-tech py-2.5 pr-3 font-semibold text-[#181520]">
                        #{s.seriesId}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#181520]">
                        {s.stateKo}
                      </td>
                      <td className="font-mono-tech px-3 py-2.5 text-[#231B35]">
                        {formatKrw(s.seniorSubscribedKrw)} /{" "}
                        {formatKrw(s.juniorDepositedKrw)}
                      </td>
                      <td className="font-mono-tech px-3 py-2.5 text-[#181520]">
                        {(s.couponBps / 100).toFixed(2)}%
                      </td>
                      <td className="font-mono-tech py-2.5 pl-3 text-[#494B5C]">
                        {s.dueTs > 0
                          ? formatTimestampKst(s.dueTs)
                          : "활성화 대기"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: AUDIT LEDGER */}
      {activeTab === "audit" && (
        <section className="space-y-10">
          {/* 8 Separated Role Keys Hairline Directory */}
          <div className="noomo-slab p-6 sm:p-8">
            <div className="border-b border-[#181520] pb-4">
              <div className="noomo-micro text-[#494B5C]">
                ROLE 04 // 6 RUNTIME KEYS + 2 INFRA KEYS
              </div>
              <h2 className="mt-1 text-xl font-medium text-[#181520]">
                분리 역할 키 디렉터리
              </h2>
            </div>

            {chainState && chainState.roles.length > 0 ? (
              <div className="noomo-dim-group mt-4 border-t border-[#181520]/20">
                {chainState.roles.map((r) => (
                  <div
                    key={r.role}
                    className="noomo-dim-row flex flex-col gap-2 border-b border-[#181520]/20 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="font-medium text-[#181520]">
                        {r.labelKo}
                      </div>
                      {r.description && (
                        <div className="mt-0.5 text-[11px] text-[#494B5C]">
                          {r.description}
                        </div>
                      )}
                    </div>
                    <a
                      href={explorerAddressUrl(r.pubkey, "devnet")}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-tech shrink-0 text-[#181520] underline underline-offset-4 hover:opacity-70"
                    >
                      {shortenPubkey(r.pubkey, 6, 6)} ↗
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 text-xs text-[#494B5C]">
                역할 키 디렉터리(data/roles.public.json)가 아직 생성되지
                않았습니다.
              </div>
            )}
          </div>

          {/* Live Console Market Signatures + Isolated Gate 1 Proofs */}
          <div className="noomo-slab space-y-6 p-6 sm:p-8">
            <div className="border-b border-[#181520] pb-3">
              <div className="noomo-micro text-[#494B5C]">
                ISOLATED CONSOLE MARKET SIGNATURES
              </div>
              <h3 className="mt-1 text-lg font-medium text-[#181520]">
                실시간 console 시장 계정 트랜잭션 기록
              </h3>
            </div>

            {rpcBlocked ? (
              <div className="border-l-2 border-[#ED544D] p-3 text-xs text-[#9B1C1C]">
                Devnet RPC 연결이 차단되어 console 시장 계정의 실시간 서명을
                조회할 수 없습니다.
              </div>
            ) : isLiveMarket && chainState!.recentSignatures.length > 0 ? (
              <div className="telemetry-scroll overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="border-b border-[#181520] text-[11px] uppercase text-[#494B5C]">
                    <tr>
                      <th className="py-2 pr-3">슬롯</th>
                      <th className="px-3 py-2">블록 시각 (KST)</th>
                      <th className="px-3 py-2">결과</th>
                      <th className="py-2 pl-3">서명</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#181520]/15">
                    {chainState!.recentSignatures.map((sig) => (
                      <tr key={sig.signature}>
                        <td className="font-mono-tech py-2.5 pr-3 text-[#231B35]">
                          {sig.slot.toLocaleString("ko-KR")}
                        </td>
                        <td className="font-mono-tech px-3 py-2.5 text-[#231B35]">
                          {formatTimestampKst(sig.blockTime)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] ${
                              sig.err
                                ? "border border-[#ED544D] text-[#9B1C1C]"
                                : "bg-[#181520] text-white"
                            }`}
                          >
                            {sig.err ? "REVERTED" : "CONFIRMED"}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3">
                          <a
                            href={explorerTxUrl(sig.signature, "devnet")}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono-tech text-[#181520] underline underline-offset-4"
                          >
                            {shortenPubkey(sig.signature, 8, 6)} ↗
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-xs text-[#494B5C]">
                격리된 console 시장 계정의 실시간 Devnet 트랜잭션이 아직
                없습니다.
              </div>
            )}

            <div className="space-y-3 border-t border-[#181520] pt-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#181520]">
                  Gate 1 검증 증명 내역 ({canonicalProofs.length}건)
                </span>
                <span className="font-mono-tech text-[11px] text-[#494B5C]">
                  PROOF STATUS: {proofStatus}
                </span>
              </div>
              {canonicalProofs.length > 0 ? (
                <div className="noomo-dim-group border-t border-[#181520]/20">
                  {canonicalProofs.map((p) => (
                    <div
                      key={p.id}
                      className="noomo-dim-row flex flex-col gap-1 border-b border-[#181520]/15 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tech font-semibold text-[#181520]">
                          {p.id}
                        </span>
                        <span className="text-[#231B35]">{p.labelKo}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tech text-[10px] text-[#494B5C]">
                          {p.rpcVerified ? "VERIFIED" : p.rpcStatus}
                        </span>
                        <a
                          href={explorerTxUrl(p.signature, "devnet")}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono-tech text-[#181520] underline underline-offset-4"
                        >
                          {shortenPubkey(p.signature, 6, 5)} ↗
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[#494B5C]">
                  Gate 1 검증 증명(data/devnet-proofs.json)이 아직 생성되지
                  않았습니다.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Fixed Bottom Section / Role Switch Bar (Desktop only — avoids mobile tab duplication) */}
      <nav
        aria-label="콘솔 역할 빠른 전환"
        className="noomo-anchor-bar fixed bottom-0 left-0 z-30 hidden w-full px-10 py-3 md:block"
      >
        <div className="telemetry-scroll mx-auto flex max-w-7xl items-center justify-between gap-4 overflow-x-auto whitespace-nowrap text-xs font-medium text-[#181520]">
          <div className="flex items-center gap-6">
            {(
              [
                { id: "operator", label: "01 운영자" },
                { id: "broker", label: "02 중도매인" },
                { id: "investor", label: "03 투자자" },
                { id: "audit", label: "04 감사 원장" },
              ] as const
            ).map((t) => (
              <button
                key={`btm-${t.id}`}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`noomo-nav-link font-mono-tech text-[11px] ${
                  activeTab === t.id
                    ? "noomo-nav-link-active font-semibold"
                    : "opacity-75"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="font-mono-tech text-[11px] text-[#494B5C]">
            {chainState?.rpcConnected
              ? `SLOT #${chainState.slot?.toLocaleString("ko-KR") ?? "—"}`
              : "RPC OFFLINE"}
          </span>
        </div>
      </nav>
    </div>
  );
}
