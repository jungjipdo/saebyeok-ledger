import type { ProofTxRecord } from "./types";

/**
 * 4-step instant walkthrough built from the canonical Devnet proofs
 * (`guide-canonical-v1`, data/devnet-proofs.json).
 *
 * The fallback signatures below are the exact finalized Devnet signatures
 * recorded in data/devnet-proofs.json, so the walkthrough renders instantly
 * (zero network wait). When /api/proofs returns, live RPC status/slots replace
 * the fallbacks via `buildWalkthrough`.
 */

export interface WalkTx {
  label: string;
  signature: string;
  slot: number | null;
  verified: boolean;
}

export interface WalkStep {
  no: number;
  title: string;
  situation: string;
  result: string;
  tone: "pass" | "block" | "settle";
  code?: string;
  txs: WalkTx[];
  cta: string;
  render?: string;
  metrics: { label: string; value: string }[];
}

interface Fallback {
  label: string;
  match: (p: ProofTxRecord) => boolean;
  signature: string;
  slot: number;
}

const FB = {
  saleA: {
    label: "낙찰·선지급",
    match: (p: ProofTxRecord) =>
      Boolean(p.step?.includes("record_sale lot1")),
    signature:
      "rnm4VmsMFMMFVd2Czdam1SNx9MtSqcPwE9yvmYFvcH7r6zcLzQDjao7sHyPEkEJaVzZijTJBRf5ZDGknH5ZMpZ5",
    slot: 531076554,
  },
  r2: {
    label: "쪼개기 차단",
    match: (p: ProofTxRecord) => p.id === "R2",
    signature:
      "3W4iB83rsCoBs53r8AEZER7FdK3GDACzNmZDGpXZnHQ1XPM2hqTkpxgMFzfGYXUHcAyoJodtpgwb6TyFjNbi7n4A",
    slot: 531076581,
  },
  default: {
    label: "연체 확정",
    match: (p: ProofTxRecord) => Boolean(p.step?.includes("mark_default")),
    signature:
      "2rkqGqUvfGTC9sv84bbEATmZvvBMnQxTVqDV2byTaEeudQLYvcKYpePQZgRshoyfYtjmVuWdsQiM2ydrqMCZ2pVA",
    slot: 531076896,
  },
  r4: {
    label: "동결 계좌 차단",
    match: (p: ProofTxRecord) => p.id === "R4",
    signature:
      "4PL7aswDPPxBqMJo7jwCLMHepNo6sfGCvnhYwo1prCbghPmwkxMbmyzYMALBy45mXsU6j1rvJ9dMhE8J8qncinC6",
    slot: 531076904,
  },
  settle: {
    label: "워터폴 정산",
    match: (p: ProofTxRecord) => Boolean(p.step?.includes("settle_series")),
    signature:
      "2zbYhSBWBYjm8WBmXYUqQBbBwJuHSNM9deNLPFgR5Y12xy2hwkbqDUt1dK3iwWbkbTGi9nzuW9oa6bukgx43M93H",
    slot: 531076914,
  },
  redeem: {
    label: "선순위 상환",
    match: (p: ProofTxRecord) => Boolean(p.step?.includes("redeem_senior")),
    signature:
      "oWScaJCM2xFYxnsGEQX8cAXyKf4fGLxodnesnp67TbccPdAQHTYn35At6fxfwbpPQVqeQ6rKuy5RfFmrwf3w5YY",
    slot: 531076924,
  },
} satisfies Record<string, Fallback>;

function pick(all: ProofTxRecord[], fb: Fallback): WalkTx {
  const hit = all.find(fb.match);
  return {
    label: fb.label,
    signature: hit?.signature ?? fb.signature,
    slot: hit?.slot ?? fb.slot,
    verified: Boolean(hit?.rpcVerified),
  };
}

export interface WaterfallNumbers {
  juniorDepositKrw: number;
  juniorAbsorbedKrw: number;
  seniorPrincipalKrw: number;
  seniorCouponKrw: number;
  seniorRecoveredKrw: number;
  finalVaultBalance: number;
}

export const CANONICAL_WATERFALL: WaterfallNumbers = {
  juniorDepositKrw: 1_000,
  juniorAbsorbedKrw: 925,
  seniorPrincipalKrw: 3_000,
  seniorCouponKrw: 30,
  seniorRecoveredKrw: 3_030,
  finalVaultBalance: 0,
};

const n = (v: number) => v.toLocaleString("ko-KR");

export function buildWalkthrough(
  normalE2E: ProofTxRecord[],
  revertProofs: ProofTxRecord[],
  wf: WaterfallNumbers = CANONICAL_WATERFALL,
): WalkStep[] {
  const all = [...normalE2E, ...revertProofs];
  return [
    {
      no: 1,
      title: "새벽 위판 낙찰 승인",
      situation: "중도매인 A가 2,000 낙찰. 개인·연계·시장 3중 한도를 통과합니다.",
      result: "어선 당일 선지급 완료",
      tone: "pass",
      txs: [pick(all, FB.saleA)],
      cta: "다음: 쪼개기 한도 초과 시도 →",
      metrics: [
        { label: "낙찰", value: "2,000" },
        { label: "한도 판정", value: "3중 통과" },
        { label: "선지급", value: "당일" },
      ],
    },
    {
      no: 2,
      title: "동일 자금주 쪼개기 차단",
      situation:
        "개인 한도는 남았지만, 같은 자금주 합산 한도를 넘는 추가 매수를 시도합니다.",
      result: "0.4초 만에 자동 차단 · 자금 이동 0원",
      tone: "block",
      code: "GroupLimitExceeded",
      txs: [pick(all, FB.r2)],
      cta: "다음: 15일 만기 · 연체 계좌 동결 →",
      render: "/renders/gate-rings-3d.png",
      metrics: [
        { label: "차단 사유", value: "자금주 합산 초과" },
        { label: "판정 시간", value: "0.4초" },
        { label: "자금 이동", value: "0원" },
      ],
    },
    {
      no: 3,
      title: "연체 발생 및 즉시 동결",
      situation:
        "15일 만기에 미납이 생기면 중도매인 B 계좌가 즉시 동결됩니다.",
      result: "동결 계좌의 추가 경매 원천 차단",
      tone: "block",
      code: "LineFrozen",
      txs: [pick(all, FB.default), pick(all, FB.r4)],
      cta: "다음: 자동 정산 · 선순위 100% 회수 →",
      metrics: [
        { label: "만기", value: "15일" },
        { label: "계좌 상태", value: "동결" },
        { label: "추가 경매", value: "불가" },
      ],
    },
    {
      no: 4,
      title: "자동 워터폴 정산 마감",
      situation: `어시장 후순위(${n(wf.juniorDepositKrw)})가 손실 ${n(wf.juniorAbsorbedKrw)}을 먼저 흡수합니다.`,
      result: `기관 투자자 ${n(wf.seniorRecoveredKrw)} 100% 회수 · 금고 ${n(wf.finalVaultBalance)}원 마감`,
      tone: "settle",
      txs: [pick(all, FB.settle), pick(all, FB.redeem)],
      cta: "처음부터 다시 보기 ↺",
      render: "/renders/waterfall-prism-3d.png",
      metrics: [
        { label: "후순위 손실 흡수", value: n(wf.juniorAbsorbedKrw) },
        {
          label: "선순위 회수",
          value: `${n(wf.seniorRecoveredKrw)} (100%)`,
        },
        { label: "최종 금고", value: `${n(wf.finalVaultBalance)}원` },
      ],
    },
  ];
}

/** Short Korean scenario labels for R1–R8 (replaces long engineering titles). */
export const REVERT_LABEL_KO: Record<string, string> = {
  R1: "개인 한도 4억 초과",
  R2: "동일 자금주 쪼개기",
  R3: "다른 사람 명의 낙찰",
  R4: "연체 동결 계좌 경매",
  R5: "만기 전 연체 처리",
  R6: "회차 자금 초과 낙찰",
  R7: "미수금 초과 상환",
  R8: "정산 전 투자금 인출",
};
