/**
 * 새벽장부 Devnet E2E
 *
 *  0) deploy 지갑 → 역할 지갑 SOL top-up
 *  1) dKRW: 무확장 Token-2022 민트 (faucet 권한, decimals 6) + 역할 ATA 펀딩
 *  2) Console Market (seed_tag="console", 15일 만기) — 부산공동어시장 기준 한도 1:1 시험 원화
 *       개인(라인) 상한 4억 dKRW / 시장 총한도 88억 dKRW, Series #1 Funding → Active
 *  3) Guide Canonical Market (seed_tag="guide-canonical", 15초 가속 만기)
 *       정상 체인 + 연체 워터폴 (후순위 손실 흡수, 선순위 원금+쿠폰 100% 회수, 최종 vault==0 && supply==0)
 *       R1~R8 차단 증빙 tx 전부 skipPreflight:true 전송 → getTransaction(finalized) 착지·Custom 코드·토큰 델타 0 확인
 *  4) data/deployment.json, data/devnet-proofs.json 저장
 *
 * 환경변수
 *  RPC_URL            (기본 https://api.devnet.solana.com)
 *  SEED_SUFFIX        재실행 시 market seed_tag 뒤에 붙일 접미사 (예: "r2" → "guide-canonical-r2")
 *  NEW_MINT=1         기존 deployment.json 의 dKRW 민트를 재사용하지 않고 새로 생성
 *  GUIDE_TENOR_SECS   가속 회차 만기 (기본 15)
 *  GUIDE_GRACE_SECS   가속 회차 유예 (기본 5)
 *  SKIP_CONSOLE=1     Console Market 단계 생략
 */
import * as fs from "fs";
import * as path from "path";
import { createHash } from "crypto";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  MINT_SIZE,
  TOKEN_2022_PROGRAM_ID,
  createInitializeMint2Instruction,
  createMintToCheckedInstruction,
  getAccount,
  getMint,
  getMinimumBalanceForRentExemptMint,
} from "@solana/spl-token";
import {
  BPS_DENOM,
  DATA_DIR,
  DEVNET_URL,
  ErrorName,
  ROLE_NAMES,
  RoleName,
  SaebyeokClient,
  SeriesAccount,
  TOKEN_DECIMALS,
  ata2022,
  createAta2022Ix,
  dkrw,
  errorCode,
  errorName,
  explorerAddr,
  explorerTx,
  fmtDkrw,
  getChainTime,
  lamportsOnlyFee,
  loadAllRoles,
  mulDivFloor,
  readJson,
  reasonHash,
  sendOk,
  sendWithSkipPreflight,
  tokenDeltas,
  waitFinalized,
  waitUntilChainTime,
  writeJson,
} from "../sdk/client";

// ───────────────────────────── 설정 ─────────────────────────────

const RPC = process.env.RPC_URL ?? DEVNET_URL;
const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const SUFFIX = process.env.SEED_SUFFIX ? `-${process.env.SEED_SUFFIX}` : "";
const CONSOLE_TAG = process.env.CONSOLE_SEED_TAG ?? "console";
const GUIDE_TAG = `guide-canonical${SUFFIX}`;
const DEPLOYMENT_FILE = path.join(DATA_DIR, "deployment.json");
const PROOFS_FILE = path.join(DATA_DIR, "devnet-proofs.json");

/** Console: 부산공동어시장 기준 한도 (1 dKRW = 1 KRW 시험 원화, 6 decimals, 축소 없음 1:1) */
const CONSOLE = {
  totalLimit: dkrw(8_800_000_000), // 시장 총한도 88억
  maxLineCap: dkrw(400_000_000), // 중도매인 개인 상한 4억
  groupId: 1,
  groupLimit: dkrw(1_200_000_000), // 조합(그룹) 한도 12억
  lineA: dkrw(400_000_000),
  lineB: dkrw(300_000_000),
  lineBOverride: dkrw(400_000_000),
  seriesId: 1,
  tenorSecs: 15n * 86_400n, // 15일
  graceSecs: 3n * 86_400n, // 3일
  saleCutoffOffsetSecs: 12n * 86_400n, // 12일
  discBps: 150, // 할인율 1.50%
  couponBps: 50, // 회차 쿠폰율 0.50% (연율 아님)
  minSubBps: 2_000, // 후순위 비율 하한 20%
  junior: dkrw(300_000_000), // J 3억
  senior: dkrw(1_200_000_000), // S 12억
};

/** Guide Canonical: 15초 가속 회차 — 워터폴/R1~R8 증빙용 */
const GUIDE = {
  totalLimit: dkrw(10_000),
  maxLineCap: dkrw(3_000),
  group1: { id: 1, limit: dkrw(2_500) }, // buyerA 전용
  group2: { id: 2, limit: dkrw(5_000) }, // buyerB 전용
  lineA: dkrw(3_000),
  lineB: dkrw(2_500),
  seriesId: 1,
  tenorSecs: BigInt(process.env.GUIDE_TENOR_SECS ?? "60"),
  graceSecs: BigInt(process.env.GUIDE_GRACE_SECS ?? "10"),
  discBps: 300, // 3.00%
  couponBps: 100, // 회차 쿠폰율 1.00%
  minSubBps: 2_000, // 20%
  junior: dkrw(1_000),
  senior: dkrw(3_000),
  lot1: { lotId: 1, face: dkrw(2_000), species: 101, weightKg: 400, unitPrice: 5_000 }, // buyerA
  lot2: { lotId: 2, face: dkrw(1_500), species: 102, weightKg: 250, unitPrice: 6_000 }, // buyerB
  repayLot1: dkrw(2_000), // 전액 상환
  repayLot2: dkrw(500), // 부분 상환 후 연체
};

const SOL_TARGETS: Record<Exclude<RoleName, "deploy">, number> = {
  faucet: 0.15,
  operator: 0.25,
  auctioneer: 0.12,
  liquidator: 0.1,
  buyerA: 0.12,
  buyerB: 0.1,
  investor: 0.16,
};

// ───────────────────────────── 기록 ─────────────────────────────

interface TxRecord {
  market: string;
  step: string;
  signature: string;
}
interface RejectionPlan {
  id: string;
  title: string;
  instruction: string;
  expectedError: ErrorName;
  signature?: string;
  sentAt?: string;
}

const txLog: TxRecord[] = [];
const rejections: RejectionPlan[] = [];

function log(msg: string) {
  console.log(msg);
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}

// ───────────────────────────── main ─────────────────────────────

async function main() {
  const connection = new Connection(RPC, { commitment: "confirmed" });
  const genesisHash = await connection.getGenesisHash();
  const cluster = genesisHash === DEVNET_GENESIS_HASH ? "devnet" : "localnet";
  const roles = loadAllRoles();
  const client = new SaebyeokClient(connection);
  const programId = client.programId;

  log(`RPC        ${RPC}`);
  log(`Cluster    ${cluster} (genesis ${genesisHash})`);
  log(`Program    ${programId.toBase58()}`);
  const progInfo = await connection.getAccountInfo(programId);
  assert(progInfo?.executable, `program ${programId.toBase58()} is not deployed/executable on ${RPC}`);

  // 0) SOL top-up
  await fundSol(connection, roles);

  // 1) dKRW
  const mint = await ensureDkrwMint(connection, roles);
  const consoleNeedsJ = process.env.SKIP_CONSOLE ? 0n : CONSOLE.junior;
  const consoleNeedsS = process.env.SKIP_CONSOLE ? 0n : CONSOLE.senior;
  await fundDkrw(connection, roles, mint, {
    operator: consoleNeedsJ + GUIDE.junior,
    investor: consoleNeedsS + GUIDE.senior,
    buyerA: GUIDE.repayLot1,
    buyerB: GUIDE.repayLot2,
  });

  // 2) Console Market
  const consoleOut = process.env.SKIP_CONSOLE
    ? null
    : await runConsoleMarket(connection, client, roles, mint);

  // 3) Guide Canonical
  const guideOut = await runGuideCanonical(connection, client, roles, mint);

  // 4) finalized 착지 확인 + 증빙 생성
  log(`\n[finalize] ${txLog.length} normal txs + ${rejections.length} rejection txs → getTransaction(finalized)`);
  const normalChain = [];
  for (const t of txLog) {
    const tx = await waitFinalized(connection, t.signature);
    assert(tx.meta && tx.meta.err === null, `${t.step} finalized with error ${JSON.stringify(tx.meta?.err)}`);
    normalChain.push({ ...t, slot: tx.slot, blockTime: tx.blockTime, finalized: true, err: null, explorer: explorerTx(t.signature) });
  }

  const rejectionProofs = [];
  let allRejectionsOk = true;
  for (const r of rejections) {
    assert(r.signature, `${r.id} has no signature`);
    const tx = await waitFinalized(connection, r.signature);
    const err = tx.meta?.err ?? null;
    const ie = (err as any)?.InstructionError;
    const customCode = Array.isArray(ie) && ie[1] && typeof ie[1] === "object" && "Custom" in ie[1] ? Number(ie[1].Custom) : null;
    const expectedCode = errorCode(r.expectedError);
    const deltas = tokenDeltas(tx);
    const feeOnly = lamportsOnlyFee(tx);
    const ok = err !== null && customCode === expectedCode && deltas.allZero && feeOnly;
    if (!ok) allRejectionsOk = false;
    log(
      `  ${ok ? "✅" : "❌"} ${r.id} ${r.instruction} → ${customCode != null ? `${customCode} ${errorName(customCode)}` : JSON.stringify(err)}` +
        ` (expected ${expectedCode} ${r.expectedError}) tokenΔ0=${deltas.allZero} feeOnly=${feeOnly}`,
    );
    rejectionProofs.push({
      id: r.id,
      title: r.title,
      instruction: r.instruction,
      expectedError: r.expectedError,
      expectedCode,
      signature: r.signature,
      slot: tx.slot,
      blockTime: tx.blockTime,
      landed: true,
      commitment: "finalized",
      err,
      customCode,
      customErrorName: customCode != null ? errorName(customCode) ?? null : null,
      codeMatch: customCode === expectedCode,
      tokenDeltaZero: deltas.allZero,
      lamportsOnlyFee: feeOnly,
      fee: tx.meta?.fee ?? null,
      tokenDeltas: deltas.deltas,
      pass: ok,
      explorer: explorerTx(r.signature),
    });
  }

  const now = new Date().toISOString();
  const roleKeys = Object.fromEntries(ROLE_NAMES.map((r) => [r, roles[r].publicKey.toBase58()]));
  const localSoPath = path.join(process.cwd(), "target", "deploy", "saebyeok_ledger.so");
  let programSha256: string | null = null;
  let programSize: number | null = null;
  if (fs.existsSync(localSoPath)) {
    const soBytes = fs.readFileSync(localSoPath);
    programSha256 = createHash("sha256").update(soBytes).digest("hex");
    programSize = soBytes.length;
  }
  writeJson(DEPLOYMENT_FILE, {
    cluster,
    genesisHash,
    rpc: RPC,
    generatedAt: now,
    programId: programId.toBase58(),
    programSha256,
    programSize,
    programExplorer: explorerAddr(programId),
    roles: roleKeys,
    dkrw: {
      mint: mint.toBase58(),
      decimals: TOKEN_DECIMALS,
      tokenProgram: TOKEN_2022_PROGRAM_ID.toBase58(),
      extensionFree: true,
      dataLen: 82,
      mintAuthority: roles.faucet.publicKey.toBase58(),
      unitNote: "1 dKRW = 1 KRW (시험 원화, 축소 없음 1:1), 1 dKRW = 10^6 base units",
    },
    couponNote: "회차 쿠폰율(bps): coupon_cap = floor(S * coupon_bps / 10000) — 연율 환산 아님",
    markets: {
      console: consoleOut,
      guideCanonical: guideOut,
    },
  });
  writeJson(PROOFS_FILE, {
    cluster,
    genesisHash,
    generatedAt: now,
    programId: programId.toBase58(),
    dkrwMint: mint.toBase58(),
    guideMarket: guideOut.market,
    guideSeries: guideOut.series.pda,
    waterfall: guideOut.waterfall,
    finalState: guideOut.finalState,
    normalChain,
    rejections: rejectionProofs,
    allRejectionsPass: allRejectionsOk,
  });
  log(`\n✔ wrote ${path.relative(process.cwd(), DEPLOYMENT_FILE)}, ${path.relative(process.cwd(), PROOFS_FILE)}`);
  if (!allRejectionsOk) {
    throw new Error("one or more R1~R8 rejection proofs did not match — see data/devnet-proofs.json");
  }
  log("✔ E2E complete — run `npx tsx scripts/verify-truth-gate.ts` for independent verification");
}

// ───────────────────────────── 0) SOL ─────────────────────────────

async function fundSol(connection: Connection, roles: Record<RoleName, Keypair>) {
  const deploy = roles.deploy;
  const ixs: TransactionInstruction[] = [];
  let need = 0;
  for (const [role, target] of Object.entries(SOL_TARGETS) as [Exclude<RoleName, "deploy">, number][]) {
    const bal = await connection.getBalance(roles[role].publicKey);
    const targetLamports = Math.round(target * LAMPORTS_PER_SOL);
    if (bal < targetLamports) {
      const diff = targetLamports - bal;
      need += diff;
      ixs.push(SystemProgram.transfer({ fromPubkey: deploy.publicKey, toPubkey: roles[role].publicKey, lamports: diff }));
    }
  }
  if (ixs.length === 0) {
    log("[sol] all roles funded");
    return;
  }
  const deployBal = await connection.getBalance(deploy.publicKey);
  assert(
    deployBal > need + 0.01 * LAMPORTS_PER_SOL,
    `deploy wallet ${deploy.publicKey.toBase58()} has ${deployBal / LAMPORTS_PER_SOL} SOL, needs ≥ ${(need / LAMPORTS_PER_SOL + 0.01).toFixed(3)} SOL (devnet faucet로 충전 필요)`,
  );
  await sendOk(connection, "sol top-up", ixs, [deploy]);
  log(`[sol] topped up ${ixs.length} roles (${(need / LAMPORTS_PER_SOL).toFixed(3)} SOL)`);
}

// ───────────────────────────── 1) dKRW ─────────────────────────────

async function ensureDkrwMint(connection: Connection, roles: Record<RoleName, Keypair>): Promise<PublicKey> {
  const prev = readJson<any>(DEPLOYMENT_FILE);
  const reuseMint = process.env.DKRW_MINT ?? prev?.dkrw?.mint;
  if (!process.env.NEW_MINT && reuseMint) {
    const mint = new PublicKey(reuseMint);
    const info = await connection.getAccountInfo(mint);
    if (info && info.owner.equals(TOKEN_2022_PROGRAM_ID) && info.data.length === MINT_SIZE) {
      const m = await getMint(connection, mint, "confirmed", TOKEN_2022_PROGRAM_ID);
      if (m.mintAuthority?.equals(roles.faucet.publicKey) && m.decimals === TOKEN_DECIMALS) {
        log(`[dKRW] reuse ${mint.toBase58()}`);
        return mint;
      }
    }
    log(`[dKRW] previous mint ${mint.toBase58()} unusable → creating new`);
  }
  const faucet = roles.faucet;
  const mintKp = Keypair.generate();
  const lamports = await getMinimumBalanceForRentExemptMint(connection);
  await sendOk(
    connection,
    "create dKRW mint",
    [
      SystemProgram.createAccount({
        fromPubkey: faucet.publicKey,
        newAccountPubkey: mintKp.publicKey,
        space: MINT_SIZE, // 82 bytes — 무확장
        lamports,
        programId: TOKEN_2022_PROGRAM_ID,
      }),
      createInitializeMint2Instruction(mintKp.publicKey, TOKEN_DECIMALS, faucet.publicKey, null, TOKEN_2022_PROGRAM_ID),
    ],
    [faucet, mintKp],
  );
  const info = await connection.getAccountInfo(mintKp.publicKey);
  assert(info && info.data.length === 82 && info.owner.equals(TOKEN_2022_PROGRAM_ID), "dKRW must be 82-byte Token-2022 mint");
  log(`[dKRW] created ${mintKp.publicKey.toBase58()} (Token-2022, no extensions, decimals 6)`);
  return mintKp.publicKey;
}

async function tokenBalance(connection: Connection, ata: PublicKey): Promise<bigint> {
  try {
    const acc = await getAccount(connection, ata, "confirmed", TOKEN_2022_PROGRAM_ID);
    return acc.amount;
  } catch {
    return 0n;
  }
}

async function fundDkrw(
  connection: Connection,
  roles: Record<RoleName, Keypair>,
  mint: PublicKey,
  needs: Partial<Record<RoleName, bigint>>,
) {
  const faucet = roles.faucet;
  const ixs: TransactionInstruction[] = [];
  for (const role of ["operator", "auctioneer", "liquidator", "buyerA", "buyerB", "investor"] as RoleName[]) {
    const owner = roles[role].publicKey;
    const ata = ata2022(mint, owner);
    ixs.push(createAta2022Ix(faucet.publicKey, mint, owner));
    const need = needs[role] ?? 0n;
    if (need > 0n) {
      const bal = await tokenBalance(connection, ata);
      if (bal < need) {
        ixs.push(createMintToCheckedInstruction(mint, ata, faucet.publicKey, need - bal, TOKEN_DECIMALS, [], TOKEN_2022_PROGRAM_ID));
        log(`[dKRW] mint ${fmtDkrw(need - bal)} → ${role}`);
      }
    }
  }
  await sendOk(connection, "dKRW ATAs + funding", ixs, [faucet]);
}

// ───────────────────────────── 2) Console Market ─────────────────────────────

async function runConsoleMarket(
  connection: Connection,
  client: SaebyeokClient,
  roles: Record<RoleName, Keypair>,
  mint: PublicKey,
) {
  const op = roles.operator;
  const market = client.market(op.publicKey, CONSOLE_TAG);
  const treasury = ata2022(mint, op.publicKey);
  const group = client.group(market, CONSOLE.groupId);
  const lineA = client.line(market, roles.buyerA.publicKey);
  const lineB = client.line(market, roles.buyerB.publicKey);
  const series = client.series(market, CONSOLE.seriesId);
  const rec = (step: string, signature: string) => txLog.push({ market: CONSOLE_TAG, step, signature });

  log(`\n══ Console Market "${CONSOLE_TAG}" ${market.toBase58()}`);
  const existing = await connection.getAccountInfo(market);
  if (existing) {
    log("  market already exists → 상태만 조회 (재초기화 생략)");
  } else {
    rec(
      "console:init_market",
      await sendOk(connection, "console init_market", [
        await client.initMarketIx({
          operator: op.publicKey,
          seedTag: CONSOLE_TAG,
          totalLimit: CONSOLE.totalLimit,
          maxLineCap: CONSOLE.maxLineCap,
          settlementMint: mint,
          operatorTreasury: treasury,
          auctioneer: roles.auctioneer.publicKey,
          liquidator: roles.liquidator.publicKey,
        }),
      ], [op]),
    );
    rec(
      "console:open_group+open_line",
      await sendOk(connection, "console group/lines", [
        await client.openGroupIx({ operator: op.publicKey, market, groupId: CONSOLE.groupId, limit: CONSOLE.groupLimit }),
        await client.openLineIx({ operator: op.publicKey, market, group, buyer: roles.buyerA.publicKey, limit: CONSOLE.lineA }),
        await client.openLineIx({ operator: op.publicKey, market, group, buyer: roles.buyerB.publicKey, limit: CONSOLE.lineB }),
      ], [op]),
    );
    const chainNow = await getChainTime(connection);
    rec(
      "console:override_limit",
      await sendOk(connection, "console override_limit", [
        await client.overrideLimitIx({
          operator: op.publicKey,
          market,
          line: lineB,
          newLimit: CONSOLE.lineBOverride,
          expiryTs: chainNow + 7n * 86_400n,
          reasonHash: reasonHash("console demo: buyerB 성수기 한시 증액 3억→4억 (7일)"),
        }),
      ], [op]),
    );
    rec(
      "console:open_series",
      await sendOk(connection, "console open_series", [
        await client.openSeriesIx({
          operator: op.publicKey,
          market,
          settlementMint: mint,
          seriesId: CONSOLE.seriesId,
          tenorSecs: CONSOLE.tenorSecs,
          graceSecs: CONSOLE.graceSecs,
          discBps: CONSOLE.discBps,
          couponBps: CONSOLE.couponBps,
          minSubBps: CONSOLE.minSubBps,
        }),
      ], [op]),
    );
    rec(
      "console:deposit_junior",
      await sendOk(connection, "console deposit_junior", [
        await client.depositJuniorIx({ operator: op.publicKey, market, series, settlementMint: mint, operatorTreasury: treasury, amount: CONSOLE.junior }),
      ], [op]),
    );
    rec(
      "console:subscribe_senior",
      await sendOk(
        connection,
        "console subscribe_senior",
        await client.subscribeSeniorIxs({ investor: roles.investor.publicKey, market, series, settlementMint: mint, amount: CONSOLE.senior }),
        [roles.investor],
      ),
    );
    rec(
      "console:activate_series",
      await sendOk(connection, "console activate_series", [
        await client.activateSeriesIx({ operator: op.publicKey, market, series, saleCutoffOffsetSecs: CONSOLE.saleCutoffOffsetSecs }),
      ], [op]),
    );
  }

  const m = await client.fetchMarket(market);
  const s = await client.fetchSeries(series);
  assert(m && s, "console market/series must exist");
  assert(m.totalLimit === CONSOLE.totalLimit && m.maxLineCap === CONSOLE.maxLineCap, "console limits mismatch");
  log(`  total_limit=${fmtDkrw(m.totalLimit)} max_line_cap=${fmtDkrw(m.maxLineCap)} series#1 state=${s.state}`);
  log(`  J=${fmtDkrw(s.juniorDeposited)} S=${fmtDkrw(s.seniorSubscribed)} coupon_cap=${fmtDkrw(s.couponCap)} due_ts=${s.dueTs}`);

  return {
    seedTag: CONSOLE_TAG,
    market: market.toBase58(),
    operatorTreasury: treasury.toBase58(),
    limitsNote: "부산공동어시장 기준 — 중도매인 개인 상한 4억 / 시장 총한도 88억 (1 dKRW = 1 KRW, 1:1)",
    totalLimit: CONSOLE.totalLimit.toString(),
    maxLineCap: CONSOLE.maxLineCap.toString(),
    groups: [{ groupId: CONSOLE.groupId, pda: group.toBase58(), limit: CONSOLE.groupLimit.toString() }],
    lines: [
      { buyerRole: "buyerA", buyer: roles.buyerA.publicKey.toBase58(), pda: lineA.toBase58(), group: group.toBase58(), limit: CONSOLE.lineA.toString() },
      { buyerRole: "buyerB", buyer: roles.buyerB.publicKey.toBase58(), pda: lineB.toBase58(), group: group.toBase58(), limit: CONSOLE.lineBOverride.toString(), overriddenFrom: CONSOLE.lineB.toString() },
    ],
    series: [seriesSummary(client, series, s)],
  };
}

function seriesSummary(client: SaebyeokClient, series: PublicKey, s: SeriesAccount) {
  return {
    seriesId: s.seriesId,
    pda: series.toBase58(),
    seniorMint: client.seniorMint(series).toBase58(),
    vault: client.vault(series).toBase58(),
    state: s.state,
    tenorSecs: s.tenorSecs.toString(),
    graceSecs: s.graceSecs.toString(),
    discBps: s.discBps,
    couponBps: s.couponBps,
    couponBpsBasis: "per-series (회차 쿠폰율)",
    minSubBps: s.minSubBps,
    activatedTs: s.activatedTs.toString(),
    dueTs: s.dueTs.toString(),
    saleCutoffTs: s.saleCutoffTs.toString(),
    juniorDeposited: s.juniorDeposited.toString(),
    seniorSubscribed: s.seniorSubscribed.toString(),
    couponCap: s.couponCap.toString(),
  };
}

// ───────────────────────────── 3) Guide Canonical ─────────────────────────────

async function runGuideCanonical(
  connection: Connection,
  client: SaebyeokClient,
  roles: Record<RoleName, Keypair>,
  mint: PublicKey,
) {
  const op = roles.operator;
  const auc = roles.auctioneer;
  const liq = roles.liquidator;
  const A = roles.buyerA;
  const B = roles.buyerB;
  const inv = roles.investor;

  const market = client.market(op.publicKey, GUIDE_TAG);
  const treasury = ata2022(mint, op.publicKey);
  const g1 = client.group(market, GUIDE.group1.id);
  const g2 = client.group(market, GUIDE.group2.id);
  const lineA = client.line(market, A.publicKey);
  const lineB = client.line(market, B.publicKey);
  const series = client.series(market, GUIDE.seriesId);
  const vault = client.vault(series);
  const seniorMint = client.seniorMint(series);
  const rcv1 = client.receivable(series, GUIDE.lot1.lotId);
  const rcv2 = client.receivable(series, GUIDE.lot2.lotId);
  const rec = (step: string, signature: string) => {
    txLog.push({ market: GUIDE_TAG, step, signature });
    log(`  ✓ ${step} ${signature}`);
  };

  log(`\n══ Guide Canonical Market "${GUIDE_TAG}" ${market.toBase58()}`);
  if (await connection.getAccountInfo(market)) {
    throw new Error(`guide market "${GUIDE_TAG}" already exists — re-run with SEED_SUFFIX=<new> (예: SEED_SUFFIX=r2)`);
  }

  // 기대값 (온체인 공식과 동일)
  const fee1 = mulDivFloor(GUIDE.lot1.face, BigInt(GUIDE.discBps), BPS_DENOM);
  const adv1 = GUIDE.lot1.face - fee1;
  const fee2 = mulDivFloor(GUIDE.lot2.face, BigInt(GUIDE.discBps), BPS_DENOM);
  const adv2 = GUIDE.lot2.face - fee2;
  const J = GUIDE.junior;
  const S = GUIDE.senior;
  const couponCap = mulDivFloor(S, BigInt(GUIDE.couponBps), BPS_DENOM);
  const Aadv = adv1 + adv2;
  const R = GUIDE.repayLot1 + GUIDE.repayLot2;
  const cash = J + S - Aadv + R;
  const seniorTarget = S + couponCap;
  const seniorPool = cash < seniorTarget ? cash : seniorTarget;
  const juniorPool = cash - seniorPool;
  const juniorLoss = J > juniorPool ? J - juniorPool : 0n;
  const seniorShortfall = seniorTarget - seniorPool;
  assert(juniorLoss > 0n && seniorShortfall === 0n, "guide scenario must show junior loss with full senior recovery");

  // ── 개설 ──
  rec("guide:init_market", await sendOk(connection, "guide init_market", [
    await client.initMarketIx({
      operator: op.publicKey,
      seedTag: GUIDE_TAG,
      totalLimit: GUIDE.totalLimit,
      maxLineCap: GUIDE.maxLineCap,
      settlementMint: mint,
      operatorTreasury: treasury,
      auctioneer: auc.publicKey,
      liquidator: liq.publicKey,
    }),
  ], [op]));
  rec("guide:open_group x2", await sendOk(connection, "guide groups", [
    await client.openGroupIx({ operator: op.publicKey, market, groupId: GUIDE.group1.id, limit: GUIDE.group1.limit }),
    await client.openGroupIx({ operator: op.publicKey, market, groupId: GUIDE.group2.id, limit: GUIDE.group2.limit }),
  ], [op]));
  rec("guide:open_line x2", await sendOk(connection, "guide lines", [
    await client.openLineIx({ operator: op.publicKey, market, group: g1, buyer: A.publicKey, limit: GUIDE.lineA }),
    await client.openLineIx({ operator: op.publicKey, market, group: g2, buyer: B.publicKey, limit: GUIDE.lineB }),
  ], [op]));
  rec("guide:open_series", await sendOk(connection, "guide open_series", [
    await client.openSeriesIx({
      operator: op.publicKey,
      market,
      settlementMint: mint,
      seriesId: GUIDE.seriesId,
      tenorSecs: GUIDE.tenorSecs,
      graceSecs: GUIDE.graceSecs,
      discBps: GUIDE.discBps,
      couponBps: GUIDE.couponBps,
      minSubBps: GUIDE.minSubBps,
    }),
  ], [op]));
  rec("guide:deposit_junior", await sendOk(connection, "guide deposit_junior", [
    await client.depositJuniorIx({ operator: op.publicKey, market, series, settlementMint: mint, operatorTreasury: treasury, amount: J }),
  ], [op]));
  rec("guide:subscribe_senior", await sendOk(
    connection,
    "guide subscribe_senior",
    await client.subscribeSeniorIxs({ investor: inv.publicKey, market, series, settlementMint: mint, amount: S }),
    [inv],
  ));

  // 판매 tx를 미리 빌드해 두어 활성화 후 지연을 최소화
  const saleIx = (buyer: PublicKey, group: PublicKey, lot: { lotId: number; face: bigint; species: number; weightKg: number; unitPrice: number }, line?: PublicKey) =>
    client.recordSaleIx({
      auctioneer: auc.publicKey,
      buyer,
      market,
      group,
      series,
      settlementMint: mint,
      operatorTreasury: treasury,
      lotId: lot.lotId,
      faceAmount: lot.face,
      speciesCode: lot.species,
      weightKg: lot.weightKg,
      unitPrice: lot.unitPrice,
      line,
    });
  const lot1Ix = await saleIx(A.publicKey, g1, GUIDE.lot1);
  const lot2Ix = await saleIx(B.publicKey, g2, GUIDE.lot2);
  const r1Ix = await saleIx(A.publicKey, g1, { lotId: 101, face: dkrw(1_200), species: 101, weightKg: 240, unitPrice: 5_000 });
  const r2Ix = await saleIx(A.publicKey, g1, { lotId: 102, face: dkrw(800), species: 101, weightKg: 160, unitPrice: 5_000 });
  const r3Ix = await saleIx(op.publicKey, g1, { lotId: 103, face: dkrw(100), species: 101, weightKg: 20, unitPrice: 5_000 }, lineA);
  const r6Ix = await saleIx(B.publicKey, g2, { lotId: 106, face: dkrw(700), species: 102, weightKg: 100, unitPrice: 7_000 });
  const r4Ix = await saleIx(B.publicKey, g2, { lotId: 104, face: dkrw(100), species: 102, weightKg: 20, unitPrice: 5_000 });
  const r5Ix = await client.markDefaultIx({ liquidator: liq.publicKey, market, series, receivable: rcv2, line: lineB });
  const r7Ix = await client.repayIx({ buyer: A.publicKey, market, series, receivable: rcv1, line: lineA, group: g1, settlementMint: mint, amount: GUIDE.lot1.face + 1n });
  const r8Ix = await client.redeemSeniorIx({ investor: inv.publicKey, market, series, settlementMint: mint, amount: 1n });

  // ── 활성화 (15초 가속) ──
  rec("guide:activate_series", await sendOk(connection, "guide activate_series", [
    await client.activateSeriesIx({ operator: op.publicKey, market, series, saleCutoffOffsetSecs: GUIDE.tenorSecs }),
  ], [op]));
  const sAct = (await client.fetchSeries(series))!;
  assert(sAct.state === "active" && sAct.couponCap === couponCap, `activation mismatch coupon_cap=${sAct.couponCap} expected ${couponCap}`);
  log(`  activated_ts=${sAct.activatedTs} due_ts=${sAct.dueTs} cutoff=${sAct.saleCutoffTs} coupon_cap=${fmtDkrw(couponCap)}`);

  // ── 위판 + 원자 선지급 (순차 전송으로 공용 Devnet 429 방지) ──
  const treasuryBefore = await tokenBalance(connection, treasury);
  const s1 = await sendOk(connection, "guide record_sale lot1", [lot1Ix], [auc, A]);
  const s2 = await sendOk(connection, "guide record_sale lot2", [lot2Ix], [auc, B]);
  rec("guide:record_sale lot1 (buyerA)", s1);
  rec("guide:record_sale lot2 (buyerB)", s2);
  const treasuryAfter = await tokenBalance(connection, treasury);
  assert(treasuryAfter - treasuryBefore === adv1 + adv2, `advance to operator_treasury mismatch: ${treasuryAfter - treasuryBefore} vs ${adv1 + adv2}`);

  const chainNow = await getChainTime(connection);
  assert(
    chainNow < sAct.saleCutoffTs - 5n,
    `chain time ${chainNow} too close to/past sale cutoff ${sAct.saleCutoffTs} before sending R1/R2/R6 — increase GUIDE_TENOR_SECS`,
  );
  assert(
    chainNow < sAct.dueTs + sAct.graceSecs - 5n,
    `chain time ${chainNow} too close to due+grace ${sAct.dueTs + sAct.graceSecs} before sending R5 — increase GUIDE_TENOR_SECS/GUIDE_GRACE_SECS`,
  );

  // ── R 차단 증빙 (병렬, skipPreflight) ──
  const plans: { plan: RejectionPlan; ixs: TransactionInstruction[]; signers: Keypair[] }[] = [
    {
      plan: { id: "R1", title: "라인 한도 초과 (line → group → market 순서 중 line 선차단)", instruction: "record_sale", expectedError: "LineLimitExceeded" },
      ixs: [r1Ix],
      signers: [auc, A],
    },
    {
      plan: { id: "R2", title: "그룹 한도 초과 (라인 여유 있음, 그룹에서 차단)", instruction: "record_sale", expectedError: "GroupLimitExceeded" },
      ixs: [r2Ix],
      signers: [auc, A],
    },
    {
      plan: { id: "R3", title: "operator가 buyer 슬롯에 유효 서명 + buyerA 라인 → 구매자 불일치", instruction: "record_sale", expectedError: "BuyerMismatch" },
      ixs: [r3Ix],
      signers: [auc, op],
    },
    {
      plan: { id: "R5", title: "만기+유예 전 연체 처리 시도", instruction: "mark_default", expectedError: "NotYetDefaultable" },
      ixs: [r5Ix],
      signers: [liq],
    },
    {
      plan: { id: "R6", title: "회차 선지급 용량(J+S) 초과", instruction: "record_sale", expectedError: "SeriesCapacityExceeded" },
      ixs: [r6Ix],
      signers: [auc, B],
    },
    {
      plan: { id: "R7", title: "미상환 잔액 초과 상환", instruction: "repay", expectedError: "RepayExceedsOutstanding" },
      ixs: [r7Ix],
      signers: [A],
    },
    {
      plan: { id: "R8", title: "정산 전 선순위 상환(redeem) 시도", instruction: "redeem_senior", expectedError: "SeriesNotSettled" },
      ixs: [r8Ix],
      signers: [inv],
    },
  ];
  await sendRejections(connection, plans);

  // ── 상환: lot1 전액, lot2 부분 (순차 전송으로 공용 Devnet 429 방지) ──
  const p1 = await sendOk(connection, "guide repay lot1", [
    await client.repayIx({ buyer: A.publicKey, market, series, receivable: rcv1, line: lineA, group: g1, settlementMint: mint, amount: GUIDE.repayLot1 }),
  ], [A]);
  const p2 = await sendOk(connection, "guide repay lot2 partial", [
    await client.repayIx({ buyer: B.publicKey, market, series, receivable: rcv2, line: lineB, group: g2, settlementMint: mint, amount: GUIDE.repayLot2 }),
  ], [B]);
  rec("guide:repay lot1 full (buyerA)", p1);
  rec("guide:repay lot2 partial (buyerB)", p2);

  // ── 만기 + 유예 경과 대기 → 연체 처리 ──
  const sMid = (await client.fetchSeries(series))!;
  await waitUntilChainTime(connection, sMid.dueTs + sMid.graceSecs, true, log);
  rec("guide:mark_default lot2", await sendOk(connection, "guide mark_default", [
    await client.markDefaultIx({ liquidator: liq.publicKey, market, series, receivable: rcv2, line: lineB }),
  ], [liq]));
  const lineBState = (await client.fetchLine(lineB))!;
  assert(lineBState.state === "frozen", "lineB must be frozen after default");

  // R4: 동결 라인에 위판 시도
  await sendRejections(connection, [
    {
      plan: { id: "R4", title: "연체로 동결된 라인에 위판 시도", instruction: "record_sale", expectedError: "LineFrozen" },
      ixs: [r4Ix],
      signers: [auc, B],
    },
  ]);

  // ── 정산 (liquidator) ──
  const treasuryPreSettle = await tokenBalance(connection, treasury);
  rec("guide:settle_series (liquidator)", await sendOk(connection, "guide settle_series", [
    await client.settleSeriesIx({ authority: liq.publicKey, market, series, settlementMint: mint, operatorTreasury: treasury }),
  ], [liq]));
  const sSet = (await client.fetchSeries(series))!;
  assert(sSet.state === "settled", "series must be settled");
  assert(sSet.seniorPoolTotal === seniorPool, `senior_pool ${sSet.seniorPoolTotal} != ${seniorPool}`);
  assert(sSet.juniorPayout === juniorPool, `junior_payout ${sSet.juniorPayout} != ${juniorPool}`);
  assert(sSet.juniorLoss === juniorLoss, `junior_loss ${sSet.juniorLoss} != ${juniorLoss}`);
  assert(sSet.seniorShortfall === 0n, "senior_shortfall must be 0");
  assert((await tokenBalance(connection, treasury)) - treasuryPreSettle === juniorPool, "junior payout transfer mismatch");

  // ── 선순위 상환 (전량) ──
  const invDkrw = ata2022(mint, inv.publicKey);
  const invBefore = await tokenBalance(connection, invDkrw);
  const srBal = await tokenBalance(connection, ata2022(seniorMint, inv.publicKey));
  assert(srBal === S, `investor srToken ${srBal} != S ${S}`);
  rec("guide:redeem_senior (all)", await sendOk(connection, "guide redeem_senior", [
    await client.redeemSeniorIx({ investor: inv.publicKey, market, series, settlementMint: mint, amount: srBal }),
  ], [inv]));
  const invGain = (await tokenBalance(connection, invDkrw)) - invBefore;
  assert(invGain === S + couponCap, `investor recovered ${invGain} != S + coupon ${S + couponCap}`);

  const vaultAmt = await tokenBalance(connection, vault);
  const srMint = await getMint(connection, seniorMint, "confirmed", TOKEN_2022_PROGRAM_ID);
  const sFin = (await client.fetchSeries(series))!;
  assert(vaultAmt === 0n, `vault must be 0, got ${vaultAmt}`);
  assert(srMint.supply === 0n, `srToken supply must be 0, got ${srMint.supply}`);
  assert(sFin.seniorPoolRem === 0n, "senior_pool_rem must be 0");
  log(`  ✔ waterfall: cash=${fmtDkrw(cash)} senior=${fmtDkrw(seniorPool)} junior=${fmtDkrw(juniorPool)} junior_loss=${fmtDkrw(juniorLoss)} — vault=0 supply=0`);

  const rcvs = await Promise.all([client.fetchReceivable(rcv1), client.fetchReceivable(rcv2)]);
  return {
    seedTag: GUIDE_TAG,
    market: market.toBase58(),
    operatorTreasury: treasury.toBase58(),
    totalLimit: GUIDE.totalLimit.toString(),
    maxLineCap: GUIDE.maxLineCap.toString(),
    groups: [
      { groupId: GUIDE.group1.id, pda: g1.toBase58(), limit: GUIDE.group1.limit.toString() },
      { groupId: GUIDE.group2.id, pda: g2.toBase58(), limit: GUIDE.group2.limit.toString() },
    ],
    lines: [
      { buyerRole: "buyerA", buyer: A.publicKey.toBase58(), pda: lineA.toBase58(), group: g1.toBase58(), limit: GUIDE.lineA.toString() },
      { buyerRole: "buyerB", buyer: B.publicKey.toBase58(), pda: lineB.toBase58(), group: g2.toBase58(), limit: GUIDE.lineB.toString() },
    ],
    series: seriesSummary(client, series, sFin),
    receivables: [
      { lotId: GUIDE.lot1.lotId, pda: rcv1.toBase58(), buyerRole: "buyerA", line: lineA.toBase58(), group: g1.toBase58(), face: GUIDE.lot1.face.toString(), fee: fee1.toString(), advance: adv1.toString(), paid: rcvs[0]?.paid.toString(), status: rcvs[0]?.status },
      { lotId: GUIDE.lot2.lotId, pda: rcv2.toBase58(), buyerRole: "buyerB", line: lineB.toBase58(), group: g2.toBase58(), face: GUIDE.lot2.face.toString(), fee: fee2.toString(), advance: adv2.toString(), paid: rcvs[1]?.paid.toString(), status: rcvs[1]?.status },
    ],
    waterfall: {
      J: J.toString(),
      S: S.toString(),
      A: Aadv.toString(),
      R: R.toString(),
      couponBps: GUIDE.couponBps,
      couponCap: couponCap.toString(),
      formula: "cash = J + S - A + R; senior_pool = min(cash, S + coupon_cap); junior_pool = cash - senior_pool",
      cash: cash.toString(),
      seniorPool: seniorPool.toString(),
      juniorPool: juniorPool.toString(),
      juniorLoss: juniorLoss.toString(),
      seniorShortfall: seniorShortfall.toString(),
      investorRecovered: invGain.toString(),
    },
    finalState: {
      seriesState: sFin.state,
      vaultAmount: vaultAmt.toString(),
      seniorSupply: srMint.supply.toString(),
      seniorPoolRem: sFin.seniorPoolRem.toString(),
      openCount: sFin.openCount,
    },
  };
}

async function sendRejections(
  connection: Connection,
  plans: { plan: RejectionPlan; ixs: TransactionInstruction[]; signers: Keypair[] }[],
) {
  // 순차 전송 + 350ms 간격으로 공용 Devnet RPC 429 회피
  for (const p of plans) {
    const res = await sendWithSkipPreflight(connection, p.ixs, p.signers);
    p.plan.signature = res.signature;
    p.plan.sentAt = new Date().toISOString();
    rejections.push(p.plan);
    const got = res.customCode != null ? `${res.customCode} ${errorName(res.customCode)}` : JSON.stringify(res.err);
    const exp = errorCode(p.plan.expectedError);
    log(`  ${res.customCode === exp ? "⛔" : "❗"} ${p.plan.id} ${p.plan.instruction} → ${got} (expected ${exp} ${p.plan.expectedError}) ${res.signature}`);
    await new Promise((r) => setTimeout(r, 350));
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
