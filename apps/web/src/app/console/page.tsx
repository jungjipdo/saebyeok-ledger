import React from "react";
import type { Metadata } from "next";
import { DemoRoute } from "@/components/demo/DemoRoute";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "새벽 · 직접 해보기 — 낙찰 순간 한도 검사, 0원 차단, 투자자 보호",
  description:
    "부산 수산물 경매 외상을 솔라나 Devnet 프로그램이 지키는 과정을 폰 화면처럼 6단계로 직접 눌러 봅니다.",
};

/** /console → unified mobile-centric demo (opens at step 4). */
export default function ConsolePage() {
  return <DemoRoute initialStep={4} />;
}
