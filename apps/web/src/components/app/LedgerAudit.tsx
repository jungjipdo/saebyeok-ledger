"use client";

import React from "react";
import { useTwoPhaseGuideRun } from "@/components/useTwoPhaseGuideRun";
import type { ChainStateResponse } from "@/lib/types";
import { explorerAddressUrl, explorerTxUrl, formatTimestampKst, sanitizeUiError, shortenPubkey } from "@/lib/format";

const num = (v: number | null | undefined) => (typeof v === "number" ? Math.round(v).toLocaleString("ko-KR") : "—");

function AddrRow({ label, address }: { label: string; address: string | null | undefined }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>
        {address ? (
          <a href={explorerAddressUrl(address, "devnet")} target="_blank" rel="noreferrer" className="sa-mono">
            <span className="sa-addr-full">{address}</span>
            <span className="sa-addr-short">{shortenPubkey(address, 6, 6)}</span> ↗
          </a>
        ) : (
          <span className="sa-muted">확인 중</span>
        )}
      </td>
    </tr>
  );
}

export function LedgerAudit({
  programId,
  stage,
  consoleChain,
}: {
  programId: string | null;
  stage: ChainStateResponse | null;
  consoleChain: ChainStateResponse | null;
}) {
  const run = useTwoPhaseGuideRun(14);
  const roles = stage?.roles?.length ? stage.roles : consoleChain?.roles ?? [];
  const sigs = [...(stage?.recentSignatures ?? []), ...(consoleChain?.recentSignatures ?? [])]
    .filter((s, i, arr) => arr.findIndex((x) => x.signature === s.signature) === i)
    .sort((a, b) => b.slot - a.slot)
    .slice(0, 20);
  const steps = run.result?.steps ?? [];
  const wf = run.result?.waterfall ?? null;
  const failed = run.result?.status === "FAILED" || run.result?.status === "PENDING_DEPLOY";

  return (
    <div className="sa-stack">
      <section className="sa-card" aria-labelledby="sa-addr-title">
        <div className="sa-card-head">
          <h2 id="sa-addr-title">주소</h2>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table sa-table-kv">
            <tbody>
              <AddrRow label="프로그램" address={programId} />
              <AddrRow label="시장 (console)" address={consoleChain?.market?.address} />
              <AddrRow label="시장 (stage-v1)" address={stage?.market?.address} />
              <AddrRow label="dKRW 발행 주소" address={stage?.dkrwMint || consoleChain?.dkrwMint} />
              {roles.map((r) => (
                <AddrRow key={r.role} label={r.labelKo} address={r.pubkey} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sa-card" aria-labelledby="sa-sig-title">
        <div className="sa-card-head">
          <h2 id="sa-sig-title">최근 거래</h2>
          <span className="sa-muted tabular-nums">{sigs.length}건</span>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th scope="col">서명</th>
                <th scope="col" className="num">Slot</th>
                <th scope="col">시각</th>
                <th scope="col">상태</th>
              </tr>
            </thead>
            <tbody>
              {sigs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sa-muted">기록을 불러오는 중입니다.</td>
                </tr>
              ) : (
                sigs.map((s) => (
                  <tr key={s.signature}>
                    <td>
                      <a href={explorerTxUrl(s.signature, "devnet")} target="_blank" rel="noreferrer" className="sa-mono">
                        {shortenPubkey(s.signature, 8, 6)} ↗
                      </a>
                    </td>
                    <td className="num tabular-nums">{s.slot.toLocaleString("en-US")}</td>
                    <td className="tabular-nums">{s.blockTime ? formatTimestampKst(s.blockTime) : "—"}</td>
                    <td>
                      {s.err ? <span className="sa-status is-stop">거절</span> : <span className="sa-status">확정</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sa-card" aria-labelledby="sa-run-title">
        <div className="sa-card-head">
          <h2 id="sa-run-title">전체 회차 실행</h2>
          <span className="sa-muted">예치부터 정산까지 새 회차를 Devnet에서 실행합니다.</span>
        </div>
        <div className="sa-row">
          <button type="button" className="sa-btn sa-btn-primary" onClick={() => run.run()} disabled={run.running}>
            {run.running
              ? run.countdownSecs !== null
                ? `만기 대기 ${run.countdownSecs}초`
                : "실행 중"
              : "새 회차 실행"}
          </button>
          {run.resumableSeedTag && !run.running ? (
            <button type="button" className="sa-btn sa-btn-ghost" onClick={() => run.resumePhase2()}>
              정산 이어서 실행
            </button>
          ) : null}
          {run.phaseLabel ? <span className="sa-muted">{run.phaseLabel}</span> : null}
        </div>
        {failed ? <p className="sa-msg is-stop">{sanitizeUiError(run.result?.error) || "실행하지 못했습니다."}</p> : null}

        {steps.length > 0 ? (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th scope="col" className="num">#</th>
                  <th scope="col">단계</th>
                  <th scope="col">역할</th>
                  <th scope="col">결과</th>
                  <th scope="col">기록</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((s) => (
                  <tr key={`${s.stepNumber}-${s.id}`}>
                    <td className="num tabular-nums">{s.stepNumber}</td>
                    <td>{s.titleKo}</td>
                    <td>{s.roleLabelKo}</td>
                    <td>
                      {s.outcome === "EXPECTED_REVERT" ? (
                        <span className="sa-status is-stop">거절{s.errorCode ? `, ${s.errorCode}` : ""}</span>
                      ) : (
                        <span className="sa-status">확정</span>
                      )}
                    </td>
                    <td>
                      {s.signature ? (
                        <a href={explorerTxUrl(s.signature, "devnet")} target="_blank" rel="noreferrer">
                          보기 ↗
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {wf ? (
          <dl className="sa-kv sa-kv-grid sa-waterfall">
            <div>
              <dt>어시장 보증금</dt>
              <dd className="tabular-nums">{num(wf.juniorDepositKrw)} dKRW</dd>
            </div>
            <div>
              <dt>연체 손실</dt>
              <dd className="tabular-nums">{num(wf.defaultedExposureKrw)} dKRW</dd>
            </div>
            <div>
              <dt>보증금 부담</dt>
              <dd className="tabular-nums">{num(wf.juniorAbsorbedKrw)} dKRW</dd>
            </div>
            <div>
              <dt>투자자 회수</dt>
              <dd className="tabular-nums">{num(wf.seniorRecoveredKrw)} dKRW</dd>
            </div>
          </dl>
        ) : null}
      </section>
    </div>
  );
}
