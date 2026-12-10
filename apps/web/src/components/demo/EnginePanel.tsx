"use client";

import React from "react";
import { Wallet, X } from "lucide-react";
import { useWallet } from "@/components/WalletContext";
import { shortenPubkey } from "@/lib/format";
import { Odo, TxLink } from "./primitives";

export type LogTone = "rpc" | "pass" | "stop" | "info" | "wallet";

export interface LogEntry {
  id: number;
  src: string;
  text: string;
  tone: LogTone;
  right?: string;
  signature?: string;
  /** "live" = this browser just did it, "proof" = canonical recorded Devnet tx, "precheck" = Devnet preflight sim. */
  kind?: "live" | "proof" | "precheck";
  roleLabelKo?: string;
}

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
            <p className="tf-eg-empty">버튼을 누르면 솔라나 호출이 여기에 기록됩니다.</p>
          ) : (
            logs.map((l, i) => (
              <div key={l.id} className={`tf-eg-row tone-${l.tone} ${i === 0 ? "new" : ""}`}>
                <span className="tf-eg-src">{l.src}</span>
                <span className="tf-eg-tx">
                  {l.roleLabelKo ? <small className="tf-eg-role">{l.roleLabelKo}</small> : null}
                  {l.text}
                  {l.signature ? (
                    <>
                      {" "}
                      <TxLink signature={l.signature} />
                    </>
                  ) : null}
                  {l.kind === "proof" ? <small className="tf-eg-kind">기록 재생</small> : null}
                  {l.kind === "precheck" ? <small className="tf-eg-kind is-sim">사전검증</small> : null}
                  {l.kind === "live" ? <small className="tf-eg-kind is-live">Devnet 확정</small> : null}
                </span>
                {l.right ? <span className="tf-eg-ms">{l.right}</span> : <span />}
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
