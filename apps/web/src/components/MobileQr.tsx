"use client";

import React from "react";
import { QRCodeSVG } from "qrcode.react";

export const MOBILE_URL = "https://saebyeok.web-three.net/demo";

/** Plain square QR linking to the unified mobile demo (or custom URL). */
export function MobileQr({
  size = 96,
  value = MOBILE_URL,
}: {
  size?: number;
  value?: string;
}) {
  return (
    <div className="inline-block rounded-[4px] bg-white p-3">
      <QRCodeSVG
        value={value}
        size={size}
        bgColor="#FFFFFF"
        fgColor="#181520"
        level="M"
      />
    </div>
  );
}
