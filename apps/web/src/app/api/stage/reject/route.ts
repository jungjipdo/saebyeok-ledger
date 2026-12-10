import { NextRequest, NextResponse } from "next/server";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  createDevnetConnection,
  ERROR_NAMES,
  extractCustomErrorCode,
  getRpcUrl,
  loadDeploymentManifest,
  loadRoleKeypair,
  loadStageProofs,
  resolveVerifiedConsoleMarket,
} from "@/lib/solana-server";
import { buildRecordSaleIx, groupPda, linePda, seriesPda } from "@/lib/saebyeok-ix";
import { explorerTxUrl } from "@/lib/format";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type StageRejectKind = "R2" | "R1";

function fallbackRecorded(kind: StageRejectKind, ms: number) {
  const proofs = loadStageProofs();
  const entry = kind === "R2" ? proofs?.rejections?.R2 : proofs?.rejections?.R1;
  const sig =
    entry?.signature ??
    (kind === "R2"
      ? "21upLxMjn6tfXHy4VuU1dkXphWCJX81ggv1xsx5UWrL4RFUiDsBjjaWWXykHjo2wDL8xjPJDN5o6qhZMY5h3T4gM"
      : "3tKu1XRs8kmdg9ayi3hdVGLAQ7JLtGidRWxzjEd7dgLeyygFumUdVi34kxivjw99gsvXw2eDRswL1WnzsVy784vW");
  return {
    ok: true,
    kind,
    mode: "RECORDED_PROOF" as const,
    errorCode: kind === "R2" ? "GroupLimitExceeded" : "LineLimitExceeded",
    customCode: kind === "R2" ? 6001 : 6000,
    slot: entry?.slot ?? (kind === "R2" ? 531468862 : 531468870),
    signature: sig,
    explorerUrl: explorerTxUrl(sig, "devnet"),
    ms,
  };
}

export async function POST(req: NextRequest) {
  const t0 = performance.now();
  let body: { kind?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }
  const kind: StageRejectKind = body.kind === "R1" ? "R1" : "R2";

  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`stage_reject_ip:${ip}`, 1, 10_000);
  const globalLimit = checkRateLimit("stage_reject_global", 6, 60_000);
  if (!ipLimit.allowed || !globalLimit.allowed) {
    return NextResponse.json(
      fallbackRecorded(kind, Math.max(1, Math.round(performance.now() - t0))),
    );
  }

  const manifest = loadDeploymentManifest();
  const auctioneer = loadRoleKeypair("auctioneer");
  const buyerKp = loadRoleKeypair(kind === "R2" ? "buyerB" : "buyerA");
  if (!manifest?.programId || !manifest?.dkrwMint || !auctioneer || !buyerKp) {
    return NextResponse.json(
      fallbackRecorded(kind, Math.max(1, Math.round(performance.now() - t0))),
    );
  }

  try {
    const conn = createDevnetConnection(getRpcUrl(manifest));
    const market = await resolveVerifiedConsoleMarket(conn, manifest, "stage-v1");
    if (!market) {
      return NextResponse.json(
        fallbackRecorded(kind, Math.max(1, Math.round(performance.now() - t0))),
      );
    }

    const programId = new PublicKey(manifest.programId);
    const mint = new PublicKey(manifest.dkrwMint);
    const marketPk = new PublicKey(market.address);
    const groupPk = groupPda(programId, marketPk, 1);
    const linePk = linePda(programId, marketPk, buyerKp.publicKey);
    const seriesPk = seriesPda(programId, marketPk, 1);
    const treasuryPk = new PublicKey(market.operatorTreasury);
    const faceDkrw = kind === "R2" ? 100_000_000 : 70_000_000;

    const ix = buildRecordSaleIx(programId, {
      auctioneer: auctioneer.publicKey,
      buyer: buyerKp.publicKey,
      market: marketPk,
      group: groupPk,
      line: linePk,
      series: seriesPk,
      settlementMint: mint,
      operatorTreasury: treasuryPk,
      lotId: 9999,
      faceAmount: BigInt(faceDkrw) * 1_000_000n,
      speciesCode: 101,
      weightKg: Math.max(1_000, Math.round(faceDkrw / 5_000)),
      unitPrice: 5_000,
    });

    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
    const tx = new Transaction({
      feePayer: auctioneer.publicKey,
      blockhash,
      lastValidBlockHeight,
    }).add(ix);
    tx.sign(auctioneer, buyerKp);

    const signature = await conn.sendRawTransaction(tx.serialize(), {
      skipPreflight: true,
      preflightCommitment: "confirmed",
      maxRetries: 3,
    });

    const expectedCode = kind === "R2" ? 6001 : 6000;
    const deadline = Date.now() + 14_000;
    while (Date.now() < deadline) {
      const res = await conn
        .getSignatureStatuses([signature], { searchTransactionHistory: true })
        .catch(() => null);
      const val = res?.value?.[0];
      if (val) {
        const customCode = val.err ? extractCustomErrorCode(val.err) : null;
        if (val.err !== null && customCode === expectedCode) {
          return NextResponse.json({
            ok: true,
            kind,
            mode: "DEVNET_CONFIRMED",
            errorCode: ERROR_NAMES[customCode - 6000] ?? (kind === "R2" ? "GroupLimitExceeded" : "LineLimitExceeded"),
            customCode,
            slot: val.slot,
            signature,
            explorerUrl: explorerTxUrl(signature, "devnet"),
            ms: Math.max(1, Math.round(performance.now() - t0)),
          });
        }
        break;
      }
      await new Promise((r) => setTimeout(r, 850));
    }

    return NextResponse.json(
      fallbackRecorded(kind, Math.max(1, Math.round(performance.now() - t0))),
    );
  } catch {
    return NextResponse.json(
      fallbackRecorded(kind, Math.max(1, Math.round(performance.now() - t0))),
    );
  }
}
