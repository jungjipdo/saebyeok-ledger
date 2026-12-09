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
    isDemoWallet,
    connectDemoWallet,
    demoFundingNote,
  } = useWallet();

  if (!modalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181520]/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Solana Devnet 지갑 연결"
    >
      <div className="w-full max-w-md rounded-[3px] bg-[#DEE7F1] p-6 text-[#181520] shadow-xl">
        <div className="flex items-start justify-between border-b border-[#181520] pb-4">
          <div>
            <p className="text-xs text-[#494B5C]">Solana Devnet</p>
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
            <div>
              <div className="text-sm font-medium text-[#181520]">
                {walletName} 연결됨
              </div>
              <p className="font-mono-tech mt-2 break-all text-xs text-[#181520]">
                {publicKey}
              </p>
              <p className="font-mono-tech mt-1 text-[11px] text-[#494B5C]">
                단축 주소: {shortenPubkey(publicKey, 6, 6)}
              </p>
              {isDemoWallet && (
                <p className="mt-3 text-xs leading-relaxed text-[#231B35]">
                  이 브라우저에만 저장된 Solana Devnet 체험용 키입니다. 실제
                  자산을 보내지 마세요.
                  {demoFundingNote ? ` ${demoFundingNote}.` : ""}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={disconnect}
              className="btn-primary"
            >
              지갑 연결 해제
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-[#231B35]">
              기관투자자 선순위 청약과 시험용 원화 토큰(dKRW) 수령을 위해
              Solana Devnet 지갑을 연결하세요. 지갑 확장이 없다면 데모 지갑으로
              바로 체험할 수 있습니다.
            </p>

            {walletError && (
              <div className="text-xs font-medium text-[#9B1C1C]">
                {sanitizeUiError(walletError)}
              </div>
            )}

            <button
              type="button"
              disabled={connecting}
              onClick={connectDemoWallet}
              className="pick-row border-t border-[#181520]"
            >
              <span>
                <span className="block text-base font-medium text-[#181520]">
                  데모 지갑 연결하기
                </span>
                <span className="mt-1 block text-[11px] text-[#494B5C]">
                  확장 프로그램 없이 Solana Devnet 체험 지갑 즉시 연결
                </span>
              </span>
              <span className="shrink-0 text-sm font-medium text-[#181520]">
                {connecting ? "연결 중..." : "연결 →"}
              </span>
            </button>

            <p className="pt-1 text-[11px] text-[#494B5C]">
              또는 설치된 브라우저 지갑
            </p>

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
                    <div className="text-[11px] text-[#494B5C]">
                      {p.installed ? "설치됨" : "감지되지 않음"}
                    </div>
                  </div>

                  {p.installed ? (
                    <button
                      type="button"
                      disabled={connecting}
                      onClick={() => connectProvider(p.id)}
                      className="text-action text-sm"
                    >
                      {connecting ? "연결 중..." : "연결"}
                    </button>
                  ) : (
                    <a
                      href={p.installUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-action inline-flex items-center gap-1 text-sm"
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
