import React from "react";
import type { Metadata } from "next";
import { loadDeploymentManifest } from "@/lib/solana-server";
import { AppWorkspace, type AppTab } from "@/components/app/AppWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Saebyeok 서비스 | 외상 한도와 15일 정산",
  description:
    "어시장 외상 한도 현황, 15일 회차 투자 청약, 거래 내역과 내 지갑을 모바일 앱처럼 한 곳에서 씁니다.",
};

// Kept local: values exported from a "use client" module are client references on the server.
const APP_TABS: AppTab[] = ["home", "invest", "history", "my"];

/** Legacy `?tab=` values from the previous desktop workspace. */
const LEGACY_TABS: Record<string, AppTab> = {
  limits: "home",
  ledger: "history",
};

export default async function AppPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const mapped = tab ? (LEGACY_TABS[tab] ?? tab) : "home";
  const initialTab = APP_TABS.includes(mapped as AppTab) ? (mapped as AppTab) : "home";
  const deployment = loadDeploymentManifest();
  return <AppWorkspace programId={deployment?.programId ?? null} initialTab={initialTab} />;
}
