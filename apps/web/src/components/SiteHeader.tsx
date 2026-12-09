"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Wallet, X } from "lucide-react";
import { useWallet } from "./WalletContext";
import { shortenPubkey } from "@/lib/format";

const NAV_ITEMS = [
  { href: "/", label: "개요", code: "01" },
  { href: "/guide", label: "심사위원 3분 라이브 체험", code: "02" },
  { href: "/console", label: "실사용 콘솔", code: "03" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { connected, publicKey, setModalOpen } = useWallet();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#181C26]/15 bg-[#C4C8D3]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="group flex items-center gap-2.5 text-[#181C26]"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#181C26]/25 bg-[#232836] text-[11px] font-bold tracking-wider text-white">
              DL
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold tracking-tight sm:text-base">
                  새벽장부
                </span>
                <span className="font-mono-tech hidden text-[11px] text-[#383E4E] sm:inline">
                  DAWNLEDGER
                </span>
              </div>
              <div className="micro-coord truncate text-[9px] text-[#383E4E]/80 sm:text-[10px]">
                BUSAN_35.09N_129.02E // BCFM_0430_KST
              </div>
            </div>
          </Link>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1.5 md:flex" aria-label="주 메뉴">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-[#181C26]/30 bg-[#232836] text-white shadow-sm"
                    : "border-transparent text-[#181C26]/80 hover:border-[#181C26]/20 hover:bg-white/40 hover:text-[#181C26]"
                }`}
              >
                <span
                  className={`font-mono-tech text-[10px] ${
                    active ? "text-[#6EE7B7]" : "text-[#4B5264]"
                  }`}
                >
                  {item.code}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-md border border-[#181C26]/15 bg-white/45 px-2.5 py-1.5 lg:flex">
            <span className="signal-dot-live h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            <span className="font-mono-tech text-[10px] font-medium text-[#181C26]">
              SOLANA_DEVNET
            </span>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
              connected
                ? "border-[#232836]/40 bg-[#232836] text-[#6EE7B7]"
                : "border-[#181C26]/25 bg-white/55 text-[#181C26] hover:bg-white/80"
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            <span className="font-mono-tech text-[11px]">
              {connected && publicKey ? shortenPubkey(publicKey, 4, 4) : "지갑 연결"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#181C26]/20 bg-white/50 text-[#181C26] md:hidden"
            aria-label="메뉴 열기"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#181C26]/15 bg-[#C4C8D3]/95 px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium ${
                    active
                      ? "border-[#181C26]/30 bg-[#232836] text-white"
                      : "border-[#181C26]/12 bg-white/45 text-[#181C26]"
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono-tech text-[10px] opacity-75">
                    {item.code}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
