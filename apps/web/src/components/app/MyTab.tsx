"use client";

import React, { useMemo, useState } from "react";
import { Copy, LogOut, RefreshCw } from "lucide-react";
import { useWallet } from "@/components/WalletContext";
import { REPO_URL } from "@/components/demo/demo-data";
import type { ChainStateResponse } from "@/lib/types";
import { explorerAddressUrl, shortenPubkey } from "@/lib/format";
import { Card, ListRow, Pill, Segmented, Toggle } from "./ui";
import { useSeniorPositions } from "./useSeniorPositions";
import { eok, num, useStoredState } from "./session";

export type AppRole = "investor" | "broker" | "shipowner" | "operator";

const ROLE_OPTIONS: { value: AppRole; label: string }[] = [
  { value: "investor", label: "투자자" },
  { value: "broker", label: "중도매인" },
  { value: "shipowner", label: "어선 선주" },
  { value: "operator", label: "어시장 운영자" },
];

const pct = (used: number, limit: number) => (limit > 0 ? `${Math.round((used / limit) * 100)}%` : "-");

export function MyTab({
  programId,
  stage,
  consoleChain,
  sessionTxCount,
}: {
  programId: string | null;
  stage: ChainStateResponse | null;
  consoleChain: ChainStateResponse | null;
  sessionTxCount: number;
}) {
  const {
    connected,
    publicKey,
    walletName,
    solBalance,
    dkrwBalance,
    connecting,
    connectDemoWallet,
    setModalOpen,
    disconnect,
  } = useWallet();
  const [role, setRole] = useStoredState<AppRole>("saebyeok.app.role.v1", "investor");
  const [alert, setAlert] = useStoredState<boolean>("saebyeok.app.limitAlert.v1", true);
  const [copied, setCopied] = useState(false);

  const series = useMemo(() => consoleChain?.series ?? [], [consoleChain]);
  const { total: shares } = useSeniorPositions(publicKey, series);

  const copy = async () => {
    if (!publicKey) return;
    try {
      await navigator.clipboard.writeText(publicKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  const roles = stage?.roles ?? [];
  const buyerA = roles.find((r) => r.role === "buyerA")?.pubkey;
  const buyerB = roles.find((r) => r.role === "buyerB")?.pubkey;
  const lines = stage?.lines ?? [];
  const line17 = lines.find((l) => l.buyer === buyerA) ?? lines[0] ?? null;
  const line42 = lines.find((l) => l.buyer === buyerB) ?? lines[1] ?? null;
  const advanced = (stage?.receivables ?? []).reduce((a, r) => a + r.advanceAmountKrw, 0);
  const juniorTotal = series.reduce((a, s) => a + s.juniorDepositedKrw, 0);
  const frozenCount = lines.filter((l) => l.state === "Frozen").length;
  const market = stage?.market ?? null;

  const summary = (() => {
    switch (role) {
      case "broker":
        return [
          { k: "해운대수산 17번 사용률", v: line17 ? pct(line17.exposureKrw, line17.limitKrw) : "-" },
          { k: "남포유통 42번 사용률", v: line42 ? pct(line42.exposureKrw, line42.limitKrw) : "-" },
        ];
      case "shipowner":
        return [
          { k: "당일 지급 누계", v: `${num(advanced)} dKRW` },
          { k: "지급된 낙찰", v: `${(stage?.receivables ?? []).length}건` },
        ];
      case "operator":
        return [
          { k: "시장 총한도", v: market ? eok(market.totalLimitKrw) : "-" },
          { k: "보증금 합계", v: `${num(juniorTotal)} dKRW` },
          { k: "동결 계좌", v: `${frozenCount}건` },
        ];
      default:
        return [
          { k: "dKRW 잔액", v: connected && dkrwBalance !== null ? num(dkrwBalance) : "-" },
          { k: "보유 선순위 지분", v: connected ? num(shares) : "-" },
        ];
    }
  })();

  return (
    <div className="sa-stack">
      <Card tone="navy" className="sa-profile">
        {connected && publicKey ? (
          <>
            <div className="sa-profile-top">
              <span className="sa-avatar" aria-hidden="true">
                {(walletName ?? "W").slice(0, 1)}
              </span>
              <div>
                <b>{walletName ?? "연결된 지갑"}</b>
                <button type="button" className="sa-copy" onClick={copy}>
                  <span className="sa-mono">{shortenPubkey(publicKey, 6, 6)}</span>
                  <Copy size={13} aria-hidden="true" />
                  <span>{copied ? "복사됨" : "복사"}</span>
                </button>
              </div>
            </div>
            <div className="sa-kv2">
              <div>
                <span>SOL</span>
                <b className="tabular-nums">{solBalance !== null ? solBalance.toFixed(3) : "-"}</b>
              </div>
              <div>
                <span>dKRW</span>
                <b className="tabular-nums">{dkrwBalance !== null ? num(dkrwBalance) : "-"}</b>
              </div>
            </div>
            <div className="sa-btn-row">
              <button type="button" className="sa-btn sa-btn-light" onClick={() => setModalOpen(true)}>
                <RefreshCw size={14} aria-hidden="true" /> 지갑 변경
              </button>
              <button type="button" className="sa-btn sa-btn-outline-light" onClick={() => void disconnect()}>
                <LogOut size={14} aria-hidden="true" /> 연결 해제
              </button>
            </div>
          </>
        ) : (
          <>
            <b className="sa-profile-title">지갑을 연결해 주세요</b>
            <p className="sa-profile-sub">설치 없이 브라우저 지갑으로 바로 시작할 수 있습니다.</p>
            <div className="sa-btn-row">
              <button type="button" className="sa-btn sa-btn-light" onClick={() => connectDemoWallet()} disabled={connecting}>
                {connecting ? "연결 중" : "브라우저 지갑으로 시작"}
              </button>
              <button type="button" className="sa-btn sa-btn-outline-light" onClick={() => setModalOpen(true)}>
                다른 지갑 연결
              </button>
            </div>
          </>
        )}
      </Card>

      <Card title="내 역할" id="sa-role-title">
        <Segmented label="역할 선택" value={role} options={ROLE_OPTIONS} onChange={setRole} />
        <div className="sa-role-sum">
          <div className="sa-role-head">
            <b>{ROLE_OPTIONS.find((o) => o.value === role)?.label} 요약</b>
            {role !== "investor" ? <Pill tone="muted">가상 사례 계정</Pill> : null}
          </div>
          <div className="sa-list">
            {summary.map((r) => (
              <ListRow key={r.k} title={r.k} right={<b className="tabular-nums">{r.v}</b>} />
            ))}
          </div>
        </div>
      </Card>

      <Card title="활동과 설정" id="sa-pref-title">
        <div className="sa-list">
          <ListRow title="보유 지분" right={<span className="tabular-nums">{connected ? num(shares) : "-"}</span>} />
          <ListRow title="이번 기기 실행 거래" right={<span className="tabular-nums">{sessionTxCount}건</span>} />
          <ListRow
            title="한도 알림"
            sub="한도 사용률이 높아지면 알려 드립니다"
            right={<Toggle label="한도 알림" checked={alert} onChange={setAlert} />}
          />
        </div>
      </Card>

      <Card>
        <div className="sa-list">
          <ListRow title="5단계 데모 다시 보기" href="/demo" chevron />
          <ListRow title="서비스 소개" href="/" chevron />
          {programId ? (
            <ListRow title="Solana Explorer에서 프로그램 보기" href={explorerAddressUrl(programId, "devnet")} chevron />
          ) : null}
          <ListRow title="공개 소스코드 (GitHub)" href={REPO_URL} chevron />
        </div>
      </Card>

      <p className="sa-foot-note">Solana Devnet 시험 토큰 dKRW 환경</p>
    </div>
  );
}
