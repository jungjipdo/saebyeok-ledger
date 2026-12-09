import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  unpackAccount,
  unpackMint,
} from "@solana/spl-token";
import {
  createDevnetConnection,
  decodeSeriesAccount,
  DEVNET_GENESIS_HASH,
  ERROR_NAMES,
  extractCustomErrorCode,
  getRpcUrl,
  loadDeploymentManifest,
  loadDevnetProofs,
  loadRoleDirectory,
  verifySignaturesOnDevnet,
} from "@/lib/solana-server";
import { sanitizeUiError } from "@/lib/format";
import type { ProofTxRecord } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const REQUIRED_REVERT_CODES: Record<string, number> = {
  R1: 6000, // LineLimitExceeded
  R2: 6001, // GroupLimitExceeded
  R3: 6003, // BuyerMismatch
  R4: 6005, // LineFrozen
  R5: 6007, // NotYetDefaultable
  R6: 6011, // SeriesCapacityExceeded
  R7: 6010, // RepayExceedsOutstanding
  R8: 6006, // SeriesNotSettled
};

export async function GET(req: NextRequest) {
  const manifest = loadDeploymentManifest();
  const proofs = loadDevnetProofs();
  const roles = loadRoleDirectory(manifest);

  if (!manifest || !proofs) {
    return NextResponse.json({
      status: "PENDING_DEPLOY",
      deployment: manifest,
      proofs: null,
      roles,
      rpcVerifiedAt: null,
      message:
        "Devnet 배포 매니페스트(data/deployment.json) 또는 검증 증명(data/devnet-proofs.json)이 아직 생성되지 않았습니다.",
    });
  }

  const skipVerify = req.nextUrl.searchParams.get("verify") === "0";
  const deepInspect = req.nextUrl.searchParams.get("deep") === "1";
  let rpcVerifiedAt: string | null = null;
  let rpcError: string | null = null;
  let allProofsVerified = false;

  const markUnverified = (items: ProofTxRecord[]): ProofTxRecord[] =>
    items.map((p) => ({
      ...p,
      rpcVerified: false,
      rpcStatus: "UNVERIFIED",
    }));

  if (skipVerify) {
    proofs.normalE2E = markUnverified(proofs.normalE2E ?? []);
    proofs.revertProofs = markUnverified(proofs.revertProofs ?? []);
  } else {
    try {
      const rpcUrl = getRpcUrl(manifest);
      const conn = createDevnetConnection(rpcUrl);

      // 1) Verify Solana Devnet genesis hash
      const genesis = await conn.getGenesisHash();
      if (genesis !== DEVNET_GENESIS_HASH) {
        throw new Error(
          "연결된 RPC 노드가 Solana Devnet 제네시스 해시와 일치하지 않습니다.",
        );
      }

      // 2) Single batched finalized getMultipleAccountsInfo for Program + Series (+ Vault & SeniorMint)
      const programPk = new PublicKey(manifest.programId);
      const seriesPk = proofs.guideSeries
        ? new PublicKey(proofs.guideSeries)
        : null;
      const acctKeys: PublicKey[] = [programPk];
      if (seriesPk) acctKeys.push(seriesPk);

      const baseInfos = await conn.getMultipleAccountsInfo(acctKeys, "finalized");
      const progInfo = baseInfos[0];
      const programExecutable = Boolean(progInfo?.executable);

      let seriesWaterfallVerified = Boolean(programExecutable);
      if (seriesPk && proofs.waterfallSummary) {
        const seriesInfo = baseInfos[1];
        const decoded = seriesInfo?.data
          ? decodeSeriesAccount(seriesPk.toBase58(), Buffer.from(seriesInfo.data))
          : null;
        if (
          !decoded ||
          !seriesInfo?.owner.equals(programPk) ||
          decoded.state !== "Settled" ||
          decoded.seniorPoolRemKrw !== 0 ||
          decoded.openCount !== 0
        ) {
          seriesWaterfallVerified = false;
        } else {
          // Also verify raw finalized Token-2022 vault==0n and seniorMint supply==0n in 1 batched call
          const vaultPk = new PublicKey(decoded.vault);
          const srMintPk = new PublicKey(decoded.seniorMint);
          const [vaultInfo, srMintInfo] = await conn.getMultipleAccountsInfo(
            [vaultPk, srMintPk],
            "finalized",
          );
          if (!vaultInfo || !srMintInfo) {
            seriesWaterfallVerified = false;
          } else {
            const unpackedVault = unpackAccount(
              vaultPk,
              vaultInfo,
              TOKEN_2022_PROGRAM_ID,
            );
            const unpackedMint = unpackMint(
              srMintPk,
              srMintInfo,
              TOKEN_2022_PROGRAM_ID,
            );
            if (unpackedVault.amount !== 0n || unpackedMint.supply !== 0n) {
              seriesWaterfallVerified = false;
            } else {
              proofs.waterfallSummary = {
                ...proofs.waterfallSummary,
                juniorDepositKrw: decoded.juniorDepositedKrw,
                seniorPrincipalKrw: decoded.seniorSubscribedKrw,
                seniorCouponKrw: decoded.couponCapKrw,
                juniorAbsorbedKrw: decoded.juniorLossKrw,
                seniorRecoveredKrw: decoded.seniorPoolTotalKrw,
                finalVaultBalance: Number(unpackedVault.amount),
                finalSeniorSupply: Number(unpackedMint.supply),
              };
            }
          }
        }
      }

      const sigs = [
        ...(proofs.normalE2E ?? []).map((p) => p.signature),
        ...(proofs.revertProofs ?? []).map((p) => p.signature),
      ].filter((s) => typeof s === "string" && s.length > 20);

      if (deepInspect) {
        // Deep mode: fetches full finalized getTransaction details (invokesProgram, tokenDeltaZero, lamportsOnlyFee)
        const statuses = await verifySignaturesOnDevnet(
          sigs,
          rpcUrl,
          true,
          manifest.programId,
          "finalized",
        );

        proofs.normalE2E = (proofs.normalE2E ?? []).map((p) => {
          const st = statuses[p.signature];
          const ok = Boolean(
            st && st.finalized && st.err === null && st.invokesProgram === true,
          );
          return {
            ...p,
            rpcVerified: ok,
            rpcStatus: st
              ? st.invokesProgram === false
                ? "PROGRAM_MISMATCH"
                : !st.finalized
                  ? "NOT_FINALIZED"
                  : st.status
              : "NOT_FOUND",
            slot: st?.slot ?? null,
          };
        });

        proofs.revertProofs = (proofs.revertProofs ?? []).map((p) => {
          const st = statuses[p.signature];
          const expectedCode = REQUIRED_REVERT_CODES[p.id];
          const landedWithErr = Boolean(st && st.finalized && st.err !== null);
          const codeMatches =
            expectedCode !== undefined &&
            st?.customCode !== null &&
            st?.customCode === expectedCode;
          const ok = Boolean(
            landedWithErr &&
              codeMatches &&
              st?.invokesProgram === true &&
              st?.tokenDeltaZero === true &&
              st?.lamportsOnlyFee === true,
          );

          return {
            ...p,
            expectedCode,
            actualCode: st?.customCode ?? null,
            actualError: st?.customErrorName ?? p.actualError,
            rpcVerified: ok,
            rpcStatus: !st
              ? "NOT_FOUND"
              : !st.finalized
                ? "NOT_FINALIZED"
                : st.invokesProgram === false
                  ? "PROGRAM_MISMATCH"
                  : st.tokenDeltaZero === false
                    ? "TOKEN_DELTA_NONZERO"
                    : st.lamportsOnlyFee === false
                      ? "LAMPORTS_NON_FEE"
                      : st.status,
            slot: st?.slot ?? null,
          };
        });
      } else {
        // Fast live mode (1 batched getSignatureStatuses RPC call — zero Devnet 429 timeouts on Vercel!)
        // Verifies live finalized commitment, exact slot match, err===null (normal), and exact Custom 6000..6011 codes (R1..R8)
        const statusRes = await conn.getSignatureStatuses(sigs, {
          searchTransactionHistory: true,
        });
        const statusBySig = new Map<
          string,
          { slot: number; err: unknown | null; confirmationStatus?: string } | null
        >();
        sigs.forEach((sig, i) => statusBySig.set(sig, statusRes.value[i] ?? null));

        proofs.normalE2E = (proofs.normalE2E ?? []).map((p) => {
          const st = statusBySig.get(p.signature);
          const isFinalized = st?.confirmationStatus === "finalized";
          const slotMatch =
            p.slot === null || p.slot === undefined || st?.slot === p.slot;
          const ok = Boolean(st && isFinalized && st.err === null && slotMatch);
          return {
            ...p,
            rpcVerified: ok,
            rpcStatus: !st
              ? "NOT_FOUND"
              : !isFinalized
                ? "NOT_FINALIZED"
                : st.err !== null
                  ? "FAILED"
                  : !slotMatch
                    ? "SLOT_MISMATCH"
                    : "finalized",
            slot: st?.slot ?? null,
          };
        });

        proofs.revertProofs = (proofs.revertProofs ?? []).map((p) => {
          const st = statusBySig.get(p.signature);
          const isFinalized = st?.confirmationStatus === "finalized";
          const expectedCode = REQUIRED_REVERT_CODES[p.id];
          const customCode = st?.err ? extractCustomErrorCode(st.err) : null;
          const customErrorName =
            customCode !== null
              ? ERROR_NAMES[customCode - 6000] ?? `Custom(${customCode})`
              : null;
          const slotMatch =
            p.slot === null || p.slot === undefined || st?.slot === p.slot;
          const ok = Boolean(
            st &&
              isFinalized &&
              st.err !== null &&
              expectedCode !== undefined &&
              customCode === expectedCode &&
              slotMatch,
          );
          return {
            ...p,
            expectedCode,
            actualCode: customCode,
            actualError: customErrorName ?? p.actualError,
            rpcVerified: ok,
            rpcStatus: !st
              ? "NOT_FOUND"
              : !isFinalized
                ? "NOT_FINALIZED"
                : customCode !== expectedCode
                  ? `CODE_MISMATCH (${customCode ?? "none"})`
                  : !slotMatch
                    ? "SLOT_MISMATCH"
                    : `REVERTED (${customErrorName ?? customCode})`,
            slot: st?.slot ?? null,
          };
        });
      }

      const presentIds = new Set(
        proofs.revertProofs.filter((r) => r.rpcVerified).map((r) => r.id),
      );
      const hasAll8Reverts = Object.keys(REQUIRED_REVERT_CODES).every((id) =>
        presentIds.has(id),
      );

      allProofsVerified =
        seriesWaterfallVerified &&
        proofs.normalE2E.length > 0 &&
        hasAll8Reverts &&
        proofs.normalE2E.every((p) => p.rpcVerified) &&
        proofs.revertProofs.every((p) => p.rpcVerified);

      rpcVerifiedAt = new Date().toISOString();
    } catch (err) {
      rpcError = sanitizeUiError(
        err instanceof Error
          ? err.message
          : "Devnet RPC 실시간 검증에 실패했습니다.",
      );
      proofs.normalE2E = markUnverified(proofs.normalE2E ?? []);
      proofs.revertProofs = markUnverified(proofs.revertProofs ?? []);
    }
  }

  const res = NextResponse.json({
    status: allProofsVerified ? "VERIFIED" : "UNVERIFIED",
    verificationMode: deepInspect ? "DEEP_FINALIZED_TX" : "FAST_FINALIZED_RPC",
    deployment: manifest,
    proofs,
    roles,
    rpcVerifiedAt,
    rpcError,
  });

  if (allProofsVerified && !skipVerify) {
    res.headers.set(
      "Cache-Control",
      "public, s-maxage=120, stale-while-revalidate=600",
    );
  }
  return res;
}
