import { NextRequest, NextResponse } from "next/server";
import { executeLiveGuideRun } from "@/lib/devnet-runner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let tenorSecs = 14;
  let phase: "phase1" | "phase2" | "all" = "phase1";
  let seedTag: string | undefined;
  try {
    const body = (await req.json()) as {
      tenorSecs?: number;
      phase?: "phase1" | "phase2" | "all";
      seedTag?: string;
    };
    if (typeof body?.tenorSecs === "number") {
      tenorSecs = Math.max(12, Math.min(28, Math.round(body.tenorSecs)));
    }
    if (body?.phase === "phase1" || body?.phase === "phase2" || body?.phase === "all") {
      phase = body.phase;
    }
    if (typeof body?.seedTag === "string" && body.seedTag.trim().length > 0) {
      seedTag = body.seedTag.trim();
    }
  } catch {
    // Use defaults
  }

  const result = await executeLiveGuideRun(tenorSecs, phase, seedTag);
  return NextResponse.json(result.body, { status: result.httpStatus });
}
