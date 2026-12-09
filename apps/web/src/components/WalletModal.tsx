"use client";

import React from "react";
import { ExternalLink, X } from "lucide-react";
import { useWallet } from "./WalletContext";
import { sanitizeUiError, shortenPubkey } from "@/lib/format";

export function WalletModal() {
  const {
    modalOpen,
    setModalOpen,
    providers,
    connectProvider,
    connecting,
    connected,
    publicKey,
    walletName,
    disconnect,
    walletError,
  } = useWallet();

  if (!modalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181520]/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Solana Devnet 지갑 연결"
    >
      <div className="w-full max-w-md border border-[#181520] bg-[#DEE7F1] p-6 text-[#181520] shadow-xl">
        <div className="flex items-start justify-between border-b border-[#181520] pb-4">
          <div>
            <p className="noomo-micro text-[#494B5C]">
              SOLANA DEVNET // WALLET STANDARD
            </p>
            <h2 className="mt-1 text-xl font-medium tracking-tight text-[#181520]">
              브라우저 지갑 연결
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(false)}
            className="p-1 text-[#181520] transition-opacity hover:opacity-60"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {connected && publicKey ? (
          <div className="mt-5 space-y-5">
            <div className="border border-[#181520] bg-white/70 p-4">
              <div className="noomo-micro text-[11px] font-medium text-[#181520]">
                {walletName} CONNECTED · DEVNET
              </div>
              <p className="font-mono-tech mt-2 break-all text-xs text-[#181520]">
                {publicKey}
              </p>
              <p className="font-mono-tech mt-1 text-[11px] text-[#494B5C]">
                단축 주소: {shortenPubkey(publicKey, 6, 6)}
              </p>
            </div>
            <button
              type="button"
              onClick={disconnect}
              className="w-full rounded-full border border-[#181520] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.06em] text-[#181520] transition-colors hover:bg-[#181520] hover:text-white"
            >
              지갑 연결 해제
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-[#231B35]">
              기관투자자 선순위 청약과 시험용 원화 토큰(dKRW) 수령을 위해
              Solana Devnet 네트워크로 설정된 지갑을 연결하세요.
            </p>

            {walletError && (
              <div className="border-l-2 border-[#ED544D] bg-white/75 px-3 py-2 text-xs text-[#9B1C1C]">
                {sanitizeUiError(walletError)}
              </div>
            )}

            <div className="divide-y divide-[#181520]/20 border-t border-[#181520]/20">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-3.5"
                >
                  <div>
                    <div className="text-sm font-medium text-[#181520]">
                      {p.name}
                    </div>
                    <div className="font-mono-tech text-[11px] text-[#494B5C]">
                      {p.installed ? "INSTALLED // READY" : "NOT DETECTED"}
                    </div>
                  </div>

                  {p.installed ? (
                    <button
                      type="button"
                      disabled={connecting}
                      onClick={() => connectProvider(p.id)}
                      className="rounded-full bg-[#181520] px-4 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-45"
                    >
                      {connecting ? "연결 중..." : "연결"}
                    </button>
                  ) : (
                    <a
                      href={p.installUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#181520] px-3.5 py-1.5 text-xs font-medium text-[#181520] hover:bg-[#181520] hover:text-white"
                    >
                      <span>설치</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
