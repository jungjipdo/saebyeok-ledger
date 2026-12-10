"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Connection, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { useWallet } from "@/components/WalletContext";
import type { ChainStateResponse, OnChainSeries } from "@/lib/types";
import { explorerTxUrl, formatTimestampKst, sanitizeUiError, shortenPubkey } from "@/lib/format";

const DEVNET_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
const FAUCET_AMOUNT = 10_000_000;
const DEFAULT_SUB = 1_000_000;

const num = (v: number) => Math.round(v).toLocaleString("ko-KR");

function tenorLabel(secs: number) {
  if (secs >= 86_400) return `${Math.round(secs / 86_400)}일`;
  if (secs >= 60) return `${Math.round(secs / 60)}분`;
  return `${secs}초`;
}

/** srToken balances (Token-2022) of the connected wallet, keyed by series senior mint. */
export function useSeniorPositions(publicKey: string | null, series: OnChainSeries[]) {
  const [positions, setPositions] = useState<Record<string, number>>({});
  const mintsKey = series.map((s) => s.seniorMint).join(",");

  const reload = useCallback(async () => {
    if (!publicKey || !mintsKey) {
      setPositions({});
      return;
    }
    try {
      const conn = new Connection(DEVNET_RPC, "confirmed");
      const res = await conn.getParsedTokenAccountsByOwner(new PublicKey(publicKey), {
        programId: TOKEN_2022_PROGRAM_ID,
      });
      const mints = new Set(mintsKey.split(","));
      const next: Record<string, number> = {};
      for (const item of res.value) {
        const parsed = item.account.data.parsed as {
          info?: { mint?: string; tokenAmount?: { uiAmount?: number | null } };
        };
        const mint = parsed?.info?.mint;
        if (mint && mints.has(mint)) {
          next[mint] = (next[mint] ?? 0) + (parsed?.info?.tokenAmount?.uiAmount ?? 0);
        }
      }
      setPositions(next);
    } catch {
      setPositions({});
    }
  }, [publicKey, mintsKey]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { positions, reload };
}

type Msg = { ok: boolean; text: string; sig?: string };

export function InvestDesk({
  chain,
  live,
  refresh,
}: {
  chain: ChainStateResponse | null;
  live: boolean;
  refresh: (opts?: { bypassCache?: boolean }) => Promise<unknown>;
}) {
  const {
    connected,
    publicKey,
    connecting,
    connectDemoWallet,
    setModalOpen,
    solBalance,
    dkrwBalance,
    refreshBalances,
    signAndSendBase64Tx,
  } = useWallet();
  const series = useMemo(() => chain?.series ?? [], [chain]);
  const { positions, reload } = useSeniorPositions(publicKey, series);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [amounts, setAmounts] = useState<Record<number, string>>({});

  const afterTx = async () => {
    await refreshBalances();
    await reload();
    await refresh({ bypassCache: true });
  };

  const faucet = async () => {
    if (!publicKey) return;
    setBusy("faucet");
    setMsg(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey, amount: FAUCET_AMOUNT }),
      });
      const data = (await res.json()) as { signature?: string; amountDkrw?: number; error?: string };
      if (!res.ok) {
        setMsg({ ok: false, text: sanitizeUiError(data.error) || "dKRW를 받지 못했습니다." });
      } else {
        setMsg({ ok: true, text: `${num(data.amountDkrw ?? FAUCET_AMOUNT)} dKRW를 받았습니다.`, sig: data.signature });
        await refreshBalances();
      }
    } catch {
      setMsg({ ok: false, text: "요청에 실패했습니다. 잠시 후 다시 시도해 주세요." });
    } finally {
      setBusy(null);
    }
  };

  const act = async (action: "subscribe_senior" | "redeem_senior", s: OnChainSeries, amount: number) => {
    if (!publicKey) return;
    setBusy(`${action}-${s.seriesId}`);
    setMsg(null);
    try {
      const res = await fetch("/api/console/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          role: "investor",
          params: { seriesId: s.seriesId, amount, wallet: publicKey },
        }),
      });
      const data = (await res.json()) as { txBase64?: string; signature?: string; error?: string };
      if (!res.ok) {
        setMsg({ ok: false, text: sanitizeUiError(data.error) || "트랜잭션을 만들지 못했습니다." });
        return;
      }
      let sig = data.signature;
      if (data.txBase64) sig = await signAndSendBase64Tx(data.txBase64);
      setMsg({
        ok: true,
        text:
          action === "subscribe_senior"
            ? `${s.seriesId}회차에 ${num(amount)} dKRW 청약했습니다.`
            : `${s.seriesId}회차에서 ${num(amount)} 지분을 상환받았습니다.`,
        sig,
      });
      await afterTx();
    } catch (err) {
      setMsg({ ok: false, text: sanitizeUiError(err instanceof Error ? err.message : null) || "서명하지 못했습니다." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="sa-stack">
      <section className="sa-card" aria-labelledby="sa-wallet-title">
        <div className="sa-card-head">
          <h2 id="sa-wallet-title">내 지갑</h2>
          {connected && publicKey ? <code className="sa-muted">{shortenPubkey(publicKey, 5, 5)}</code> : null}
        </div>
        {!connected ? (
          <div className="sa-row">
            <button type="button" className="sa-btn sa-btn-primary" onClick={() => setModalOpen(true)}>
              지갑 연결
            </button>
            <button type="button" className="sa-btn sa-btn-ghost" onClick={() => connectDemoWallet()} disabled={connecting}>
              {connecting ? "연결 중" : "브라우저 지갑으로 시작"}
            </button>
          </div>
        ) : (
          <div className="sa-row sa-row-between">
            <dl className="sa-kv">
              <div>
                <dt>SOL</dt>
                <dd className="tabular-nums">{solBalance !== null ? solBalance.toFixed(3) : "—"}</dd>
              </div>
              <div>
                <dt>dKRW</dt>
                <dd className="tabular-nums">{dkrwBalance !== null ? num(dkrwBalance) : "—"}</dd>
              </div>
            </dl>
            <button type="button" className="sa-btn sa-btn-ghost" onClick={faucet} disabled={!live || busy !== null}>
              {busy === "faucet" ? "받는 중" : "dKRW 받기"}
            </button>
          </div>
        )}
        {msg ? (
          <p className={`sa-msg ${msg.ok ? "" : "is-stop"}`} aria-live="polite">
            {msg.text}{" "}
            {msg.sig ? (
              <a href={explorerTxUrl(msg.sig, "devnet")} target="_blank" rel="noreferrer">
                Explorer ↗
              </a>
            ) : null}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="sa-series-title">
        <div className="sa-section-head">
          <h2 id="sa-series-title">회차</h2>
          <span className="sa-muted">{live ? `${series.length}개 회차` : "Devnet 연결 확인 중"}</span>
        </div>
        {series.length === 0 ? (
          <div className="sa-card sa-muted">표시할 회차가 없습니다.</div>
        ) : (
          <div className="sa-series-grid">
            {series.map((s) => {
              const raw = amounts[s.seriesId] ?? String(DEFAULT_SUB);
              const amount = Number(raw.replace(/[^\d]/g, ""));
              const overBalance = dkrwBalance === null || amount > dkrwBalance;
              const position = positions[s.seniorMint] ?? 0;
              const maturity =
                s.state === "Funding" || !s.dueTs
                  ? `${tenorLabel(s.tenorSecs)} 만기`
                  : `${formatTimestampKst(s.dueTs)} 만기`;
              return (
                <article key={s.address} className="sa-card sa-series">
                  <div className="sa-card-head">
                    <h3 className="tabular-nums">{s.seriesId}회차</h3>
                    <span className="sa-status">{s.stateKo}</span>
                  </div>
                  <dl className="sa-kv sa-kv-grid">
                    <div>
                      <dt>만기</dt>
                      <dd>{maturity}</dd>
                    </div>
                    <div>
                      <dt>이자</dt>
                      <dd className="tabular-nums">{(s.couponBps / 100).toFixed(2)}%</dd>
                    </div>
                    <div>
                      <dt>어시장 보증금</dt>
                      <dd className="tabular-nums">{num(s.juniorDepositedKrw)} dKRW</dd>
                    </div>
                    <div>
                      <dt>투자 청약</dt>
                      <dd className="tabular-nums">{num(s.seniorSubscribedKrw)} dKRW</dd>
                    </div>
                    {connected ? (
                      <div>
                        <dt>내 지분</dt>
                        <dd className="tabular-nums">{num(position)}</dd>
                      </div>
                    ) : null}
                  </dl>

                  {s.state === "Funding" && connected ? (
                    <div className="sa-sub">
                      <label className="sa-input">
                        <span className="sa-label">청약 금액 (dKRW)</span>
                        <input
                          inputMode="numeric"
                          value={amount > 0 ? num(amount) : raw}
                          onChange={(e) => setAmounts((p) => ({ ...p, [s.seriesId]: e.target.value }))}
                          aria-label={`${s.seriesId}회차 청약 금액`}
                        />
                      </label>
                      <button
                        type="button"
                        className="sa-btn sa-btn-primary"
                        onClick={() => act("subscribe_senior", s, amount)}
                        disabled={!live || busy !== null || amount <= 0 || overBalance}
                      >
                        {busy === `subscribe_senior-${s.seriesId}` ? "서명 확인 중" : "청약하기"}
                      </button>
                      {amount > 0 && overBalance ? <small className="sa-muted">잔액보다 큰 금액입니다.</small> : null}
                    </div>
                  ) : null}

                  {s.state === "Settled" && connected ? (
                    <div className="sa-sub">
                      <button
                        type="button"
                        className="sa-btn sa-btn-primary"
                        onClick={() => act("redeem_senior", s, position)}
                        disabled={!live || busy !== null || position <= 0}
                      >
                        {busy === `redeem_senior-${s.seriesId}` ? "서명 확인 중" : "상환 받기"}
                      </button>
                      {position <= 0 ? <small className="sa-muted">이 회차에 보유한 지분이 없습니다.</small> : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
