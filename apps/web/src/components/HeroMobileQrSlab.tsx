"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";

export function HeroMobileQrSlab() {
  const [mobileUrl, setMobileUrl] = useState(
    "https://saebyeok-ledger.local/mobile",
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      setMobileUrl(`${window.location.origin}/mobile`);
    }
  }, []);

  return (
    <div className="noomo-slab-dense relative -mt-3 ml-4 flex items-center justify-between gap-4 p-5 sm:ml-10">
      <div className="min-w-0 space-y-2">
        <div className="noomo-micro text-[10px] text-[#494B5C]">
          MOBILE FIELD TERMINAL
        </div>
        <div className="text-sm font-medium leading-snug text-[#181520]">
          모바일 현장 단말 · QR 스캔 즉시 연결
        </div>
        <Link
          href="/mobile"
          className="inline-flex items-center gap-1 rounded-full border border-[#181520] px-3 py-1 font-mono-tech text-[11px] font-medium text-[#181520] transition-colors hover:bg-[#181520] hover:text-white"
        >
          모바일 뷰 열기 ↗
        </Link>
      </div>
      <div className="shrink-0 border border-[#181520] bg-white p-2">
        <QRCodeSVG
          value={mobileUrl}
          size={76}
          bgColor="#FFFFFF"
          fgColor="#181520"
          level="M"
        />
      </div>
    </div>
  );
}
