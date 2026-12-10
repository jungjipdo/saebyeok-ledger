"use client";

import React from "react";
import { Wallet, X } from "lucide-react";
import { useWallet } from "@/components/WalletContext";
import { shortenPubkey } from "@/lib/format";
import { Odo, TxLink } from "./primitives";

export type LogTone = "rpc" | "pass" | "stop" | "info" | "wallet";

export interface LogEntry {
  id: number;
  /** Stable key: a new entry with the same key upserts this row. */
  key?: string;
  src?: string;
  text: string;
  detail?: string;
  tone: LogTone;
  right?: string;
  signature?: string;
  /** "live" = this browser just did it, "proof" = canonical recorded Devnet tx, "precheck" = Devnet preflight sim. */
  kind?: "live" | "proof" | "precheck";
  roleLabelKo?: string;
}

const STAGE_KO: Record<NonNullable<LogEntry["kind"]>, string> = {
  precheck: "사전 검사",
  live: "온체인 확정",
  proof: "기록 조회",
};

const dotClass = (tone: LogTone) => (tone === "stop" ? "is-stop" : tone === "pass" ? "is-pass" : "is-info");

export function WalletChip({ compact }: { compact?: boolean }) {
  const { connected, publicKey, isDemoWallet, setModalOpen, connecting } = useWallet();
  return (
    <button
      type="button"
      className={`tf-wallet-chip ${connected ? "on" : ""} ${compact ? "compact" : ""}`}
      onClick={() => setModalOpen(true)}
      aria-label="지갑 연결 및 관리"
    >
      <Wallet size={14} strokeWidth={2.4} />
      <span>
        {connecting
          ? "연결 중"
          : connected && publicKey
            ? `${isDemoWallet ? "데모 " : ""}${shortenPubkey(publicKey, 4, 4)}`
            : "지갑 연결"}
      </span>
    </button>
  );
}

export function EnginePanel({
  slot,
  latencyMs,
  live,
  loading,
  logs,
  autoplay,
  lastSyncAt,
  onClose,
}: {
  slot: number | null;
  latencyMs: number | null;
  live: boolean;
  loading: boolean;
  logs: LogEntry[];
  autoplay?: boolean;
  lastSyncAt?: number | null;
  onClose?: () => void;
}) {
  const sec = latencyMs !== null ? (latencyMs / 1000).toFixed(1) : "—";
  const syncAgeSec = lastSyncAt ? Math.max(0, Math.round((Date.now() - lastSyncAt) / 1000)) : null;
  return (
    <aside className="tf-engine" aria-label="솔라나 Devnet 실시간 엔진">
      <div className="tf-eg-hero">
        <div className="tf-row between" style={{ gap: 6, flexWrap: "nowrap" }}>
          <span className={`tf-badge ${live ? "live" : ""}`}>
            {loading && !live ? "연결 확인 중" : live ? "Devnet Live" : "검증 기록"}
          </span>
          <span className="tf-row" style={{ gap: 6 }}>
            <WalletChip compact />
            {onClose ? (
              <button type="button" className="tf-eg-close" onClick={onClose} aria-label="엔진 닫기">
                <X size={16} strokeWidth={2.6} />
              </button>
            ) : null}
          </span>
        </div>
        <div className="tf-eg-big">
          <Odo value={sec} />
          <em>{sec === "—" ? "" : "s"}</em>
        </div>
        <div className="tf-eg-cap">
          {latencyMs !== null
            ? "Devnet 왕복 응답"
            : slot
              ? `Devnet 동기화${syncAgeSec != null ? ` (${syncAgeSec}초 전)` : ""}`
              : "한도 판정 대기"}
          <span className="tf-eg-slot">
            Slot #<Odo value={slot ? slot.toLocaleString("en-US") : "—"} />
          </span>
        </div>
      </div>

      <div className="tf-eg-log" aria-live="polite">
        <span className={`tf-eg-stream ${autoplay ? "fast" : ""}`} aria-hidden="true" />
        <div className="tf-eg-log-h">
          <span>실시간 기록</span>
          <span>{logs.length}건</span>
        </div>
        <div className="tf-eg-rows">
          {logs.length === 0 ? (
            <p className="tf-eg-empty">아직 기록이 없습니다.</p>
          ) : (
            logs.map((l, i) => (
              <div key={l.id} className={`tf-eg-row ${i === 0 ? "new" : ""}`}>
                <span className={`tf-eg-dot ${dotClass(l.tone)}`} aria-hidden="true" />
                <span className="tf-eg-main">
                  <p className="tf-eg-title">{l.text}</p>
                  {l.detail ? <p className="tf-eg-meta">{l.detail}</p> : null}
                </span>
                <span className="tf-eg-side">
                  {l.kind ? <span className="tf-eg-stage">{STAGE_KO[l.kind]}</span> : null}
                  {l.signature ? (
                    <TxLink signature={l.signature} label="보기" />
                  ) : l.right ? (
                    <span className="tf-eg-ms">{l.right}</span>
                  ) : null}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="tf-eg-rule">
        한도를 1원이라도 넘기면 자금이 움직이지 않습니다.
      </div>
      <div className="tf-eg-keys">
        <span><kbd>1</kbd>~<kbd>5</kbd> 이동</span>
        <span><kbd>←</kbd> <kbd>→</kbd> 이전/다음</span>
        <span><kbd>A</kbd> 자동재생</span>
        <span><kbd>R</kbd> 처음</span>
      </div>
    </aside>
  );
}
