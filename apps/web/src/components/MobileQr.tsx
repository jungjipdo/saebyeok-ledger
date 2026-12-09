"use client";

import React from "react";
import { QRCodeSVG } from "qrcode.react";

export const MOBILE_URL = "https://saebyeok.web-three.net/mobile";

/** Plain square QR to the /mobile field screen. */
export function MobileQr({ size = 96 }: { size?: number }) {
  return (
    <div className="inline-block rounded-[2px] bg-white p-2">
      <QRCodeSVG
        value={MOBILE_URL}
        size={size}
        bgColor="#FFFFFF"
        fgColor="#181520"
        level="M"
      />
    </div>
  );
}
