/**
 * 새벽장부 Truth Gate — RPC(getTransaction + getAccountInfo)만으로 독립 검증
 *
 * 입력: data/deployment.json, data/devnet-proofs.json, target/idl/saebyeok_ledger.json
 * 기대 에러코드는 proofs 파일 값을 믿지 않고 SDK의 고정 ERROR_NAMES 순서(6000+i)와 IDL로 재계산한다.
 *
 *  T1  프로그램 배포/실행 가능 + IDL address 일치 + IDL ErrorCode 순서(6000~6025) 고정
 *  T2  dKRW = Token-2022 소유, 82 bytes(무확장), decimals 6, mint authority = faucet
 *  T3  정상 체인 tx 전부 finalized + err == null + 프로그램 호출 포함
 *  I1  guide series Settled, open_count == 0
 *  I2  vault == 0 && srToken supply == 0 && senior_pool_rem == 0
 *  I3  cash = J + S - A + R, senior_pool = min(cash, S + coupon), junior_payout = cash - senior_pool
 *  I4  선순위 100% 회수(senior_pool == S + coupon, shortfall 0) + 후순위 손실 흡수(junior_loss = J - payout > 0)
 *  I5  coupon_cap == floor(S * coupon_bps / 10000) (회차 쿠폰율)
 *  I6  Σadv == A, Σpaid == R, fee == floor(F*disc/10000), adv == F - fee, committed == A ≤ J + S
 *  I7  3중 노출액: line == Σ(F - paid), group == Σ line, market == Σ group
 *  I8  Defaulted → line Frozen, Repaid → paid == F
 *  I9  역할 분리: operator/auctioneer/liquidator 상이 + roles 일치, buyer ∉ 역할, treasury(owner=operator, mint=dKRW)
 *  I10 Console: 총한도 88억 / 개인 4억, 라인 ≤ cap, series Active, 후순위 비율 충족, vault == J + S - A + R
 *  R1~R8 실패 tx finalized 착지 + Custom 코드 일치 + 토큰 델타 0 + lamport 는 fee 만
 *
 * 사용: npx tsx scripts/verify-truth-gate.ts [--rpc <url>]
 */
import * as fs from "fs";
import * as path from "path";
import { createHash } from "crypto";
import { Connection, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, unpackAccount, unpackMint } from "@solana/spl-token";
import {
  BPS_DENOM,
  CreditGroupAccount,
  CreditLineAccount,
  DATA_DIR,
  DEVNET_URL,
  ERROR_CODE_BASE,
  ERROR_NAMES,
  ErrorName,
  MarketAccount,
  REPO_ROOT,
  ROLE_NAMES,
  ReceivableAccount,
  SaebyeokClient,
  SeriesAccount,
  ata2022,
  dkrw,
  errorCode,
  extractCustomCode,
  extractInstructionIndex,
  lamportsOnlyFee,
  loadIdl,
  mulDivFloor,
  readJson,
  tokenDeltas,
  waitFinalized,
} from "../sdk/client";

const BPF_LOADER_UPGRADEABLE_ID = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const ALLOW_LOCALNET = process.argv.includes("--allow-localnet");

function ixDiscriminator(snakeName: string): Uint8Array {
  return createHash("sha256").update(`global:${snakeName}`).digest().subarray(0, 8);
}
function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length < b.length) return false;
  for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function extractStepIxNames(step: string): string[] {
  const afterColon = step.includes(":") ? step.split(":")[1] : step;
  const firstToken = afterColon.trim().split(/\s+/)[0];
  return firstToken.split("+").filter(Boolean);
}
function getTxAccountKeys(tx: any): PublicKey[] {
  const msg = tx.transaction.message;
  if (typeof msg.getAccountKeys === "function") {
    const loaded = tx.meta?.loadedAddresses;
    const ak = msg.getAccountKeys(loaded ? { accountKeysFromLookups: loaded } : undefined);
    const out: PublicKey[] = [];
    for (let i = 0; i < ak.length; i++) {
      const k = ak.get(i);
      if (k) out.push(k);
    }
    return out;
  }
  return (msg.staticAccountKeys ?? msg.accountKeys ?? []) as PublicKey[];
}
function getCompiledIxs(tx: any): { programIdIndex: number; accountKeyIndexes: number[]; data: Uint8Array }[] {
  const msg = tx.transaction.message;
  if (Array.isArray(msg.compiledInstructions)) return msg.compiledInstructions;
  return [];
}

const argRpc = (() => {
  const i = process.argv.indexOf("--rpc");
  return i >= 0 ? process.argv[i + 1] : undefined;
})();
const RPC = argRpc ?? process.env.RPC_URL ?? DEVNET_URL;

/** R 증빙 → 기대 에러 (proofs 파일과 독립적으로 고정) */
const EXPECTED_R: Record<string, { instruction: string; error: ErrorName }> = {
  R1: { instruction: "record_sale", error: "LineLimitExceeded" },
  R2: { instruction: "record_sale", error: "GroupLimitExceeded" },
  R3: { instruction: "record_sale", error: "BuyerMismatch" },
  R4: { instruction: "record_sale", error: "LineFrozen" },
  R5: { instruction: "mark_default", error: "NotYetDefaultable" },
  R6: { instruction: "record_sale", error: "SeriesCapacityExceeded" },
  R7: { instruction: "repay", error: "RepayExceedsOutstanding" },
  R8: { instruction: "redeem_senior", error: "SeriesNotSettled" },
};

interface GateResult {
  id: string;
  pass: boolean;
  detail: string;
}
const results: GateResult[] = [];

async function gate(id: string, fn: () => Promise<string>) {
  try {
    const detail = await fn();
    results.push({ id, pass: true, detail });
    console.log(`✅ ${id.padEnd(4)} ${detail}`);
  } catch (e: any) {
    results.push({ id, pass: false, detail: e?.message ?? String(e) });
    console.log(`❌ ${id.padEnd(4)} ${e?.message ?? e}`);
  }
}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
const pk = (s: string) => new PublicKey(s);

async function main() {
  const deployment = readJson<any>(path.join(DATA_DIR, "deployment.json"));
  const proofs = readJson<any>(path.join(DATA_DIR, "devnet-proofs.json"));
  check(deployment && proofs, "data/deployment.json and data/devnet-proofs.json are required (run run-devnet-e2e.ts first)");

  const connection = new Connection(RPC, { commitment: "finalized" });
  const programId = pk(deployment.programId);
  const client = new SaebyeokClient(connection, { programId, commitment: "finalized" });
  console.log(`RPC ${RPC}\nProgram ${programId.toBase58()}\n`);

  const owned = async (addr: PublicKey): Promise<Buffer> => {
    const info = await connection.getAccountInfo(addr, "finalized");
    check(info, `account ${addr.toBase58()} not found`);
    check(info.owner.equals(programId), `account ${addr.toBase58()} not owned by program`);
    return info.data;
  };
  const tokenAmount = async (addr: PublicKey): Promise<bigint> => {
    const info = await connection.getAccountInfo(addr, "finalized");
    check(info, `token account ${addr.toBase58()} not found`);
    return unpackAccount(addr, info, info.owner).amount;
  };
  const mintInfo = async (addr: PublicKey) => {
    const info = await connection.getAccountInfo(addr, "finalized");
    check(info, `mint ${addr.toBase58()} not found`);
    return { info, mint: unpackMint(addr, info, info.owner) };
  };

  // ───────── T ─────────
  await gate("T0", async () => {
    const rpcGenesis = await connection.getGenesisHash();
    check(deployment.genesisHash && proofs.genesisHash, "genesisHash missing in deployment.json / devnet-proofs.json");
    check(rpcGenesis === deployment.genesisHash && rpcGenesis === proofs.genesisHash, `genesis mismatch rpc=${rpcGenesis} dep=${deployment.genesisHash} proofs=${proofs.genesisHash}`);
    if (!ALLOW_LOCALNET) {
      check(rpcGenesis === DEVNET_GENESIS_HASH, `cluster is NOT Solana Devnet (genesis=${rpcGenesis}, expected=${DEVNET_GENESIS_HASH}); pass --allow-localnet only for local tests`);
      check(deployment.cluster === "devnet" && proofs.cluster === "devnet", `cluster label mismatch: ${deployment.cluster}/${proofs.cluster}`);
    }
    return `genesis=${rpcGenesis.slice(0, 12)}… cluster=${deployment.cluster}${ALLOW_LOCALNET ? " (--allow-localnet)" : " (verified Solana Devnet)"}`;
  });

  await gate("T1", async () => {
    const info = await connection.getAccountInfo(programId, "finalized");
    check(info?.executable, "program account not executable");
    check(info!.owner.equals(BPF_LOADER_UPGRADEABLE_ID), `unexpected program owner ${info!.owner.toBase58()}`);
    // Read raw IDL directly from disk BEFORE SaebyeokClient can override address
    const rawIdl = loadIdl() as any;
    check(rawIdl.address === programId.toBase58(), `raw IDL address ${rawIdl.address} != deployed programId ${programId.toBase58()}`);
    const idlErrors: { code: number; name: string }[] = rawIdl.errors ?? [];
    check(idlErrors.length === ERROR_NAMES.length, `IDL has ${idlErrors.length} errors, expected ${ERROR_NAMES.length}`);
    idlErrors.forEach((e, i) => {
      const expectedName = ERROR_NAMES[i];
      const norm = e.name.charAt(0).toUpperCase() + e.name.slice(1);
      check(e.code === ERROR_CODE_BASE + i && norm === expectedName, `IDL error #${i}: ${e.code} ${e.name} != ${ERROR_CODE_BASE + i} ${expectedName}`);
    });
    // Strictly require on-chain ProgramData ELF sha256 verification (never skip!)
    const [pdAddr] = PublicKey.findProgramAddressSync([programId.toBuffer()], BPF_LOADER_UPGRADEABLE_ID);
    const pdInfo = await connection.getAccountInfo(pdAddr, "finalized");
    check(pdInfo && pdInfo.data.length > 45, "ProgramData account missing or truncated");
    const elfBuf = pdInfo.data.subarray(45);
    check(typeof deployment.programSha256 === "string" && deployment.programSha256.length === 64, "deployment.programSha256 missing");
    const expSize = Number(deployment.programSize);
    check(Number.isInteger(expSize) && expSize > 0 && expSize <= elfBuf.length, `invalid deployment.programSize=${deployment.programSize}`);
    const onchainSha = createHash("sha256").update(elfBuf.subarray(0, expSize)).digest("hex");
    check(onchainSha === deployment.programSha256, `on-chain ProgramData sha256 ${onchainSha} != manifest ${deployment.programSha256}`);
    const localSo = path.join(REPO_ROOT, "target", "deploy", "saebyeok_ledger.so");
    if (fs.existsSync(localSo)) {
      const localBytes = fs.readFileSync(localSo);
      check(localBytes.length === expSize, `local .so size ${localBytes.length} != manifest ${expSize}`);
      const localSha = createHash("sha256").update(localBytes).digest("hex");
      check(localSha === onchainSha, `local .so sha256 ${localSha} != on-chain ${onchainSha}`);
    }
    return `executable, upgradeable loader, raw IDL match, errors 6000~${6000 + ERROR_NAMES.length - 1}, ELF sha256=${onchainSha.slice(0, 12)}… exact match`;
  });

  const mintPk = pk(deployment.dkrw.mint);
  await gate("T2", async () => {
    const { info, mint } = await mintInfo(mintPk);
    check(info.owner.equals(TOKEN_2022_PROGRAM_ID), "dKRW not owned by Token-2022");
    check(info.data.length === 82, `dKRW data length ${info.data.length} != 82 (extensions present)`);
    check(mint.decimals === 6, `decimals ${mint.decimals}`);
    check(mint.mintAuthority?.toBase58() === deployment.roles.faucet, "mint authority != faucet");
    check(mint.freezeAuthority === null, `dKRW freeze_authority must be null, got ${mint.freezeAuthority?.toBase58()}`);
    return `Token-2022, 82 bytes (no extensions), decimals 6, authority=faucet, freeze=null, supply=${mint.supply}`;
  });

  // ───────── 상태 로딩 (guide — T3 온체인 기대값 비교를 위해 먼저 로드) ─────────
  const g = deployment.markets.guideCanonical;
  const guideMarketPk = pk(g.market);
  const seriesPk = pk(g.series.pda);
  const market: MarketAccount = client.decodeMarket(await owned(guideMarketPk));
  const series: SeriesAccount = client.decodeSeries(await owned(seriesPk));
  const groups: { pk: PublicKey; acc: CreditGroupAccount }[] = [];
  for (const x of g.groups) groups.push({ pk: pk(x.pda), acc: client.decodeGroup(await owned(pk(x.pda))) });
  const lines: { pk: PublicKey; acc: CreditLineAccount }[] = [];
  for (const x of g.lines) lines.push({ pk: pk(x.pda), acc: client.decodeLine(await owned(pk(x.pda))) });
  const rcvs: { pk: PublicKey; acc: ReceivableAccount }[] = [];
  for (const x of g.receivables) rcvs.push({ pk: pk(x.pda), acc: client.decodeReceivable(await owned(pk(x.pda))) });

  const consoleMarketPk = deployment.markets.console?.market ? pk(deployment.markets.console.market) : null;
  const gTreasuryPk = pk(g.operatorTreasury);
  const investorDkrwAta = ata2022(mintPk, pk(deployment.roles.investor));

  const rawIdlForIx = loadIdl() as any;
  const idlAccountPos = (ixName: string, accName: string): number => {
    const ixDef = (rawIdlForIx.instructions ?? []).find((x: any) => x.name === ixName);
    if (!ixDef) return -1;
    return (ixDef.accounts ?? []).findIndex((a: any) => a.name === accName);
  };

  await gate("T3", async () => {
    const list: any[] = proofs.normalChain ?? [];
    check(list.length > 0, "no normal-chain txs recorded");
    const seenNormalSigs = new Set<string>();
    const countedIxKeys = new Set<string>();
    const guideIxCounts = new Map<string, number>();
    let settleTx: any = null;
    let redeemTx: any = null;

    for (const t of list) {
      check(!seenNormalSigs.has(t.signature), `duplicate signature in normalChain: ${t.signature}`);
      seenNormalSigs.add(t.signature);
      const tx = await waitFinalized(connection, t.signature, 30_000);
      check(tx.meta && tx.meta.err === null, `${t.step} err=${JSON.stringify(tx.meta?.err)}`);
      if (t.slot !== undefined) check(tx.slot === t.slot, `${t.step} recorded slot ${t.slot} != finalized slot ${tx.slot}`);
      const keys = getTxAccountKeys(tx);
      const ixs = getCompiledIxs(tx);
      const expectedIxNames = extractStepIxNames(t.step);
      check(expectedIxNames.length > 0, `cannot parse ix name from step ${t.step}`);
      const targetMarketPk = t.market === g.seedTag ? guideMarketPk : consoleMarketPk;

      for (const ixName of expectedIxNames) {
        const disc = ixDiscriminator(ixName);
        const marketPos = idlAccountPos(ixName, "market");
        const seriesPos = idlAccountPos(ixName, "series");
        let matchedThisTx = 0;
        ixs.forEach((ix, ixIdx) => {
          if (!keys[ix.programIdIndex]?.equals(programId) || !bytesEqual(ix.data, disc)) return;
          if (targetMarketPk && marketPos >= 0 && !keys[ix.accountKeyIndexes[marketPos]]?.equals(targetMarketPk)) return;
          if (t.market === g.seedTag && seriesPos >= 0 && !keys[ix.accountKeyIndexes[seriesPos]]?.equals(seriesPk)) return;
          const uniqKey = `${t.signature}#${ixIdx}`;
          if (!countedIxKeys.has(uniqKey)) {
            countedIxKeys.add(uniqKey);
            matchedThisTx++;
          }
        });
        check(matchedThisTx > 0, `${t.step} missing exact IDL account-positioned ix for ${ixName}`);
        if (t.market === g.seedTag) {
          guideIxCounts.set(ixName, (guideIxCounts.get(ixName) ?? 0) + matchedThisTx);
        }
      }

      if (t.market === g.seedTag) {
        if (t.step.includes("settle_series")) settleTx = tx;
        if (t.step.includes("redeem_senior")) redeemTx = tx;
      }
    }

    const requiredCounts: Record<string, number> = {
      init_market: 1, open_group: 2, open_line: 2, open_series: 1, deposit_junior: 1,
      subscribe_senior: 1, activate_series: 1, record_sale: 2, repay: 2,
      mark_default: 1, settle_series: 1, redeem_senior: 1,
    };
    for (const [reqIx, minCount] of Object.entries(requiredCounts)) {
      const actual = guideIxCounts.get(reqIx) ?? 0;
      check(actual >= minCount, `required unique guide ix ${reqIx} count ${actual} < ${minCount}`);
    }
    check(settleTx && redeemTx, "settle_series or redeem_senior tx missing");

    // Compare actual tx token deltas directly against ON-CHAIN decoded Series fields
    const settleDeltas = tokenDeltas(settleTx).deltas;
    const treasuryDelta = settleDeltas.find((d) => d.account === gTreasuryPk.toBase58());
    check(treasuryDelta && BigInt(treasuryDelta.delta) === series.juniorPayout, `settle_series treasury delta ${treasuryDelta?.delta} != on-chain juniorPayout ${series.juniorPayout}`);

    const redeemDeltas = tokenDeltas(redeemTx).deltas;
    const invDelta = redeemDeltas.find((d) => d.account === investorDkrwAta.toBase58());
    check(invDelta && BigInt(invDelta.delta) === series.seniorPoolTotal, `redeem_senior investor delta ${invDelta?.delta} != on-chain seniorPoolTotal ${series.seniorPoolTotal}`);

    // Cross-check ALL published proofs.waterfall and proofs.finalState fields 1:1 against on-chain Series
    const wf = proofs.waterfall;
    check(wf, "proofs.waterfall missing");
    const onchainCash = series.juniorDeposited + series.seniorSubscribed + series.totalRepaid - series.totalAdvanced;
    check(BigInt(wf.J) === series.juniorDeposited && BigInt(wf.S) === series.seniorSubscribed, "proofs.waterfall J/S mismatch on-chain");
    check(BigInt(wf.A) === series.totalAdvanced && BigInt(wf.R) === series.totalRepaid, "proofs.waterfall A/R mismatch on-chain");
    check(Number(wf.couponBps) === series.couponBps && BigInt(wf.cash) === onchainCash, "proofs.waterfall couponBps/cash mismatch on-chain");
    check(BigInt(wf.couponCap) === series.couponCap && BigInt(wf.seniorPool) === series.seniorPoolTotal, "proofs.waterfall coupon/seniorPool mismatch");
    check(BigInt(wf.investorRecovered) === series.seniorPoolTotal && BigInt(wf.investorRecovered) === BigInt(invDelta.delta), "proofs.waterfall investorRecovered mismatch on-chain/redeem delta");
    check(BigInt(wf.juniorPool) === series.juniorPayout && BigInt(wf.juniorLoss) === series.juniorLoss && BigInt(wf.seniorShortfall) === series.seniorShortfall, "proofs.waterfall junior/shortfall mismatch");
    const fsJson = proofs.finalState;
    check(fsJson && fsJson.seriesState === series.state && Number(fsJson.openCount) === series.openCount && BigInt(fsJson.seniorPoolRem) === series.seniorPoolRem && BigInt(fsJson.vaultAmount) === 0n && BigInt(fsJson.seniorSupply) === 0n, "proofs.finalState mismatch on-chain");

    return `${list.length} unique normal txs finalized, IDL-position+counts+full waterfall JSON cross-check verified`;
  });

  // PDA 재유도 일치
  check(client.market(market.operator, market.seedTag).equals(guideMarketPk), "guide market PDA mismatch");
  check(client.series(guideMarketPk, series.seriesId).equals(seriesPk), "guide series PDA mismatch");
  check(client.vault(seriesPk).equals(series.vault) && client.seniorMint(seriesPk).equals(series.seniorMint), "vault/senior_mint PDA mismatch");

  const J = series.juniorDeposited;
  const S = series.seniorSubscribed;
  const A = series.totalAdvanced;
  const R = series.totalRepaid;

  await gate("I1", async () => {
    check(series.state === "settled", `series state ${series.state}`);
    check(series.openCount === 0, `open_count ${series.openCount}`);
    return "guide series Settled, open_count=0";
  });

  await gate("I2", async () => {
    const vaultAmt = await tokenAmount(series.vault);
    const { mint } = await mintInfo(series.seniorMint);
    check(vaultAmt === 0n, `vault ${vaultAmt}`);
    check(mint.supply === 0n, `srToken supply ${mint.supply}`);
    check(series.seniorPoolRem === 0n, `senior_pool_rem ${series.seniorPoolRem}`);
    check(mint.mintAuthority?.equals(seriesPk) && mint.freezeAuthority?.equals(seriesPk), "srToken authorities != series PDA");
    check(mint.decimals === 6, "srToken decimals != 6");
    return "vault=0, srToken supply=0, senior_pool_rem=0 (mint/freeze authority = Series PDA)";
  });

  const cash = J + S + R - A;
  await gate("I3", async () => {
    const target = S + series.couponCap;
    const seniorPool = cash < target ? cash : target;
    check(series.seniorPoolTotal === seniorPool, `senior_pool_total ${series.seniorPoolTotal} != min(${cash}, ${target})`);
    check(series.juniorPayout === cash - seniorPool, `junior_payout ${series.juniorPayout} != ${cash - seniorPool}`);
    return `cash=J+S-A+R=${cash}, senior_pool=${seniorPool}, junior_payout=${series.juniorPayout}`;
  });

  await gate("I4", async () => {
    check(series.seniorShortfall === 0n, `senior_shortfall ${series.seniorShortfall}`);
    check(series.seniorPoolTotal === S + series.couponCap, "senior not fully recovered (principal + coupon)");
    const expLoss = J > series.juniorPayout ? J - series.juniorPayout : 0n;
    check(series.juniorLoss === expLoss, `junior_loss ${series.juniorLoss} != ${expLoss}`);
    check(series.juniorLoss > 0n, "scenario must demonstrate junior loss absorption");
    return `senior 100% (S ${S} + coupon ${series.couponCap}), junior_loss=${series.juniorLoss} absorbed`;
  });

  await gate("I5", async () => {
    const exp = mulDivFloor(S, BigInt(series.couponBps), BPS_DENOM);
    check(series.couponCap === exp, `coupon_cap ${series.couponCap} != floor(${S}*${series.couponBps}/10000)=${exp}`);
    return `coupon_cap=floor(S*${series.couponBps}/10000)=${exp} (per-series rate)`;
  });

  await gate("I6", async () => {
    let sumAdv = 0n;
    let sumPaid = 0n;
    for (const { pk: k, acc } of rcvs) {
      check(acc.series.equals(seriesPk), `${k.toBase58()} series mismatch`);
      check(client.receivable(seriesPk, acc.lotId).equals(k), `receivable PDA mismatch lot ${acc.lotId}`);
      const fee = mulDivFloor(acc.faceAmount, BigInt(series.discBps), BPS_DENOM);
      check(acc.feeAmount === fee && acc.advanceAmount === acc.faceAmount - fee, `lot ${acc.lotId} fee/adv mismatch`);
      sumAdv += acc.advanceAmount;
      sumPaid += acc.paid;
    }
    check(sumAdv === A, `Σadv ${sumAdv} != A ${A}`);
    check(sumPaid === R, `Σpaid ${sumPaid} != R ${R}`);
    check(series.committedAdvance === A && A <= J + S, `committed ${series.committedAdvance} / A ${A} / J+S ${J + S}`);
    return `Σadv=A=${A}, Σpaid=R=${R}, committed ≤ J+S`;
  });

  await gate("I7", async () => {
    for (const { pk: lk, acc: line } of lines) {
      const exp = rcvs.filter((r) => r.acc.line.equals(lk)).reduce((s, r) => s + (r.acc.faceAmount - r.acc.paid), 0n);
      check(line.exposure === exp, `line ${lk.toBase58()} exposure ${line.exposure} != ${exp}`);
    }
    for (const { pk: gk, acc: grp } of groups) {
      const exp = lines.filter((l) => l.acc.group.equals(gk)).reduce((s, l) => s + l.acc.exposure, 0n);
      check(grp.exposure === exp, `group ${grp.groupId} exposure ${grp.exposure} != ${exp}`);
    }
    const expM = groups.reduce((s, x) => s + x.acc.exposure, 0n);
    check(market.totalExposure === expM, `market exposure ${market.totalExposure} != ${expM}`);
    return `line/group/market exposure consistent (market=${market.totalExposure})`;
  });

  await gate("I8", async () => {
    let d = 0;
    for (const { acc } of rcvs) {
      const line = lines.find((l) => l.pk.equals(acc.line));
      check(line, `line for lot ${acc.lotId} not loaded`);
      if (acc.status === "defaulted") {
        d++;
        check(line.acc.state === "frozen", `lot ${acc.lotId} defaulted but line not frozen`);
        check(acc.paid < acc.faceAmount, `defaulted lot ${acc.lotId} fully paid`);
      }
      if (acc.status === "repaid") check(acc.paid === acc.faceAmount, `repaid lot ${acc.lotId} paid != F`);
    }
    check(d > 0, "no defaulted receivable in guide scenario");
    return `${d} defaulted → line frozen; repaid lots fully paid`;
  });

  await gate("I9", async () => {
    const roles = deployment.roles;
    const allRolePubkeys = ROLE_NAMES.map((r) => roles[r]);
    check(allRolePubkeys.every((k) => typeof k === "string" && k.length > 20), "missing role pubkey in deployment.roles");
    check(new Set(allRolePubkeys).size === ROLE_NAMES.length, `expected ${ROLE_NAMES.length} distinct role pubkeys, got ${new Set(allRolePubkeys).size}`);
    const m = market;
    check(m.operator.toBase58() === roles.operator && m.auctioneer.toBase58() === roles.auctioneer && m.liquidator.toBase58() === roles.liquidator, "market roles != roles");
    const lineBuyers = new Set(lines.map((l) => l.acc.buyer.toBase58()));
    check(lineBuyers.has(roles.buyerA) && lineBuyers.has(roles.buyerB), "guide lines missing buyerA/buyerB");
    for (const x of g.lines) {
      const dec = lines.find((l) => l.pk.toBase58() === x.pda);
      check(dec, `guide line ${x.pda} missing`);
      check(x.buyerRole && roles[x.buyerRole], `unknown buyerRole ${x.buyerRole}`);
      check(dec.acc.buyer.toBase58() === roles[x.buyerRole] && x.buyer === roles[x.buyerRole], `line ${x.pda} buyer mismatch with roles.${x.buyerRole}`);
    }
    for (const { acc } of lines) {
      check(![m.operator, m.auctioneer, m.liquidator, pk(roles.deploy), pk(roles.faucet)].some((k) => k.equals(acc.buyer)), "buyer equals an operator/infra role key");
    }
    check(m.settlementMint.equals(mintPk), "settlement_mint != dKRW");
    const tInfo = await connection.getAccountInfo(m.operatorTreasury, "finalized");
    check(tInfo, "operator_treasury missing");
    const t = unpackAccount(m.operatorTreasury, tInfo, tInfo.owner);
    check(t.owner.equals(m.operator) && t.mint.equals(mintPk), "operator_treasury owner/mint mismatch");
    return "all 8 role pubkeys pairwise distinct, buyers match buyerA/buyerB, treasury(owner=operator, mint=dKRW)";
  });

  await gate("I10", async () => {
    const c = deployment.markets.console;
    check(c, "console market not recorded");
    const cm = client.decodeMarket(await owned(pk(c.market)));
    check(cm.totalLimit === dkrw(8_800_000_000), `console total_limit ${cm.totalLimit}`);
    check(cm.maxLineCap === dkrw(400_000_000), `console max_line_cap ${cm.maxLineCap}`);
    check(cm.settlementMint.equals(mintPk), "console settlement_mint != dKRW");
    for (const x of c.lines) {
      const l = client.decodeLine(await owned(pk(x.pda)));
      check(l.limit <= cm.maxLineCap, `console line ${x.pda} limit > cap`);
    }
    const cs = client.decodeSeries(await owned(pk(c.series[0].pda)));
    check(cs.state === "active", `console series state ${cs.state}`);
    check(cs.juniorDeposited * BPS_DENOM >= cs.seniorSubscribed * BigInt(cs.minSubBps), "console subordination violated");
    check(cs.couponCap === mulDivFloor(cs.seniorSubscribed, BigInt(cs.couponBps), BPS_DENOM), "console coupon_cap mismatch");
    const vault = await tokenAmount(cs.vault);
    const expVault = cs.juniorDeposited + cs.seniorSubscribed + cs.totalRepaid - cs.totalAdvanced;
    check(vault === expVault, `console vault ${vault} != J+S-A+R ${expVault}`);
    check(cs.dueTs - cs.activatedTs === 15n * 86_400n, "console tenor != 15 days");
    return `console: 88억/4억 한도, series Active (due-activated=15d), vault=${vault} == J+S-A+R`;
  });

  // ───────── R ─────────
  const rejections: any[] = proofs.rejections ?? [];
  check(rejections.length === Object.keys(EXPECTED_R).length, `expected exactly ${Object.keys(EXPECTED_R).length} rejection rows, got ${rejections.length}`);
  check(new Set(rejections.map((x) => x.id)).size === Object.keys(EXPECTED_R).length, "duplicate rejection IDs in proofs.rejections");
  for (const id of Object.keys(EXPECTED_R)) {
    await gate(id, async () => {
      const r = rejections.find((x) => x.id === id);
      check(r?.signature, `${id} signature missing in proofs`);
      const exp = EXPECTED_R[id];
      const code = errorCode(exp.error);
      const tx = await waitFinalized(connection, r.signature, 30_000);
      check(tx.meta, "no meta");
      check(tx.meta.err !== null, "tx succeeded — expected on-chain rejection");
      const got = extractCustomCode(tx.meta.err);
      check(got === code, `Custom ${got} != ${code} (${exp.error})`);
      // Cross-check EVERY published field in proofs.rejections against live finalized RPC
      check(r.slot === tx.slot, `recorded slot ${r.slot} != finalized slot ${tx.slot}`);
      check(r.fee === (tx.meta.fee ?? null), `recorded fee ${r.fee} != finalized fee ${tx.meta.fee}`);
      check(JSON.stringify(r.err) === JSON.stringify(tx.meta.err), `recorded err != finalized err for ${id}`);
      check(r.commitment === "finalized" && r.landed === true && r.customCode === got && r.codeMatch === true && r.tokenDeltaZero === true && r.lamportsOnlyFee === true && r.pass === true, `published JSON metadata mismatch for ${id}`);
      const ixIdx = extractInstructionIndex(tx.meta.err);
      const keys = getTxAccountKeys(tx);
      const ixs = getCompiledIxs(tx);
      check(ixIdx !== null && ixs[ixIdx] !== undefined, `cannot locate failing instruction #${ixIdx}`);
      const failedIx = ixs[ixIdx];
      check(keys[failedIx.programIdIndex]?.equals(programId), "failing ix does not target programId");
      check(bytesEqual(failedIx.data, ixDiscriminator(exp.instruction)), `failing ix discriminator != ${exp.instruction}`);
      const ixKeys = failedIx.accountKeyIndexes.map((idx) => keys[idx]);
      const marketPos = idlAccountPos(exp.instruction, "market");
      const seriesPos = idlAccountPos(exp.instruction, "series");
      check(marketPos >= 0 && ixKeys[marketPos]?.equals(guideMarketPk), `${id} market account at pos ${marketPos} != guideMarketPk`);
      check(seriesPos >= 0 && ixKeys[seriesPos]?.equals(seriesPk), `${id} series account at pos ${seriesPos} != seriesPk`);
      if (id === "R3") {
        // R3: verify operator signed in buyer slot + decoded buyerA line PDA at line slot
        const opPk = pk(deployment.roles.operator);
        const lineAPk = client.line(guideMarketPk, pk(deployment.roles.buyerA));
        const numSigners = (tx.transaction.message as any).header?.numRequiredSignatures ?? 0;
        const buyerPos = idlAccountPos("record_sale", "buyer");
        const linePos = idlAccountPos("record_sale", "line");
        const buyerKeyIdx = failedIx.accountKeyIndexes[buyerPos];
        check(keys[buyerKeyIdx]?.equals(opPk) && buyerKeyIdx < numSigners, "R3 buyer slot must be signed by operator");
        check(ixKeys[linePos]?.equals(lineAPk), "R3 line account must be derived buyerA line PDA");
      }
      const d = tokenDeltas(tx);
      check(d.allZero, `token deltas non-zero: ${JSON.stringify(d.deltas.filter((x) => x.delta !== "0"))}`);
      check(JSON.stringify(r.tokenDeltas ?? []) === JSON.stringify(d.deltas), `recorded tokenDeltas mismatch RPC for ${id}`);
      check(lamportsOnlyFee(tx), "lamport changes beyond fee");
      return `${exp.instruction} (IDL-pos+full JSON cross-check) → Custom ${code} ${exp.error}, finalized slot ${tx.slot}, tokenΔ=0, fee-only`;
    });
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\nTruth Gate: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log(`FAILED: ${failed.map((f) => f.id).join(", ")}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
