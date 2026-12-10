"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { SaebyeokLogo } from "./SaebyeokLogo";
import { useWallet } from "./WalletContext";
import { shortenPubkey } from "@/lib/format";
import { isDemoRoute } from "./demo/HideOnDemoRoutes";

const NAV_ITEMS = [
  { href: "/", label: "Overview", labelKo: "개요" },
  { href: "/demo", label: "Demo", labelKo: "직접 해보기" },
];

export function TopNav() {
  const pathname = usePathname();
  const { connected, publicKey, setModalOpen, isDemoWallet } = useWallet();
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

  // The landing and full-screen demo routes render their own navigation.
  if (pathname === "/" || isDemoRoute(pathname)) {
    return null;
  }

  return (
    <>
      <header
        className={`fixed left-0 top-0 z-40 flex h-[84px] w-full items-center justify-between bg-[#fafafa] px-5 font-sans text-black transition-transform duration-300 sm:h-[96px] sm:px-10 ${
          scrolled ? "border-b border-black/10" : ""
        } ${hidden && !mobileOpen ? "-translate-y-full" : "translate-y-0"}`}
      >
        <Link href="/" className="inline-flex items-center hover:text-[#666666]">
          <SaebyeokLogo size="md" />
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
                aria-current={active ? "page" : undefined}
                className={`text-sm font-medium ${
                  active
                    ? "text-black underline underline-offset-4"
                    : "text-[#666666] hover:text-black"
                }`}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className={`text-sm font-medium tabular-nums ${
              connected ? "text-black" : "text-[#666666] hover:text-black"
            }`}
          >
            {connected && publicKey
              ? `${isDemoWallet ? "데모 지갑 " : ""}${shortenPubkey(publicKey, 4, 4)}`
              : "지갑 연결"}
          </button>
        </nav>

        <div className="flex items-center gap-3 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center text-black"
            aria-expanded={mobileOpen}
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
        <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#fafafa] font-sans text-black px-6 py-8 md:hidden">
          <div className="flex items-center justify-between">
            <SaebyeokLogo size="md" />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center text-black"
              aria-label="메뉴 닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="space-y-5">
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
                  aria-current={active ? "page" : undefined}
                  className={`block border-b border-black/15 pb-4 transition-opacity ${
                    active ? "opacity-100" : "opacity-75"
                  }`}
                >
                  <div className="text-xs text-[#666666]">{item.labelKo}</div>
                  <div className="mt-1 text-3xl font-medium tracking-tight text-black">
                    {item.label}
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center justify-between border-t border-black/15 pt-4 text-xs text-[#666666]">
            <span>Solana Devnet</span>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setModalOpen(true);
              }}
              className="font-medium text-black underline underline-offset-4"
            >
              {connected && publicKey
                ? `${isDemoWallet ? "데모 지갑 " : ""}${shortenPubkey(publicKey, 4, 4)}`
                : "지갑 연결"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
