export interface BcfmSourceMeta {
  title: string;
  portalUrl: string;
  downloadUrl: string;
  formulaNote: string;
  cleanRowCount: number;
  total2024Krw: number;
  total2025JanSepKrw: number;
}

export interface BcfmMonthlyPoint {
  month: string;
  totalKrw: number;
  weightKg: number;
  lots: number;
}

export interface BcfmSpeciesSummary {
  species: string;
  totalKrw: number;
  weightKg: number;
  lots: number;
}

export interface BcfmJuneLot {
  species: string;
  weightKg: number;
  unitPriceKrw: number;
  totalKrw: number;
}

export interface BcfmJuneDaily {
  date: string;
  totalKrw: number;
  weightKg: number;
  lots: BcfmJuneLot[];
}

export interface BcfmDataset {
  source: BcfmSourceMeta;
  monthly: BcfmMonthlyPoint[];
  speciesSummary: BcfmSpeciesSummary[];
  june2024Daily: BcfmJuneDaily[];
}

export interface RoleKeyInfo {
  role: string;
  labelKo: string;
  pubkey: string;
  description?: string;
}

export interface DeploymentManifest {
  cluster?: string;
  rpcUrl?: string;
  programId: string;
  dkrwMint: string;
  dkrwDecimals?: number;
  deployedAt?: string;
  deploySignature?: string;
  roles?: Record<string, string>;
  roleDetails?: RoleKeyInfo[];
  consoleMarket?: {
    seedTag: string;
    marketAddress: string;
  };
}

export interface ProofTxRecord {
  id: string;
  category: "E2E" | "REVERT";
  step?: string;
  labelKo: string;
  role?: string;
  signerPubkey?: string;
  signature: string;
  expectedError?: string;
  expectedCode?: number;
  actualError?: string;
  actualCode?: number | null;
  slot?: number | null;
  confirmed?: boolean;
  confirmationStatus?: string;
  rpcVerified: boolean;
  rpcStatus: string;
  notes?: string;
}

export interface DevnetProofsManifest {
  generatedAt?: string;
  cluster?: string;
  programId?: string;
  guideSeedTag?: string;
  guideSeries?: string;
  consoleSeedTag?: string;
  settlementTxSignature?: string;
  normalE2E: ProofTxRecord[];
  revertProofs: ProofTxRecord[];
  waterfallSummary?: {
    seedTag?: string;
    settlementSignature?: string;
    juniorDepositKrw?: number;
    seniorPrincipalKrw?: number;
    seniorCouponKrw?: number;
    defaultLossKrw?: number;
    juniorAbsorbedKrw?: number;
    seniorRecoveredKrw?: number;
    finalVaultBalance?: number;
    finalSeniorSupply?: number;
  };
}

export interface OnChainMarket {
  address: string;
  operator: string;
  operatorTreasury: string;
  auctioneer: string;
  liquidator: string;
  settlementMint: string;
  totalLimitKrw: number;
  totalExposureKrw: number;
  maxLineCapKrw: number;
  seedTag: string;
  bump: number;
}

export interface OnChainGroup {
  address: string;
  market: string;
  groupId: number;
  limitKrw: number;
  exposureKrw: number;
  bump: number;
}

export interface OnChainCreditLine {
  address: string;
  market: string;
  buyer: string;
  group: string;
  limitKrw: number;
  exposureKrw: number;
  state: "Active" | "Frozen";
  overrideExpiry: number;
  baseLimitKrw: number;
  bump: number;
}

export interface OnChainSeries {
  address: string;
  market: string;
  seriesId: number;
  state: "Funding" | "Active" | "Settled";
  stateKo: string;
  tenorSecs: number;
  graceSecs: number;
  activatedTs: number;
  dueTs: number;
  saleCutoffTs: number;
  discBps: number;
  couponBps: number;
  minSubBps: number;
  seniorMint: string;
  vault: string;
  juniorDepositedKrw: number;
  seniorSubscribedKrw: number;
  totalAdvancedKrw: number;
  totalRepaidKrw: number;
  committedAdvanceKrw: number;
  openCount: number;
  couponCapKrw: number;
  seniorPoolTotalKrw: number;
  seniorPoolRemKrw: number;
  juniorPayoutKrw: number;
  juniorLossKrw: number;
  seniorShortfallKrw: number;
  bump: number;
}

export interface OnChainReceivable {
  address: string;
  series: string;
  lotId: number;
  buyer: string;
  line: string;
  faceAmountKrw: number;
  advanceAmountKrw: number;
  feeAmountKrw: number;
  paidKrw: number;
  status: "Open" | "Repaid" | "Defaulted" | "WrittenOff";
  statusKo: string;
  speciesCode: number;
  weightKg: number;
  unitPrice: number;
  createdTs: number;
  bump: number;
}

export interface AuditSignatureEntry {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: string | null;
  memo?: string | null;
}

export interface ChainStateResponse {
  status: "LIVE" | "PENDING_DEPLOY" | "UNINITIALIZED" | "RPC_ERROR";
  rpcUrl: string;
  rpcConnected: boolean;
  slot: number | null;
  chainNowTs?: number | null;
  programId: string | null;
  dkrwMint: string | null;
  dkrwDecimals: number;
  seedTag: string;
  market: OnChainMarket | null;
  groups: OnChainGroup[];
  lines: OnChainCreditLine[];
  series: OnChainSeries[];
  receivables: OnChainReceivable[];
  roles: RoleKeyInfo[];
  recentSignatures: AuditSignatureEntry[];
  error?: string;
  checkedAt: string;
}

export interface GuideRunStep {
  stepNumber: number;
  id: string;
  titleKo: string;
  role: string;
  roleLabelKo: string;
  signerPubkey: string;
  signature: string;
  confirmationStatus: string;
  slot: number | null;
  explorerUrl: string;
  outcome: "CONFIRMED" | "EXPECTED_REVERT";
  detailKo: string;
  errorCode?: string;
  expectedCode?: number;
  actualCode?: number | null;
}

export interface GuideRunResponse {
  status: "COMPLETED" | "PHASE1_DONE" | "PENDING_DEPLOY" | "FAILED";
  phase?: "phase1" | "phase2" | "all";
  seedTag: string;
  tenorSecs: number;
  dueTs?: number;
  graceSecs?: number;
  programId?: string;
  startedAt: string;
  completedAt?: string;
  steps: GuideRunStep[];
  waterfall?: {
    seedTag?: string;
    settlementSignature?: string;
    juniorDepositKrw: number;
    seniorPrincipalKrw: number;
    seniorCouponKrw: number;
    defaultedExposureKrw: number;
    juniorPayoutKrw?: number;
    juniorAbsorbedKrw: number;
    seniorRecoveredKrw: number;
    finalVaultBalance: number;
    finalSeniorSupply?: number;
  };
  error?: string;
}
