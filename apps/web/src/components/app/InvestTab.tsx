"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useWallet } from "@/components/WalletContext";
import type { ChainStateResponse, OnChainSeries } from "@/lib/types";
import { explorerTxUrl, formatTimestampKst, sanitizeUiError } from "@/lib/format";
import { Card, ListRow, Pill, Sheet } from "./ui";
import { useFaucet } from "./useFaucet";
import { useSeniorPositions } from "./useSeniorPositions";
import { num, type SessionTx } from "./session";

const PRESETS = [
  { label: "100만", value: 1_000_000 },
  { label: "300만", value: 3_000_000 },
  { label: "500만", value: 5_000_000 },
];

function tenorLabel(secs: number) {
  if (secs >= 86_400) return `${Math.round(secs / 86_400)}일`;
  if (secs >= 60) return `${Math.round(secs / 60)}분`;
  return `${secs}초`;
}

interface Receipt {
  action: "subscribe_senior" | "redeem_senior";
  seriesId: number;
  amount: number;
  signature: string | null;
}

export function InvestTab({
  chain,
  live,
  refresh,
  addTx,
}: {
  chain: ChainStateResponse | null;
  live: boolean;
  refresh: (opts?: { bypassCache?: boolean }) => Promise<unknown>;
  addTx: (tx: Omit<SessionTx, "ts">) => void;
}) {
  const { connected, publicKey, connecting, connectDemoWallet, setModalOpen, dkrwBalance, refreshBalances, signAndSendBase64Tx } =
    useWallet();
  const series = useMemo(() => chain?.series ?? [], [chain]);
  const { positions, total, reload } = useSeniorPositions(publicKey, series);
  const faucet = useFaucet((r) => {
    if (r.ok && r.signature) addTx({ signature: r.signature, label: "dKRW 받기", tone: "pass" });
  });

  const [subFor, setSubFor] = useState<OnChainSeries | null>(null);
  const [raw, setRaw] = useState(String(PRESETS[0].value));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const amount = Number(raw.replace(/[^\d]/g, "")) || 0;
  const overBalance = dkrwBalance === null || amount > dkrwBalance;

  const act = async (action: Receipt["action"], s: OnChainSeries, amt: number) => {
    if (!publicKey || busy) return;
    setBusy(`${action}-${s.seriesId}`);
    setError(null);
    try {
      const res = await fetch("/api/console/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, role: "investor", params: { seriesId: s.seriesId, amount: amt, wallet: publicKey } }),
      });
      const data = (await res.json()) as { txBase64?: string; signature?: string; error?: string };
      if (!res.ok) {
        setError(sanitizeUiError(data.error) || "트랜잭션을 만들지 못했습니다.");
        return;
      }
      let sig = data.signature ?? null;
      if (data.txBase64) sig = await signAndSendBase64Tx(data.txBase64);
      setSubFor(null);
      setReceipt({ action, seriesId: s.seriesId, amount: amt, signature: sig });
      if (sig) {
        addTx({
          signature: sig,
          label: action === "subscribe_senior" ? `${s.seriesId}회차 ${num(amt)} 청약` : `${s.seriesId}회차 상환 받기`,
          tone: "pass",
        });
      }
      await refreshBalances();
      await reload();
      await refresh({ bypassCache: true });
    } catch (err) {
      setError(sanitizeUiError(err instanceof Error ? err.message : null) || "서명하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="sa-stack">
      <Card tone="mint" title="내 포트폴리오" id="sa-pf-title">
        {connected ? (
          <>
            <div className="sa-kv2">
              <div>
                <span>dKRW 잔액</span>
                <b className="tabular-nums">{dkrwBalance !== null ? num(dkrwBalance) : "-"}</b>
              </div>
              <div>
                <span>보유 선순위 지분</span>
                <b className="tabular-nums">{num(total)}</b>
              </div>
            </div>
            <button type="button" className="sa-btn sa-btn-ghost sa-btn-block" onClick={() => void faucet.request()} disabled={!live || faucet.busy}>
              {faucet.busy ? "받는 중" : "dKRW 받기"}
            </button>
            {faucet.last ? (
              <p className={`sa-msg ${faucet.last.ok ? "" : "is-stop"}`} aria-live="polite">
                {faucet.last.text}{" "}
                {faucet.last.signature ? (
                  <a href={explorerTxUrl(faucet.last.signature, "devnet")} target="_blank" rel="noreferrer">
                    Explorer ↗
                  </a>
                ) : null}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <p className="sa-muted">지갑을 연결하면 잔액과 지분을 볼 수 있습니다.</p>
            <div className="sa-btn-row">
              <button type="button" className="sa-btn sa-btn-primary" onClick={() => connectDemoWallet()} disabled={connecting}>
                {connecting ? "연결 중" : "브라우저 지갑으로 시작"}
              </button>
              <button type="button" className="sa-btn sa-btn-ghost" onClick={() => setModalOpen(true)}>
                다른 지갑 연결
              </button>
            </div>
          </>
        )}
      </Card>

      {error ? <p className="sa-msg is-stop" aria-live="polite">{error}</p> : null}

      <div className="sa-section-head">
        <h2>회차</h2>
        <span className="sa-muted">{live ? `${series.length}개 회차` : "Devnet 연결 확인 중"}</span>
      </div>
      {series.length === 0 ? (
        <Card>
          <p className="sa-muted">표시할 회차가 없습니다.</p>
        </Card>
      ) : (
        series.map((s) => {
          const position = positions[s.seniorMint] ?? 0;
          const maturity =
            s.state === "Funding" || !s.dueTs ? `${tenorLabel(s.tenorSecs)} 만기` : formatTimestampKst(s.dueTs);
          // Market deposit relative to investor money: first-loss cushion.
          const cover = s.seniorSubscribedKrw > 0 ? `${Math.round((s.juniorDepositedKrw / s.seniorSubscribedKrw) * 100)}%` : "-";
          return (
            <Card
              key={s.address}
              title={<span className="tabular-nums">{s.seriesId}회차</span>}
              right={<Pill tone={s.state === "Funding" ? "pass" : s.state === "Settled" ? "navy" : "muted"}>{s.stateKo}</Pill>}
            >
              <div className="sa-list">
                <ListRow title="만기" right={<span className="tabular-nums">{maturity}</span>} />
                <ListRow title="이자율" right={<span className="tabular-nums">{(s.couponBps / 100).toFixed(2)}%</span>} />
                <ListRow title="보증금 보호 비율" right={<span className="tabular-nums">{cover}</span>} />
                <ListRow title="모인 투자금" right={<span className="tabular-nums">{num(s.seniorSubscribedKrw)} dKRW</span>} />
                {connected ? <ListRow title="내 지분" right={<span className="tabular-nums">{num(position)}</span>} /> : null}
              </div>
              {s.state === "Funding" ? (
                <button
                  type="button"
                  className="sa-btn sa-btn-primary sa-btn-block"
                  onClick={() => (connected ? setSubFor(s) : setModalOpen(true))}
                  disabled={!live || busy !== null}
                >
                  청약하기
                </button>
              ) : null}
              {s.state === "Settled" && connected ? (
                <>
                  <button
                    type="button"
                    className="sa-btn sa-btn-primary sa-btn-block"
                    onClick={() => act("redeem_senior", s, position)}
                    disabled={!live || busy !== null || position <= 0}
                  >
                    {busy === `redeem_senior-${s.seriesId}` ? "서명 확인 중" : "상환 받기"}
                  </button>
                  {position <= 0 ? <small className="sa-muted">이 회차에 보유한 지분이 없습니다.</small> : null}
                </>
              ) : null}
            </Card>
          );
        })
      )}

      <Sheet open={subFor !== null} title={subFor ? `${subFor.seriesId}회차 청약` : "청약"} onClose={() => setSubFor(null)}>
        <div className="sa-chips" role="group" aria-label="청약 금액">
          {PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              className={`sa-chip ${amount === p.value ? "is-on" : ""}`}
              onClick={() => setRaw(String(p.value))}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="sa-input">
          <span>청약 금액 (dKRW)</span>
          <input
            inputMode="numeric"
            value={amount > 0 ? num(amount) : raw}
            onChange={(e) => setRaw(e.target.value)}
            aria-label="청약 금액"
          />
        </label>
        <p className={`sa-hint tabular-nums ${amount > 0 && overBalance ? "is-stop" : ""}`}>
          {amount > 0 && overBalance
            ? "잔액보다 큰 금액입니다."
            : `잔액 ${dkrwBalance !== null ? num(dkrwBalance) : "-"} dKRW`}
        </p>
        <button
          type="button"
          className="sa-btn sa-btn-primary sa-btn-block"
          onClick={() => subFor && act("subscribe_senior", subFor, amount)}
          disabled={!live || busy !== null || amount <= 0 || overBalance}
        >
          {busy ? "서명 확인 중" : "청약 확정"}
        </button>
      </Sheet>

      <Sheet open={receipt !== null} title="거래 완료" onClose={() => setReceipt(null)}>
        {receipt ? (
          <div className="sa-receipt">
            <CheckCircle2 size={36} aria-hidden="true" />
            <b className="tabular-nums">
              {receipt.action === "subscribe_senior" ? `${num(receipt.amount)} dKRW 청약` : "상환 받기 완료"}
            </b>
            <span className="sa-muted tabular-nums">{receipt.seriesId}회차</span>
            {receipt.signature ? (
              <a className="sa-link" href={explorerTxUrl(receipt.signature, "devnet")} target="_blank" rel="noreferrer">
                Explorer에서 보기 ↗
              </a>
            ) : null}
            <button type="button" className="sa-btn sa-btn-primary sa-btn-block" onClick={() => setReceipt(null)}>
              확인
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
