import { NextRequest, NextResponse } from "next/server";
import { executeConsoleAction } from "@/lib/devnet-runner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      role?: string;
      params?: Record<string, unknown>;
    };
    if (!body?.action || !body?.role) {
      return NextResponse.json(
        { error: "실행할 action과 role 값이 필요합니다." },
        { status: 400 },
      );
    }
    const operatorToken = req.headers.get("x-operator-token");
    const result = await executeConsoleAction({
      action: body.action,
      role: body.role,
      params: body.params,
      operatorToken,
    });
    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch {
    return NextResponse.json(
      { error: "요청 본문을 해석할 수 없습니다." },
      { status: 400 },
    );
  }
}
