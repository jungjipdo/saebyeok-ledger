import React from "react";
import type { Metadata } from "next";
import { loadDeploymentManifest } from "@/lib/solana-server";
import { AppWorkspace, type AppTab } from "@/components/app/AppWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Saebyeok 서비스 | 외상 한도와 15일 정산 원장",
  description:
    "어시장 외상 한도 현황, 15일 회차 투자 청약, 온체인 원장 검증을 한 곳에서 확인합니다.",
};

const TABS: AppTab[] = ["limits", "invest", "ledger"];

export default async function AppPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const initialTab = TABS.includes(tab as AppTab) ? (tab as AppTab) : "limits";
  const deployment = loadDeploymentManifest();
  return <AppWorkspace programId={deployment?.programId ?? null} initialTab={initialTab} />;
}
