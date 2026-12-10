import type { DevnetProofsManifest, ProofTxRecord } from "@/lib/types";

/**
 * Static copy and canonical Devnet fallbacks for the Pangram landing page.
 * Rule: no middle dots, no uppercase transforms, plain Korean.
 */

export const FALLBACK_PROGRAM_ID = "6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG";
export const REPO_URL = "https://github.com/jungjipdo/saebyeok-ledger";
export const DEMO_PUBLIC_URL = "https://saebyeok.web-three.net/demo";

export const NAV_LINKS = [
  { href: "#guards", label: "작동 방식" },
  { href: "#proofs", label: "실증 기록" },
  { href: "#market", label: "시장 데이터" },
  { href: "#faq", label: "질문" },
] as const;

export const HERO_METRICS = [
  { value: "20억 원", label: "2024년 6월 부산 어시장 미수 사고" },
  { value: "0원", label: "한도 초과 시 실제 자금 이동" },
  { value: "22 / 22", label: "Solana Devnet 전 항목 통과" },
] as const;

export type BadgeTone = "blue" | "red" | "amber" | "mint";

export interface GuardCard {
  key: string;
  title: string;
  badge: string;
  tone: BadgeTone;
  metric: string;
  body: string;
  oneLiner: string;
  step: number;
  cta: string;
}

export const GUARDS: GuardCard[] = [
  {
    key: "line",
    title: "개인 한도",
    badge: "상인별 상한",
    tone: "blue",
    metric: "4억",
    body: "상인 한 명이 외상으로 살 수 있는 최대 한도를 낙찰 전에 막습니다.",
    oneLiner: "상인 한 명당 외상 상한을 낙찰 전에 검사합니다.",
    step: 2,
    cta: "2단계 보기",
  },
  {
    key: "group",
    title: "합산 한도",
    badge: "쪼개기 차단",
    tone: "red",
    metric: "0원",
    body: "같은 자금주로 묶인 다른 이름으로 쪼개 사도 합산 한도를 넘으면 거래를 거절합니다.",
    oneLiner: "다른 이름으로 나눠 사도 같은 돈줄이면 합쳐서 막습니다.",
    step: 3,
    cta: "3단계 보기",
  },
  {
    key: "market",
    title: "시장 총한도",
    badge: "전체 관리",
    tone: "amber",
    metric: "88억",
    body: "경매장 전체에 풀린 외상 총량을 실시간으로 묶어 연쇄 미수를 막습니다.",
    oneLiner: "경매장 전체 외상 총량을 실시간으로 묶어 둡니다.",
    step: 5,
    cta: "5단계 보기",
  },
  {
    key: "investor",
    title: "투자자 보호",
    badge: "100% 회수",
    tone: "mint",
    metric: "100%",
    body: "15일 뒤 연체가 나면 시장 보증금이 먼저 손실을 떠안고 투자자 원금을 지킵니다.",
    oneLiner: "연체가 나면 시장 보증금이 먼저 손실을 떠안습니다.",
    step: 4,
    cta: "4단계 보기",
  },
];

export const COMPARISON = [
  {
    key: "legacy",
    label: "기존 방식",
    tone: "rose" as const,
    steps: ["낙찰 시 제한 없음", "15일 뒤 연체 확인", "2024년 6월 약 20억 원 미수 발생"],
  },
  {
    key: "saebyeok",
    label: "Saebyeok",
    tone: "mint" as const,
    steps: ["낙찰 즉시 3중 한도 판정", "초과 거래 0원 차단", "어선 당일 입금, 보증금 우선 흡수"],
  },
];

export const COMPARISON_SPECS = [
  { value: "925 dKRW", label: "실증 보증금 손실 흡수" },
  { value: "3,030 dKRW", label: "투자자 원금과 이자 회수" },
  { value: "22 / 22", label: "전체 시나리오 통과" },
];

export interface ProofRow {
  key: string;
  title: string;
  badge: string;
  tone: BadgeTone;
  detail: string;
  signature: string;
  slot: number | null;
}

interface ProofFallback {
  key: string;
  title: string;
  badge: string;
  tone: BadgeTone;
  detail: string;
  match: (p: ProofTxRecord) => boolean;
  signature: string;
  slot: number;
}

const PROOF_FALLBACKS: ProofFallback[] = [
  {
    key: "sale",
    title: "정상 낙찰 승인",
    badge: "통과",
    tone: "mint",
    detail: "어선 당일 대금 지급",
    match: (p) => Boolean(p.step?.includes("record_sale lot1")),
    signature:
      "rnm4VmsMFMMFVd2Czdam1SNx9MtSqcPwE9yvmYFvcH7r6zcLzQDjao7sHyPEkEJaVzZijTJBRf5ZDGknH5ZMpZ5",
    slot: 531076554,
  },
  {
    key: "split",
    title: "이름 빌린 쪼개기 구매",
    badge: "0원 차단",
    tone: "red",
    detail: "GroupLimitExceeded",
    match: (p) => p.id === "R2",
    signature:
      "3W4iB83rsCoBs53r8AEZER7FdK3GDACzNmZDGpXZnHQ1XPM2hqTkpxgMFzfGYXUHcAyoJodtpgwb6TyFjNbi7n4A",
    slot: 531076581,
  },
  {
    key: "settle",
    title: "연체 시 투자자 전액 회수",
    badge: "100% 회수",
    tone: "blue",
    detail: "3,030 dKRW 회수",
    match: (p) => Boolean(p.step?.includes("settle_series")),
    signature:
      "2zbYhSBWBYjm8WBmXYUqQBbBwJuHSNM9deNLPFgR5Y12xy2hwkbqDUt1dK3iwWbkbTGi9nzuW9oa6bukgx43M93H",
    slot: 531076914,
  },
  {
    key: "frozen",
    title: "연체 동결 계좌 추가 구매",
    badge: "0원 차단",
    tone: "red",
    detail: "LineFrozen",
    match: (p) => p.id === "R4",
    signature:
      "4PL7aswDPPxBqMJo7jwCLMHepNo6sfGCvnhYwo1prCbghPmwkxMbmyzYMALBy45mXsU6j1rvJ9dMhE8J8qncinC6",
    slot: 531076904,
  },
];

/** Live proofs override the canonical fallbacks when present. */
export function buildProofRows(proofs: DevnetProofsManifest | null): ProofRow[] {
  const all = [...(proofs?.normalE2E ?? []), ...(proofs?.revertProofs ?? [])];
  return PROOF_FALLBACKS.map(({ match, ...fb }) => {
    const hit = all.find(match);
    return {
      ...fb,
      signature: hit?.signature || fb.signature,
      slot: hit?.slot ?? fb.slot,
    };
  });
}

export const FAQ = [
  {
    q: "어선 선주와 상인은 기존 방식과 무엇이 달라지나요?",
    a: "경매 방식과 순서는 그대로입니다. 다만 낙찰이 기록되는 순간 상인의 외상 한도가 자동으로 검사되고, 통과한 거래는 어선에 당일 대금이 먼저 지급됩니다. 한도를 넘는 거래는 기록되지 않아 15일 뒤 떼일 돈이 처음부터 생기지 않습니다.",
  },
  {
    q: "왜 솔라나 블록체인 위에서 한도를 검사하나요?",
    a: "한도 규칙이 누구도 몰래 고칠 수 없는 공개 원장에 올라가 있어야 경매장, 상인, 투자자가 같은 기록을 믿을 수 있습니다. 솔라나는 0.4초 안팎으로 기록이 확정되어 새벽 경매 속도를 늦추지 않습니다.",
  },
  {
    q: "연체가 발생하면 투자자 돈은 어떻게 보호되나요?",
    a: "경매장이 미리 넣어 둔 시장 보증금이 손실을 먼저 떠안습니다. 실증에서는 보증금이 925 dKRW 손실을 흡수했고 투자자는 원금과 이자 3,030 dKRW를 전액 돌려받았습니다.",
  },
  {
    q: "지갑이 없어도 라이브 데모를 체험할 수 있나요?",
    a: "네. 라이브 데모는 브라우저 안에서 바로 쓰는 데모 지갑을 제공합니다. 설치나 가입 없이 휴대폰이나 노트북에서 다섯 단계를 직접 눌러 볼 수 있습니다.",
  },
];
