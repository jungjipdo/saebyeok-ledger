"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useWallet } from "./WalletContext";
import { shortenPubkey } from "@/lib/format";

const NAV_ITEMS = [
  { href: "/", label: "OVERVIEW", labelKo: "개요" },
  { href: "/guide", label: "WORKFLOW", labelKo: "검증 흐름" },
  { href: "/console", label: "CONSOLE", labelKo: "실무 콘솔" },
  { href: "/mobile", label: "MOBILE", labelKo: "모바일 단말" },
];

export function TopNav() {
  const pathname = usePathname();
  const { connected, publicKey, setModalOpen } = useWallet();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const curr = window.scrollY;
      setScrolled(curr > 24);
      if (curr > 140 && curr - lastScrollY.current > 14) {
        setHidden(true);
      } else if (lastScrollY.current - curr > 6 || curr <= 80) {
        setHidden(false);
      }
      lastScrollY.current = curr;
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname === "/mobile") {
    return null;
  }

  const isConsole = pathname.startsWith("/console");

  return (
    <>
      <header
        className={`fixed left-0 top-0 z-40 flex h-[84px] w-full items-center justify-between px-5 transition-all duration-300 sm:h-[96px] sm:px-10 ${
          scrolled ? "noomo-header-frosted" : "bg-transparent"
        } ${hidden && !mobileOpen ? "-translate-y-full" : "translate-y-0"}`}
      >
        <Link
          href="/"
          className="group relative inline-flex items-baseline gap-2.5 text-[#181520]"
        >
          <span className="font-display text-lg font-medium lowercase tracking-[-0.03em] transition-opacity duration-300 group-hover:opacity-65 sm:text-xl">
            saebyeok
          </span>
          <span className="text-[11px] font-medium tracking-[0.04em] text-[#494B5C] opacity-80 transition-opacity duration-300 group-hover:opacity-100">
            새벽장부
          </span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="주 메뉴">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`noomo-nav-link noomo-micro font-medium text-[#181520] ${
                  active
                    ? "noomo-nav-link-active"
                    : "opacity-80 hover:opacity-100"
                }`}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}

          {isConsole ? (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="noomo-micro inline-flex h-[34px] items-center rounded-full border border-[#181520] px-4 font-medium text-[#181520] transition-colors hover:bg-[#181520] hover:text-white"
            >
              {connected && publicKey
                ? shortenPubkey(publicKey, 4, 4)
                : "WALLET"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="noomo-nav-link noomo-micro font-medium text-[#181520] opacity-80 hover:opacity-100"
            >
              {connected && publicKey
                ? shortenPubkey(publicKey, 4, 4)
                : "WALLET"}
            </button>
          )}
        </nav>

        <div className="flex items-center gap-3 md:hidden">
          {isConsole && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="noomo-micro rounded-full border border-[#181520] px-3 py-1 text-[11px] font-medium text-[#181520]"
            >
              {connected && publicKey
                ? shortenPubkey(publicKey, 4, 4)
                : "WALLET"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center text-[#181520]"
            aria-label={mobileOpen ? "메뉴 닫기" : "메뉴 열기"}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#DBE0EF] px-6 py-8 md:hidden">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-medium lowercase tracking-[-0.03em] text-[#181520]">
              saebyeok · 새벽장부
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center text-[#181520]"
              aria-label="메뉴 닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="space-y-5">
            {NAV_ITEMS.map((item, idx) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`block border-b border-[#181520] pb-4 transition-opacity ${
                    active ? "opacity-100" : "opacity-75"
                  }`}
                >
                  <div className="noomo-micro text-[#494B5C]">
                    0{idx + 1} // {item.labelKo}
                  </div>
                  <div className="font-display mt-1 text-3xl font-medium tracking-tight text-[#181520]">
                    {item.label}
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center justify-between border-t border-[#181520] pt-4 text-xs text-[#231B35]">
            <span>Solana Devnet · Busan RWA</span>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setModalOpen(true);
              }}
              className="rounded-full border border-[#181520] px-4 py-1.5 font-medium text-[#181520]"
            >
              {connected && publicKey
                ? shortenPubkey(publicKey, 4, 4)
                : "지갑 연결"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
