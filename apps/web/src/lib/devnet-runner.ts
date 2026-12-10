import crypto from "node:crypto";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SYSVAR_CLOCK_PUBKEY,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  createMintToCheckedInstruction,
  getAccount,
  getMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  TOKEN_2022_PROGRAM_ID,
} from "@solana/spl-token";
import {
  createDevnetConnection,
  decodeLineAccount,
  decodeReceivableAccount,
  decodeSeriesAccount,
  ERROR_NAMES,
  extractCustomErrorCode,
  getRpcUrl,
  loadDeploymentManifest,
  loadRoleDirectory,
  loadRoleKeypair,
  resolveVerifiedConsoleMarket,
  verifySignaturesOnDevnet,
} from "./solana-server";
import {
  ata2022,
  buildActivateSeriesIx,
  buildDepositJuniorIx,
  buildInitMarketIx,
  buildMarkDefaultIx,
  buildOpenGroupIx,
  buildOpenLineIx,
  buildOpenSeriesIx,
  buildOverrideLimitIx,
  buildRecordSaleIx,
  buildRedeemSeniorIx,
  buildRepayIx,
  buildSettleSeriesIx,
  buildSubscribeSeniorIx,
  createAta2022Ix,
  groupPda,
  linePda,
  marketPda,
  reasonHashBytes,
  receivablePda,
  seniorMintPda,
  seriesPda,
  vaultPda,
} from "./saebyeok-ix";
import {
  explorerTxUrl,
  rawUnitsToDkrw,
  sanitizeUiError,
  TOKEN_DECIMALS,
} from "./format";
import type { GuideRunResponse, GuideRunStep } from "./types";

const UNIT = 1_000_000n;
let guideRunLock = false;

function dkrwToRaw(amountDkrw: number | bigint): bigint {
  if (typeof amountDkrw === "bigint") return amountDkrw * UNIT;
  return BigInt(Math.round(amountDkrw)) * UNIT;
}

const ERROR_KO_MESSAGES: Record<string, string> = {
  LineLimitExceeded: "개인 외상 한도를 초과하여 원장 기록이 차단되었습니다.",
  GroupLimitExceeded: "연계 한도(동일 자금주) 합산 상한을 초과하여 차단되었습니다.",
  MarketLimitExceeded: "어시장 시장 총한도를 초과하여 차단되었습니다.",
  BuyerMismatch: "매수자 서명이 외상 한도 또는 채권 소유자와 일치하지 않습니다.",
  AuctioneerMismatch: "경매사 서명이 시장 등록 경매사와 일치하지 않습니다.",
  LineFrozen: "연체로 동결된 외상 한도에서는 거래할 수 없습니다.",
  SeriesNotSettled: "회차 정산 완료 전에는 선순위 상환을 청구할 수 없습니다.",
  NotYetDefaultable: "만기 및 유예 기간이 경과하기 전에는 부도 처리할 수 없습니다.",
  NotYetMature: "회차 만기가 도래하기 전에는 정산할 수 없습니다.",
  InvalidMint: "지정된 시험용 dKRW 토큰 민트가 아닙니다.",
  RepayExceedsOutstanding: "상환 금액이 미상환 잔액을 초과했습니다.",
  SeriesCapacityExceeded: "회차 선지급 가용 재원(후순위+선순위)을 초과했습니다.",
  AlreadySettled: "이미 정산이 완료된 회차입니다.",
  ReceivablesOpen: "미정산 외상 채권이 남아 있어 회차를 정산할 수 없습니다.",
  NotFundingPhase: "모집 단계가 아닌 회차입니다.",
  SeriesNotActive: "운용 중 상태가 아닌 회차입니다.",
  SeriesSettled: "이미 정산 완료된 회차에서는 상환할 수 없습니다.",
  InsufficientSubordination: "후순위 예치 비율 하한을 충족하지 못했습니다.",
  OverrideCapExceeded: "조정 한도가 시장 개인 최대 상한을 초과했거나 만료 시각이 유효하지 않습니다.",
  SaleCutoffPassed: "위판 매수 가능 마감 시각이 경과했습니다.",
  NotOpenReceivable: "미상환(Open) 상태의 채권이 아닙니다.",
};

const ACTION_ALLOWED_ROLES: Record<string, readonly string[]> = {
  deposit_junior: ["operator"],
  open_group: ["operator"],
  open_line: ["operator"],
  open_series: ["operator"],
  activate_series: ["operator"],
  override_limit: ["operator"],
  record_sale: ["auctioneer"],
  repay: ["buyerA", "buyerB"],
  mark_default: ["liquidator"],
  settle_series: ["operator", "liquidator"],
  subscribe_senior: ["investor"],
  redeem_senior: ["investor"],
};

function constantTimeTokenMatch(
  provided: string | null | undefined,
  configured: string | undefined,
): boolean {
  if (!provided || !configured) return false;
  const a = Buffer.from(provided, "utf-8");
  const b = Buffer.from(configured, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * HTTP-only confirmation polling via getSignatureStatuses (prevents Devnet WS 429s).
 */
async function pollSignatureConfirmation(
  conn: Connection,
  signature: string,
  deadlineMs: number,
): Promise<{ err: unknown | null; customCode: number | null; slot: number | null }> {
  while (Date.now() < deadlineMs) {
    try {
      const res = await conn.getSignatureStatuses([signature], {
        searchTransactionHistory: true,
      });
      const val = res.value[0];
      if (val) {
        if (val.err) {
          return {
            err: val.err,
            customCode: extractCustomErrorCode(val.err),
            slot: val.slot,
          };
        }
        if (
          val.confirmationStatus === "confirmed" ||
          val.confirmationStatus === "finalized"
        ) {
          return { err: null, customCode: null, slot: val.slot };
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("429")) throw err;
      await new Promise((r) => setTimeout(r, 1_500));
    }
    await new Promise((r) => setTimeout(r, 900));
  }
  throw new Error("Devnet 트랜잭션 확정 대기 제한 시간을 초과했습니다.");
}

let cachedBlockhash: {
  blockhash: string;
  lastValidBlockHeight: number;
  fetchedAtMs: number;
} | null = null;

async function getFreshBlockhashCached(
  conn: Connection,
): Promise<{ blockhash: string; lastValidBlockHeight: number }> {
  if (cachedBlockhash && Date.now() - cachedBlockhash.fetchedAtMs < 20_000) {
    return {
      blockhash: cachedBlockhash.blockhash,
      lastValidBlockHeight: cachedBlockhash.lastValidBlockHeight,
    };
  }
  const latest = await conn.getLatestBlockhash("confirmed");
  cachedBlockhash = { ...latest, fetchedAtMs: Date.now() };
  return latest;
}

async function sendAndConfirmHttp(
  conn: Connection,
  ixs: TransactionInstruction[],
  signers: Keypair[],
  opts: {
    skipPreflight?: boolean;
    feePayer?: PublicKey;
    deadlineMs?: number;
  } = {},
): Promise<{
  signature: string;
  err: unknown | null;
  customCode: number | null;
  slot: number | null;
}> {
  const deadlineMs = opts.deadlineMs ?? Date.now() + 35_000;
  const { blockhash, lastValidBlockHeight } = await getFreshBlockhashCached(conn);
  const tx = new Transaction({
    feePayer: opts.feePayer ?? signers[0].publicKey,
    blockhash,
    lastValidBlockHeight,
  }).add(...ixs);
  tx.sign(...signers);

  let signature = "";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      signature = await conn.sendRawTransaction(tx.serialize(), {
        skipPreflight: opts.skipPreflight ?? false,
        preflightCommitment: "confirmed",
        maxRetries: 5,
      });
      break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < 4 && (msg.includes("429") || msg.includes("Too many"))) {
        await new Promise((r) => setTimeout(r, 1_400 * (attempt + 1)));
        continue;
      }
      if (msg.includes("Blockhash") || msg.includes("blockhash")) {
        cachedBlockhash = null;
      }
      throw err;
    }
  }

  const polled = await pollSignatureConfirmation(conn, signature, deadlineMs);
  return {
    signature,
    err: polled.err,
    customCode: polled.customCode,
    slot: polled.slot,
  };
}

async function getChainUnixTimestamp(conn: Connection): Promise<number> {
  const info = await conn.getAccountInfo(SYSVAR_CLOCK_PUBKEY, "confirmed");
  if (!info) throw new Error("온체인 블록 시각 정보를 가져오지 못했습니다.");
  return Number(info.data.readBigInt64LE(32));
}

async function waitUntilChainTime(
  conn: Connection,
  targetUnixTs: number,
  deadlineMs: number,
): Promise<number> {
  for (;;) {
    const now = await getChainUnixTimestamp(conn);
    if (now > targetUnixTs) return now;
    if (Date.now() >= deadlineMs) {
      throw new Error("온체인 블록 시각 대기 제한 시간을 초과했습니다.");
    }
    const waitMs = Math.min(
      2_500,
      Math.max(1_000, (targetUnixTs - now + 1) * 1_000),
    );
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

async function ensureRoleDkrwBalances(
  conn: Connection,
  mint: PublicKey,
  faucet: Keypair,
  requirements: Array<{ keypair: Keypair; minRaw: bigint }>,
  deadlineMs: number,
): Promise<void> {
  const atas = requirements.map((req) => ata2022(mint, req.keypair.publicKey));
  const infos = await conn.getMultipleAccountsInfo(atas, "confirmed");
  const ixs: TransactionInstruction[] = [];
  for (let i = 0; i < requirements.length; i += 1) {
    const req = requirements[i];
    const ata = atas[i];
    const info = infos[i];
    let current = 0n;
    if (!info) {
      ixs.push(createAta2022Ix(faucet.publicKey, mint, req.keypair.publicKey));
    } else if (info.data.length >= 72) {
      current = info.data.readBigUInt64LE(64);
    }
    if (current < req.minRaw) {
      ixs.push(
        createMintToCheckedInstruction(
          mint,
          ata,
          faucet.publicKey,
          req.minRaw - current,
          TOKEN_DECIMALS,
          [],
          TOKEN_2022_PROGRAM_ID,
        ),
      );
    }
  }
  if (ixs.length > 0) {
    const res = await sendAndConfirmHttp(conn, ixs, [faucet], { deadlineMs });
    if (res.err) {
      throw new Error("가이드 실행용 시험 dKRW 사전 충전 트랜잭션이 실패했습니다.");
    }
  }
}

/**
 * Pure TypeScript in-process Devnet Guide Runner (zero child_process / shell-out).
 * Guarded by concurrency mutex + 54s overall deadline + HTTP-only confirmation polling.
 */
export async function executeLiveGuideRun(
  tenorSecs = 16,
  phase: "phase1" | "phase2" | "all" = "all",
  resumeSeedTag?: string,
): Promise<{ httpStatus: number; body: GuideRunResponse }> {
  if (phase === "phase2") {
    return executeLiveGuidePhase2(resumeSeedTag ?? "");
  }
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const deadlineMs = startedMs + 52_000;
  const clampedTenor = Math.max(12, Math.min(28, Math.round(tenorSecs)));
  const graceSecs = 2;
  const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const seedTag = `guide-${nonce}`.slice(0, 32);

  if (guideRunLock) {
    return {
      httpStatus: 429,
      body: {
        status: "FAILED",
        seedTag,
        tenorSecs: clampedTenor,
        startedAt,
        steps: [],
        error:
          "다른 심사위원 라이브 Devnet 회차가 현재 실행 중입니다. 잠시 후 다시 시도해 주세요.",
      },
    };
  }

  const manifest = loadDeploymentManifest();
  if (!manifest?.programId || !manifest?.dkrwMint) {
    return {
      httpStatus: 503,
      body: {
        status: "PENDING_DEPLOY",
        seedTag,
        tenorSecs: clampedTenor,
        startedAt,
        steps: [],
        error:
          "Devnet 프로그램 배포 매니페스트(data/deployment.json)가 아직 준비되지 않았습니다.",
      },
    };
  }

  const operator = loadRoleKeypair("operator");
  const auctioneer = loadRoleKeypair("auctioneer");
  const liquidator = loadRoleKeypair("liquidator");
  const buyerA = loadRoleKeypair("buyerA");
  const buyerB = loadRoleKeypair("buyerB");
  const investor = loadRoleKeypair("investor");
  const faucet = loadRoleKeypair("faucet");

  const missingRoles = [
    ["operator", operator],
    ["auctioneer", auctioneer],
    ["liquidator", liquidator],
    ["buyerA", buyerA],
    ["buyerB", buyerB],
    ["investor", investor],
    ["faucet", faucet],
  ]
    .filter(([, kp]) => !kp)
    .map(([name]) => name);

  if (missingRoles.length > 0) {
    return {
      httpStatus: 503,
      body: {
        status: "PENDING_DEPLOY",
        seedTag,
        tenorSecs: clampedTenor,
        programId: manifest.programId,
        startedAt,
        steps: [],
        error: `서버에 분리 역할 키(${missingRoles.join(", ")})가 설정되지 않았습니다.`,
      },
    };
  }

  guideRunLock = true;
  const rawSteps: GuideRunStep[] = [];

  try {
    const opKp = operator!;
    const aucKp = auctioneer!;
    const liqKp = liquidator!;
    const buyAKp = buyerA!;
    const buyBKp = buyerB!;
    const invKp = investor!;
    const faucetKp = faucet!;

    const rpcUrl = getRpcUrl(manifest);
    const conn = createDevnetConnection(rpcUrl);
    const [opLamports, aucLamports] = await Promise.all([
      conn.getBalance(opKp.publicKey, "confirmed"),
      conn.getBalance(aucKp.publicKey, "confirmed"),
    ]);
    const MIN_RUN_LAMPORTS = Math.round(0.03 * LAMPORTS_PER_SOL);
    if (opLamports < MIN_RUN_LAMPORTS || aucLamports < MIN_RUN_LAMPORTS) {
      return {
        httpStatus: 503,
        body: {
          status: "PENDING_DEPLOY",
          seedTag,
          tenorSecs: clampedTenor,
          programId: manifest.programId,
          startedAt,
          steps: [],
          error:
            "서버 역할 키의 Devnet SOL 잔액이 부족해 새 회차를 실행할 수 없습니다. 충전 후 다시 시도해 주세요.",
        },
      };
    }

    const programId = new PublicKey(manifest.programId);
    const mint = new PublicKey(manifest.dkrwMint);

    const pushStep = (
      id: string,
      titleKo: string,
      role: string,
      roleLabelKo: string,
      signerPubkey: string,
      signature: string,
      outcome: "CONFIRMED" | "EXPECTED_REVERT",
      detailKo: string,
      errorCode?: string,
      expectedCode?: number,
    ) => {
      rawSteps.push({
        stepNumber: rawSteps.length + 1,
        id,
        titleKo,
        role,
        roleLabelKo,
        signerPubkey,
        signature,
        confirmationStatus: "pending",
        slot: null,
        explorerUrl: explorerTxUrl(signature, "devnet"),
        outcome,
        detailKo,
        errorCode,
        expectedCode,
      });
    };

    const checkDeadline = () => {
      if (Date.now() >= deadlineMs) {
        throw new Error("전체 실행 제한 시간(54초)을 초과했습니다.");
      }
    };

    await ensureRoleDkrwBalances(
      conn,
      mint,
      faucetKp,
      [
        { keypair: opKp, minRaw: dkrwToRaw(1_000) },
        { keypair: invKp, minRaw: dkrwToRaw(3_000) },
        { keypair: buyAKp, minRaw: dkrwToRaw(2_000) },
        { keypair: buyBKp, minRaw: dkrwToRaw(500) },
      ],
      deadlineMs,
    );

    const opTreasury = ata2022(mint, opKp.publicKey);
    const market = marketPda(programId, opKp.publicKey, seedTag);
    const g1 = groupPda(programId, market, 1);
    const g2 = groupPda(programId, market, 2);
    const lineA = linePda(programId, market, buyAKp.publicKey);
    const lineB = linePda(programId, market, buyBKp.publicKey);
    const series = seriesPda(programId, market, 1);
    const seniorMint = seniorMintPda(programId, series);
    const vault = vaultPda(programId, series);
    const rcv1 = receivablePda(programId, series, 1);
    const rcv2 = receivablePda(programId, series, 2);

    // Tx 1: init_market + open_group x2 + open_line x2 (packed into 1 tx to stay well below Devnet RPS cap)
    checkDeadline();
    {
      const res = await sendAndConfirmHttp(
        conn,
        [
          buildInitMarketIx(programId, {
            operator: opKp.publicKey,
            settlementMint: mint,
            operatorTreasury: opTreasury,
            auctioneer: aucKp.publicKey,
            liquidator: liqKp.publicKey,
            seedTag,
            totalLimit: dkrwToRaw(10_000),
            maxLineCap: dkrwToRaw(3_000),
          }),
          buildOpenGroupIx(programId, {
            operator: opKp.publicKey,
            market,
            groupId: 1,
            limit: dkrwToRaw(2_500),
          }),
          buildOpenGroupIx(programId, {
            operator: opKp.publicKey,
            market,
            groupId: 2,
            limit: dkrwToRaw(5_000),
          }),
          buildOpenLineIx(programId, {
            operator: opKp.publicKey,
            market,
            group: g1,
            buyer: buyAKp.publicKey,
            limit: dkrwToRaw(3_000),
          }),
          buildOpenLineIx(programId, {
            operator: opKp.publicKey,
            market,
            group: g2,
            buyer: buyBKp.publicKey,
            limit: dkrwToRaw(2_500),
          }),
        ],
        [opKp],
        { deadlineMs },
      );
      if (res.err) throw new Error(`시장·그룹·한도 초기화 실패: ${JSON.stringify(res.err)}`);
      pushStep(
        "init_market_groups_lines",
        "시장 개설(10,000) + 연계 그룹(G1/G2) + 중도매인 A/B 한도 승인",
        "operator",
        "시장 운영자",
        opKp.publicKey.toBase58(),
        res.signature,
        "CONFIRMED",
        `격리 시드 ${seedTag}`,
      );
    }

    // Tx 2: open_series + deposit_junior (1,000) + subscribe_senior (3,000) + activate_series (co-signed by operator + investor)
    checkDeadline();
    {
      const res = await sendAndConfirmHttp(
        conn,
        [
          buildOpenSeriesIx(programId, {
            operator: opKp.publicKey,
            market,
            seriesId: 1,
            settlementMint: mint,
            tenorSecs: BigInt(clampedTenor),
            graceSecs: BigInt(graceSecs),
            discBps: 300,
            couponBps: 100,
            minSubBps: 2_000,
          }),
          buildDepositJuniorIx(programId, {
            operator: opKp.publicKey,
            market,
            series,
            settlementMint: mint,
            operatorTreasury: opTreasury,
            amount: dkrwToRaw(1_000),
          }),
          createAta2022Ix(invKp.publicKey, seniorMint, invKp.publicKey),
          buildSubscribeSeniorIx(programId, {
            investor: invKp.publicKey,
            market,
            series,
            settlementMint: mint,
            amount: dkrwToRaw(3_000),
          }),
          buildActivateSeriesIx(programId, {
            operator: opKp.publicKey,
            market,
            series,
            saleCutoffOffsetSecs: BigInt(clampedTenor),
          }),
        ],
        [opKp, invKp],
        { deadlineMs },
      );
      if (res.err) throw new Error(`회차 개설·납입·활성화 실패: ${JSON.stringify(res.err)}`);
      pushStep(
        "open_fund_activate_series",
        `회차 개설(${clampedTenor}초) · 후순위 1,000 · 선순위 3,000 · 활성화`,
        "operator",
        "운영자 + 선순위 기관투자자",
        opKp.publicKey.toBase58(),
        res.signature,
        "CONFIRMED",
        `만기 ${clampedTenor}초 + 유예 ${graceSecs}초`,
      );
    }

    const seriesInfo = await conn.getAccountInfo(series, "confirmed");
    const decodedSeries = seriesInfo
      ? decodeSeriesAccount(series.toBase58(), Buffer.from(seriesInfo.data))
      : null;
    if (!decodedSeries) {
      throw new Error("활성화된 회차 계정을 디코딩하지 못했습니다.");
    }

    // Tx 3: Record Lot #1 & Lot #2 (co-signed by auctioneer + buyerA + buyerB)
    checkDeadline();
    {
      const salesRes = await sendAndConfirmHttp(
        conn,
        [
          buildRecordSaleIx(programId, {
            auctioneer: aucKp.publicKey,
            buyer: buyAKp.publicKey,
            market,
            group: g1,
            line: lineA,
            series,
            settlementMint: mint,
            operatorTreasury: opTreasury,
            lotId: 1,
            faceAmount: dkrwToRaw(2_000),
            speciesCode: 101,
            weightKg: 400,
            unitPrice: 5_000,
          }),
          buildRecordSaleIx(programId, {
            auctioneer: aucKp.publicKey,
            buyer: buyBKp.publicKey,
            market,
            group: g2,
            line: lineB,
            series,
            settlementMint: mint,
            operatorTreasury: opTreasury,
            lotId: 2,
            faceAmount: dkrwToRaw(1_500),
            speciesCode: 102,
            weightKg: 250,
            unitPrice: 6_000,
          }),
        ],
        [aucKp, buyAKp, buyBKp],
        { deadlineMs },
      );
      if (salesRes.err) throw new Error(`위판 기록 실패: ${JSON.stringify(salesRes.err)}`);
      pushStep(
        "record_sales_lot1_lot2",
        "Lot #1 (중도매인 A · 2,000) & Lot #2 (중도매인 B · 1,500) 위판 기록",
        "auctioneer",
        "경매사 + 중도매인 A/B",
        aucKp.publicKey.toBase58(),
        salesRes.signature,
        "CONFIRMED",
        "할인 선지급 3,395 dKRW 원자 이체",
      );
    }

    // Check saleCutoff margin before sending R1 & R2 landed revert proofs
    checkDeadline();
    const chainNowBeforeReverts = await getChainUnixTimestamp(conn);
    if (chainNowBeforeReverts >= decodedSeries.saleCutoffTs - 3) {
      throw new Error(
        "매수 마감 시한 여유가 부족하여 R1/R2 차단 검증을 진행할 수 없습니다. 다시 실행해 주세요.",
      );
    }

    // Landed Revert Proofs (R1 LineLimitExceeded 6000, R2 GroupLimitExceeded 6001)
    {
      const r1 = await sendAndConfirmHttp(
        conn,
        [
          buildRecordSaleIx(programId, {
            auctioneer: aucKp.publicKey,
            buyer: buyAKp.publicKey,
            market,
            group: g1,
            line: lineA,
            series,
            settlementMint: mint,
            operatorTreasury: opTreasury,
            lotId: 101,
            faceAmount: dkrwToRaw(1_100),
            speciesCode: 101,
            weightKg: 220,
            unitPrice: 5_000,
          }),
        ],
        [aucKp, buyAKp],
        { skipPreflight: true, deadlineMs },
      );
      if (!r1.err || r1.customCode !== 6000) {
        throw new Error(`R1 개인 한도 초과 차단 검증 실패 (code=${r1.customCode})`);
      }
      pushStep(
        "revert_r1",
        "R1 · 개인 외상 한도 초과 시도 (2,000 + 1,100 > 3,000)",
        "auctioneer",
        "경매사 + 중도매인 A",
        aucKp.publicKey.toBase58(),
        r1.signature,
        "EXPECTED_REVERT",
        "온체인 원장 즉시 차단",
        "LineLimitExceeded",
        6000,
      );

      const r2 = await sendAndConfirmHttp(
        conn,
        [
          buildRecordSaleIx(programId, {
            auctioneer: aucKp.publicKey,
            buyer: buyAKp.publicKey,
            market,
            group: g1,
            line: lineA,
            series,
            settlementMint: mint,
            operatorTreasury: opTreasury,
            lotId: 102,
            faceAmount: dkrwToRaw(600),
            speciesCode: 101,
            weightKg: 120,
            unitPrice: 5_000,
          }),
        ],
        [aucKp, buyAKp],
        { skipPreflight: true, deadlineMs },
      );
      if (!r2.err || r2.customCode !== 6001) {
        throw new Error(`R2 연계 한도 초과 차단 검증 실패 (code=${r2.customCode})`);
      }
      pushStep(
        "revert_r2",
        "R2 · 연계 한도(동일 자금주) 초과 시도 (2,000 + 600 > 2,500)",
        "auctioneer",
        "경매사 + 중도매인 A",
        aucKp.publicKey.toBase58(),
        r2.signature,
        "EXPECTED_REVERT",
        "개인 한도 내이지만 자금주 합산 한도 초과 차단",
        "GroupLimitExceeded",
        6001,
      );
    }

    // Tx 6: Repay lot1 full + lot2 partial (packed into 1 tx)
    checkDeadline();
    {
      const repRes = await sendAndConfirmHttp(
        conn,
        [
          buildRepayIx(programId, {
            buyer: buyAKp.publicKey,
            market,
            series,
            receivable: rcv1,
            line: lineA,
            group: g1,
            settlementMint: mint,
            amount: dkrwToRaw(2_000),
          }),
          buildRepayIx(programId, {
            buyer: buyBKp.publicKey,
            market,
            series,
            receivable: rcv2,
            line: lineB,
            group: g2,
            settlementMint: mint,
            amount: dkrwToRaw(500),
          }),
        ],
        [buyAKp, buyBKp],
        { deadlineMs },
      );
      if (repRes.err) throw new Error(`상환 처리 실패: ${JSON.stringify(repRes.err)}`);
      pushStep(
        "repay_lot1_lot2",
        "Lot #1 전액 상환(2,000) & Lot #2 부분 상환(500 / 1,500)",
        "buyerA",
        "중도매인 A/B",
        buyAKp.publicKey.toBase58(),
        repRes.signature,
        "CONFIRMED",
        "1,000 dKRW 미수 잔여 → 만기 후 부도·워터폴 진입",
      );
    }

    if (phase === "phase1") {
      // Single batched getSignatureStatuses check (~150ms) and return Phase 1 immediately (never hits Vercel 60s cap!)
      const sigs = rawSteps.map((s) => s.signature);
      const stRes = await conn.getSignatureStatuses(sigs, {
        searchTransactionHistory: true,
      });
      const verifiedPhase1: GuideRunStep[] = rawSteps.map((step, i) => {
        const val = stRes.value[i];
        const actualCode = val?.err ? extractCustomErrorCode(val.err) : null;
        return {
          ...step,
          confirmationStatus: val?.err
            ? `REVERTED (${step.errorCode ?? actualCode})`
            : val?.confirmationStatus ?? "confirmed",
          slot: val?.slot ?? null,
          actualCode,
          explorerUrl: explorerTxUrl(step.signature, "devnet"),
        };
      });
      return {
        httpStatus: 200,
        body: {
          status: "PHASE1_DONE",
          phase: "phase1",
          seedTag,
          tenorSecs: clampedTenor,
          dueTs: decodedSeries.dueTs,
          graceSecs: decodedSeries.graceSecs,
          programId: manifest.programId,
          startedAt,
          completedAt: new Date().toISOString(),
          steps: verifiedPhase1,
        },
      };
    }

    // Wait until on-chain Clock > dueTs + graceSecs
    await waitUntilChainTime(
      conn,
      decodedSeries.dueTs + decodedSeries.graceSecs,
      deadlineMs,
    );

    // mark_default lot2 (liquidator)
    checkDeadline();
    {
      const defRes = await sendAndConfirmHttp(
        conn,
        [
          buildMarkDefaultIx(programId, {
            liquidator: liqKp.publicKey,
            market,
            series,
            receivable: rcv2,
            line: lineB,
          }),
        ],
        [liqKp],
        { deadlineMs },
      );
      if (defRes.err) throw new Error(`부도 처리 실패: ${JSON.stringify(defRes.err)}`);
      pushStep(
        "mark_default",
        "만기+유예 경과 미수 채권 부도 처리 (중도매인 B 한도 동결)",
        "liquidator",
        "청산 관리인",
        liqKp.publicKey.toBase58(),
        defRes.signature,
        "CONFIRMED",
        "실제 온체인 블록 시각 경과 확인",
      );
    }

    // settle_series (liquidator)
    checkDeadline();
    let settlementSig = "";
    {
      const setRes = await sendAndConfirmHttp(
        conn,
        [
          buildSettleSeriesIx(programId, {
            authority: liqKp.publicKey,
            market,
            series,
            settlementMint: mint,
            operatorTreasury: opTreasury,
          }),
        ],
        [liqKp],
        { deadlineMs },
      );
      if (setRes.err) throw new Error(`워터폴 정산 실패: ${JSON.stringify(setRes.err)}`);
      settlementSig = setRes.signature;
      pushStep(
        "settle_series",
        "선·후순위 워터폴 정산 실행",
        "liquidator",
        "청산 관리인",
        liqKp.publicKey.toBase58(),
        setRes.signature,
        "CONFIRMED",
        "온체인 워터폴 분배 확정",
      );
    }

    // redeem_senior (investor, full 3,000 srToken)
    checkDeadline();
    {
      const redRes = await sendAndConfirmHttp(
        conn,
        [
          buildRedeemSeniorIx(programId, {
            investor: invKp.publicKey,
            market,
            series,
            settlementMint: mint,
            amount: dkrwToRaw(3_000),
          }),
        ],
        [invKp],
        { deadlineMs },
      );
      if (redRes.err) throw new Error(`선순위 상환 실패: ${JSON.stringify(redRes.err)}`);
      pushStep(
        "redeem_senior",
        "선순위 원리금 전액 회수 및 지분 소각",
        "investor",
        "선순위 기관투자자",
        invKp.publicKey.toBase58(),
        redRes.signature,
        "CONFIRMED",
        "회수 완료 · 금고/유통지분 0 검증",
      );
    }

    // Strictly verify raw Token-2022 vault == 0n, seniorMint supply == 0n, decoded Series, and 1 batched status check
    const [vaultAccount, seniorMintAccount, postSeriesInfo, statusBatch] =
      await Promise.all([
        getAccount(conn, vault, "confirmed", TOKEN_2022_PROGRAM_ID),
        getMint(conn, seniorMint, "confirmed", TOKEN_2022_PROGRAM_ID),
        conn.getAccountInfo(series, "confirmed"),
        conn.getSignatureStatuses(
          rawSteps.map((s) => s.signature),
          { searchTransactionHistory: true },
        ),
      ]);

    const settledSeries = postSeriesInfo?.data
      ? decodeSeriesAccount(series.toBase58(), Buffer.from(postSeriesInfo.data))
      : null;

    if (!settledSeries) {
      return {
        httpStatus: 502,
        body: {
          status: "FAILED",
          seedTag,
          tenorSecs: clampedTenor,
          programId: manifest.programId,
          startedAt,
          completedAt: new Date().toISOString(),
          steps: rawSteps,
          error: "정산 후 온체인 회차 계정을 디코딩하지 못했습니다.",
        },
      };
    }

    const vaultRaw = vaultAccount.amount;
    const supplyRaw = seniorMintAccount.supply;

    if (
      vaultRaw !== 0n ||
      supplyRaw !== 0n ||
      settledSeries.seniorPoolRemKrw !== 0
    ) {
      return {
        httpStatus: 502,
        body: {
          status: "FAILED",
          seedTag,
          tenorSecs: clampedTenor,
          programId: manifest.programId,
          startedAt,
          completedAt: new Date().toISOString(),
          steps: rawSteps,
          error: `최종 정산 불변식 검증 실패 (vault=${vaultRaw.toString()}, supply=${supplyRaw.toString()}, rem=${settledSeries.seniorPoolRemKrw}).`,
        },
      };
    }

    let allValid = true;
    const verifiedSteps: GuideRunStep[] = rawSteps.map((step, i) => {
      const val = statusBatch.value[i];
      const actualCode = val?.err ? extractCustomErrorCode(val.err) : null;
      if (step.outcome === "EXPECTED_REVERT") {
        const ok = Boolean(val && val.err !== null && actualCode === step.expectedCode);
        if (!ok) allValid = false;
      } else {
        const ok = Boolean(
          val &&
            val.err === null &&
            (val.confirmationStatus === "confirmed" ||
              val.confirmationStatus === "finalized"),
        );
        if (!ok) allValid = false;
      }
      return {
        ...step,
        confirmationStatus: val?.err
          ? `REVERTED (${step.errorCode ?? actualCode})`
          : val?.confirmationStatus ?? "UNVERIFIED",
        slot: val?.slot ?? null,
        actualCode,
        explorerUrl: explorerTxUrl(step.signature, "devnet"),
      };
    });

    if (!allValid) {
      return {
        httpStatus: 502,
        body: {
          status: "FAILED",
          seedTag,
          tenorSecs: clampedTenor,
          programId: manifest.programId,
          startedAt,
          completedAt: new Date().toISOString(),
          steps: verifiedSteps,
          error:
            "일부 단계가 Devnet RPC에서 확정되지 않았거나 예상 차단 코드와 일치하지 않습니다.",
        },
      };
    }

    return {
      httpStatus: 200,
      body: {
        status: "COMPLETED",
        seedTag,
        tenorSecs: clampedTenor,
        programId: manifest.programId,
        startedAt,
        completedAt: new Date().toISOString(),
        steps: verifiedSteps,
        waterfall: {
          seedTag,
          settlementSignature: settlementSig,
          juniorDepositKrw: settledSeries.juniorDepositedKrw,
          seniorPrincipalKrw: settledSeries.seniorSubscribedKrw,
          seniorCouponKrw: settledSeries.couponCapKrw,
          defaultedExposureKrw: Math.max(
            0,
            settledSeries.totalAdvancedKrw - settledSeries.totalRepaidKrw,
          ),
          juniorPayoutKrw: settledSeries.juniorPayoutKrw,
          juniorAbsorbedKrw: settledSeries.juniorLossKrw,
          seniorRecoveredKrw: settledSeries.seniorPoolTotalKrw,
          finalVaultBalance: rawUnitsToDkrw(vaultRaw),
          finalSeniorSupply: rawUnitsToDkrw(supplyRaw),
        },
      },
    };
  } catch (err) {
    return {
      httpStatus: 500,
      body: {
        status: "FAILED",
        seedTag,
        tenorSecs: clampedTenor,
        programId: manifest.programId,
        startedAt,
        steps: rawSteps,
        error: sanitizeUiError(
          err instanceof Error
            ? err.message
            : "Devnet 라이브 회차 실행 중 오류가 발생했습니다.",
        ),
      },
    };
  } finally {
    guideRunLock = false;
  }
}

/**
 * Phase 2 of 2-phase live Devnet run: waits remaining Clock window (if any), runs mark_default,
 * R4 LineFrozen revert proof, settle_series, redeem_senior, and verifies raw vault==0 & supply==0.
 */
export async function executeLiveGuidePhase2(
  seedTag: string,
): Promise<{ httpStatus: number; body: GuideRunResponse }> {
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const deadlineMs = startedMs + 52_000;

  if (!seedTag || !seedTag.startsWith("guide-") || seedTag.length > 32) {
    return {
      httpStatus: 400,
      body: {
        status: "FAILED",
        phase: "phase2",
        seedTag: seedTag || "invalid",
        tenorSecs: 14,
        startedAt,
        steps: [],
        error: "유효한 격리 회차 시드(guide-*)가 필요합니다.",
      },
    };
  }

  const manifest = loadDeploymentManifest();
  if (!manifest?.programId || !manifest?.dkrwMint) {
    return {
      httpStatus: 503,
      body: {
        status: "PENDING_DEPLOY",
        phase: "phase2",
        seedTag,
        tenorSecs: 14,
        startedAt,
        steps: [],
        error: "Devnet 배포 매니페스트가 준비되지 않았습니다.",
      },
    };
  }

  const opKp = loadRoleKeypair("operator");
  const aucKp = loadRoleKeypair("auctioneer");
  const liqKp = loadRoleKeypair("liquidator");
  const buyBKp = loadRoleKeypair("buyerB");
  const invKp = loadRoleKeypair("investor");
  if (!opKp || !aucKp || !liqKp || !buyBKp || !invKp) {
    return {
      httpStatus: 503,
      body: {
        status: "PENDING_DEPLOY",
        phase: "phase2",
        seedTag,
        tenorSecs: 14,
        startedAt,
        steps: [],
        error: "서버 역할 키가 설정되지 않았습니다.",
      },
    };
  }

  const rawSteps: GuideRunStep[] = [];
  try {
    const rpcUrl = getRpcUrl(manifest);
    const conn = createDevnetConnection(rpcUrl);
    const [opLamports, aucLamports] = await Promise.all([
      conn.getBalance(opKp.publicKey, "confirmed"),
      conn.getBalance(aucKp.publicKey, "confirmed"),
    ]);
    const MIN_RUN_LAMPORTS = Math.round(0.03 * LAMPORTS_PER_SOL);
    if (opLamports < MIN_RUN_LAMPORTS || aucLamports < MIN_RUN_LAMPORTS) {
      return {
        httpStatus: 503,
        body: {
          status: "PENDING_DEPLOY",
          phase: "phase2",
          seedTag,
          tenorSecs: 14,
          programId: manifest.programId,
          startedAt,
          steps: [],
          error:
            "서버 역할 키의 Devnet SOL 잔액이 부족해 새 회차를 실행할 수 없습니다. 충전 후 다시 시도해 주세요.",
        },
      };
    }

    const programId = new PublicKey(manifest.programId);
    const mint = new PublicKey(manifest.dkrwMint);

    const opTreasury = ata2022(mint, opKp.publicKey);
    const market = marketPda(programId, opKp.publicKey, seedTag);
    const g2 = groupPda(programId, market, 2);
    const lineB = linePda(programId, market, buyBKp.publicKey);
    const series = seriesPda(programId, market, 1);
    const seniorMint = seniorMintPda(programId, series);
    const vault = vaultPda(programId, series);
    const rcv2 = receivablePda(programId, series, 2);

    const sInfo = await conn.getAccountInfo(series, "confirmed");
    const preSeries = sInfo?.data
      ? decodeSeriesAccount(series.toBase58(), Buffer.from(sInfo.data))
      : null;
    if (!preSeries) {
      return {
        httpStatus: 404,
        body: {
          status: "FAILED",
          phase: "phase2",
          seedTag,
          tenorSecs: 14,
          startedAt,
          steps: [],
          error: "1단계 회차 계정을 Devnet에서 찾지 못했습니다.",
        },
      };
    }

    await waitUntilChainTime(conn, preSeries.dueTs + preSeries.graceSecs, deadlineMs);

    const pushStep = (
      id: string,
      titleKo: string,
      role: string,
      roleLabelKo: string,
      signerPubkey: string,
      signature: string,
      outcome: "CONFIRMED" | "EXPECTED_REVERT",
      detailKo: string,
      errorCode?: string,
      expectedCode?: number,
    ) => {
      rawSteps.push({
        stepNumber: 7 + rawSteps.length,
        id,
        titleKo,
        role,
        roleLabelKo,
        signerPubkey,
        signature,
        confirmationStatus: "pending",
        slot: null,
        explorerUrl: explorerTxUrl(signature, "devnet"),
        outcome,
        detailKo,
        errorCode,
        expectedCode,
      });
    };

    // 1) mark_default lot2 (liquidator)
    const defRes = await sendAndConfirmHttp(
      conn,
      [
        buildMarkDefaultIx(programId, {
          liquidator: liqKp.publicKey,
          market,
          series,
          receivable: rcv2,
          line: lineB,
        }),
      ],
      [liqKp],
      { deadlineMs },
    );
    if (defRes.err) throw new Error(`부도 처리 실패: ${JSON.stringify(defRes.err)}`);
    pushStep(
      "mark_default",
      "만기+유예 경과 미수 채권 부도 처리 (중도매인 B 한도 동결)",
      "liquidator",
      "청산 관리인",
      liqKp.publicKey.toBase58(),
      defRes.signature,
      "CONFIRMED",
      "실제 온체인 블록 시각 경과 확인",
    );

    // 2) R4 LineFrozen landed revert proof
    const r4 = await sendAndConfirmHttp(
      conn,
      [
        buildRecordSaleIx(programId, {
          auctioneer: aucKp.publicKey,
          buyer: buyBKp.publicKey,
          market,
          group: g2,
          line: lineB,
          series,
          settlementMint: mint,
          operatorTreasury: opTreasury,
          lotId: 104,
          faceAmount: dkrwToRaw(100),
          speciesCode: 102,
          weightKg: 20,
          unitPrice: 5_000,
        }),
      ],
      [aucKp, buyBKp],
      { skipPreflight: true, deadlineMs },
    );
    if (!r4.err || r4.customCode !== 6005) {
      throw new Error(`R4 동결 한도 차단 검증 실패 (code=${r4.customCode})`);
    }
    pushStep(
      "revert_r4",
      "R4 · 연체 동결(Frozen) 중도매인 B 신규 위판 시도",
      "auctioneer",
      "경매사 + 중도매인 B",
      aucKp.publicKey.toBase58(),
      r4.signature,
      "EXPECTED_REVERT",
      "동결 라인 즉시 원장 차단 (Custom 6005)",
      "LineFrozen",
      6005,
    );

    // 3) settle_series (liquidator)
    const setRes = await sendAndConfirmHttp(
      conn,
      [
        buildSettleSeriesIx(programId, {
          authority: liqKp.publicKey,
          market,
          series,
          settlementMint: mint,
          operatorTreasury: opTreasury,
        }),
      ],
      [liqKp],
      { deadlineMs },
    );
    if (setRes.err) throw new Error(`워터폴 정산 실패: ${JSON.stringify(setRes.err)}`);
    pushStep(
      "settle_series",
      "선·후순위 워터폴 정산 실행",
      "liquidator",
      "청산 관리인",
      liqKp.publicKey.toBase58(),
      setRes.signature,
      "CONFIRMED",
      "후순위 손실 우선 흡수 · 선순위 원리금 풀 확정",
    );

    // 4) redeem_senior (investor, full 3,000 srToken)
    const redRes = await sendAndConfirmHttp(
      conn,
      [
        buildRedeemSeniorIx(programId, {
          investor: invKp.publicKey,
          market,
          series,
          settlementMint: mint,
          amount: dkrwToRaw(3_000),
        }),
      ],
      [invKp],
      { deadlineMs },
    );
    if (redRes.err) throw new Error(`선순위 상환 실패: ${JSON.stringify(redRes.err)}`);
    pushStep(
      "redeem_senior",
      "선순위 원리금 전액 회수 및 지분 소각",
      "investor",
      "선순위 기관투자자",
      invKp.publicKey.toBase58(),
      redRes.signature,
      "CONFIRMED",
      "회수 완료 · 금고/유통지분 0 검증",
    );

    const [vaultAccount, seniorMintAccount, postSeriesInfo, statusBatch] =
      await Promise.all([
        getAccount(conn, vault, "confirmed", TOKEN_2022_PROGRAM_ID),
        getMint(conn, seniorMint, "confirmed", TOKEN_2022_PROGRAM_ID),
        conn.getAccountInfo(series, "confirmed"),
        conn.getSignatureStatuses(
          rawSteps.map((s) => s.signature),
          { searchTransactionHistory: true },
        ),
      ]);

    const settledSeries = postSeriesInfo?.data
      ? decodeSeriesAccount(series.toBase58(), Buffer.from(postSeriesInfo.data))
      : null;

    if (!settledSeries) {
      throw new Error("정산 후 온체인 회차 계정을 디코딩하지 못했습니다.");
    }

    const vaultRaw = vaultAccount.amount;
    const supplyRaw = seniorMintAccount.supply;
    if (vaultRaw !== 0n || supplyRaw !== 0n || settledSeries.seniorPoolRemKrw !== 0) {
      throw new Error(
        `최종 정산 불변식 검증 실패 (vault=${vaultRaw}, supply=${supplyRaw}, rem=${settledSeries.seniorPoolRemKrw})`,
      );
    }

    const verifiedPhase2: GuideRunStep[] = rawSteps.map((step, i) => {
      const val = statusBatch.value[i];
      const actualCode = val?.err ? extractCustomErrorCode(val.err) : null;
      return {
        ...step,
        confirmationStatus: val?.err
          ? `REVERTED (${step.errorCode ?? actualCode})`
          : val?.confirmationStatus ?? "confirmed",
        slot: val?.slot ?? null,
        actualCode,
        explorerUrl: explorerTxUrl(step.signature, "devnet"),
      };
    });

    return {
      httpStatus: 200,
      body: {
        status: "COMPLETED",
        phase: "phase2",
        seedTag,
        tenorSecs: preSeries.tenorSecs,
        programId: manifest.programId,
        startedAt,
        completedAt: new Date().toISOString(),
        steps: verifiedPhase2,
        waterfall: {
          seedTag,
          settlementSignature: setRes.signature,
          juniorDepositKrw: settledSeries.juniorDepositedKrw,
          seniorPrincipalKrw: settledSeries.seniorSubscribedKrw,
          seniorCouponKrw: settledSeries.couponCapKrw,
          defaultedExposureKrw: Math.max(
            0,
            settledSeries.totalAdvancedKrw - settledSeries.totalRepaidKrw,
          ),
          juniorPayoutKrw: settledSeries.juniorPayoutKrw,
          juniorAbsorbedKrw: settledSeries.juniorLossKrw,
          seniorRecoveredKrw: settledSeries.seniorPoolTotalKrw,
          finalVaultBalance: rawUnitsToDkrw(vaultRaw),
          finalSeniorSupply: rawUnitsToDkrw(supplyRaw),
        },
      },
    };
  } catch (err) {
    return {
      httpStatus: 500,
      body: {
        status: "FAILED",
        phase: "phase2",
        seedTag,
        tenorSecs: 14,
        programId: manifest.programId,
        startedAt,
        steps: rawSteps,
        error: sanitizeUiError(
          err instanceof Error
            ? err.message
            : "2단계 정산 실행 중 오류가 발생했습니다.",
        ),
      },
    };
  }
}

/**
 * Mints test dKRW (Token-2022, 6 decimals) strictly using the isolated `faucet` keypair.
 * Never falls back to `operator` or any other runtime role key.
 */
export async function mintTestDkrwToWallet(
  walletAddress: string,
  amountDkrw: number,
): Promise<{
  httpStatus: number;
  body: Record<string, unknown>;
}> {
  const manifest = loadDeploymentManifest();
  if (!manifest?.programId || !manifest?.dkrwMint) {
    return {
      httpStatus: 503,
      body: {
        status: "PENDING_DEPLOY",
        error: "시험용 dKRW 민트 주소가 아직 배포되지 않았습니다.",
      },
    };
  }

  let recipient: PublicKey;
  let mintPubkey: PublicKey;
  try {
    recipient = new PublicKey(walletAddress);
    mintPubkey = new PublicKey(manifest.dkrwMint);
  } catch {
    return {
      httpStatus: 400,
      body: { error: "유효하지 않은 Solana 지갑 주소입니다." },
    };
  }

  const boundedAmount = Math.max(
    1_000,
    Math.min(Math.floor(amountDkrw), 100_000_000),
  );

  const faucetAuthority = loadRoleKeypair("faucet");
  if (!faucetAuthority) {
    return {
      httpStatus: 503,
      body: {
        status: "PENDING_DEPLOY",
        error:
          "시험용 토큰 발행 전용 키(keys/faucet.json 또는 ROLE_KEY_FAUCET)가 설정되지 않았습니다.",
      },
    };
  }

  try {
    const conn = createDevnetConnection(getRpcUrl(manifest));
    const mintInfo = await getMint(
      conn,
      mintPubkey,
      "confirmed",
      TOKEN_2022_PROGRAM_ID,
    );

    if (
      !mintInfo.mintAuthority ||
      !mintInfo.mintAuthority.equals(faucetAuthority.publicKey)
    ) {
      return {
        httpStatus: 503,
        body: {
          status: "UNAVAILABLE",
          error:
            "온체인 dKRW 민트 권한이 격리된 faucet 키와 일치하지 않아 발행을 중단했습니다.",
        },
      };
    }

    const decimals = mintInfo.decimals ?? TOKEN_DECIMALS;
    const rawUnits = BigInt(boundedAmount) * BigInt(10 ** decimals);

    const ata = await getOrCreateAssociatedTokenAccount(
      conn,
      faucetAuthority,
      mintPubkey,
      recipient,
      false,
      "confirmed",
      undefined,
      TOKEN_2022_PROGRAM_ID,
    );

    const signature = await mintTo(
      conn,
      faucetAuthority,
      mintPubkey,
      ata.address,
      faucetAuthority,
      rawUnits,
      [],
      { commitment: "confirmed" },
      TOKEN_2022_PROGRAM_ID,
    );

    const statuses = await verifySignaturesOnDevnet(
      [signature],
      getRpcUrl(manifest),
    );
    const rpc = statuses[signature];

    if (!rpc || !rpc.confirmed || rpc.err !== null) {
      return {
        httpStatus: 502,
        body: {
          status: "FAILED",
          signature,
          confirmationStatus: rpc?.status ?? "NOT_FOUND",
          explorerUrl: explorerTxUrl(signature, "devnet"),
          error: "토큰 발행 트랜잭션이 Devnet에서 최종 확정되지 않았습니다.",
        },
      };
    }

    return {
      httpStatus: 200,
      body: {
        status: "CONFIRMED",
        signature,
        confirmationStatus: rpc.status,
        slot: rpc.slot,
        mint: mintPubkey.toBase58(),
        ata: ata.address.toBase58(),
        amountDkrw: boundedAmount,
        explorerUrl: explorerTxUrl(signature, "devnet"),
      },
    };
  } catch (err) {
    return {
      httpStatus: 500,
      body: {
        status: "FAILED",
        error: sanitizeUiError(
          err instanceof Error
            ? err.message
            : "시험용 dKRW 발행 트랜잭션 처리에 실패했습니다.",
        ),
      },
    };
  }
}

/**
 * Pure TypeScript in-process Console Action Executor (zero child_process).
 * - Investor actions (`subscribe_senior`, `redeem_senior`) always return unsigned `READY_TO_SIGN` `txBase64`.
 * - Role actions either return unsigned `READY_TO_SIGN` `txBase64` when caller's `params.wallet` matches
 *   the on-chain authorized role pubkey, OR require `x-operator-token` matching `CONSOLE_OPERATOR_TOKEN`
 *   via constant-time comparison before server-key signing.
 */
export async function executeConsoleAction(payload: {
  action: string;
  role: string;
  params?: Record<string, unknown>;
  operatorToken?: string | null;
}): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
  const allowedRoles = ACTION_ALLOWED_ROLES[payload.action];
  if (!allowedRoles) {
    return {
      httpStatus: 400,
      body: { error: `지원하지 않는 실행 요청(${payload.action})입니다.` },
    };
  }
  if (!allowedRoles.includes(payload.role)) {
    return {
      httpStatus: 403,
      body: {
        error: `권한 불일치: '${payload.action}' 작업은 [${allowedRoles.join(", ")}] 역할로만 실행할 수 있습니다.`,
      },
    };
  }

  const manifest = loadDeploymentManifest();
  const roles = loadRoleDirectory(manifest);
  if (!manifest?.programId || !manifest?.dkrwMint) {
    return {
      httpStatus: 503,
      body: {
        status: "PENDING_DEPLOY",
        error: "프로그램이 Devnet에 배포된 후 실거래 실행이 가능합니다.",
        roles,
      },
    };
  }

  const rpcUrl = getRpcUrl(manifest);
  const conn = createDevnetConnection(rpcUrl);
  const programId = new PublicKey(manifest.programId);
  const mint = new PublicKey(manifest.dkrwMint);
  const params = payload.params ?? {};

  try {
    const decodedMarket = await resolveVerifiedConsoleMarket(conn, manifest);
    if (!decodedMarket) {
      return {
        httpStatus: 503,
        body: {
          status: "UNINITIALIZED",
          error: "console 시장 계정이 Devnet에 아직 초기화되지 않았습니다.",
        },
      };
    }

    const market = new PublicKey(decodedMarket.address);
    const opTreasury = new PublicKey(decodedMarket.operatorTreasury);

    // ─── Investor browser wallet unsigned tx builder ───
    if (
      payload.action === "subscribe_senior" ||
      payload.action === "redeem_senior"
    ) {
      const walletStr = String(params.wallet ?? "");
      let investorPubkey: PublicKey;
      try {
        investorPubkey = new PublicKey(walletStr);
      } catch {
        return {
          httpStatus: 400,
          body: { error: "연결된 투자자 브라우저 지갑 주소가 유효하지 않습니다." },
        };
      }

      const seriesId = Number(params.seriesId);
      const amountDkrw = Number(params.amount);
      if (
        !Number.isFinite(seriesId) ||
        seriesId < 1 ||
        !Number.isFinite(amountDkrw) ||
        amountDkrw <= 0
      ) {
        return {
          httpStatus: 400,
          body: { error: "유효한 회차 번호와 0보다 큰 금액을 입력해 주세요." },
        };
      }

      const series = seriesPda(programId, market, seriesId);
      const seniorMint = seniorMintPda(programId, series);
      const rawAmount = dkrwToRaw(amountDkrw);

      const ixs: TransactionInstruction[] = [
        createAta2022Ix(investorPubkey, seniorMint, investorPubkey),
        createAta2022Ix(investorPubkey, mint, investorPubkey),
      ];

      if (payload.action === "subscribe_senior") {
        ixs.push(
          buildSubscribeSeniorIx(programId, {
            investor: investorPubkey,
            market,
            series,
            settlementMint: mint,
            amount: rawAmount,
          }),
        );
      } else {
        ixs.push(
          buildRedeemSeniorIx(programId, {
            investor: investorPubkey,
            market,
            series,
            settlementMint: mint,
            amount: rawAmount,
          }),
        );
      }

      const { blockhash, lastValidBlockHeight } =
        await conn.getLatestBlockhash("confirmed");
      const tx = new Transaction({
        feePayer: investorPubkey,
        blockhash,
        lastValidBlockHeight,
      }).add(...ixs);

      return {
        httpStatus: 200,
        body: {
          status: "READY_TO_SIGN",
          txBase64: tx
            .serialize({ requireAllSignatures: false, verifySignatures: false })
            .toString("base64"),
          message:
            payload.action === "subscribe_senior"
              ? "브라우저 지갑에서 선순위 청약 서명을 승인해 주세요."
              : "브라우저 지갑에서 만기 상환 서명을 승인해 주세요.",
        },
      };
    }

    // ─── P0 Authorization Gate for Role Actions ───
    const callerWalletStr =
      typeof params.wallet === "string" ? params.wallet.trim() : "";

    let walletAuthorizedRolePubkey: PublicKey | null = null;
    if (callerWalletStr) {
      try {
        const wPk = new PublicKey(callerWalletStr);
        const wStr = wPk.toBase58();
        const rolePubkeyFromManifest = roles.find(
          (r) => r.role === payload.role,
        )?.pubkey;
        const onChainAuthorized =
          payload.role === "operator"
            ? decodedMarket.operator
            : payload.role === "liquidator"
              ? decodedMarket.liquidator
              : payload.role === "auctioneer"
                ? decodedMarket.auctioneer
                : rolePubkeyFromManifest;
        // Single-signer role actions can be signed directly by the matching role wallet
        if (
          payload.action !== "record_sale" &&
          onChainAuthorized &&
          wStr === onChainAuthorized
        ) {
          walletAuthorizedRolePubkey = wPk;
        }
      } catch {
        // Ignore invalid wallet string and fall through to operator token check
      }
    }

    const useDirectWalletSign = walletAuthorizedRolePubkey !== null;
    if (!useDirectWalletSign) {
      const tokenValid = constantTimeTokenMatch(
        payload.operatorToken,
        process.env.CONSOLE_OPERATOR_TOKEN,
      );
      if (!tokenValid) {
        return {
          httpStatus: 401,
          body: {
            status: "UNAUTHORIZED",
            error:
              "운영, 경매, 청산 거래는 권한 인증 또는 해당 역할 지갑 서명이 필요합니다. 새 회차 전체 실행은 /demo?step=5 에서 바로 실행할 수 있습니다.",
          },
        };
      }
    }

    // Build instruction list (using walletAuthorizedRolePubkey when direct-signing, else server role keypair)
    let ixs: TransactionInstruction[] = [];
    let signers: Keypair[] = [];
    let allowLandedRevert = false;
    let successMsg = "Devnet 트랜잭션이 확정되었습니다.";

    const resolveRoleSigner = (
      roleName: string,
    ): { pubkey: PublicKey; keypair: Keypair | null } | null => {
      if (useDirectWalletSign && roleName === payload.role && walletAuthorizedRolePubkey) {
        return { pubkey: walletAuthorizedRolePubkey, keypair: null };
      }
      const kp = loadRoleKeypair(roleName);
      if (!kp) return null;
      return { pubkey: kp.publicKey, keypair: kp };
    };

    if (payload.action === "deposit_junior") {
      const op = resolveRoleSigner("operator");
      if (!op) return { httpStatus: 503, body: { error: "operator 키가 설정되지 않았습니다." } };
      const seriesId = Number(params.seriesId);
      const amountDkrw = Number(params.amount);
      if (!Number.isInteger(seriesId) || seriesId < 1 || !Number.isFinite(amountDkrw) || amountDkrw <= 0) {
        return { httpStatus: 400, body: { error: "회차 번호와 후순위 예치 금액을 확인해 주세요." } };
      }
      const series = seriesPda(programId, market, seriesId);
      ixs = [
        buildDepositJuniorIx(programId, {
          operator: op.pubkey,
          market,
          series,
          settlementMint: mint,
          operatorTreasury: opTreasury,
          amount: dkrwToRaw(amountDkrw),
        }),
      ];
      if (op.keypair) signers = [op.keypair];
      successMsg = `회차 #${seriesId} 후순위 ${amountDkrw.toLocaleString("ko-KR")} dKRW 예치가 확정되었습니다.`;
    } else if (payload.action === "open_series") {
      const op = resolveRoleSigner("operator");
      if (!op) return { httpStatus: 503, body: { error: "operator 키가 설정되지 않았습니다." } };
      const seriesId = Number(params.seriesId);
      const tenorSecs = Number(params.tenorSecs ?? 1_296_000);
      if (!Number.isInteger(seriesId) || seriesId < 1 || !Number.isFinite(tenorSecs) || tenorSecs < 10) {
        return {
          httpStatus: 400,
          body: { error: "유효한 회차 번호와 최소 10초 이상의 만기 기간(초)을 입력해 주세요." },
        };
      }
      ixs = [
        buildOpenSeriesIx(programId, {
          operator: op.pubkey,
          market,
          seriesId,
          settlementMint: mint,
          tenorSecs: BigInt(Math.round(tenorSecs)),
          graceSecs: 259_200n,
          discBps: 150,
          couponBps: 50,
          minSubBps: 2_000,
        }),
      ];
      if (op.keypair) signers = [op.keypair];
      successMsg = `새벽 회차 #${seriesId} 개설이 확정되었습니다.`;
    } else if (payload.action === "activate_series") {
      const op = resolveRoleSigner("operator");
      if (!op) return { httpStatus: 503, body: { error: "operator 키가 설정되지 않았습니다." } };
      const seriesId = Number(params.seriesId);
      const series = seriesPda(programId, market, seriesId);
      const sInfo = await conn.getAccountInfo(series, "confirmed");
      const sDec = sInfo?.data
        ? decodeSeriesAccount(series.toBase58(), Buffer.from(sInfo.data))
        : null;
      if (!sDec) {
        return { httpStatus: 404, body: { error: `회차 #${seriesId} 계정을 찾을 수 없습니다.` } };
      }
      const cutoffOffset = BigInt(
        Math.max(1, Math.min(sDec.tenorSecs, Math.floor(sDec.tenorSecs * 0.8))),
      );
      ixs = [
        buildActivateSeriesIx(programId, {
          operator: op.pubkey,
          market,
          series,
          saleCutoffOffsetSecs: cutoffOffset,
        }),
      ];
      if (op.keypair) signers = [op.keypair];
      allowLandedRevert = true;
      successMsg = `새벽 회차 #${seriesId} 활성화가 확정되었습니다.`;
    } else if (payload.action === "override_limit") {
      const op = resolveRoleSigner("operator");
      if (!op) return { httpStatus: 503, body: { error: "operator 키가 설정되지 않았습니다." } };
      const buyerRole = String(params.buyerRole ?? "buyerA");
      const buyerPubkeyStr =
        loadRoleKeypair(buyerRole)?.publicKey.toBase58() ??
        roles.find((r) => r.role === buyerRole)?.pubkey;
      if (!buyerPubkeyStr) {
        return { httpStatus: 400, body: { error: `중도매인(${buyerRole}) 주소를 찾을 수 없습니다.` } };
      }
      const reason = String(params.reason ?? "").trim();
      const newLimitKrw = Number(params.newLimitKrw);
      if (!reason || !Number.isFinite(newLimitKrw) || newLimitKrw <= 0) {
        return { httpStatus: 400, body: { error: "조정 한도와 사유를 모두 입력해 주세요." } };
      }
      const line = linePda(programId, market, new PublicKey(buyerPubkeyStr));
      const now = await getChainUnixTimestamp(conn);
      ixs = [
        buildOverrideLimitIx(programId, {
          operator: op.pubkey,
          market,
          line,
          newLimit: dkrwToRaw(newLimitKrw),
          expiryTs: BigInt(now + 7 * 86_400),
          reasonHash: reasonHashBytes(reason),
        }),
      ];
      if (op.keypair) signers = [op.keypair];
      allowLandedRevert = true;
      successMsg = `${buyerRole} 한도가 ${newLimitKrw.toLocaleString("ko-KR")}원으로 조정되고 감사 사유 해시가 기록되었습니다.`;
    } else if (payload.action === "record_sale") {
      const aucKp = loadRoleKeypair("auctioneer");
      const buyerRole = String(params.buyerRole ?? "buyerA");
      const buyerKp =
        buyerRole === "buyerB"
          ? loadRoleKeypair("buyerB")
          : loadRoleKeypair("buyerA");
      if (!aucKp || !buyerKp) {
        return {
          httpStatus: 503,
          body: { error: "auctioneer 또는 buyer 역할 키가 설정되지 않았습니다." },
        };
      }
      const seriesId = Number(params.seriesId ?? 1);
      const lotId = Number(params.lotId);
      const speciesCode = Number(params.speciesCode);
      const weightKg = Number(params.weightKg);
      const unitPrice = Number(params.unitPrice);

      if (
        !Number.isInteger(seriesId) ||
        seriesId < 1 ||
        seriesId > 0xffffffff ||
        !Number.isInteger(lotId) ||
        lotId < 1 ||
        lotId > 0xffffffff ||
        !Number.isInteger(speciesCode) ||
        speciesCode < 1 ||
        speciesCode > 0xffff ||
        !Number.isInteger(weightKg) ||
        weightKg < 1 ||
        weightKg > 0xffffffff ||
        !Number.isInteger(unitPrice) ||
        unitPrice < 1 ||
        unitPrice > 0xffffffff
      ) {
        return {
          httpStatus: 400,
          body: {
            error:
              "어종 코드(1~65535), 위판 중량(kg), kg당 단가(원), 회차·Lot 번호는 모두 유효한 정수 범위여야 합니다.",
          },
        };
      }

      const faceAmountKrw = weightKg * unitPrice;
      const series = seriesPda(programId, market, seriesId);
      const line = linePda(programId, market, buyerKp.publicKey);
      const lInfo = await conn.getAccountInfo(line, "confirmed");
      const lDec = lInfo?.data
        ? decodeLineAccount(line.toBase58(), Buffer.from(lInfo.data))
        : null;
      if (!lDec) {
        return { httpStatus: 404, body: { error: `${buyerRole}의 외상 한도 계정이 없습니다.` } };
      }
      ixs = [
        buildRecordSaleIx(programId, {
          auctioneer: aucKp.publicKey,
          buyer: buyerKp.publicKey,
          market,
          group: new PublicKey(lDec.group),
          line,
          series,
          settlementMint: mint,
          operatorTreasury: opTreasury,
          lotId,
          faceAmount: dkrwToRaw(faceAmountKrw),
          speciesCode,
          weightKg,
          unitPrice,
        }),
      ];
      signers = [aucKp, buyerKp];
      allowLandedRevert = true;
      successMsg = `Lot #${lotId} (${weightKg.toLocaleString("ko-KR")}kg × ${unitPrice.toLocaleString("ko-KR")}원 = ${faceAmountKrw.toLocaleString("ko-KR")}원) 외상 채권 기록이 확정되었습니다.`;
    } else if (payload.action === "repay") {
      const buyer = resolveRoleSigner(payload.role);
      if (!buyer) {
        return { httpStatus: 503, body: { error: `${payload.role} 키가 설정되지 않았습니다.` } };
      }
      const seriesId = Number(params.seriesId ?? 1);
      const lotId = Number(params.lotId);
      const amountKrw = Number(params.amountKrw);
      if (!Number.isInteger(lotId) || lotId < 1 || !Number.isFinite(amountKrw) || amountKrw <= 0) {
        return { httpStatus: 400, body: { error: "유효한 Lot 번호와 상환 금액을 입력해 주세요." } };
      }
      const series = seriesPda(programId, market, seriesId);
      const receivable = receivablePda(programId, series, lotId);
      const rInfo = await conn.getAccountInfo(receivable, "confirmed");
      const rDec = rInfo?.data
        ? decodeReceivableAccount(receivable.toBase58(), Buffer.from(rInfo.data))
        : null;
      if (!rDec) {
        return { httpStatus: 404, body: { error: `Lot #${lotId} 외상 채권을 찾을 수 없습니다.` } };
      }
      const line = new PublicKey(rDec.line);
      const lInfo = await conn.getAccountInfo(line, "confirmed");
      const lDec = lInfo?.data
        ? decodeLineAccount(line.toBase58(), Buffer.from(lInfo.data))
        : null;
      if (!lDec) {
        return { httpStatus: 404, body: { error: "연결된 외상 한도 계정을 찾을 수 없습니다." } };
      }
      ixs = [
        createAta2022Ix(buyer.pubkey, mint, buyer.pubkey),
        buildRepayIx(programId, {
          buyer: buyer.pubkey,
          market,
          series,
          receivable,
          line,
          group: new PublicKey(lDec.group),
          settlementMint: mint,
          amount: dkrwToRaw(amountKrw),
        }),
      ];
      if (buyer.keypair) signers = [buyer.keypair];
      allowLandedRevert = true;
      successMsg = `Lot #${lotId} ${amountKrw.toLocaleString("ko-KR")} dKRW 상환이 확정되었습니다.`;
    } else if (payload.action === "mark_default") {
      const liq = resolveRoleSigner("liquidator");
      if (!liq) return { httpStatus: 503, body: { error: "liquidator 키가 설정되지 않았습니다." } };
      const seriesId = Number(params.seriesId ?? 1);
      const lotId = Number(params.lotId);
      if (!Number.isInteger(lotId) || lotId < 1) {
        return { httpStatus: 400, body: { error: "부도 처리할 Lot 번호가 필요합니다." } };
      }
      const series = seriesPda(programId, market, seriesId);
      const receivable = receivablePda(programId, series, lotId);
      const rInfo = await conn.getAccountInfo(receivable, "confirmed");
      const rDec = rInfo?.data
        ? decodeReceivableAccount(receivable.toBase58(), Buffer.from(rInfo.data))
        : null;
      if (!rDec) {
        return { httpStatus: 404, body: { error: `Lot #${lotId} 외상 채권을 찾을 수 없습니다.` } };
      }
      ixs = [
        buildMarkDefaultIx(programId, {
          liquidator: liq.pubkey,
          market,
          series,
          receivable,
          line: new PublicKey(rDec.line),
        }),
      ];
      if (liq.keypair) signers = [liq.keypair];
      allowLandedRevert = true;
      successMsg = `Lot #${lotId} 부도 처리 및 한도 동결이 확정되었습니다.`;
    } else if (payload.action === "settle_series") {
      const auth = resolveRoleSigner(payload.role);
      if (!auth) {
        return { httpStatus: 503, body: { error: `${payload.role} 키가 설정되지 않았습니다.` } };
      }
      const seriesId = Number(params.seriesId ?? 1);
      const series = seriesPda(programId, market, seriesId);
      ixs = [
        buildSettleSeriesIx(programId, {
          authority: auth.pubkey,
          market,
          series,
          settlementMint: mint,
          operatorTreasury: opTreasury,
        }),
      ];
      if (auth.keypair) signers = [auth.keypair];
      allowLandedRevert = true;
      successMsg = `회차 #${seriesId} 워터폴 최종 정산이 확정되었습니다.`;
    }

    // If direct wallet signing is used for single-signer role action, return READY_TO_SIGN txBase64
    if (useDirectWalletSign && walletAuthorizedRolePubkey) {
      const { blockhash, lastValidBlockHeight } =
        await conn.getLatestBlockhash("confirmed");
      const tx = new Transaction({
        feePayer: walletAuthorizedRolePubkey,
        blockhash,
        lastValidBlockHeight,
      }).add(...ixs);

      return {
        httpStatus: 200,
        body: {
          status: "READY_TO_SIGN",
          txBase64: tx
            .serialize({ requireAllSignatures: false, verifySignatures: false })
            .toString("base64"),
          message: "연결된 역할 지갑에서 트랜잭션 서명을 승인해 주세요.",
        },
      };
    }

    const res = await sendAndConfirmHttp(conn, ixs, signers, {
      skipPreflight: allowLandedRevert,
    });
    const statuses = await verifySignaturesOnDevnet(
      [res.signature],
      rpcUrl,
      true,
      manifest.programId,
    );
    const rpc = statuses[res.signature];

    if (!rpc || rpc.status === "NOT_FOUND") {
      return {
        httpStatus: 502,
        body: {
          status: "UNCONFIRMED",
          signature: res.signature,
          explorerUrl: explorerTxUrl(res.signature, "devnet"),
          error: "트랜잭션을 Devnet RPC에서 확인할 수 없습니다.",
        },
      };
    }

    if (rpc.err !== null || !rpc.confirmed) {
      const errName = rpc.customErrorName ?? rpc.status;
      const koMsg =
        (rpc.customErrorName && ERROR_KO_MESSAGES[rpc.customErrorName]) ||
        `온체인 규칙에 의해 거래가 차단되었습니다 (${errName}).`;
      return {
        httpStatus: 422,
        body: {
          status: "REVERTED",
          signature: res.signature,
          confirmationStatus: rpc.status,
          slot: rpc.slot,
          explorerUrl: explorerTxUrl(res.signature, "devnet"),
          error: sanitizeUiError(koMsg),
        },
      };
    }

    return {
      httpStatus: 200,
      body: {
        status: "CONFIRMED",
        signature: res.signature,
        confirmationStatus: rpc.status,
        slot: rpc.slot,
        explorerUrl: explorerTxUrl(res.signature, "devnet"),
        message: successMsg,
      },
    };
  } catch (err) {
    return {
      httpStatus: 500,
      body: {
        status: "FAILED",
        error: sanitizeUiError(
          err instanceof Error
            ? err.message
            : "온체인 실행 중 오류가 발생했습니다.",
        ),
      },
    };
  }
}
