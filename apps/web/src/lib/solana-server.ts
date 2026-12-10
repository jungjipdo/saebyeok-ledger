import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Connection, Keypair, PublicKey, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import { rawUnitsToDkrw, sanitizeUiError, TOKEN_DECIMALS } from "./format";
import type {
  AuditSignatureEntry,
  BcfmDataset,
  ChainStateResponse,
  DeploymentManifest,
  DevnetProofsManifest,
  OnChainCreditLine,
  OnChainGroup,
  OnChainMarket,
  OnChainReceivable,
  OnChainSeries,
  ProofTxRecord,
  RoleKeyInfo,
} from "./types";

const DEFAULT_DEVNET_RPC = "https://api.devnet.solana.com";
export const DEVNET_GENESIS_HASH =
  "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

export const ERROR_NAMES = [
  "LineLimitExceeded", // 6000
  "GroupLimitExceeded", // 6001
  "MarketLimitExceeded", // 6002
  "BuyerMismatch", // 6003
  "AuctioneerMismatch", // 6004
  "LineFrozen", // 6005
  "SeriesNotSettled", // 6006
  "NotYetDefaultable", // 6007
  "NotYetMature", // 6008
  "InvalidMint", // 6009
  "RepayExceedsOutstanding", // 6010
  "SeriesCapacityExceeded", // 6011
  "AlreadySettled", // 6012
  "ReceivablesOpen", // 6013
  "NotFundingPhase", // 6014
  "SeriesNotActive", // 6015
  "SeriesSettled", // 6016
  "VaultInvariant", // 6017
  "InsufficientSubordination", // 6018
  "DuplicateRoleKey", // 6019
  "OverrideCapExceeded", // 6020
  "SaleCutoffPassed", // 6021
  "NotOpenReceivable", // 6022
  "ZeroAmount", // 6023
  "MathOverflow", // 6024
  "InvalidGroup", // 6025
] as const;

export const RUNTIME_ROLE_ORDER = [
  "operator",
  "auctioneer",
  "liquidator",
  "buyerA",
  "buyerB",
  "investor",
] as const;

export const INFRA_ROLE_ORDER = ["faucet", "deploy"] as const;

const ROLE_LABELS: Record<string, { labelKo: string; description: string }> = {
  operator: {
    labelKo: "시장 운영자 (Operator)",
    description: "시장 초기화, 새벽 회차 개설, 활성화, 후순위 예치 및 한도 재량 조정",
  },
  auctioneer: {
    labelKo: "위판 경매사 (Auctioneer)",
    description: "새벽 위판 낙찰 기록 및 외상 채권 원장 발행",
  },
  liquidator: {
    labelKo: "청산 관리인 (Liquidator)",
    description: "만기, 유예 경과 미수 채권 부도 처리 및 회차 최종 정산",
  },
  buyerA: {
    labelKo: "중도매인 A (주 매수자)",
    description: "개인 한도 4억 범위 내 위판 낙찰 및 시험용 dKRW 상환",
  },
  buyerB: {
    labelKo: "중도매인 B (동일 자금주 연계)",
    description: "동일 자금주 연계 한도 합산 차단 검증 대상 중도매인",
  },
  investor: {
    labelKo: "선순위 기관투자자 (Investor)",
    description: "새벽 회차 선순위 유동성 청약 및 만기 원리금 회수",
  },
  faucet: {
    labelKo: "시험용 토큰 발행자 (Faucet)",
    description: "Devnet 시험용 원화 토큰(dKRW) 전용 발행 권한(운영자와 분리)",
  },
  deploy: {
    labelKo: "프로그램 배포자 (Deploy)",
    description: "온체인 프로그램 배포 전용 키(런타임 권한 없음)",
  },
};

export function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "data", "bcfm-real-2024-2025.json"))) {
    return cwd;
  }
  const parentTwo = path.resolve(/*turbopackIgnore: true*/ cwd, "../..");
  if (fs.existsSync(/*turbopackIgnore: true*/ path.join(parentTwo, "data", "bcfm-real-2024-2025.json"))) {
    return parentTwo;
  }
  return cwd;
}

export function readJsonIfExists<T>(absPath: string): T | null {
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ absPath)) return null;
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ absPath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function findDataFile(fileName: string): string | null {
  const localPath = path.join(process.cwd(), "data", fileName);
  if (fs.existsSync(localPath)) return localPath;
  const fallback = path.join(/*turbopackIgnore: true*/ resolveRepoRoot(), "data", fileName);
  if (fs.existsSync(/*turbopackIgnore: true*/ fallback)) return fallback;
  return null;
}

export function loadBcfmDataset(): BcfmDataset | null {
  const filePath = findDataFile("bcfm-real-2024-2025.json");
  return filePath ? readJsonIfExists<BcfmDataset>(filePath) : null;
}

export function loadRolesPublicJson(): Record<string, string> | null {
  const filePath = findDataFile("roles.public.json");
  return filePath ? readJsonIfExists<Record<string, string>>(filePath) : null;
}

interface RawE2EDeploymentJson {
  cluster?: string;
  rpc?: string;
  rpcUrl?: string;
  generatedAt?: string;
  deployedAt?: string;
  programId?: string;
  roles?: Record<string, string>;
  dkrwMint?: string;
  dkrwDecimals?: number;
  dkrw?: {
    mint?: string;
    decimals?: number;
  };
  consoleMarket?: {
    seedTag: string;
    marketAddress: string;
  };
  markets?: {
    console?: {
      seedTag?: string;
      market?: string;
    } | null;
  };
}

export function loadDeploymentManifest(): DeploymentManifest | null {
  const filePath = findDataFile("deployment.json");
  const raw = filePath ? readJsonIfExists<RawE2EDeploymentJson>(filePath) : null;

  if (raw?.programId) {
    const dkrwMint = raw.dkrw?.mint ?? raw.dkrwMint ?? "";
    if (dkrwMint) {
      return {
        cluster: raw.cluster ?? "devnet",
        rpcUrl:
          raw.rpcUrl ??
          raw.rpc ??
          process.env.SOLANA_RPC_URL ??
          DEFAULT_DEVNET_RPC,
        programId: raw.programId,
        dkrwMint,
        dkrwDecimals: raw.dkrw?.decimals ?? raw.dkrwDecimals ?? TOKEN_DECIMALS,
        deployedAt: raw.deployedAt ?? raw.generatedAt,
        roles: raw.roles,
        consoleMarket: raw.consoleMarket
          ? raw.consoleMarket
          : raw.markets?.console?.market
            ? {
                seedTag: raw.markets.console.seedTag ?? "console",
                marketAddress: raw.markets.console.market,
              }
            : undefined,
      };
    }
  }

  const envProgramId =
    process.env.PROGRAM_ID || process.env.NEXT_PUBLIC_PROGRAM_ID;
  const envMint =
    process.env.DKRW_MINT || process.env.NEXT_PUBLIC_DKRW_MINT;
  if (envProgramId && envMint) {
    return {
      cluster: "devnet",
      rpcUrl: process.env.SOLANA_RPC_URL || DEFAULT_DEVNET_RPC,
      programId: envProgramId,
      dkrwMint: envMint,
      dkrwDecimals: TOKEN_DECIMALS,
    };
  }
  return null;
}

interface RawNormalChainItem {
  market?: string;
  step: string;
  signature: string;
  slot?: number;
  blockTime?: number;
  finalized?: boolean;
  err?: unknown;
  explorer?: string;
}

interface RawRejectionItem {
  id: string;
  title: string;
  instruction?: string;
  expectedError: string;
  expectedCode?: number;
  signature: string;
  slot?: number;
  customCode?: number | null;
  customErrorName?: string | null;
  codeMatch?: boolean;
  tokenDeltaZero?: boolean;
  pass?: boolean;
}

interface RawE2EProofsJson {
  cluster?: string;
  generatedAt?: string;
  programId?: string;
  dkrwMint?: string;
  guideMarket?: string;
  guideSeries?: string;
  guideSeedTag?: string;
  normalE2E?: ProofTxRecord[];
  revertProofs?: ProofTxRecord[];
  normalChain?: RawNormalChainItem[];
  rejections?: RawRejectionItem[];
  waterfallSummary?: DevnetProofsManifest["waterfallSummary"];
  waterfall?: {
    J?: string;
    S?: string;
    A?: string;
    R?: string;
    couponCap?: string;
    cash?: string;
    seniorPool?: string;
    juniorPool?: string;
    juniorLoss?: string;
    seniorShortfall?: string;
    investorRecovered?: string;
  };
  finalState?: {
    vaultAmount?: string;
    seniorSupply?: string;
    seniorPoolRem?: string;
  };
}

function inferRoleFromStep(
  step: string,
  roles?: Record<string, string>,
): { role: string; signerPubkey?: string } {
  const s = step.toLowerCase();
  if (s.includes("record_sale")) {
    return { role: "auctioneer + buyer", signerPubkey: roles?.auctioneer };
  }
  if (s.includes("subscribe_senior") || s.includes("redeem_senior")) {
    return { role: "investor", signerPubkey: roles?.investor };
  }
  if (s.includes("repay") && s.includes("buyerb")) {
    return { role: "buyerB", signerPubkey: roles?.buyerB };
  }
  if (s.includes("repay")) {
    return { role: "buyerA", signerPubkey: roles?.buyerA };
  }
  if (s.includes("mark_default") || s.includes("liquidator")) {
    return { role: "liquidator", signerPubkey: roles?.liquidator };
  }
  return { role: "operator", signerPubkey: roles?.operator };
}

function baseUnitsStrToDkrw(v?: string): number | undefined {
  if (!v) return undefined;
  try {
    return rawUnitsToDkrw(BigInt(v));
  } catch {
    return undefined;
  }
}

export function loadDevnetProofs(): DevnetProofsManifest | null {
  const filePath = findDataFile("devnet-proofs.json");
  const raw = filePath ? readJsonIfExists<RawE2EProofsJson>(filePath) : null;
  if (!raw) return null;

  const manifest = loadDeploymentManifest();
  const roles = manifest?.roles ?? loadRolesPublicJson() ?? undefined;

  if (Array.isArray(raw.normalE2E) && Array.isArray(raw.revertProofs)) {
    return raw as unknown as DevnetProofsManifest;
  }

  const normalE2E: ProofTxRecord[] = (raw.normalChain ?? []).map((item, idx) => {
    const inferred = inferRoleFromStep(item.step, roles);
    return {
      id: `E2E-${idx + 1}`,
      category: "E2E",
      step: item.step,
      labelKo: `[${item.market ?? "market"}] ${item.step}`,
      role: inferred.role,
      signerPubkey: inferred.signerPubkey,
      signature: item.signature,
      slot: item.slot ?? null,
      confirmed: Boolean(item.finalized && item.err === null),
      confirmationStatus: item.finalized ? "finalized" : "confirmed",
      rpcVerified: false,
      rpcStatus: "UNVERIFIED",
    };
  });

  const revertProofs: ProofTxRecord[] = (raw.rejections ?? []).map((r) => ({
    id: r.id,
    category: "REVERT",
    step: r.instruction,
    labelKo: r.title,
    role: r.instruction === "mark_default" ? "liquidator" : undefined,
    signature: r.signature,
    expectedError: r.expectedError,
    expectedCode: r.expectedCode,
    actualError: r.customErrorName ?? undefined,
    actualCode: r.customCode ?? null,
    slot: r.slot ?? null,
    rpcVerified: false,
    rpcStatus: "UNVERIFIED",
  }));

  const settleTx = (raw.normalChain ?? []).find((x) =>
    x.step.includes("settle_series"),
  )?.signature;

  const actualGuideSeedTag =
    (raw.normalChain ?? []).find((x) => x.step.startsWith("guide:"))?.market ??
    raw.guideSeedTag ??
    "guide-canonical";

  const waterfallSummary = raw.waterfallSummary
    ? raw.waterfallSummary
    : raw.waterfall
      ? {
          seedTag: actualGuideSeedTag,
          settlementSignature: settleTx,
          juniorDepositKrw: baseUnitsStrToDkrw(raw.waterfall.J),
          seniorPrincipalKrw: baseUnitsStrToDkrw(raw.waterfall.S),
          seniorCouponKrw: baseUnitsStrToDkrw(raw.waterfall.couponCap),
          juniorAbsorbedKrw: baseUnitsStrToDkrw(raw.waterfall.juniorLoss),
          seniorRecoveredKrw: baseUnitsStrToDkrw(
            raw.waterfall.investorRecovered ?? raw.waterfall.seniorPool,
          ),
          finalVaultBalance: baseUnitsStrToDkrw(raw.finalState?.vaultAmount),
          finalSeniorSupply: baseUnitsStrToDkrw(raw.finalState?.seniorSupply),
        }
      : undefined;

  return {
    generatedAt: raw.generatedAt,
    cluster: raw.cluster ?? "devnet",
    programId: raw.programId,
    guideSeedTag: actualGuideSeedTag,
    guideSeries: raw.guideSeries,
    consoleSeedTag: "console",
    settlementTxSignature: settleTx,
    normalE2E,
    revertProofs,
    waterfallSummary,
  };
}

/**
 * Loads a role keypair strictly from `keys/{roleName}.json` or `process.env.ROLE_KEY_{UPPER}`.
 * Never falls back to a different role's key!
 */
export function loadRoleKeypair(roleName: string): Keypair | null {
  const envKey = process.env[`ROLE_KEY_${roleName.toUpperCase()}`];
  if (envKey) {
    try {
      const parsed = JSON.parse(envKey) as number[];
      if (Array.isArray(parsed) && parsed.length >= 32) {
        return Keypair.fromSecretKey(Uint8Array.from(parsed));
      }
    } catch {
      return null;
    }
  }

  const candidates = [
    path.join(process.cwd(), "keys", `${roleName}.json`),
    path.join(resolveRepoRoot(), "keys", `${roleName}.json`),
    path.resolve(/*turbopackIgnore: true*/ process.cwd(), "../..", "keys", `${roleName}.json`),
  ];
  for (const keyPath of candidates) {
    const arr = readJsonIfExists<number[]>(keyPath);
    if (arr && Array.isArray(arr) && arr.length >= 32) {
      try {
        return Keypair.fromSecretKey(Uint8Array.from(arr));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function loadRoleDirectory(
  manifest: DeploymentManifest | null,
): RoleKeyInfo[] {
  const publicRoles = loadRolesPublicJson();
  const ordered = [...RUNTIME_ROLE_ORDER, ...INFRA_ROLE_ORDER];
  const out: RoleKeyInfo[] = [];

  for (const role of ordered) {
    const meta = ROLE_LABELS[role] ?? { labelKo: role, description: "" };
    const pubkey =
      manifest?.roles?.[role] ??
      publicRoles?.[role] ??
      loadRoleKeypair(role)?.publicKey.toBase58();
    if (pubkey) {
      out.push({
        role,
        labelKo: meta.labelKo,
        pubkey,
        description: meta.description,
      });
    }
  }
  return out;
}

export function getRpcUrl(manifest?: DeploymentManifest | null): string {
  return (
    process.env.SOLANA_RPC_URL ||
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
    manifest?.rpcUrl ||
    DEFAULT_DEVNET_RPC
  );
}

export function createDevnetConnection(rpcUrl?: string): Connection {
  return new Connection(rpcUrl || getRpcUrl(), {
    commitment: "confirmed",
    confirmTransactionInitialTimeout: 25_000,
  });
}

function accountDiscriminator(name: string): Buffer {
  return crypto
    .createHash("sha256")
    .update(`account:${name}`)
    .digest()
    .subarray(0, 8);
}

class BorshReader {
  private offset = 0;
  constructor(private readonly buf: Buffer) {}

  get remaining(): number {
    return this.buf.length - this.offset;
  }

  readBytes(len: number): Buffer {
    if (this.offset + len > this.buf.length) {
      throw new Error("Buffer underflow");
    }
    const slice = this.buf.subarray(this.offset, this.offset + len);
    this.offset += len;
    return slice;
  }

  readU8(): number {
    const v = this.buf.readUInt8(this.offset);
    this.offset += 1;
    return v;
  }

  readU16(): number {
    const v = this.buf.readUInt16LE(this.offset);
    this.offset += 2;
    return v;
  }

  readU32(): number {
    const v = this.buf.readUInt32LE(this.offset);
    this.offset += 4;
    return v;
  }

  readU64BigInt(): bigint {
    const v = this.buf.readBigUInt64LE(this.offset);
    this.offset += 8;
    return v;
  }

  readI64Number(): number {
    const v = this.buf.readBigInt64LE(this.offset);
    this.offset += 8;
    return Number(v);
  }

  readPubkey(): string {
    return new PublicKey(this.readBytes(32)).toBase58();
  }

  readString(): string {
    const len = this.readU32();
    if (len === 0 || len > 32 || this.offset + len > this.buf.length) {
      throw new Error("Invalid string length");
    }
    return this.readBytes(len).toString("utf-8");
  }
}

const DISC_MARKET = accountDiscriminator("Market");
const DISC_GROUP = accountDiscriminator("CreditGroup");
const DISC_LINE = accountDiscriminator("CreditLine");
const DISC_SERIES = accountDiscriminator("Series");
const DISC_RECEIVABLE = accountDiscriminator("Receivable");

export function decodeMarketAccount(
  address: string,
  data: Buffer,
): OnChainMarket | null {
  try {
    if (data.length < 197) return null;
    if (!data.subarray(0, 8).equals(DISC_MARKET)) return null;
    const r = new BorshReader(data);
    r.readBytes(8);
    const operator = r.readPubkey();
    const operatorTreasury = r.readPubkey();
    const auctioneer = r.readPubkey();
    const liquidator = r.readPubkey();
    const settlementMint = r.readPubkey();
    const totalLimitKrw = rawUnitsToDkrw(r.readU64BigInt());
    const totalExposureKrw = rawUnitsToDkrw(r.readU64BigInt());
    const maxLineCapKrw = rawUnitsToDkrw(r.readU64BigInt());
    const seedTag = r.readString();
    if (r.remaining < 1) return null;
    const bump = r.readU8();

    return {
      address,
      operator,
      operatorTreasury,
      auctioneer,
      liquidator,
      settlementMint,
      totalLimitKrw,
      totalExposureKrw,
      maxLineCapKrw,
      seedTag,
      bump,
    };
  } catch {
    return null;
  }
}

export function decodeGroupAccount(
  address: string,
  data: Buffer,
): OnChainGroup | null {
  try {
    if (data.length !== 61) return null;
    if (!data.subarray(0, 8).equals(DISC_GROUP)) return null;
    const r = new BorshReader(data);
    r.readBytes(8);
    const market = r.readPubkey();
    const groupId = r.readU32();
    const limitKrw = rawUnitsToDkrw(r.readU64BigInt());
    const exposureKrw = rawUnitsToDkrw(r.readU64BigInt());
    const bump = r.readU8();
    return {
      address,
      market,
      groupId,
      limitKrw,
      exposureKrw,
      bump,
    };
  } catch {
    return null;
  }
}

/**
 * Exact 138-byte layout of `CreditLine` (lib.rs lines 1524-1534):
 * disc(8) + market(32) + buyer(32) + group(32) + limit(8) + exposure(8)
 * + state(1) + override_expiry(8) + base_limit(8) + bump(1) = 138 bytes
 */
export function decodeLineAccount(
  address: string,
  data: Buffer,
): OnChainCreditLine | null {
  try {
    if (data.length !== 138) return null;
    if (!data.subarray(0, 8).equals(DISC_LINE)) return null;
    const r = new BorshReader(data);
    r.readBytes(8);
    const market = r.readPubkey();
    const buyer = r.readPubkey();
    const group = r.readPubkey();
    const limitKrw = rawUnitsToDkrw(r.readU64BigInt());
    const exposureKrw = rawUnitsToDkrw(r.readU64BigInt());
    const stateByte = r.readU8();
    if (stateByte > 1) return null;
    const state = stateByte === 0 ? "Active" : "Frozen";
    const overrideExpiry = r.readI64Number();
    const baseLimitKrw = rawUnitsToDkrw(r.readU64BigInt());
    const bump = r.readU8();
    return {
      address,
      market,
      buyer,
      group,
      limitKrw,
      exposureKrw,
      state,
      overrideExpiry,
      baseLimitKrw,
      bump,
    };
  } catch {
    return null;
  }
}

export function decodeSeriesAccount(
  address: string,
  data: Buffer,
): OnChainSeries | null {
  try {
    if (data.length !== 248) return null;
    if (!data.subarray(0, 8).equals(DISC_SERIES)) return null;
    const r = new BorshReader(data);
    r.readBytes(8);
    const market = r.readPubkey();
    const seriesId = r.readU32();
    const stateByte = r.readU8();
    if (stateByte > 2) return null;
    const stateMap = ["Funding", "Active", "Settled"] as const;
    const stateKoMap = ["모집 중", "운용 중", "정산 완료"] as const;
    const tenorSecs = r.readI64Number();
    const graceSecs = r.readI64Number();
    const activatedTs = r.readI64Number();
    const dueTs = r.readI64Number();
    const saleCutoffTs = r.readI64Number();
    const discBps = r.readU16();
    const couponBps = r.readU16();
    const minSubBps = r.readU16();
    const seniorMint = r.readPubkey();
    const vault = r.readPubkey();
    const juniorDepositedKrw = rawUnitsToDkrw(r.readU64BigInt());
    const seniorSubscribedKrw = rawUnitsToDkrw(r.readU64BigInt());
    const totalAdvancedKrw = rawUnitsToDkrw(r.readU64BigInt());
    const totalRepaidKrw = rawUnitsToDkrw(r.readU64BigInt());
    const committedAdvanceKrw = rawUnitsToDkrw(r.readU64BigInt());
    const openCount = r.readU32();
    const couponCapKrw = rawUnitsToDkrw(r.readU64BigInt());
    const seniorPoolTotalKrw = rawUnitsToDkrw(r.readU64BigInt());
    const seniorPoolRemKrw = rawUnitsToDkrw(r.readU64BigInt());
    const juniorPayoutKrw = rawUnitsToDkrw(r.readU64BigInt());
    const juniorLossKrw = rawUnitsToDkrw(r.readU64BigInt());
    const seniorShortfallKrw = rawUnitsToDkrw(r.readU64BigInt());
    const bump = r.readU8();

    return {
      address,
      market,
      seriesId,
      state: stateMap[stateByte],
      stateKo: stateKoMap[stateByte],
      tenorSecs,
      graceSecs,
      activatedTs,
      dueTs,
      saleCutoffTs,
      discBps,
      couponBps,
      minSubBps,
      seniorMint,
      vault,
      juniorDepositedKrw,
      seniorSubscribedKrw,
      totalAdvancedKrw,
      totalRepaidKrw,
      committedAdvanceKrw,
      openCount,
      couponCapKrw,
      seniorPoolTotalKrw,
      seniorPoolRemKrw,
      juniorPayoutKrw,
      juniorLossKrw,
      seniorShortfallKrw,
      bump,
    };
  } catch {
    return null;
  }
}

export function decodeReceivableAccount(
  address: string,
  data: Buffer,
): OnChainReceivable | null {
  try {
    if (data.length !== 160) return null;
    if (!data.subarray(0, 8).equals(DISC_RECEIVABLE)) return null;
    const r = new BorshReader(data);
    r.readBytes(8);
    const series = r.readPubkey();
    const lotId = r.readU32();
    const buyer = r.readPubkey();
    const line = r.readPubkey();
    const faceAmountKrw = rawUnitsToDkrw(r.readU64BigInt());
    const advanceAmountKrw = rawUnitsToDkrw(r.readU64BigInt());
    const feeAmountKrw = rawUnitsToDkrw(r.readU64BigInt());
    const paidKrw = rawUnitsToDkrw(r.readU64BigInt());
    const statusByte = r.readU8();
    if (statusByte > 3) return null;
    const statusMap = ["Open", "Repaid", "Defaulted", "WrittenOff"] as const;
    const statusKoMap = ["상환 대기", "상환 완료", "부도 처리", "상각 완료"] as const;
    const speciesCode = r.readU16();
    const weightKg = r.readU32();
    const unitPrice = r.readU32();
    const createdTs = r.readI64Number();
    const bump = r.readU8();

    return {
      address,
      series,
      lotId,
      buyer,
      line,
      faceAmountKrw,
      advanceAmountKrw,
      feeAmountKrw,
      paidKrw,
      status: statusMap[statusByte],
      statusKo: statusKoMap[statusByte],
      speciesCode,
      weightKg,
      unitPrice,
      createdTs,
      bump,
    };
  } catch {
    return null;
  }
}

export function extractCustomErrorCode(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const ie = (err as Record<string, unknown>).InstructionError;
  if (Array.isArray(ie) && ie.length === 2) {
    const detail = ie[1];
    if (detail && typeof detail === "object" && "Custom" in detail) {
      return Number((detail as { Custom: number }).Custom);
    }
  }
  return null;
}

export interface SignatureVerificationDetail {
  confirmed: boolean;
  finalized: boolean;
  err: unknown | null;
  customCode: number | null;
  customErrorName: string | null;
  invokesProgram: boolean | null;
  tokenDeltaZero: boolean | null;
  lamportsOnlyFee: boolean | null;
  status: string;
  slot: number | null;
}

const FINALIZED_TX_CACHE = new Map<string, SignatureVerificationDetail>();
const CHAIN_STATE_CACHE = new Map<
  string,
  { cachedAtMs: number; state: ChainStateResponse }
>();
const CHAIN_CACHE_TTL_MS = 3_000;
const ALLOWED_MARKET_SEEDS = new Set(["console", "stage-v1"]);

export interface StageProofEntry {
  signature: string;
  slot: number;
  blockTime?: number | null;
  expectedError: string;
  expectedCode: number;
  customCode: number;
  tokenDeltaZero: boolean;
  lamportsOnlyFee?: boolean;
  explorer: string;
}

export interface StageProofsManifest {
  generatedAt?: string;
  cluster?: string;
  programId?: string;
  seedTag?: string;
  market?: string;
  seriesPda?: string;
  line17Pda?: string;
  line42Pda?: string;
  group1Pda?: string;
  rejections: {
    R2?: StageProofEntry;
    R1?: StageProofEntry;
  };
}

export function loadStageProofs(): StageProofsManifest | null {
  const filePath = findDataFile("stage-proofs.json");
  return filePath ? readJsonIfExists<StageProofsManifest>(filePath) : null;
}

function extractFailingIxIndex(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const ie = (err as Record<string, unknown>).InstructionError;
  return Array.isArray(ie) && ie.length >= 1 ? Number(ie[0]) : null;
}

function checkLamportsOnlyFee(
  preBalances: number[],
  postBalances: number[],
  fee: number,
): boolean {
  if (preBalances.length !== postBalances.length || preBalances.length === 0) {
    return false;
  }
  if (preBalances[0] - postBalances[0] !== fee) return false;
  for (let i = 1; i < preBalances.length; i += 1) {
    if (preBalances[i] !== postBalances[i]) return false;
  }
  return true;
}

export async function verifySignaturesOnDevnet(
  signatures: string[],
  rpcUrl?: string,
  inspectTxDetails = false,
  expectedProgramId?: string,
  detailCommitment: "finalized" | "confirmed" = "finalized",
): Promise<Record<string, SignatureVerificationDetail>> {
  const result: Record<string, SignatureVerificationDetail> = {};
  if (signatures.length === 0) return result;

  const missing: string[] = [];
  for (const sig of signatures) {
    const cacheKey = `${sig}::${expectedProgramId ?? ""}::${inspectTxDetails ? "1" : "0"}`;
    const cached = FINALIZED_TX_CACHE.get(cacheKey);
    if (cached && cached.finalized) {
      result[sig] = cached;
    } else {
      missing.push(sig);
    }
  }
  if (missing.length === 0) return result;

  const conn = createDevnetConnection(rpcUrl);
  const statusChunks: string[][] = [];
  for (let i = 0; i < missing.length; i += 100) {
    statusChunks.push(missing.slice(i, i + 100));
  }

  const statusMap = new Map<
    string,
    {
      slot: number;
      err: unknown | null;
      confirmationStatus?: string;
    } | null
  >();

  for (const chunk of statusChunks) {
    const res = await conn.getSignatureStatuses(chunk, {
      searchTransactionHistory: true,
    });
    for (let idx = 0; idx < chunk.length; idx += 1) {
      statusMap.set(chunk[idx], res.value[idx] ?? null);
    }
  }

  const txMap = new Map<string, Awaited<ReturnType<Connection["getTransaction"]>>>();
  if (inspectTxDetails || expectedProgramId) {
    const toFetch = missing.filter((sig) => statusMap.get(sig) !== null);
    // Gentle paced concurrency=2 getTransaction(finalized) avoids public Devnet batch-429 rejections
    for (let i = 0; i < toFetch.length; i += 2) {
      const pair = toFetch.slice(i, i + 2);
      const fetched = await Promise.all(
        pair.map(async (sig) => {
          for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
              const tx = await conn.getTransaction(sig, {
                commitment: detailCommitment,
                maxSupportedTransactionVersion: 0,
              });
              if (tx) return tx;
            } catch {
              // retry on transient 429
            }
            await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
          }
          return null;
        }),
      );
      for (let j = 0; j < pair.length; j += 1) {
        txMap.set(pair[j], fetched[j]);
      }
      if (i + 2 < toFetch.length) {
        await new Promise((r) => setTimeout(r, 220));
      }
    }
  }

  for (const sig of missing) {
    const val = statusMap.get(sig);
    if (!val) {
      result[sig] = {
        confirmed: false,
        finalized: false,
        err: null,
        customCode: null,
        customErrorName: null,
        invokesProgram: null,
        tokenDeltaZero: null,
        lamportsOnlyFee: null,
        status: "NOT_FOUND",
        slot: null,
      };
      continue;
    }

    const isFinalized = val.confirmationStatus === "finalized";
    let customCode = val.err ? extractCustomErrorCode(val.err) : null;
    let invokesProgram: boolean | null = null;
    let tokenDeltaZero: boolean | null = null;
    let lamportsOnlyFee: boolean | null = null;

    const tx = txMap.get(sig) ?? null;
    if (tx?.meta) {
      if (val.err && customCode === null) {
        customCode = extractCustomErrorCode(tx.meta.err ?? null);
      }

      if (expectedProgramId) {
        const msg = tx.transaction.message as unknown as {
          getAccountKeys?: (opts?: unknown) => {
            staticAccountKeys: PublicKey[];
            get?: (i: number) => PublicKey | undefined;
          };
          staticAccountKeys?: PublicKey[];
          compiledInstructions?: Array<{ programIdIndex: number }>;
        };
        const keysObj =
          typeof msg.getAccountKeys === "function"
            ? msg.getAccountKeys({
                accountKeysFromLookups: tx.meta.loadedAddresses,
              })
            : null;
        const staticKeys =
          keysObj?.staticAccountKeys ?? msg.staticAccountKeys ?? [];
        const compiled = msg.compiledInstructions ?? [];
        if (val.err) {
          // Strict: verify the FAILING instruction itself targets expectedProgramId
          const failIdx = extractFailingIxIndex(val.err);
          const failIx =
            failIdx !== null ? compiled[failIdx] : undefined;
          const failProg = failIx
            ? (keysObj?.get?.(failIx.programIdIndex) ??
                staticKeys[failIx.programIdIndex])
            : undefined;
          invokesProgram = failProg?.toBase58() === expectedProgramId;
        } else {
          invokesProgram = compiled.some((ix) => {
            const pk =
              keysObj?.get?.(ix.programIdIndex) ??
              staticKeys[ix.programIdIndex];
            return pk?.toBase58() === expectedProgramId;
          });
        }
      }

      const pre = tx.meta.preTokenBalances ?? [];
      const post = tx.meta.postTokenBalances ?? [];
      const indices = new Set<number>([
        ...pre.map((b) => b.accountIndex),
        ...post.map((b) => b.accountIndex),
      ]);
      let allZero = true;
      for (const accIdx of indices) {
        const a = pre.find((b) => b.accountIndex === accIdx);
        const z = post.find((b) => b.accountIndex === accIdx);
        const preAmt = BigInt(a?.uiTokenAmount?.amount ?? "0");
        const postAmt = BigInt(z?.uiTokenAmount?.amount ?? "0");
        if (preAmt !== postAmt || Boolean(a) !== Boolean(z)) {
          allZero = false;
          break;
        }
      }
      tokenDeltaZero = allZero;
      lamportsOnlyFee = checkLamportsOnlyFee(
        tx.meta.preBalances ?? [],
        tx.meta.postBalances ?? [],
        tx.meta.fee ?? 0,
      );
    }

    let entry: SignatureVerificationDetail;
    if (val.err) {
      const customErrorName =
        customCode !== null
          ? ERROR_NAMES[customCode - 6000] ?? `Custom(${customCode})`
          : null;
      entry = {
        confirmed: false,
        finalized: isFinalized,
        err: val.err,
        customCode,
        customErrorName,
        invokesProgram,
        tokenDeltaZero,
        lamportsOnlyFee,
        status: customErrorName
          ? `REVERTED (${customErrorName})`
          : "REVERTED",
        slot: val.slot,
      };
    } else {
      const isConfirmed =
        val.confirmationStatus === "confirmed" || isFinalized;
      entry = {
        confirmed: isConfirmed,
        finalized: isFinalized,
        err: null,
        customCode: null,
        customErrorName: null,
        invokesProgram,
        tokenDeltaZero,
        lamportsOnlyFee,
        status: val.confirmationStatus ?? "processed",
        slot: val.slot,
      };
    }

    result[sig] = entry;
    if (entry.finalized && (!inspectTxDetails || tx !== null)) {
      const cacheKey = `${sig}::${expectedProgramId ?? ""}::${inspectTxDetails ? "1" : "0"}`;
      FINALIZED_TX_CACHE.set(cacheKey, entry);
    }
  }

  return result;
}

/**
 * Verified Market resolver for allow-listed seeds (`console` or `stage-v1`).
 * Strictly derives `["market", operator, seedTag]`, checks owner == programId,
 * seedTag match, operator === operatorPubkey, and settlementMint === dkrwMint.
 */
export async function resolveVerifiedConsoleMarket(
  conn: Connection,
  manifest: DeploymentManifest,
  seedTag = "console",
): Promise<OnChainMarket | null> {
  const normalizedSeed = ALLOWED_MARKET_SEEDS.has(seedTag) ? seedTag : "console";
  const roles = loadRoleDirectory(manifest);
  const operatorPubkeyStr = roles.find((r) => r.role === "operator")?.pubkey;
  if (!operatorPubkeyStr) return null;

  const programId = new PublicKey(manifest.programId);
  const operatorPubkey = new PublicKey(operatorPubkeyStr);
  const [derivedMarket] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("market"),
      operatorPubkey.toBuffer(),
      Buffer.from(normalizedSeed, "utf-8"),
    ],
    programId,
  );

  const info = await conn.getAccountInfo(derivedMarket, "confirmed");
  if (!info?.data || !info.owner.equals(programId)) {
    return null;
  }

  const decoded = decodeMarketAccount(
    derivedMarket.toBase58(),
    Buffer.from(info.data),
  );
  if (!decoded) return null;
  if (decoded.seedTag !== normalizedSeed) return null;
  if (decoded.operator !== operatorPubkey.toBase58()) return null;
  if (decoded.settlementMint !== manifest.dkrwMint) return null;

  return decoded;
}

export async function fetchLiveConsoleChainState(
  seedTag = "console",
  bypassCache = false,
): Promise<ChainStateResponse> {
  const normalizedSeed = ALLOWED_MARKET_SEEDS.has(seedTag) ? seedTag : "console";
  if (!bypassCache) {
    const cached = CHAIN_STATE_CACHE.get(normalizedSeed);
    if (cached && Date.now() - cached.cachedAtMs < CHAIN_CACHE_TTL_MS) {
      return cached.state;
    }
  }

  const manifest = loadDeploymentManifest();
  const rpcUrl = getRpcUrl(manifest);
  const roles = loadRoleDirectory(manifest);
  const checkedAt = new Date().toISOString();

  const conn = createDevnetConnection(rpcUrl);

  let slot: number;
  let genesisHash: string;
  let chainNowTs: number | null = null;
  try {
    const [fetchedSlot, fetchedGenesis, clockInfo] = await Promise.race([
      Promise.all([
        conn.getSlot("confirmed"),
        conn.getGenesisHash(),
        conn.getAccountInfo(SYSVAR_CLOCK_PUBKEY, "confirmed"),
      ]),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Devnet RPC 응답 시간 초과 (8초)")), 8000),
      ),
    ]);
    slot = fetchedSlot;
    genesisHash = fetchedGenesis;
    if (clockInfo?.data && clockInfo.data.length >= 40) {
      chainNowTs = Number(clockInfo.data.readBigInt64LE(32));
    }
  } catch (err) {
    return {
      status: "RPC_ERROR",
      rpcUrl,
      rpcConnected: false,
      slot: null,
      chainNowTs: null,
      programId: manifest?.programId ?? null,
      dkrwMint: manifest?.dkrwMint ?? null,
      dkrwDecimals: manifest?.dkrwDecimals ?? TOKEN_DECIMALS,
      seedTag: normalizedSeed,
      market: null,
      groups: [],
      lines: [],
      series: [],
      receivables: [],
      roles,
      recentSignatures: [],
      error: sanitizeUiError(
        err instanceof Error
          ? err.message
          : "Solana Devnet RPC 연결에 실패했습니다.",
      ),
      checkedAt,
    };
  }

  if (genesisHash !== DEVNET_GENESIS_HASH) {
    return {
      status: "RPC_ERROR",
      rpcUrl,
      rpcConnected: false,
      slot,
      chainNowTs,
      programId: manifest?.programId ?? null,
      dkrwMint: manifest?.dkrwMint ?? null,
      dkrwDecimals: manifest?.dkrwDecimals ?? TOKEN_DECIMALS,
      seedTag: normalizedSeed,
      market: null,
      groups: [],
      lines: [],
      series: [],
      receivables: [],
      roles,
      recentSignatures: [],
      error:
        "연결된 RPC 노드의 제네시스 해시가 Solana Devnet과 일치하지 않습니다.",
      checkedAt,
    };
  }

  if (!manifest?.programId) {
    return {
      status: "PENDING_DEPLOY",
      rpcUrl,
      rpcConnected: true,
      slot,
      chainNowTs,
      programId: null,
      dkrwMint: null,
      dkrwDecimals: TOKEN_DECIMALS,
      seedTag: normalizedSeed,
      market: null,
      groups: [],
      lines: [],
      series: [],
      receivables: [],
      roles,
      recentSignatures: [],
      checkedAt,
    };
  }

  let programPubkey: PublicKey;
  try {
    programPubkey = new PublicKey(manifest.programId);
  } catch {
    return {
      status: "RPC_ERROR",
      rpcUrl,
      rpcConnected: true,
      slot,
      chainNowTs,
      programId: manifest.programId,
      dkrwMint: manifest.dkrwMint ?? null,
      dkrwDecimals: manifest.dkrwDecimals ?? TOKEN_DECIMALS,
      seedTag: normalizedSeed,
      market: null,
      groups: [],
      lines: [],
      series: [],
      receivables: [],
      roles,
      recentSignatures: [],
      error: "잘못된 프로그램 주소 형식입니다.",
      checkedAt,
    };
  }

  try {
    const market = await resolveVerifiedConsoleMarket(conn, manifest, normalizedSeed);
    if (!market) {
      return {
        status: "UNINITIALIZED",
        rpcUrl,
        rpcConnected: true,
        slot,
        chainNowTs,
        programId: manifest.programId,
        dkrwMint: manifest.dkrwMint ?? null,
        dkrwDecimals: manifest.dkrwDecimals ?? TOKEN_DECIMALS,
        seedTag: normalizedSeed,
        market: null,
        groups: [],
        lines: [],
        series: [],
        receivables: [],
        roles,
        recentSignatures: [],
        checkedAt,
      };
    }

    // Filtered RPC query: only accounts whose offset-8 field equals this Market PDA
    const marketOwnedAccounts = await conn.getProgramAccounts(programPubkey, {
      filters: [{ memcmp: { offset: 8, bytes: market.address } }],
    });

    const groups: OnChainGroup[] = [];
    const lines: OnChainCreditLine[] = [];
    const series: OnChainSeries[] = [];
    const effectiveNowTs = chainNowTs ?? Math.floor(Date.now() / 1000);

    for (const acc of marketOwnedAccounts) {
      const addr = acc.pubkey.toBase58();
      const buf = Buffer.from(acc.account.data);
      const g = decodeGroupAccount(addr, buf);
      if (g && g.market === market.address) {
        groups.push(g);
        continue;
      }
      const l = decodeLineAccount(addr, buf);
      if (l && l.market === market.address) {
        if (l.overrideExpiry > 0 && effectiveNowTs > l.overrideExpiry && l.baseLimitKrw > 0) {
          l.limitKrw = l.baseLimitKrw;
        }
        lines.push(l);
        continue;
      }
      const s = decodeSeriesAccount(addr, buf);
      if (s && s.market === market.address) {
        series.push(s);
      }
    }

    // Filtered RPC query for Receivables scoped per Series PDA (size=160, offset 8 = series)
    const receivableBatches = await Promise.all(
      series.map((s) =>
        conn.getProgramAccounts(programPubkey, {
          filters: [
            { dataSize: 160 },
            { memcmp: { offset: 8, bytes: s.address } },
          ],
        }),
      ),
    );
    const receivables: OnChainReceivable[] = [];
    for (const batch of receivableBatches) {
      for (const acc of batch) {
        const rec = decodeReceivableAccount(
          acc.pubkey.toBase58(),
          Buffer.from(acc.account.data),
        );
        if (rec) receivables.push(rec);
      }
    }

    const buyerAPubkey = roles.find((r) => r.role === "buyerA")?.pubkey ?? "";
    const buyerBPubkey = roles.find((r) => r.role === "buyerB")?.pubkey ?? "";
    const roleOrder = (buyer: string) =>
      buyer === buyerAPubkey ? 0 : buyer === buyerBPubkey ? 1 : 2;
    lines.sort((a, b) => {
      const diff = roleOrder(a.buyer) - roleOrder(b.buyer);
      return diff !== 0 ? diff : a.buyer.localeCompare(b.buyer);
    });

    groups.sort((a, b) => a.groupId - b.groupId);
    series.sort((a, b) => a.seriesId - b.seriesId);
    receivables.sort((a, b) => a.lotId - b.lotId);

    const rawSigs = await conn.getSignaturesForAddress(
      new PublicKey(market.address),
      { limit: 20 },
    );
    const recentSignatures: AuditSignatureEntry[] = rawSigs.map((s) => ({
      signature: s.signature,
      slot: s.slot,
      blockTime: s.blockTime ?? null,
      err: s.err ? JSON.stringify(s.err) : null,
      memo: s.memo ?? null,
    }));

    const out: ChainStateResponse = {
      status: "LIVE",
      rpcUrl,
      rpcConnected: true,
      slot,
      chainNowTs,
      programId: manifest.programId,
      dkrwMint: manifest.dkrwMint ?? null,
      dkrwDecimals: manifest.dkrwDecimals ?? TOKEN_DECIMALS,
      seedTag: normalizedSeed,
      market,
      groups,
      lines,
      series,
      receivables,
      roles,
      recentSignatures,
      checkedAt,
    };
    CHAIN_STATE_CACHE.set(normalizedSeed, { cachedAtMs: Date.now(), state: out });
    return out;
  } catch (err) {
    return {
      status: "RPC_ERROR",
      rpcUrl,
      rpcConnected: false,
      slot,
      chainNowTs,
      programId: manifest.programId,
      dkrwMint: manifest.dkrwMint ?? null,
      dkrwDecimals: manifest.dkrwDecimals ?? TOKEN_DECIMALS,
      seedTag: normalizedSeed,
      market: null,
      groups: [],
      lines: [],
      series: [],
      receivables: [],
      roles,
      recentSignatures: [],
      error: sanitizeUiError(
        err instanceof Error
          ? err.message
          : "온체인 계정 조회 중 RPC 오류가 발생했습니다.",
      ),
      checkedAt,
    };
  }
}
