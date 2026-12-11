"use client";

import React, { useEffect, useState } from "react";
import { Coins, ShieldCheck, Wallet } from "lucide-react";
import { useWallet } from "@/components/WalletContext";
import { REVERT_PLAIN } from "@/components/demo/demo-data";
import { explorerTxUrl } from "@/lib/format";
import type { ChainStateResponse } from "@/lib/types";
import { Card, ListRow, Meter, Pill, Sheet } from "./ui";
import { useFaucet } from "./useFaucet";
import { brokerNamer, eok, num, type SessionTx } from "./session";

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
  label: string;
  mode: "PRECHECK" | "RECORDED_PROOF";
  pass: boolean;
  slot: number | null;
  ms: number;
}

interface RejectResult {
  mode: "DEVNET_CONFIRMED" | "RECORDED_PROOF";
  signature: string | null;
}

const COOLDOWN_SECS = 10;

export function HomeTab({
  chain,
  live,
  loading,
  refresh,
  onGoMy,
  addTx,
}: {
  chain: ChainStateResponse | null;
  live: boolean;
  loading: boolean;
  refresh: (opts?: { bypassCache?: boolean }) => Promise<unknown>;
  onGoMy: () => void;
  addTx: (tx: Omit<SessionTx, "ts">) => void;
}) {
  const { connected, setModalOpen } = useWallet();
  const faucet = useFaucet((r) => {
    if (r.ok && r.signature) addTx({ signature: r.signature, label: "dKRW 받기", tone: "pass" });
  });
  const [sheetOpen, setSheetOpen] = useState(false);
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

  const nameOf = brokerNamer(chain);
  const roles = chain?.roles ?? [];
  const buyerA = roles.find((r) => r.role === "buyerA")?.pubkey;
  const buyerB = roles.find((r) => r.role === "buyerB")?.pubkey;
  const lines = chain?.lines ?? [];
  const line17 = lines.find((l) => l.buyer === buyerA) ?? lines[0] ?? null;
  const line42 = lines.find((l) => l.buyer === buyerB) ?? lines[1] ?? null;
  const group = chain?.groups?.[0] ?? null;
  const market = chain?.market ?? null;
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
      const data = (await res.json()) as {
        mode?: "PRECHECK" | "RECORDED_PROOF";
        expectedOutcome?: "PASS" | "REVERT";
        slot?: number | null;
        ms?: number;
      };
      setResult({
        presetId: p.id,
        kind: p.kind,
        label: p.label,
        mode: data.mode ?? "RECORDED_PROOF",
        pass: (data.expectedOutcome ?? (p.kind === "SALE_OK" ? "PASS" : "REVERT")) === "PASS",
        slot: data.slot ?? null,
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
      const data = (await res.json()) as { mode?: string; signature?: string | null };
      const out: RejectResult = {
        mode: data.mode === "DEVNET_CONFIRMED" ? "DEVNET_CONFIRMED" : "RECORDED_PROOF",
        signature: data.signature ?? null,
      };
      setReject(out);
      if (out.mode === "DEVNET_CONFIRMED" && out.signature) {
        addTx({ signature: out.signature, label: `${result.label} 거절 기록`, tone: "stop" });
      }
      void refresh({ bypassCache: true });
    } catch {
      setReject(null);
      setFailed(true);
    } finally {
      setRejecting(false);
    }
  };

  const onFaucet = () => {
    if (!connected) {
      setModalOpen(true);
      return;
    }
    void faucet.request();
  };

  const remaining = market ? market.totalLimitKrw - market.totalExposureKrw : null;
  const plain = result && !result.pass ? REVERT_PLAIN[result.kind] : null;

  return (
    <div className="sa-stack">
      <Card tone="lime" className="sa-hero">
        <div className="sa-hero-top">
          <span className="sa-hero-label">오늘의 새벽 경매</span>
          <span className="sa-live">
            <i className={live ? "is-live" : ""} aria-hidden="true" />
            <span className="tabular-nums">{chain?.slot ? `Slot #${chain.slot.toLocaleString("en-US")}` : loading ? "연결 중" : "연결 확인 중"}</span>
          </span>
        </div>
        <span className="sa-hero-cap">시장 잔여 한도</span>
        <b className="sa-hero-big tabular-nums">{remaining !== null ? eok(remaining) : "-"}</b>
        {market ? (
          <span className="sa-hero-sub tabular-nums">
            총한도 {eok(market.totalLimitKrw)} 중 {eok(market.totalExposureKrw)} 사용
          </span>
        ) : null}
      </Card>

      <div className="sa-quick" role="group" aria-label="빠른 실행">
        <button type="button" onClick={() => setSheetOpen(true)}>
          <span className="sa-quick-ic"><ShieldCheck size={20} /></span>
          낙찰 사전 검사
        </button>
        <button type="button" onClick={onFaucet} disabled={faucet.busy}>
          <span className="sa-quick-ic"><Coins size={20} /></span>
          {faucet.busy ? "받는 중" : "dKRW 충전"}
        </button>
        <button type="button" onClick={connected ? onGoMy : () => setModalOpen(true)}>
          <span className="sa-quick-ic"><Wallet size={20} /></span>
          {connected ? "내 지갑" : "지갑 연결"}
        </button>
      </div>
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

      <Card title="실시간 3중 한도" id="sa-limits-title" right={live ? <Pill tone="pass">Live</Pill> : <Pill tone="muted">조회 중</Pill>}>
        {line17 ? (
          <Meter
            label="해운대수산 17번"
            used={line17.exposureKrw}
            limit={line17.limitKrw}
            value={`${eok(line17.exposureKrw)} / ${eok(line17.limitKrw)}`}
            frozen={line17.state === "Frozen"}
          />
        ) : null}
        {line42 ? (
          <Meter
            label="남포유통 42번"
            used={line42.exposureKrw}
            limit={line42.limitKrw}
            value={`${eok(line42.exposureKrw)} / ${eok(line42.limitKrw)}`}
            frozen={line42.state === "Frozen"}
          />
        ) : null}
        {group ? (
          <Meter
            label="17번과 42번 연계 합산"
            used={group.exposureKrw}
            limit={group.limitKrw}
            value={`${eok(group.exposureKrw)} / ${eok(group.limitKrw)}`}
          />
        ) : null}
        {market ? (
          <Meter
            label="시장 총한도"
            used={market.totalExposureKrw}
            limit={market.totalLimitKrw}
            value={`${eok(market.totalExposureKrw)} / ${eok(market.totalLimitKrw)}`}
          />
        ) : null}
        {!line17 && !market ? <p className="sa-muted">{loading ? "Devnet 한도를 불러오는 중입니다." : "표시할 한도가 없습니다."}</p> : null}
      </Card>

      <Card title="진행 중인 채권" id="sa-rcv-title" right={<span className="tabular-nums">{receivables.length}건</span>}>
        {receivables.length === 0 ? (
          <p className="sa-muted">{loading ? "조회 중" : "기록된 채권이 없습니다."}</p>
        ) : (
          <div className="sa-list">
            {receivables.slice(0, 12).map((r) => (
              <ListRow
                key={r.address}
                title={`낙찰 ${r.lotId}번, ${nameOf(r.buyer)}`}
                sub={<span className="tabular-nums">상환 {num(r.paidKrw)} / {num(r.faceAmountKrw)} dKRW</span>}
                right={
                  <span className="sa-row-stack">
                    <b className="tabular-nums">{num(r.faceAmountKrw)}</b>
                    <Pill tone={r.status === "Defaulted" ? "stop" : r.status === "Repaid" ? "pass" : "muted"}>{r.statusKo}</Pill>
                  </span>
                }
              />
            ))}
          </div>
        )}
      </Card>

      <Sheet open={sheetOpen} title="낙찰 사전 검사" onClose={() => setSheetOpen(false)}>
        <p className="sa-muted">낙찰 금액을 고르면 온체인 한도 규칙으로 바로 검사합니다.</p>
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

        <div className={`sa-result ${result ? (result.pass ? "is-pass" : "is-stop") : ""}`} aria-live="polite">
          {failed ? (
            <span className="sa-muted">검사 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.</span>
          ) : result ? (
            <>
              <div className="sa-result-head">
                <b>{result.pass ? "통과" : "차단"}</b>
                <Pill tone="navy">{result.mode === "PRECHECK" ? "사전 검사" : "기록 조회"}</Pill>
              </div>
              <p className="sa-result-title">
                {result.pass ? `${result.label} 낙찰은 3중 한도 안입니다.` : plain?.title ?? "한도 규칙에 맞지 않습니다."}
              </p>
              <p className="sa-result-meta tabular-nums">
                {result.ms}ms
                {result.slot ? `, Slot #${result.slot.toLocaleString("en-US")}` : ""}
                {result.pass ? "" : ", 자금 이동 0원"}
              </p>
            </>
          ) : (
            <span className="sa-muted">아직 검사한 낙찰이 없습니다.</span>
          )}
        </div>

        {result && (result.kind === "R1" || result.kind === "R2") ? (
          <div className="sa-reject">
            <button type="button" className="sa-btn sa-btn-ghost" onClick={recordReject} disabled={rejecting || cooldown > 0}>
              {rejecting ? "기록 중" : cooldown > 0 ? `${cooldown}초 뒤 다시` : "온체인에 거절 남기기"}
            </button>
            {reject?.signature ? (
              <a className="sa-link" href={explorerTxUrl(reject.signature, "devnet")} target="_blank" rel="noreferrer">
                {reject.mode === "DEVNET_CONFIRMED" ? "온체인 확정" : "기록 조회"} Explorer ↗
              </a>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
