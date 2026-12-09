import { NextRequest, NextResponse } from "next/server";
import { mintTestDkrwToWallet } from "@/lib/devnet-runner";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { wallet?: string; amount?: number };
    if (!body?.wallet) {
      return NextResponse.json(
        { error: "지갑 주소(wallet)가 필요합니다." },
        { status: 400 },
      );
    }
    const result = await mintTestDkrwToWallet(
      body.wallet,
      typeof body.amount === "number" ? body.amount : 10_000_000,
    );
    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch {
    return NextResponse.json(
      { error: "잘못된 요청 형식입니다." },
      { status: 400 },
    );
  }
}
