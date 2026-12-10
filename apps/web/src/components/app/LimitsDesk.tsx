"use client";

import React, { useEffect, useState } from "react";
import type { ChainStateResponse } from "@/lib/types";
import { explorerTxUrl } from "@/lib/format";

type CheckKind = "SALE_OK" | "R1" | "R2" | "R4";

interface Preset {
  id: string;
  label: string;
  kind: CheckKind;
  amount?: number;
}

/** Only the presets that `/api/stage/check` actually supports. */
const PRESETS: Preset[] = [
  { id: "s10", label: "17번 1,000만", kind: "SALE_OK", amount: 10_000_000 },
  { id: "s20", label: "17번 2,000만", kind: "SALE_OK", amount: 20_000_000 },
  { id: "s35", label: "17번 3,500만", kind: "SALE_OK", amount: 35_000_000 },
  { id: "r2", label: "42번 1억", kind: "R2" },
  { id: "r1", label: "17번 7,000만", kind: "R1" },
  { id: "r4", label: "동결 계좌", kind: "R4" },
];

interface CheckResult {
  presetId: string;
  kind: CheckKind;
  mode: "PRECHECK" | "RECORDED_PROOF";
  expectedOutcome: "PASS" | "REVERT";
  errorCode: string | null;
  slot: number | null;
  signature: string | null;
  ms: number;
}

interface RejectResult {
  mode: "DEVNET_CONFIRMED" | "RECORDED_PROOF";
  signature: string | null;
  slot: number | null;
}

const COOLDOWN_SECS = 10;

const won = (v: number) => `${Math.round(v).toLocaleString("ko-KR")}`;
const eok = (v: number) => {
  const e = v / 100_000_000;
  if (Math.abs(e) >= 1) return `${e.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}억`;
  return `${Math.round(v / 10_000).toLocaleString("ko-KR")}만`;
};

function Meter({ used, limit, frozen }: { used: number; limit: number; frozen?: boolean }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <span className={`sa-meter ${frozen ? "is-stop" : ""}`} aria-hidden="true">
      <i style={{ width: `${pct}%` }} />
    </span>
  );
}

export function LimitsDesk({
  chain,
  loading,
  refresh,
}: {
  chain: ChainStateResponse | null;
  loading: boolean;
  refresh: (opts?: { bypassCache?: boolean }) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reject, setReject] = useState<RejectResult | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const roles = chain?.roles ?? [];
  const buyerA = roles.find((r) => r.role === "buyerA")?.pubkey;
  const buyerB = roles.find((r) => r.role === "buyerB")?.pubkey;
  const nameOf = (buyer: string) =>
    buyer === buyerA ? "해운대수산 17번" : buyer === buyerB ? "남포유통 42번" : `${buyer.slice(0, 4)}…${buyer.slice(-4)}`;

  const market = chain?.market ?? null;
  const group = chain?.groups?.[0] ?? null;
  const lines = chain?.lines ?? [];
  const lineA = lines.find((l) => l.buyer === buyerA) ?? lines[0] ?? null;
  const receivables = chain?.receivables ?? [];

  const runCheck = async (p: Preset) => {
    if (busy) return;
    setBusy(p.id);
    setFailed(false);
    setReject(null);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/stage/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p.kind === "SALE_OK" ? { kind: "SALE_OK", amount: p.amount } : { kind: p.kind }),
      });
      if (!res.ok) throw new Error("check failed");
      const data = (await res.json()) as Partial<CheckResult>;
      setResult({
        presetId: p.id,
        kind: p.kind,
        mode: data.mode ?? "RECORDED_PROOF",
        expectedOutcome: data.expectedOutcome ?? (p.kind === "SALE_OK" ? "PASS" : "REVERT"),
        errorCode: data.errorCode ?? null,
        slot: data.slot ?? null,
        signature: data.signature ?? null,
        ms: typeof data.ms === "number" ? data.ms : Math.round(performance.now() - t0),
      });
    } catch {
      setFailed(true);
      setResult(null);
    } finally {
      setBusy(null);
    }
  };

  const recordReject = async () => {
    if (!result || (result.kind !== "R1" && result.kind !== "R2") || rejecting || cooldown > 0) return;
    setRejecting(true);
    setCooldown(COOLDOWN_SECS);
    try {
      const res = await fetch("/api/stage/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: result.kind }),
      });
      const data = (await res.json()) as Partial<RejectResult>;
      setReject({
        mode: data.mode === "DEVNET_CONFIRMED" ? "DEVNET_CONFIRMED" : "RECORDED_PROOF",
        signature: data.signature ?? null,
        slot: data.slot ?? null,
      });
      void refresh({ bypassCache: true });
    } catch {
      setReject(null);
      setFailed(true);
    } finally {
      setRejecting(false);
    }
  };

  const pass = result?.expectedOutcome === "PASS";

  return (
    <div className="sa-stack">
      <section className="sa-metrics" aria-label="한도 요약">
        <div className="sa-card sa-metric">
          <span className="sa-label">시장 총한도</span>
          <b className="tabular-nums">{market ? eok(market.totalExposureKrw) : "—"}</b>
          <small className="tabular-nums">{market ? `한도 ${eok(market.totalLimitKrw)}` : loading ? "조회 중" : "연결 안 됨"}</small>
          {market ? <Meter used={market.totalExposureKrw} limit={market.totalLimitKrw} /> : null}
        </div>
        <div className="sa-card sa-metric">
          <span className="sa-label">연계 합산 한도</span>
          <b className="tabular-nums">{group ? eok(group.exposureKrw) : "—"}</b>
          <small className="tabular-nums">{group ? `한도 ${eok(group.limitKrw)}, 17번과 42번` : loading ? "조회 중" : "연결 안 됨"}</small>
          {group ? <Meter used={group.exposureKrw} limit={group.limitKrw} /> : null}
        </div>
        <div className="sa-card sa-metric">
          <span className="sa-label">상인 한도</span>
          <b className="tabular-nums">{lineA ? eok(lineA.exposureKrw) : "—"}</b>
          <small className="tabular-nums">{lineA ? `한도 ${eok(lineA.limitKrw)}, ${nameOf(lineA.buyer)}` : loading ? "조회 중" : "연결 안 됨"}</small>
          {lineA ? <Meter used={lineA.exposureKrw} limit={lineA.limitKrw} frozen={lineA.state === "Frozen"} /> : null}
        </div>
      </section>

      <section className="sa-card" aria-labelledby="sa-check-title">
        <div className="sa-card-head">
          <h2 id="sa-check-title">낙찰 사전 검사</h2>
          <span className="sa-muted">낙찰 금액을 고르면 온체인 규칙으로 검사합니다.</span>
        </div>
        <div className="sa-chips" role="group" aria-label="검사할 낙찰">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`sa-chip ${result?.presetId === p.id ? "is-on" : ""}`}
              onClick={() => runCheck(p)}
              disabled={busy !== null}
            >
              {busy === p.id ? "검사 중" : p.label}
            </button>
          ))}
        </div>
        <div className="sa-readout" aria-live="polite">
          {failed ? (
            <span className="sa-muted">검사 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.</span>
          ) : result ? (
            <>
              <b className={pass ? "sa-pass" : "sa-stop"}>{pass ? "통과" : "차단"}</b>
              {result.errorCode ? <code>{result.errorCode}</code> : null}
              <span className="tabular-nums">{result.ms}ms</span>
              {result.slot ? <span className="tabular-nums">Slot #{result.slot.toLocaleString("en-US")}</span> : null}
              <span className="sa-muted">{result.mode === "PRECHECK" ? "사전 검사" : "기록 조회"}</span>
            </>
          ) : (
            <span className="sa-muted">아직 검사한 낙찰이 없습니다.</span>
          )}
        </div>
        {result && (result.kind === "R1" || result.kind === "R2") ? (
          <div className="sa-reject">
            <button
              type="button"
              className="sa-btn sa-btn-ghost sa-btn-sm"
              onClick={recordReject}
              disabled={rejecting || cooldown > 0}
            >
              {rejecting ? "기록 중" : cooldown > 0 ? `${cooldown}초 뒤 다시` : "거절 거래 온체인에 남기기"}
            </button>
            {reject?.signature ? (
              <span className="sa-reject-out">
                <b>{reject.mode === "DEVNET_CONFIRMED" ? "온체인 확정" : "기록 조회"}</b>
                <a href={explorerTxUrl(reject.signature, "devnet")} target="_blank" rel="noreferrer">
                  Explorer ↗
                </a>
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="sa-card" aria-labelledby="sa-lines-title">
        <div className="sa-card-head">
          <h2 id="sa-lines-title">중도매인 한도</h2>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th scope="col">중도매인</th>
                <th scope="col" className="num">사용</th>
                <th scope="col" className="num">한도</th>
                <th scope="col">사용률</th>
                <th scope="col">상태</th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sa-muted">{loading ? "조회 중" : "표시할 한도가 없습니다."}</td>
                </tr>
              ) : (
                lines.map((l) => {
                  const frozen = l.state === "Frozen";
                  const pct = l.limitKrw > 0 ? Math.round((l.exposureKrw / l.limitKrw) * 100) : 0;
                  return (
                    <tr key={l.address}>
                      <td>{nameOf(l.buyer)}</td>
                      <td className="num tabular-nums">{eok(l.exposureKrw)}</td>
                      <td className="num tabular-nums">{eok(l.limitKrw)}</td>
                      <td>
                        <span className="sa-util">
                          <Meter used={l.exposureKrw} limit={l.limitKrw} frozen={frozen} />
                          <span className="tabular-nums">{pct}%</span>
                        </span>
                      </td>
                      <td>{frozen ? <span className="sa-status is-stop">동결</span> : <span className="sa-status">정상</span>}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sa-card" aria-labelledby="sa-rcv-title">
        <div className="sa-card-head">
          <h2 id="sa-rcv-title">채권</h2>
          <span className="sa-muted tabular-nums">{receivables.length}건</span>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th scope="col">낙찰 번호</th>
                <th scope="col">상인</th>
                <th scope="col" className="num">액면가</th>
                <th scope="col" className="num">선지급액</th>
                <th scope="col" className="num">상환액</th>
                <th scope="col">상태</th>
              </tr>
            </thead>
            <tbody>
              {receivables.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sa-muted">{loading ? "조회 중" : "기록된 채권이 없습니다."}</td>
                </tr>
              ) : (
                receivables.map((r) => (
                  <tr key={r.address}>
                    <td className="tabular-nums">{r.lotId}</td>
                    <td>{nameOf(r.buyer)}</td>
                    <td className="num tabular-nums">{won(r.faceAmountKrw)}</td>
                    <td className="num tabular-nums">{won(r.advanceAmountKrw)}</td>
                    <td className="num tabular-nums">{won(r.paidKrw)}</td>
                    <td>
                      <span className={`sa-status ${r.status === "Defaulted" ? "is-stop" : ""}`}>{r.statusKo}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
