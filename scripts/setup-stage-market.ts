/**
 * 전용 시연 시장("stage-v1") 구축 및 console 마켓 청약 가능 회차(seriesId=2, Funding) 개설 스크립트
 *
 * - 기존 `console` series#1(Active), `guideCanonical`, `data/devnet-proofs.json`은 수정하지 않아
 *   독립 진실성 게이트(22/22)를 100% 그대로 유지합니다.
 * - 실행: `npx tsx scripts/setup-stage-market.ts`
 */
import * as path from "path";
import { Connection, PublicKey } from "@solana/web3.js";
import { createMintToCheckedInstruction, getAccount, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import {
  DATA_DIR,
  DEVNET_URL,
  ROLE_NAMES,
  SaebyeokClient,
  TOKEN_DECIMALS,
  ata2022,
  createAta2022Ix,
  dkrw,
  errorCode,
  explorerTx,
  fmtDkrw,
  lamportsOnlyFee,
  loadAllRoles,
  readJson,
  sendOk,
  sendWithSkipPreflight,
  tokenDeltas,
  waitFinalized,
  writeJson,
} from "../sdk/client";

const RPC = process.env.RPC_URL ?? DEVNET_URL;
const STAGE_TAG = "stage-v1";
const DEPLOYMENT_FILE = path.join(DATA_DIR, "deployment.json");
const STAGE_PROOFS_FILE = path.join(DATA_DIR, "stage-proofs.json");

const STAGE = {
  totalLimit: dkrw(8_800_000_000), // 88억
  maxLineCap: dkrw(400_000_000), // 4억
  groupId: 1,
  groupLimit: dkrw(600_000_000), // 연계 한도 6억
  lineA: dkrw(400_000_000), // 해운대수산 17번 4억
  lineB: dkrw(400_000_000), // 남포유통 42번 4억
  seriesId: 1,
  tenorSecs: 180n * 86_400n, // 180일
  graceSecs: 3n * 86_400n, // 3일
  saleCutoffOffsetSecs: 170n * 86_400n, // 170일
  discBps: 150,
  couponBps: 50,
  minSubBps: 2_000,
  junior: dkrw(200_000_000), // 2억
  senior: dkrw(600_000_000), // 6억 (총 가용 8억)
  lot1Face: dkrw(360_000_000), // 17번 사전 노출 3.6억 (+2단계 0.2억=3.8억 <= 4억)
  lot2Face: dkrw(160_000_000), // 42번 사전 노출 1.6억 (합산 5.2억 / 6억)
  splitAttemptFace: dkrw(100_000_000), // R2: 42번 +1억 -> 개인 2.6억<=4억, 합산 6.2억>6억 (6001)
  lineExceedAttemptFace: dkrw(70_000_000), // R1: 17번 +0.7억 -> 개인 4.3억>4억 (6000)
};

const CONSOLE_SERIES2 = {
  seriesId: 2,
  tenorSecs: 180n * 86_400n,
  graceSecs: 3n * 86_400n,
  discBps: 150,
  couponBps: 50,
  minSubBps: 2_000,
  junior: dkrw(300_000_000), // 3억 (최대 15억 선순위 청약 수용)
};

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}

async function ensureDkrwBalance(
  conn: Connection,
  mint: PublicKey,
  faucet: ReturnType<typeof loadAllRoles>["faucet"],
  owner: PublicKey,
  minRaw: bigint,
) {
  const ata = ata2022(mint, owner);
  let cur = 0n;
  const ixs = [createAta2022Ix(faucet.publicKey, mint, owner)];
  try {
    const acc = await getAccount(conn, ata, "confirmed", TOKEN_2022_PROGRAM_ID);
    cur = acc.amount;
  } catch {
    cur = 0n;
  }
  if (cur < minRaw) {
    ixs.push(
      createMintToCheckedInstruction(
        mint,
        ata,
        faucet.publicKey,
        minRaw - cur,
        TOKEN_DECIMALS,
        [],
        TOKEN_2022_PROGRAM_ID,
      ),
    );
  }
  if (ixs.length > 1 || cur === 0n) {
    await sendOk(conn, `mint dKRW -> ${owner.toBase58().slice(0, 6)}`, ixs, [faucet]);
  }
}

async function extractRejectionDetail(conn: Connection, sig: string, expectedError: "LineLimitExceeded" | "GroupLimitExceeded") {
  const tx = await waitFinalized(conn, sig, 90_000);
  const err = tx.meta?.err ?? null;
  const ie = (err as any)?.InstructionError;
  const customCode =
    Array.isArray(ie) && ie[1] && typeof ie[1] === "object" && "Custom" in ie[1]
      ? Number(ie[1].Custom)
      : null;
  const expectedCode = errorCode(expectedError);
  const deltas = tokenDeltas(tx);
  const feeOnly = lamportsOnlyFee(tx);
  assert(err !== null && customCode === expectedCode && deltas.allZero && feeOnly, `${expectedError} mismatch: code=${customCode} delta0=${deltas.allZero}`);
  return {
    signature: sig,
    slot: tx.slot,
    blockTime: tx.blockTime ?? null,
    expectedError,
    expectedCode,
    customCode,
    tokenDeltaZero: deltas.allZero,
    lamportsOnlyFee: feeOnly,
    explorer: explorerTx(sig),
  };
}

async function main() {
  const deployment = readJson<any>(DEPLOYMENT_FILE);
  assert(deployment?.programId && deployment?.dkrw?.mint, "deployment.json missing");
  const conn = new Connection(RPC, { commitment: "confirmed" });
  const roles = loadAllRoles();
  const client = new SaebyeokClient(conn);
  const mint = new PublicKey(deployment.dkrw.mint);
  const op = roles.operator;
  const treasury = ata2022(mint, op.publicKey);

  // ───────── 1) Console seriesId=2 (Funding) ─────────
  const consoleMarket = client.market(op.publicKey, "console");
  const consoleSeries2 = client.series(consoleMarket, CONSOLE_SERIES2.seriesId);
  const existingSeries2 = await conn.getAccountInfo(consoleSeries2, "confirmed");
  if (!existingSeries2) {
    console.log("\n[1] Opening console seriesId=2 (Funding)...");
    await ensureDkrwBalance(conn, mint, roles.faucet, op.publicKey, CONSOLE_SERIES2.junior + STAGE.junior);
    await sendOk(
      conn,
      "console open_series#2",
      [
        await client.openSeriesIx({
          operator: op.publicKey,
          market: consoleMarket,
          settlementMint: mint,
          seriesId: CONSOLE_SERIES2.seriesId,
          tenorSecs: CONSOLE_SERIES2.tenorSecs,
          graceSecs: CONSOLE_SERIES2.graceSecs,
          discBps: CONSOLE_SERIES2.discBps,
          couponBps: CONSOLE_SERIES2.couponBps,
          minSubBps: CONSOLE_SERIES2.minSubBps,
        }),
      ],
      [op],
    );
    await sendOk(
      conn,
      "console deposit_junior#2",
      [
        await client.depositJuniorIx({
          operator: op.publicKey,
          market: consoleMarket,
          series: consoleSeries2,
          settlementMint: mint,
          operatorTreasury: treasury,
          amount: CONSOLE_SERIES2.junior,
        }),
      ],
      [op],
    );
  } else {
    console.log("\n[1] console seriesId=2 already exists");
  }
  const s2 = await client.fetchSeries(consoleSeries2);
  assert(s2 && s2.state === "funding", `expected console series#2 state=funding, got ${s2?.state}`);
  console.log(`  console series#2 Funding verified: junior=${fmtDkrw(s2.juniorDeposited)}`);

  // ───────── 2) Dedicated stage-v1 market ─────────
  const stageMarket = client.market(op.publicKey, STAGE_TAG);
  const stageGroup = client.group(stageMarket, STAGE.groupId);
  const stageLineA = client.line(stageMarket, roles.buyerA.publicKey);
  const stageLineB = client.line(stageMarket, roles.buyerB.publicKey);
  const stageSeries = client.series(stageMarket, STAGE.seriesId);

  const existingStage = await conn.getAccountInfo(stageMarket, "confirmed");
  if (!existingStage) {
    console.log(`\n[2] Initializing dedicated "${STAGE_TAG}" market ${stageMarket.toBase58()}...`);
    await ensureDkrwBalance(conn, mint, roles.faucet, op.publicKey, STAGE.junior);
    await ensureDkrwBalance(conn, mint, roles.faucet, roles.investor.publicKey, STAGE.senior);

    await sendOk(
      conn,
      "stage init_market",
      [
        await client.initMarketIx({
          operator: op.publicKey,
          seedTag: STAGE_TAG,
          totalLimit: STAGE.totalLimit,
          maxLineCap: STAGE.maxLineCap,
          settlementMint: mint,
          operatorTreasury: treasury,
          auctioneer: roles.auctioneer.publicKey,
          liquidator: roles.liquidator.publicKey,
        }),
      ],
      [op],
    );

    await sendOk(
      conn,
      "stage group+lines",
      [
        await client.openGroupIx({ operator: op.publicKey, market: stageMarket, groupId: STAGE.groupId, limit: STAGE.groupLimit }),
        await client.openLineIx({ operator: op.publicKey, market: stageMarket, group: stageGroup, buyer: roles.buyerA.publicKey, limit: STAGE.lineA }),
        await client.openLineIx({ operator: op.publicKey, market: stageMarket, group: stageGroup, buyer: roles.buyerB.publicKey, limit: STAGE.lineB }),
      ],
      [op],
    );

    await sendOk(
      conn,
      "stage open_series#1",
      [
        await client.openSeriesIx({
          operator: op.publicKey,
          market: stageMarket,
          settlementMint: mint,
          seriesId: STAGE.seriesId,
          tenorSecs: STAGE.tenorSecs,
          graceSecs: STAGE.graceSecs,
          discBps: STAGE.discBps,
          couponBps: STAGE.couponBps,
          minSubBps: STAGE.minSubBps,
        }),
      ],
      [op],
    );

    await sendOk(
      conn,
      "stage deposit_junior#1",
      [
        await client.depositJuniorIx({
          operator: op.publicKey,
          market: stageMarket,
          series: stageSeries,
          settlementMint: mint,
          operatorTreasury: treasury,
          amount: STAGE.junior,
        }),
      ],
      [op],
    );

    await sendOk(
      conn,
      "stage subscribe_senior#1",
      await client.subscribeSeniorIxs({
        investor: roles.investor.publicKey,
        market: stageMarket,
        series: stageSeries,
        settlementMint: mint,
        amount: STAGE.senior,
      }),
      [roles.investor],
    );

    await sendOk(
      conn,
      "stage activate_series#1",
      [
        await client.activateSeriesIx({
          operator: op.publicKey,
          market: stageMarket,
          series: stageSeries,
          saleCutoffOffsetSecs: STAGE.saleCutoffOffsetSecs,
        }),
      ],
      [op],
    );

    await sendOk(
      conn,
      "stage record_sale lot1 (17번 3.6억)",
      [
        await client.recordSaleIx({
          auctioneer: roles.auctioneer.publicKey,
          buyer: roles.buyerA.publicKey,
          market: stageMarket,
          group: stageGroup,
          line: stageLineA,
          series: stageSeries,
          settlementMint: mint,
          operatorTreasury: treasury,
          lotId: 1,
          faceAmount: STAGE.lot1Face,
          speciesCode: 101,
          weightKg: 72_000,
          unitPrice: 5_000,
        }),
      ],
      [roles.auctioneer, roles.buyerA],
    );

    await sendOk(
      conn,
      "stage record_sale lot2 (42번 1.6억)",
      [
        await client.recordSaleIx({
          auctioneer: roles.auctioneer.publicKey,
          buyer: roles.buyerB.publicKey,
          market: stageMarket,
          group: stageGroup,
          line: stageLineB,
          series: stageSeries,
          settlementMint: mint,
          operatorTreasury: treasury,
          lotId: 2,
          faceAmount: STAGE.lot2Face,
          speciesCode: 101,
          weightKg: 32_000,
          unitPrice: 5_000,
        }),
      ],
      [roles.auctioneer, roles.buyerB],
    );
  } else {
    console.log(`\n[2] "${STAGE_TAG}" market already exists (${stageMarket.toBase58()})`);
  }

  const mStage = await client.fetchMarket(stageMarket);
  const gStage = await client.fetchGroup(stageGroup);
  const lAStage = await client.fetchLine(stageLineA);
  const lBStage = await client.fetchLine(stageLineB);
  const sStage = await client.fetchSeries(stageSeries);
  assert(mStage && gStage && lAStage && lBStage && sStage, "stage market accounts missing");
  console.log(
    `  stage-v1 verified: lineA=${fmtDkrw(lAStage.exposure)}/${fmtDkrw(lAStage.limit)}, ` +
      `lineB=${fmtDkrw(lBStage.exposure)}/${fmtDkrw(lBStage.limit)}, ` +
      `group=${fmtDkrw(gStage.exposure)}/${fmtDkrw(gStage.limit)}, state=${sStage.state}`,
  );

  // ───────── 3) Record canonical stage-v1 R2 (6001) & R1 (6000) rejection proofs ─────────
  const prevStageProofs = readJson<any>(STAGE_PROOFS_FILE);
  let proofsOut = prevStageProofs;
  if (!proofsOut?.rejections?.R2?.signature || !proofsOut?.rejections?.R1?.signature) {
    console.log("\n[3] Recording real stage-v1 rejection proofs (R2: 42번 6001, R1: 17번 6000)...");
    const r2Res = await sendWithSkipPreflight(
      conn,
      [
        await client.recordSaleIx({
          auctioneer: roles.auctioneer.publicKey,
          buyer: roles.buyerB.publicKey,
          market: stageMarket,
          group: stageGroup,
          line: stageLineB,
          series: stageSeries,
          settlementMint: mint,
          operatorTreasury: treasury,
          lotId: 3,
          faceAmount: STAGE.splitAttemptFace,
          speciesCode: 101,
          weightKg: 20_000,
          unitPrice: 5_000,
        }),
      ],
      [roles.auctioneer, roles.buyerB],
    );
    const r2Detail = await extractRejectionDetail(conn, r2Res.signature, "GroupLimitExceeded");
    console.log(`  R2 confirmed finalized slot=${r2Detail.slot} sig=${r2Detail.signature}`);

    const r1Res = await sendWithSkipPreflight(
      conn,
      [
        await client.recordSaleIx({
          auctioneer: roles.auctioneer.publicKey,
          buyer: roles.buyerA.publicKey,
          market: stageMarket,
          group: stageGroup,
          line: stageLineA,
          series: stageSeries,
          settlementMint: mint,
          operatorTreasury: treasury,
          lotId: 3,
          faceAmount: STAGE.lineExceedAttemptFace,
          speciesCode: 101,
          weightKg: 14_000,
          unitPrice: 5_000,
        }),
      ],
      [roles.auctioneer, roles.buyerA],
    );
    const r1Detail = await extractRejectionDetail(conn, r1Res.signature, "LineLimitExceeded");
    console.log(`  R1 confirmed finalized slot=${r1Detail.slot} sig=${r1Detail.signature}`);

    proofsOut = {
      generatedAt: new Date().toISOString(),
      cluster: "devnet",
      programId: client.programId.toBase58(),
      seedTag: STAGE_TAG,
      market: stageMarket.toBase58(),
      seriesPda: stageSeries.toBase58(),
      line17Pda: stageLineA.toBase58(),
      line42Pda: stageLineB.toBase58(),
      group1Pda: stageGroup.toBase58(),
      rejections: {
        R2: r2Detail,
        R1: r1Detail,
      },
    };
    writeJson(STAGE_PROOFS_FILE, proofsOut);
  } else {
    console.log("\n[3] stage-proofs.json already present");
  }

  // ───────── 4) Update deployment.json without touching existing console series#1 or guideCanonical ─────────
  const consoleSeriesList = Array.isArray(deployment.markets?.console?.series)
    ? [...deployment.markets.console.series]
    : [];
  if (!consoleSeriesList.some((x: any) => x.seriesId === CONSOLE_SERIES2.seriesId)) {
    consoleSeriesList.push({
      seriesId: CONSOLE_SERIES2.seriesId,
      pda: consoleSeries2.toBase58(),
      seniorMint: client.seniorMint(consoleSeries2).toBase58(),
      vault: client.vault(consoleSeries2).toBase58(),
      state: s2.state,
      tenorSecs: s2.tenorSecs.toString(),
      graceSecs: s2.graceSecs.toString(),
      discBps: s2.discBps,
      couponBps: s2.couponBps,
      couponBpsBasis: "per-series (회차 쿠폰율)",
      minSubBps: s2.minSubBps,
      juniorDeposited: s2.juniorDeposited.toString(),
      seniorSubscribed: s2.seniorSubscribed.toString(),
      couponCap: s2.couponCap.toString(),
    });
  }
  deployment.markets.console.series = consoleSeriesList;
  deployment.markets.stage = {
    seedTag: STAGE_TAG,
    market: stageMarket.toBase58(),
    operatorTreasury: treasury.toBase58(),
    totalLimit: STAGE.totalLimit.toString(),
    maxLineCap: STAGE.maxLineCap.toString(),
    groups: [{ groupId: STAGE.groupId, pda: stageGroup.toBase58(), limit: STAGE.groupLimit.toString() }],
    lines: [
      { buyerRole: "buyerA", buyer: roles.buyerA.publicKey.toBase58(), pda: stageLineA.toBase58(), group: stageGroup.toBase58(), limit: STAGE.lineA.toString() },
      { buyerRole: "buyerB", buyer: roles.buyerB.publicKey.toBase58(), pda: stageLineB.toBase58(), group: stageGroup.toBase58(), limit: STAGE.lineB.toString() },
    ],
    series: [
      {
        seriesId: STAGE.seriesId,
        pda: stageSeries.toBase58(),
        seniorMint: client.seniorMint(stageSeries).toBase58(),
        vault: client.vault(stageSeries).toBase58(),
        state: sStage.state,
        tenorSecs: sStage.tenorSecs.toString(),
        graceSecs: sStage.graceSecs.toString(),
        discBps: sStage.discBps,
        couponBps: sStage.couponBps,
        minSubBps: sStage.minSubBps,
        activatedTs: sStage.activatedTs.toString(),
        dueTs: sStage.dueTs.toString(),
        saleCutoffTs: sStage.saleCutoffTs.toString(),
        juniorDeposited: sStage.juniorDeposited.toString(),
        seniorSubscribed: sStage.seniorSubscribed.toString(),
        couponCap: sStage.couponCap.toString(),
      },
    ],
  };
  writeJson(DEPLOYMENT_FILE, deployment);
  console.log(`\n✔ Updated deployment.json and ${STAGE_PROOFS_FILE}`);
  console.log("✔ Run `npx tsx scripts/verify-truth-gate.ts` to confirm 22/22 intact.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
