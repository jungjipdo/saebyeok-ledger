/**
 * 새벽장부 (Saebyeok Ledger) TypeScript SDK
 *
 * - PDA derivation (market / group / line / series / senior_mint / vault / receivable)
 * - 13개 instruction 빌더 (accountsStrict — 자동 해석 없이 전 계정을 명시)
 * - 계정 디코더 (Market / CreditGroup / CreditLine / Series / Receivable)
 * - sendTx / sendWithSkipPreflight / waitFinalized / 토큰·lamport 델타 검사 헬퍼
 *
 * IDL은 `anchor build`가 생성한 target/idl/saebyeok_ledger.json 을 런타임에 읽는다.
 * (빌드 전에도 이 파일이 타입체크되도록 IDL 타입을 정적으로 import하지 않는다.)
 */
import * as fs from "fs";
import * as path from "path";
import { createHash } from "crypto";
import { AnchorProvider, BN, Idl, Program } from "@coral-xyz/anchor";
import {
  Commitment,
  ConfirmOptions,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
  TokenBalance,
  Transaction,
  TransactionInstruction,
  VersionedTransactionResponse,
} from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";

export { BN };

// ───────────────────────────── 상수 ─────────────────────────────

export const REPO_ROOT = path.resolve(__dirname, "..");
export const DEFAULT_IDL_PATH = path.join(REPO_ROOT, "target", "idl", "saebyeok_ledger.json");
export const KEYS_DIR = path.join(REPO_ROOT, "keys");
export const DATA_DIR = path.join(REPO_ROOT, "data");

export const DEVNET_URL = "https://api.devnet.solana.com";
export const TOKEN_DECIMALS = 6;
export const BPS_DENOM = 10_000n;
export const UNIT = 1_000_000n; // 1 dKRW = 10^6 base units

export const ROLE_NAMES = [
  "deploy",
  "faucet",
  "operator",
  "auctioneer",
  "liquidator",
  "buyerA",
  "buyerB",
  "investor",
] as const;
export type RoleName = (typeof ROLE_NAMES)[number];

export const SEEDS = {
  market: Buffer.from("market"),
  group: Buffer.from("group"),
  line: Buffer.from("line"),
  series: Buffer.from("series"),
  seniorMint: Buffer.from("senior_mint"),
  vault: Buffer.from("vault"),
  receivable: Buffer.from("receivable"),
} as const;

/** IDL 순서 고정 ErrorCode — Anchor custom error = 6000 + index */
export const ERROR_NAMES = [
  "LineLimitExceeded",
  "GroupLimitExceeded",
  "MarketLimitExceeded",
  "BuyerMismatch",
  "AuctioneerMismatch",
  "LineFrozen",
  "SeriesNotSettled",
  "NotYetDefaultable",
  "NotYetMature",
  "InvalidMint",
  "RepayExceedsOutstanding",
  "SeriesCapacityExceeded",
  "AlreadySettled",
  "ReceivablesOpen",
  "NotFundingPhase",
  "SeriesNotActive",
  "SeriesSettled",
  "VaultInvariant",
  "InsufficientSubordination",
  "DuplicateRoleKey",
  "OverrideCapExceeded",
  "SaleCutoffPassed",
  "NotOpenReceivable",
  "ZeroAmount",
  "MathOverflow",
  "InvalidGroup",
] as const;
export type ErrorName = (typeof ERROR_NAMES)[number];
export const ERROR_CODE_BASE = 6000;
export function errorCode(name: ErrorName): number {
  return ERROR_CODE_BASE + ERROR_NAMES.indexOf(name);
}
export function errorName(code: number): ErrorName | undefined {
  return ERROR_NAMES[code - ERROR_CODE_BASE];
}

// ───────────────────────────── 금액 헬퍼 ─────────────────────────────

/** "1234.5" | 1234 | 1234n (dKRW 단위) → base units bigint */
export function dkrw(v: number | string | bigint): bigint {
  if (typeof v === "bigint") return v * UNIT;
  const s = typeof v === "number" ? v.toString() : v;
  const [ip, fp = ""] = s.split(".");
  if (fp.length > TOKEN_DECIMALS) throw new Error(`too many decimals: ${s}`);
  return BigInt(ip) * UNIT + BigInt((fp + "000000").slice(0, TOKEN_DECIMALS));
}
export function fmtDkrw(base: bigint): string {
  const neg = base < 0n;
  const a = neg ? -base : base;
  const ip = a / UNIT;
  const fp = (a % UNIT).toString().padStart(TOKEN_DECIMALS, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${ip.toLocaleString("en-US")}${fp ? "." + fp : ""} dKRW`;
}
export function bn(v: bigint | number): BN {
  return new BN(v.toString());
}
export function big(v: BN | bigint | number | string): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number" || typeof v === "string") return BigInt(v);
  return BigInt(v.toString());
}
/** floor(a * b / d) — 온체인 mul_div_floor 와 동일 */
export function mulDivFloor(a: bigint, b: bigint, d: bigint): bigint {
  if (d === 0n) throw new Error("division by zero");
  return (a * b) / d;
}

// ───────────────────────────── 키 / IDL 로딩 ─────────────────────────────

export function loadKeypair(file: string): Keypair {
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}
export function loadRole(role: RoleName, dir = KEYS_DIR): Keypair {
  return loadKeypair(path.join(dir, `${role}.json`));
}
export function loadAllRoles(dir = KEYS_DIR): Record<RoleName, Keypair> {
  const out = {} as Record<RoleName, Keypair>;
  for (const r of ROLE_NAMES) out[r] = loadRole(r, dir);
  return out;
}
export function loadIdl(idlPath = DEFAULT_IDL_PATH): Idl {
  const fallback = path.join(REPO_ROOT, "idl", "saebyeok_ledger.json");
  const resolved = fs.existsSync(idlPath) ? idlPath : fs.existsSync(fallback) ? fallback : null;
  if (!resolved) {
    throw new Error(`IDL not found at ${idlPath} or ${fallback} — run \`anchor build\` first`);
  }
  return JSON.parse(fs.readFileSync(resolved, "utf8")) as Idl;
}
export function readJson<T = any>(file: string): T | undefined {
  if (!fs.existsSync(file)) return undefined;
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}
export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, jsonReplacer, 2) + "\n");
}
export function jsonReplacer(_k: string, v: unknown): unknown {
  if (typeof v === "bigint") return v.toString();
  if (v instanceof PublicKey) return v.toBase58();
  if (BN.isBN(v)) return (v as BN).toString();
  return v;
}

// ───────────────────────────── PDA ─────────────────────────────

function u32le(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0, 0);
  return b;
}

export function marketPda(programId: PublicKey, operator: PublicKey, seedTag: string): PublicKey {
  const tag = Buffer.from(seedTag, "utf8");
  if (tag.length === 0 || tag.length > 32) throw new Error(`seed_tag must be 1..32 bytes: ${seedTag}`);
  return PublicKey.findProgramAddressSync([SEEDS.market, operator.toBuffer(), tag], programId)[0];
}
export function groupPda(programId: PublicKey, market: PublicKey, groupId: number): PublicKey {
  return PublicKey.findProgramAddressSync([SEEDS.group, market.toBuffer(), u32le(groupId)], programId)[0];
}
export function linePda(programId: PublicKey, market: PublicKey, buyer: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([SEEDS.line, market.toBuffer(), buyer.toBuffer()], programId)[0];
}
export function seriesPda(programId: PublicKey, market: PublicKey, seriesId: number): PublicKey {
  return PublicKey.findProgramAddressSync([SEEDS.series, market.toBuffer(), u32le(seriesId)], programId)[0];
}
export function seniorMintPda(programId: PublicKey, series: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([SEEDS.seniorMint, series.toBuffer()], programId)[0];
}
export function vaultPda(programId: PublicKey, series: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([SEEDS.vault, series.toBuffer()], programId)[0];
}
export function receivablePda(programId: PublicKey, series: PublicKey, lotId: number): PublicKey {
  return PublicKey.findProgramAddressSync([SEEDS.receivable, series.toBuffer(), u32le(lotId)], programId)[0];
}
/** Token-2022 ATA */
export function ata2022(mint: PublicKey, owner: PublicKey, allowOwnerOffCurve = false): PublicKey {
  return getAssociatedTokenAddressSync(mint, owner, allowOwnerOffCurve, TOKEN_2022_PROGRAM_ID);
}
export function createAta2022Ix(payer: PublicKey, mint: PublicKey, owner: PublicKey): TransactionInstruction {
  return createAssociatedTokenAccountIdempotentInstruction(
    payer,
    ata2022(mint, owner),
    owner,
    mint,
    TOKEN_2022_PROGRAM_ID,
  );
}

// ───────────────────────────── 디코딩 타입 ─────────────────────────────

export type LineStateName = "active" | "frozen";
export type SeriesStateName = "funding" | "active" | "settled";
export type ReceivableStatusName = "open" | "repaid" | "defaulted" | "writtenoff";

export interface MarketAccount {
  operator: PublicKey;
  operatorTreasury: PublicKey;
  auctioneer: PublicKey;
  liquidator: PublicKey;
  settlementMint: PublicKey;
  totalLimit: bigint;
  totalExposure: bigint;
  maxLineCap: bigint;
  seedTag: string;
  bump: number;
}
export interface CreditGroupAccount {
  market: PublicKey;
  groupId: number;
  limit: bigint;
  exposure: bigint;
  bump: number;
}
export interface CreditLineAccount {
  market: PublicKey;
  buyer: PublicKey;
  group: PublicKey;
  limit: bigint;
  exposure: bigint;
  state: LineStateName;
  overrideExpiry: bigint;
  baseLimit: bigint;
  bump: number;
}
export interface SeriesAccount {
  market: PublicKey;
  seriesId: number;
  state: SeriesStateName;
  tenorSecs: bigint;
  graceSecs: bigint;
  activatedTs: bigint;
  dueTs: bigint;
  saleCutoffTs: bigint;
  discBps: number;
  couponBps: number;
  minSubBps: number;
  seniorMint: PublicKey;
  vault: PublicKey;
  juniorDeposited: bigint;
  seniorSubscribed: bigint;
  totalAdvanced: bigint;
  totalRepaid: bigint;
  committedAdvance: bigint;
  openCount: number;
  couponCap: bigint;
  seniorPoolTotal: bigint;
  seniorPoolRem: bigint;
  juniorPayout: bigint;
  juniorLoss: bigint;
  seniorShortfall: bigint;
  bump: number;
}
export interface ReceivableAccount {
  series: PublicKey;
  lotId: number;
  buyer: PublicKey;
  line: PublicKey;
  faceAmount: bigint;
  advanceAmount: bigint;
  feeAmount: bigint;
  paid: bigint;
  status: ReceivableStatusName;
  speciesCode: number;
  weightKg: number;
  unitPrice: number;
  createdTs: bigint;
  bump: number;
}

const ACCOUNT_IDL_NAMES = {
  market: "market",
  creditGroup: "creditGroup",
  creditLine: "creditLine",
  series: "series",
  receivable: "receivable",
} as const;
type AccountKind = keyof typeof ACCOUNT_IDL_NAMES;

/** Anchor 디코드 결과(BN / {variant:{}})를 bigint / 소문자 문자열로 정규화 */
function normalize(raw: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (BN.isBN(v)) out[k] = BigInt((v as BN).toString());
    else if (v instanceof PublicKey) out[k] = v;
    else if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && typeof Object.values(v)[0] === "object") {
      out[k] = Object.keys(v)[0].toLowerCase();
    } else out[k] = v;
  }
  return out;
}

/** 디코드된 계정을 JSON 친화 형태로 (bigint→string, PublicKey→base58) */
export function toPlain<T extends object>(acc: T): Record<string, string | number | boolean> {
  return JSON.parse(JSON.stringify(acc, jsonReplacer));
}

// ───────────────────────────── 읽기 전용 지갑 ─────────────────────────────

class ReadonlyWallet {
  constructor(public readonly publicKey: PublicKey) {}
  async signTransaction<T>(tx: T): Promise<T> {
    return tx;
  }
  async signAllTransactions<T>(txs: T[]): Promise<T[]> {
    return txs;
  }
}

// ───────────────────────────── 클라이언트 ─────────────────────────────

export interface ClientOptions {
  idl?: Idl;
  idlPath?: string;
  /** IDL의 address 대신 강제할 program id (배포 주소가 다를 때) */
  programId?: PublicKey;
  commitment?: Commitment;
}

export class SaebyeokClient {
  readonly connection: Connection;
  readonly program: Program<Idl>;
  readonly programId: PublicKey;
  readonly idl: Idl;

  constructor(connection: Connection, opts: ClientOptions = {}) {
    this.connection = connection;
    const idl = opts.idl ?? loadIdl(opts.idlPath);
    const effective: Idl = opts.programId ? { ...idl, address: opts.programId.toBase58() } : idl;
    this.idl = effective;
    const provider = new AnchorProvider(
      connection,
      new ReadonlyWallet(Keypair.generate().publicKey) as any,
      { commitment: opts.commitment ?? "confirmed" } as ConfirmOptions,
    );
    this.program = new Program(effective, provider);
    this.programId = this.program.programId;
  }

  // ── PDA 바인딩 ──
  market(operator: PublicKey, seedTag: string) {
    return marketPda(this.programId, operator, seedTag);
  }
  group(market: PublicKey, groupId: number) {
    return groupPda(this.programId, market, groupId);
  }
  line(market: PublicKey, buyer: PublicKey) {
    return linePda(this.programId, market, buyer);
  }
  series(market: PublicKey, seriesId: number) {
    return seriesPda(this.programId, market, seriesId);
  }
  seniorMint(series: PublicKey) {
    return seniorMintPda(this.programId, series);
  }
  vault(series: PublicKey) {
    return vaultPda(this.programId, series);
  }
  receivable(series: PublicKey, lotId: number) {
    return receivablePda(this.programId, series, lotId);
  }

  private get m(): any {
    return this.program.methods as any;
  }

  // ── 디코더 ──
  decode<K extends AccountKind>(kind: K, data: Buffer): any {
    const raw = this.program.coder.accounts.decode(ACCOUNT_IDL_NAMES[kind], data);
    return normalize(raw);
  }
  decodeMarket(data: Buffer): MarketAccount {
    return this.decode("market", data) as MarketAccount;
  }
  decodeGroup(data: Buffer): CreditGroupAccount {
    return this.decode("creditGroup", data) as CreditGroupAccount;
  }
  decodeLine(data: Buffer): CreditLineAccount {
    return this.decode("creditLine", data) as CreditLineAccount;
  }
  decodeSeries(data: Buffer): SeriesAccount {
    return this.decode("series", data) as SeriesAccount;
  }
  decodeReceivable(data: Buffer): ReceivableAccount {
    return this.decode("receivable", data) as ReceivableAccount;
  }

  private async fetchRaw(addr: PublicKey, commitment?: Commitment): Promise<Buffer | null> {
    const info = await this.connection.getAccountInfo(addr, commitment ?? "confirmed");
    if (!info) return null;
    if (!info.owner.equals(this.programId)) {
      throw new Error(`account ${addr.toBase58()} not owned by program (owner=${info.owner.toBase58()})`);
    }
    return info.data;
  }
  async fetchMarket(addr: PublicKey, c?: Commitment): Promise<MarketAccount | null> {
    const d = await this.fetchRaw(addr, c);
    return d ? this.decodeMarket(d) : null;
  }
  async fetchGroup(addr: PublicKey, c?: Commitment): Promise<CreditGroupAccount | null> {
    const d = await this.fetchRaw(addr, c);
    return d ? this.decodeGroup(d) : null;
  }
  async fetchLine(addr: PublicKey, c?: Commitment): Promise<CreditLineAccount | null> {
    const d = await this.fetchRaw(addr, c);
    return d ? this.decodeLine(d) : null;
  }
  async fetchSeries(addr: PublicKey, c?: Commitment): Promise<SeriesAccount | null> {
    const d = await this.fetchRaw(addr, c);
    return d ? this.decodeSeries(d) : null;
  }
  async fetchReceivable(addr: PublicKey, c?: Commitment): Promise<ReceivableAccount | null> {
    const d = await this.fetchRaw(addr, c);
    return d ? this.decodeReceivable(d) : null;
  }

  // ───────────────────────── instruction 빌더 ─────────────────────────

  async initMarketIx(p: {
    operator: PublicKey;
    seedTag: string;
    totalLimit: bigint;
    maxLineCap: bigint;
    settlementMint: PublicKey;
    operatorTreasury: PublicKey;
    auctioneer: PublicKey;
    liquidator: PublicKey;
  }): Promise<TransactionInstruction> {
    return this.m
      .initMarket(p.seedTag, bn(p.totalLimit), bn(p.maxLineCap))
      .accountsStrict({
        operator: p.operator,
        market: this.market(p.operator, p.seedTag),
        settlementMint: p.settlementMint,
        operatorTreasury: p.operatorTreasury,
        auctioneer: p.auctioneer,
        liquidator: p.liquidator,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  async openGroupIx(p: { operator: PublicKey; market: PublicKey; groupId: number; limit: bigint }) {
    return this.m
      .openGroup(p.groupId, bn(p.limit))
      .accountsStrict({
        operator: p.operator,
        market: p.market,
        group: this.group(p.market, p.groupId),
        systemProgram: SystemProgram.programId,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async openLineIx(p: { operator: PublicKey; market: PublicKey; group: PublicKey; buyer: PublicKey; limit: bigint }) {
    return this.m
      .openLine(bn(p.limit))
      .accountsStrict({
        operator: p.operator,
        market: p.market,
        group: p.group,
        buyer: p.buyer,
        line: this.line(p.market, p.buyer),
        systemProgram: SystemProgram.programId,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async openSeriesIx(p: {
    operator: PublicKey;
    market: PublicKey;
    settlementMint: PublicKey;
    seriesId: number;
    tenorSecs: bigint | number;
    graceSecs: bigint | number;
    discBps: number;
    couponBps: number;
    minSubBps: number;
  }) {
    const series = this.series(p.market, p.seriesId);
    return this.m
      .openSeries(p.seriesId, bn(BigInt(p.tenorSecs)), bn(BigInt(p.graceSecs)), p.discBps, p.couponBps, p.minSubBps)
      .accountsStrict({
        operator: p.operator,
        market: p.market,
        series,
        settlementMint: p.settlementMint,
        seniorMint: this.seniorMint(series),
        vault: this.vault(series),
        tokenProgram: TOKEN_2022_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async depositJuniorIx(p: {
    operator: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    operatorTreasury: PublicKey;
    amount: bigint;
  }) {
    return this.m
      .depositJunior(bn(p.amount))
      .accountsStrict({
        operator: p.operator,
        market: p.market,
        series: p.series,
        settlementMint: p.settlementMint,
        vault: this.vault(p.series),
        operatorTreasury: p.operatorTreasury,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  /** [ATA(idempotent, srToken) 생성, subscribe_senior] */
  async subscribeSeniorIxs(p: {
    investor: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    amount: bigint;
    investorDkrw?: PublicKey;
  }): Promise<TransactionInstruction[]> {
    const seniorMint = this.seniorMint(p.series);
    const investorSenior = ata2022(seniorMint, p.investor);
    const ix = await this.m
      .subscribeSenior(bn(p.amount))
      .accountsStrict({
        investor: p.investor,
        market: p.market,
        series: p.series,
        settlementMint: p.settlementMint,
        seniorMint,
        vault: this.vault(p.series),
        investorDkrw: p.investorDkrw ?? ata2022(p.settlementMint, p.investor),
        investorSenior,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .instruction();
    return [createAta2022Ix(p.investor, seniorMint, p.investor), ix];
  }

  async activateSeriesIx(p: { operator: PublicKey; market: PublicKey; series: PublicKey; saleCutoffOffsetSecs: bigint | number }) {
    return this.m
      .activateSeries(bn(BigInt(p.saleCutoffOffsetSecs)))
      .accountsStrict({ operator: p.operator, market: p.market, series: p.series })
      .instruction() as Promise<TransactionInstruction>;
  }

  /**
   * record_sale — auctioneer + buyer 공동서명.
   * `line`을 명시하면 buyer와 무관한 라인을 넘길 수 있다 (R3 BuyerMismatch 증빙용).
   */
  async recordSaleIx(p: {
    auctioneer: PublicKey;
    buyer: PublicKey;
    market: PublicKey;
    group: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    operatorTreasury: PublicKey;
    lotId: number;
    faceAmount: bigint;
    speciesCode: number;
    weightKg: number;
    unitPrice: number;
    line?: PublicKey;
  }) {
    return this.m
      .recordSale(p.lotId, bn(p.faceAmount), p.speciesCode, p.weightKg, p.unitPrice)
      .accountsStrict({
        auctioneer: p.auctioneer,
        buyer: p.buyer,
        market: p.market,
        group: p.group,
        line: p.line ?? this.line(p.market, p.buyer),
        series: p.series,
        receivable: this.receivable(p.series, p.lotId),
        settlementMint: p.settlementMint,
        vault: this.vault(p.series),
        operatorTreasury: p.operatorTreasury,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async repayIx(p: {
    buyer: PublicKey;
    market: PublicKey;
    series: PublicKey;
    receivable: PublicKey;
    line: PublicKey;
    group: PublicKey;
    settlementMint: PublicKey;
    amount: bigint;
    buyerDkrw?: PublicKey;
  }) {
    return this.m
      .repay(bn(p.amount))
      .accountsStrict({
        buyer: p.buyer,
        market: p.market,
        series: p.series,
        receivable: p.receivable,
        line: p.line,
        group: p.group,
        settlementMint: p.settlementMint,
        vault: this.vault(p.series),
        buyerDkrw: p.buyerDkrw ?? ata2022(p.settlementMint, p.buyer),
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async markDefaultIx(p: { liquidator: PublicKey; market: PublicKey; series: PublicKey; receivable: PublicKey; line: PublicKey }) {
    return this.m
      .markDefault()
      .accountsStrict({
        liquidator: p.liquidator,
        market: p.market,
        series: p.series,
        receivable: p.receivable,
        line: p.line,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async overrideLimitIx(p: {
    operator: PublicKey;
    market: PublicKey;
    line: PublicKey;
    newLimit: bigint;
    expiryTs: bigint | number;
    reasonHash: Uint8Array | number[];
  }) {
    const rh = Array.from(p.reasonHash);
    if (rh.length !== 32) throw new Error("reasonHash must be 32 bytes");
    return this.m
      .overrideLimit(bn(p.newLimit), bn(BigInt(p.expiryTs)), rh)
      .accountsStrict({ operator: p.operator, market: p.market, line: p.line })
      .instruction() as Promise<TransactionInstruction>;
  }

  async settleSeriesIx(p: {
    authority: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    operatorTreasury: PublicKey;
  }) {
    return this.m
      .settleSeries()
      .accountsStrict({
        authority: p.authority,
        market: p.market,
        series: p.series,
        settlementMint: p.settlementMint,
        vault: this.vault(p.series),
        operatorTreasury: p.operatorTreasury,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async redeemSeniorIx(p: {
    investor: PublicKey;
    market: PublicKey;
    series: PublicKey;
    settlementMint: PublicKey;
    amount: bigint;
    investorSenior?: PublicKey;
    investorDkrw?: PublicKey;
  }) {
    const seniorMint = this.seniorMint(p.series);
    return this.m
      .redeemSenior(bn(p.amount))
      .accountsStrict({
        investor: p.investor,
        market: p.market,
        series: p.series,
        settlementMint: p.settlementMint,
        seniorMint,
        vault: this.vault(p.series),
        investorSenior: p.investorSenior ?? ata2022(seniorMint, p.investor),
        investorDkrw: p.investorDkrw ?? ata2022(p.settlementMint, p.investor),
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .instruction() as Promise<TransactionInstruction>;
  }

  async writeOffReceivableIx(p: {
    authority: PublicKey;
    market: PublicKey;
    series: PublicKey;
    receivable: PublicKey;
    line: PublicKey;
    group: PublicKey;
  }) {
    return this.m
      .writeOffReceivable()
      .accountsStrict({
        authority: p.authority,
        market: p.market,
        series: p.series,
        receivable: p.receivable,
        line: p.line,
        group: p.group,
      })
      .instruction() as Promise<TransactionInstruction>;
  }
}

// ───────────────────────────── 전송 헬퍼 ─────────────────────────────

export interface TxResult {
  signature: string;
  err: unknown | null;
  customCode: number | null;
  slot?: number;
}

export interface SendOptions {
  skipPreflight?: boolean;
  commitment?: Commitment;
  /** fee payer (기본: signers[0]) */
  feePayer?: PublicKey;
}

/**
 * 트랜잭션 서명·전송·확인. 실패해도 throw하지 않고 err를 돌려준다.
 * signers 중복은 Transaction.sign 이 제거한다.
 */
export async function sendTx(
  connection: Connection,
  ixs: TransactionInstruction[],
  signers: Keypair[],
  opts: SendOptions = {},
): Promise<TxResult> {
  if (signers.length === 0) throw new Error("at least one signer required");
  const commitment = opts.commitment ?? "confirmed";
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash(commitment);
  const tx = new Transaction({
    feePayer: opts.feePayer ?? signers[0].publicKey,
    blockhash,
    lastValidBlockHeight,
  }).add(...ixs);
  tx.sign(...signers);
  const signature = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: opts.skipPreflight ?? false,
    preflightCommitment: commitment,
    maxRetries: 5,
  });
  // Poll getSignatureStatuses over HTTP instead of WebSocket confirmTransaction to avoid public Devnet WS 429
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const st = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
    const v = st.value[0];
    if (v) {
      const done =
        commitment === "finalized"
          ? v.confirmationStatus === "finalized"
          : v.confirmationStatus === "confirmed" || v.confirmationStatus === "finalized";
      if (done || v.err) {
        const err = v.err ?? null;
        return { signature, err, customCode: extractCustomCode(err), slot: v.slot };
      }
    }
    await sleep(1_200);
  }
  throw new Error(`confirm timeout for ${signature}`);
}

/** skipPreflight: true 로 전송 — 실패 tx도 온체인에 착지시킨다 (R1~R8 증빙) */
export function sendWithSkipPreflight(
  connection: Connection,
  ixs: TransactionInstruction[],
  signers: Keypair[],
  opts: Omit<SendOptions, "skipPreflight"> = {},
): Promise<TxResult> {
  return sendTx(connection, ixs, signers, { ...opts, skipPreflight: true });
}

/** 성공을 요구하는 전송 — 실패 시 로그와 함께 throw */
export async function sendOk(
  connection: Connection,
  label: string,
  ixs: TransactionInstruction[],
  signers: Keypair[],
  opts: SendOptions = {},
): Promise<string> {
  let res: TxResult;
  try {
    res = await sendTx(connection, ixs, signers, opts);
  } catch (e: any) {
    const logs = e?.logs ?? e?.transactionLogs;
    throw new Error(`[${label}] send failed: ${e?.message ?? e}${logs ? "\n" + logs.join("\n") : ""}`);
  }
  if (res.err) {
    const tx = await connection
      .getTransaction(res.signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 })
      .catch(() => null);
    const logs = tx?.meta?.logMessages?.join("\n") ?? "";
    const name = res.customCode != null ? errorName(res.customCode) : undefined;
    throw new Error(`[${label}] tx ${res.signature} failed: ${JSON.stringify(res.err)} ${name ?? ""}\n${logs}`);
  }
  return res.signature;
}

export function extractCustomCode(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const ie = (err as any).InstructionError;
  if (Array.isArray(ie) && ie.length === 2) {
    const d = ie[1];
    if (d && typeof d === "object" && "Custom" in d) return Number((d as any).Custom);
  }
  return null;
}
export function extractInstructionIndex(err: unknown): number | null {
  const ie = (err as any)?.InstructionError;
  return Array.isArray(ie) ? Number(ie[0]) : null;
}

export async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

/** getTransaction(finalized) 이 결과를 돌려줄 때까지 폴링 */
export async function waitFinalized(
  connection: Connection,
  signature: string,
  timeoutMs = 120_000,
): Promise<VersionedTransactionResponse> {
  const start = Date.now();
  for (;;) {
    const tx = await connection
      .getTransaction(signature, { commitment: "finalized", maxSupportedTransactionVersion: 0 })
      .catch(() => null);
    if (tx) return tx;
    if (Date.now() - start > timeoutMs) throw new Error(`not finalized within ${timeoutMs}ms: ${signature}`);
    await sleep(2_000);
  }
}

export interface TokenDelta {
  accountIndex: number;
  account: string;
  mint: string;
  owner?: string;
  pre: string;
  post: string;
  delta: string;
}

function txAccountKeys(tx: VersionedTransactionResponse): PublicKey[] {
  const msg: any = tx.transaction.message;
  const statics: PublicKey[] = typeof msg.getAccountKeys === "function"
    ? msg.getAccountKeys({ accountKeysFromLookups: tx.meta?.loadedAddresses }).staticAccountKeys.concat(
        tx.meta?.loadedAddresses?.writable ?? [],
        tx.meta?.loadedAddresses?.readonly ?? [],
      )
    : msg.accountKeys;
  return statics;
}

/** pre/postTokenBalances 비교 — 실패 tx 의 토큰 델타 0 증빙 */
export function tokenDeltas(tx: VersionedTransactionResponse): { allZero: boolean; deltas: TokenDelta[] } {
  const keys = txAccountKeys(tx);
  const pre: TokenBalance[] = tx.meta?.preTokenBalances ?? [];
  const post: TokenBalance[] = tx.meta?.postTokenBalances ?? [];
  const idx = new Set<number>([...pre.map((b) => b.accountIndex), ...post.map((b) => b.accountIndex)]);
  const deltas: TokenDelta[] = [];
  let allZero = true;
  for (const i of [...idx].sort((a, b) => a - b)) {
    const a = pre.find((b) => b.accountIndex === i);
    const z = post.find((b) => b.accountIndex === i);
    const preAmt = BigInt(a?.uiTokenAmount.amount ?? "0");
    const postAmt = BigInt(z?.uiTokenAmount.amount ?? "0");
    if (preAmt !== postAmt || !a !== !z) allZero = false;
    deltas.push({
      accountIndex: i,
      account: keys[i]?.toBase58() ?? `#${i}`,
      mint: (a ?? z)!.mint,
      owner: (a ?? z)!.owner,
      pre: preAmt.toString(),
      post: postAmt.toString(),
      delta: (postAmt - preAmt).toString(),
    });
  }
  return { allZero, deltas };
}

/** fee payer(index 0)는 정확히 fee만 감소, 나머지 lamport 변화 0 */
export function lamportsOnlyFee(tx: VersionedTransactionResponse): boolean {
  const pre = tx.meta?.preBalances ?? [];
  const post = tx.meta?.postBalances ?? [];
  const fee = tx.meta?.fee ?? 0;
  if (pre.length !== post.length || pre.length === 0) return false;
  if (pre[0] - post[0] !== fee) return false;
  for (let i = 1; i < pre.length; i++) if (pre[i] !== post[i]) return false;
  return true;
}

/** Clock sysvar 의 unix_timestamp (온체인 now) */
export async function getChainTime(connection: Connection, commitment: Commitment = "confirmed"): Promise<bigint> {
  const info = await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY, commitment);
  if (!info) throw new Error("clock sysvar unavailable");
  // Clock { slot u64, epoch_start_timestamp i64, epoch u64, leader_schedule_epoch u64, unix_timestamp i64 }
  return info.data.readBigInt64LE(32);
}

/** 체인 시계가 target 을 넘을 때까지 대기 (strict=true면 > target) */
export async function waitUntilChainTime(
  connection: Connection,
  target: bigint,
  strict = true,
  log?: (msg: string) => void,
): Promise<bigint> {
  for (;;) {
    const now = await getChainTime(connection);
    if (strict ? now > target : now >= target) return now;
    log?.(`  ⏳ chain now=${now} → waiting for ${strict ? ">" : ">="} ${target} (${target - now}s)`);
    await sleep(Math.min(5_000, Math.max(1_000, Number(target - now) * 1_000)));
  }
}

export function explorerTx(sig: string, cluster = "devnet"): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=${cluster}`;
}
export function explorerAddr(addr: PublicKey | string, cluster = "devnet"): string {
  return `https://explorer.solana.com/address/${typeof addr === "string" ? addr : addr.toBase58()}?cluster=${cluster}`;
}

/** 32-byte reason hash (sha256 of utf8 text) */
export function reasonHash(text: string): number[] {
  return Array.from(createHash("sha256").update(text, "utf8").digest());
}
