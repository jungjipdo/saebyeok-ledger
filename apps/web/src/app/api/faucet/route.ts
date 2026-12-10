import { NextRequest, NextResponse } from "next/server";
import { mintTestDkrwToWallet } from "@/lib/devnet-runner";
import { topUpFeeSol } from "@/lib/faucet-sol";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST { wallet, amount?, mode? }
 * - mode "all" (default): fee SOL top-up (only if wallet < 0.01 SOL) + test dKRW mint.
 * - mode "sol": fee SOL top-up only (used right after a demo wallet connects).
 * The SOL top-up never blocks dKRW: its outcome is reported under `sol`, and the
 * HTTP status follows the dKRW mint result exactly as before.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`faucet:${ip}`, 6, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `잠시 후(${rl.retryAfterSecs}초) 다시 요청해 주세요.`,
        retryAfterSecs: rl.retryAfterSecs,
      },
      { status: 429 },
    );
  }

  let body: { wallet?: string; amount?: number; mode?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "잘못된 요청 형식입니다." },
      { status: 400 },
    );
  }

  if (!body?.wallet || typeof body.wallet !== "string") {
    return NextResponse.json(
      { error: "지갑 주소(wallet)가 필요합니다." },
      { status: 400 },
    );
  }
  const wallet = body.wallet;

  if (body.mode === "sol") {
    const sol = await topUpFeeSol(wallet);
    const ok =
      sol.status === "CONFIRMED" ||
      sol.status === "SKIPPED_SUFFICIENT" ||
      sol.status === "SKIPPED_COOLDOWN";
    return NextResponse.json(
      { status: sol.status, sol, ...(sol.error ? { error: sol.error } : {}) },
      { status: ok ? 200 : sol.status === "FAILED" ? 502 : 503 },
    );
  }

  const amount = typeof body.amount === "number" ? body.amount : 10_000_000;
  const [sol, dkrw] = await Promise.all([
    topUpFeeSol(wallet),
    mintTestDkrwToWallet(wallet, amount).catch(() => ({
      httpStatus: 500,
      body: {
        status: "FAILED",
        error: "시험용 dKRW 발행 트랜잭션 처리에 실패했습니다.",
      } as Record<string, unknown>,
    })),
  ]);

  return NextResponse.json({ ...dkrw.body, sol }, { status: dkrw.httpStatus });
}
