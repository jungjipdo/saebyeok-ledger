"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";

/** Open, frameless QR handoff to the /mobile field terminal. */
export function HeroMobileQrSlab({ className = "" }: { className?: string }) {
  const [mobileUrl, setMobileUrl] = useState(
    "https://saebyeok.web-three.net/mobile",
  );

  useEffect(() => {
    setMobileUrl(`${window.location.origin}/mobile`);
  }, []);

  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <div className="shrink-0 rounded-[12px] bg-white p-2 shadow-[0_12px_28px_-16px_rgba(24,21,32,0.25)]">
        <QRCodeSVG
          value={mobileUrl}
          size={64}
          bgColor="#FFFFFF"
          fgColor="#181520"
          level="M"
        />
      </div>
      <div className="space-y-1">
        <div className="text-sm font-medium text-[#181520]">
          폰으로 바로 보기
        </div>
        <Link
          href="/mobile"
          className="noomo-nav-link text-xs text-[#494B5C] hover:text-[#181520]"
        >
          현장 모바일 화면 열기 ↗
        </Link>
      </div>
    </div>
  );
}
