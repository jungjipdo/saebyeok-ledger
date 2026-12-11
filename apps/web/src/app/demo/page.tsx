import React from "react";
import type { Metadata } from "next";
import { STEP_COUNT } from "@/components/demo/demo-data";
import { parseScenarioMode } from "@/components/demo/scenario";
import { DemoRoute } from "@/components/demo/DemoRoute";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Saebyeok 라이브 데모 | 한도 초과 자동 차단과 15일 정산",
  description:
    "부산 수산물 경매 외상을 솔라나 Devnet 프로그램이 지키는 과정을 5단계로 직접 눌러 확인합니다.",
};

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; present?: string; scenario?: string }>;
}) {
  const { step: requestedStep, present, scenario } = await searchParams;
  const parsed = Number.parseInt(requestedStep ?? "", 10);
  const step = Number.isFinite(parsed)
    ? Math.min(STEP_COUNT, Math.max(1, parsed))
    : 1;
  return (
    <DemoRoute
      initialStep={step}
      initialPresent={present === "1"}
      initialMode={parseScenarioMode(scenario)}
    />
  );
}
