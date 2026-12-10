import { NextRequest, NextResponse } from "next/server";
import { fetchLiveConsoleChainState } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const seedTag = req.nextUrl.searchParams.get("seedTag") || "console";
  const bypassCache = req.nextUrl.searchParams.get("fresh") === "1";
  const state = await fetchLiveConsoleChainState(seedTag, bypassCache);

  if (state.status === "RPC_ERROR") {
    return NextResponse.json(state, { status: 503 });
  }
  return NextResponse.json(state);
}
