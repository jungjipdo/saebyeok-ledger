import crypto from "node:crypto";
import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";

const SEEDS = {
  market: Buffer.from("market"),
  group: Buffer.from("group"),
  line: Buffer.from("line"),
  series: Buffer.from("series"),
  seniorMint: Buffer.from("senior_mint"),
  vault: Buffer.from("vault"),
  receivable: Buffer.from("receivable"),
} as const;

function u32le(n: number): Buffer {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) {
    throw new RangeError(`u32 out of range: ${n}`);
  }
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n, 0);
  return b;
}

function u16le(n: number): Buffer {
  if (!Number.isInteger(n) || n < 0 || n > 0xffff) {
    throw new RangeError(`u16 out of range: ${n}`);
  }
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n, 0);
  return b;
}

function u64le(v: bigint | number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(v), 0);
  return b;
}

function i64le(v: bigint | number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(BigInt(v), 0);
  return b;
}

function borshString(s: string): Buffer {
  const utf8 = Buffer.from(s, "utf-8");
  return Buffer.concat([u32le(utf8.length), utf8]);
}

export function ixDiscriminator(snakeName: string): Buffer {
  return crypto
    .createHash("sha256")
    .update(`global:${snakeName}`)
    .digest()
    .subarray(0, 8);
}

export function reasonHashBytes(text: string): Buffer {
  return crypto.createHash("sha256").update(text, "utf-8").digest();
}

// ───────────────────────────── PDA Helpers ─────────────────────────────

export function marketPda(
  programId: PublicKey,
  operator: PublicKey,
  seedTag: string,
): PublicKey {
  const tag = Buffer.from(seedTag, "utf-8");
  if (tag.length === 0 || tag.length > 32) {
    throw new Error(`seed_tag must be 1..32 bytes: ${seedTag}`);
  }
  return PublicKey.findProgramAddressSync(
    [SEEDS.market, operator.toBuffer(), tag],
    programId,
  )[0];
}

export function groupPda(
  programId: PublicKey,
  market: PublicKey,
  groupId: number,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [SEEDS.group, market.toBuffer(), u32le(groupId)],
    programId,
  )[0];
}

export function linePda(
  programId: PublicKey,
  market: PublicKey,
  buyer: PublicKey,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [SEEDS.line, market.toBuffer(), buyer.toBuffer()],
    programId,
  )[0];
}

export function seriesPda(
  programId: PublicKey,
  market: PublicKey,
  seriesId: number,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [SEEDS.series, market.toBuffer(), u32le(seriesId)],
    programId,
  )[0];
}

export function seniorMintPda(
  programId: PublicKey,
  series: PublicKey,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [SEEDS.seniorMint, series.toBuffer()],
    programId,
  )[0];
}

export function vaultPda(programId: PublicKey, series: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [SEEDS.vault, series.toBuffer()],
    programId,
  )[0];
}

export function receivablePda(
  programId: PublicKey,
  series: PublicKey,
  lotId: number,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [SEEDS.receivable, series.toBuffer(), u32le(lotId)],
    programId,
  )[0];
}

export function ata2022(
  mint: PublicKey,
  owner: PublicKey,
  allowOwnerOffCurve = false,
): PublicKey {
  return getAssociatedTokenAddressSync(
    mint,
    owner,
    allowOwnerOffCurve,
    TOKEN_2022_PROGRAM_ID,
  );
}

export function createAta2022Ix(
  payer: PublicKey,
  mint: PublicKey,
  owner: PublicKey,
): TransactionInstruction {
  return createAssociatedTokenAccountIdempotentInstruction(
    payer,
    ata2022(mint, owner),
    owner,
    mint,
    TOKEN_2022_PROGRAM_ID,
  );
}

// ───────────────────────────── 13 Instructions ─────────────────────────────

export function buildInitMarketIx(
  programId: PublicKey,
  params: {
    operator: PublicKey;
    settlementMint: PublicKey;
    operatorTreasury: PublicKey;
    auctioneer: PublicKey;
    liquidator: PublicKey;
    seedTag: string;
    totalLimit: bigint;
    maxLineCap: bigint;
  },
): TransactionInstruction {
  const market = marketPda(programId, params.operator, params.seedTag);
  const data = Buffer.concat([
    ixDiscriminator("init_market"),
    borshString(params.seedTag),
    u64le(params.totalLimit),
    u64le(params.maxLineCap),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.operator, isSigner: true, isWritable: true },
      { pubkey: market, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: params.operatorTreasury, isSigner: false, isWritable: false },
      { pubkey: params.auctioneer, isSigner: false, isWritable: false },
      { pubkey: params.liquidator, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildOpenGroupIx(
  programId: PublicKey,
  params: {
    operator: PublicKey;
    market: PublicKey;
    groupId: number;
    limit: bigint;
  },
): TransactionInstruction {
  const group = groupPda(programId, params.market, params.groupId);
  const data = Buffer.concat([
    ixDiscriminator("open_group"),
    u32le(params.groupId),
    u64le(params.limit),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.operator, isSigner: true, isWritable: true },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: group, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildOpenLineIx(
  programId: PublicKey,
  params: {
    operator: PublicKey;
    market: PublicKey;
    group: PublicKey;
    buyer: PublicKey;
    limit: bigint;
  },
): TransactionInstruction {
  const line = linePda(programId, params.market, params.buyer);
  const data = Buffer.concat([
    ixDiscriminator("open_line"),
    u64le(params.limit),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.operator, isSigner: true, isWritable: true },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.group, isSigner: false, isWritable: false },
      { pubkey: params.buyer, isSigner: false, isWritable: false },
      { pubkey: line, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildOpenSeriesIx(
  programId: PublicKey,
  params: {
    operator: PublicKey;
    market: PublicKey;
    seriesId: number;
    settlementMint: PublicKey;
    tenorSecs: bigint;
    graceSecs: bigint;
    discBps: number;
    couponBps: number;
    minSubBps: number;
  },
): TransactionInstruction {
  const series = seriesPda(programId, params.market, params.seriesId);
  const seniorMint = seniorMintPda(programId, series);
  const vault = vaultPda(programId, series);
  const data = Buffer.concat([
    ixDiscriminator("open_series"),
    u32le(params.seriesId),
    i64le(params.tenorSecs),
    i64le(params.graceSecs),
    u16le(params.discBps),
    u16le(params.couponBps),
    u16le(params.minSubBps),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.operator, isSigner: true, isWritable: true },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: series, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: seniorMint, isSigner: false, isWritable: true },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildDepositJuniorIx(
  programId: PublicKey,
  params: {
    operator: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    operatorTreasury?: PublicKey;
    amount: bigint;
  },
): TransactionInstruction {
  const vault = vaultPda(programId, params.series);
  const operatorTreasury =
    params.operatorTreasury ?? ata2022(params.settlementMint, params.operator);
  const data = Buffer.concat([
    ixDiscriminator("deposit_junior"),
    u64le(params.amount),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.operator, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.series, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: operatorTreasury, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildSubscribeSeniorIx(
  programId: PublicKey,
  params: {
    investor: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    investorDkrw?: PublicKey;
    investorSenior?: PublicKey;
    amount: bigint;
  },
): TransactionInstruction {
  const seniorMint = seniorMintPda(programId, params.series);
  const vault = vaultPda(programId, params.series);
  const investorDkrw =
    params.investorDkrw ?? ata2022(params.settlementMint, params.investor);
  const investorSenior =
    params.investorSenior ?? ata2022(seniorMint, params.investor);
  const data = Buffer.concat([
    ixDiscriminator("subscribe_senior"),
    u64le(params.amount),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.investor, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.series, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: seniorMint, isSigner: false, isWritable: true },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: investorDkrw, isSigner: false, isWritable: true },
      { pubkey: investorSenior, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildActivateSeriesIx(
  programId: PublicKey,
  params: {
    operator: PublicKey;
    market: PublicKey;
    series: PublicKey;
    saleCutoffOffsetSecs: bigint;
  },
): TransactionInstruction {
  const data = Buffer.concat([
    ixDiscriminator("activate_series"),
    i64le(params.saleCutoffOffsetSecs),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.operator, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.series, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export function buildRecordSaleIx(
  programId: PublicKey,
  params: {
    auctioneer: PublicKey;
    buyer: PublicKey;
    market: PublicKey;
    group: PublicKey;
    line: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    operatorTreasury: PublicKey;
    lotId: number;
    faceAmount: bigint;
    speciesCode: number;
    weightKg: number;
    unitPrice: number;
  },
): TransactionInstruction {
  const receivable = receivablePda(programId, params.series, params.lotId);
  const vault = vaultPda(programId, params.series);
  const data = Buffer.concat([
    ixDiscriminator("record_sale"),
    u32le(params.lotId),
    u64le(params.faceAmount),
    u16le(params.speciesCode),
    u32le(params.weightKg),
    u32le(params.unitPrice),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.auctioneer, isSigner: true, isWritable: true },
      { pubkey: params.buyer, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: true },
      { pubkey: params.group, isSigner: false, isWritable: true },
      { pubkey: params.line, isSigner: false, isWritable: true },
      { pubkey: params.series, isSigner: false, isWritable: true },
      { pubkey: receivable, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: params.operatorTreasury, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildRepayIx(
  programId: PublicKey,
  params: {
    buyer: PublicKey;
    market: PublicKey;
    series: PublicKey;
    receivable: PublicKey;
    line: PublicKey;
    group: PublicKey;
    settlementMint: PublicKey;
    buyerDkrw?: PublicKey;
    amount: bigint;
  },
): TransactionInstruction {
  const vault = vaultPda(programId, params.series);
  const buyerDkrw =
    params.buyerDkrw ?? ata2022(params.settlementMint, params.buyer);
  const data = Buffer.concat([ixDiscriminator("repay"), u64le(params.amount)]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.buyer, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: true },
      { pubkey: params.series, isSigner: false, isWritable: true },
      { pubkey: params.receivable, isSigner: false, isWritable: true },
      { pubkey: params.line, isSigner: false, isWritable: true },
      { pubkey: params.group, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: buyerDkrw, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildMarkDefaultIx(
  programId: PublicKey,
  params: {
    liquidator: PublicKey;
    market: PublicKey;
    series: PublicKey;
    receivable: PublicKey;
    line: PublicKey;
  },
): TransactionInstruction {
  const data = ixDiscriminator("mark_default");
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.liquidator, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.series, isSigner: false, isWritable: true },
      { pubkey: params.receivable, isSigner: false, isWritable: true },
      { pubkey: params.line, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export function buildOverrideLimitIx(
  programId: PublicKey,
  params: {
    operator: PublicKey;
    market: PublicKey;
    line: PublicKey;
    newLimit: bigint;
    expiryTs: bigint;
    reasonHash: Buffer;
  },
): TransactionInstruction {
  if (params.reasonHash.length !== 32) {
    throw new Error("reason_hash must be 32 bytes");
  }
  const data = Buffer.concat([
    ixDiscriminator("override_limit"),
    u64le(params.newLimit),
    i64le(params.expiryTs),
    params.reasonHash,
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.operator, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.line, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export function buildSettleSeriesIx(
  programId: PublicKey,
  params: {
    authority: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    operatorTreasury: PublicKey;
  },
): TransactionInstruction {
  const vault = vaultPda(programId, params.series);
  const data = ixDiscriminator("settle_series");
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.authority, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.series, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: params.operatorTreasury, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildRedeemSeniorIx(
  programId: PublicKey,
  params: {
    investor: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    investorSenior?: PublicKey;
    investorDkrw?: PublicKey;
    amount: bigint;
  },
): TransactionInstruction {
  const seniorMint = seniorMintPda(programId, params.series);
  const vault = vaultPda(programId, params.series);
  const investorSenior =
    params.investorSenior ?? ata2022(seniorMint, params.investor);
  const investorDkrw =
    params.investorDkrw ?? ata2022(params.settlementMint, params.investor);
  const data = Buffer.concat([
    ixDiscriminator("redeem_senior"),
    u64le(params.amount),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.investor, isSigner: true, isWritable: false },
      { pubkey: params.market, isSigner: false, isWritable: false },
      { pubkey: params.series, isSigner: false, isWritable: true },
      { pubkey: params.settlementMint, isSigner: false, isWritable: false },
      { pubkey: seniorMint, isSigner: false, isWritable: true },
      { pubkey: vault, isSigner: false, isWritable: true },
      { pubkey: investorSenior, isSigner: false, isWritable: true },
      { pubkey: investorDkrw, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data,
  });
}
