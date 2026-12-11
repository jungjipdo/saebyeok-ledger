"use client";

import React, { useMemo } from "react";
import type { TwoPhaseState } from "@/components/useTwoPhaseGuideRun";
import { REVERT_PLAIN } from "@/components/demo/demo-data";
import type { ChainStateResponse, ProofTxRecord } from "@/lib/types";
import { explorerAddressUrl, explorerTxUrl, formatTimestampKst, sanitizeUiError, shortenPubkey } from "@/lib/format";
import { Card, ListRow, Pill } from "./ui";
import { num, type SessionTx } from "./session";

interface MergedTx {
  signature: string;
  title: string;
  sub: string;
  tone: "pass" | "stop";
  sortKey: number;
}

export function HistoryTab({
  programId,
  stage,
  consoleChain,
  sessionTxs,
  revertProofs,
  guideRun,
}: {
  programId: string | null;
  stage: ChainStateResponse | null;
  consoleChain: ChainStateResponse | null;
  sessionTxs: SessionTx[];
  revertProofs: ProofTxRecord[];
  guideRun: TwoPhaseState;
}) {
  const merged = useMemo<MergedTx[]>(() => {
    const seen = new Set<string>();
    const out: MergedTx[] = [];
    for (const t of sessionTxs) {
      if (seen.has(t.signature)) continue;
      seen.add(t.signature);
      out.push({
        signature: t.signature,
        title: t.label,
        sub: `이 기기에서 실행, ${new Date(t.ts).toLocaleString("ko-KR", { hour12: false })}`,
        tone: t.tone,
        sortKey: t.ts / 1000,
      });
    }
    const chainSigs = [...(stage?.recentSignatures ?? []), ...(consoleChain?.recentSignatures ?? [])];
    for (const s of chainSigs) {
      if (seen.has(s.signature)) continue;
      seen.add(s.signature);
      out.push({
        signature: s.signature,
        title: s.err ? "거절된 거래" : "확정된 거래",
        sub: `Slot ${s.slot.toLocaleString("en-US")}${s.blockTime ? `, ${formatTimestampKst(s.blockTime)}` : ""}`,
        tone: s.err ? "stop" : "pass",
        sortKey: s.blockTime ?? 0,
      });
    }
    return out.sort((a, b) => b.sortKey - a.sortKey).slice(0, 24);
  }, [sessionTxs, stage?.recentSignatures, consoleChain?.recentSignatures]);

  const run = guideRun;
  const steps = run.result?.steps ?? [];
  const wf = run.result?.waterfall ?? null;
  const failed = run.result?.status === "FAILED" || run.result?.status === "PENDING_DEPLOY";
  const dkrwMint = stage?.dkrwMint || consoleChain?.dkrwMint || null;
  const marketAddr = stage?.market?.address || consoleChain?.market?.address || null;

  const addresses: { label: string; addr: string | null }[] = [
    { label: "프로그램", addr: programId },
    { label: "시장", addr: marketAddr },
    { label: "dKRW 발행 주소", addr: dkrwMint },
  ];

  return (
    <div className="sa-stack">
      <Card title="최근 거래" id="sa-recent-title" right={<span className="tabular-nums">{merged.length}건</span>}>
        {merged.length === 0 ? (
          <p className="sa-muted">기록을 불러오는 중입니다.</p>
        ) : (
          <div className="sa-list">
            {merged.map((t) => (
              <ListRow
                key={t.signature}
                dot={t.tone}
                title={t.title}
                sub={<span className="tabular-nums">{t.sub}</span>}
                right={<span className="sa-mono">{shortenPubkey(t.signature, 4, 4)}</span>}
                href={explorerTxUrl(t.signature, "devnet")}
                chevron
              />
            ))}
          </div>
        )}
      </Card>

      <Card title="새 회차 실행" id="sa-run-title">
        <p className="sa-muted">예치부터 정산까지 새 회차 하나를 Devnet에서 처음부터 실행합니다.</p>
        <div className="sa-btn-row">
          <button type="button" className="sa-btn sa-btn-primary" onClick={() => run.run()} disabled={run.running}>
            {run.running ? (run.countdownSecs !== null ? `만기 대기 ${run.countdownSecs}초` : "실행 중") : "새 회차 실행"}
          </button>
          {run.resumableSeedTag && !run.running ? (
            <button type="button" className="sa-btn sa-btn-ghost" onClick={() => run.resumePhase2()}>
              정산 이어서 실행
            </button>
          ) : null}
        </div>
        {run.phaseLabel ? <p className="sa-hint">{run.phaseLabel}</p> : null}
        {failed ? <p className="sa-msg is-stop">{sanitizeUiError(run.result?.error) || "실행하지 못했습니다."}</p> : null}

        {steps.length > 0 ? (
          <div className="sa-list sa-steps">
            {steps.map((s) => (
              <ListRow
                key={`${s.stepNumber}-${s.id}`}
                dot={s.outcome === "EXPECTED_REVERT" ? "stop" : "pass"}
                title={
                  <span>
                    <span className="sa-step-no tabular-nums">{String(s.stepNumber).padStart(2, "0")}</span> {s.titleKo}
                  </span>
                }
                sub={s.roleLabelKo}
                right={s.outcome === "EXPECTED_REVERT" ? <Pill tone="stop">거절</Pill> : <Pill tone="pass">확정</Pill>}
                href={s.signature ? explorerTxUrl(s.signature, "devnet") : undefined}
              />
            ))}
          </div>
        ) : null}

        {wf ? (
          <div className="sa-wf">
            <div>
              <span>어시장 보증금</span>
              <b className="tabular-nums">{num(wf.juniorDepositKrw)}</b>
            </div>
            <div>
              <span>연체 손실</span>
              <b className="tabular-nums">{num(wf.defaultedExposureKrw)}</b>
            </div>
            <div>
              <span>보증금 부담</span>
              <b className="tabular-nums">{num(wf.juniorAbsorbedKrw)}</b>
            </div>
            <div>
              <span>투자자 회수</span>
              <b className="tabular-nums">{num(wf.seniorRecoveredKrw)}</b>
            </div>
          </div>
        ) : null}
      </Card>

      <details className="sa-card sa-details">
        <summary>
          <span>8종 규칙 검증 기록</span>
          <span className="sa-muted tabular-nums">{revertProofs.length}건</span>
        </summary>
        <div className="sa-list">
          {revertProofs.map((p) => (
            <ListRow
              key={p.id}
              dot="stop"
              title={REVERT_PLAIN[p.id]?.title ?? p.labelKo}
              sub={<span className="tabular-nums">{p.id}{p.slot ? `, Slot ${p.slot.toLocaleString("en-US")}` : ""}</span>}
              href={explorerTxUrl(p.signature, "devnet")}
              chevron
            />
          ))}
        </div>
        <div className="sa-list sa-addr">
          {addresses.map((a) =>
            a.addr ? (
              <ListRow
                key={a.label}
                title={a.label}
                right={<span className="sa-mono">{shortenPubkey(a.addr, 5, 5)}</span>}
                href={explorerAddressUrl(a.addr, "devnet")}
                chevron
              />
            ) : (
              <ListRow key={a.label} title={a.label} right={<span className="sa-muted">확인 중</span>} />
            ),
          )}
        </div>
      </details>
    </div>
  );
}
