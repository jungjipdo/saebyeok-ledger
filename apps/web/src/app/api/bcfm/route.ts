import { NextResponse } from "next/server";
import { loadBcfmDataset } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const dataset = loadBcfmDataset();
  if (!dataset) {
    return NextResponse.json(
      { error: "부산공동어시장 공공데이터 파일(bcfm-real-2024-2025.json)을 찾을 수 없습니다." },
      { status: 404 },
    );
  }
  return NextResponse.json(dataset, {
    headers: {
      "Cache-Control": "public, max-age=3600",
    },
  });
}
