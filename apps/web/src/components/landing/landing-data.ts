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
  { value: "20억 원", label: "부산 수산물 시장 외상 미수 위험 규모" },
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
    body: "해운대수산(가상 17번) 같은 개별 상인이 외상으로 살 수 있는 4억 원 상한을 낙찰 전에 막습니다.",
    oneLiner: "상인 한 명당 외상 상한을 낙찰 전에 검사합니다.",
    step: 2,
    cta: "2단계 보기",
  },
  {
    key: "group",
    title: "연계 합산 한도",
    badge: "쪼개기 차단",
    tone: "red",
    metric: "0원",
    body: "해운대수산(17번)과 남포유통(가상 42번)처럼 같은 자금주로 묶이면 이름을 바꿔도 합산 6억 원에서 거절합니다.",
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
    body: "경매장 전체 외상 총량을 88억 원으로 실시간 관리해 성어기 과열과 연쇄 미수를 막습니다.",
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
    body: "15일 뒤 연체가 나면 경매장 보증금이 먼저 손실을 떠안고 투자자 원금과 이자를 지킵니다.",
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
    steps: ["낙찰 시 외상 한도 검사 없음", "이름 빌린 중복 외상 누적", "15일 뒤 연체 시 대규모 미수 위험"],
  },
  {
    key: "saebyeok",
    label: "Saebyeok",
    tone: "mint" as const,
    steps: ["낙찰 즉시 3중 한도 판정", "초과 거래 0원 차단", "선주 선지급 1,970만 원, 보증금 우선 흡수"],
  },
];

export const COMPARISON_SPECS = [
  { value: "925 dKRW", label: "시뮬레이션 보증금 손실 흡수" },
  { value: "3,030 dKRW", label: "선순위 원금과 이자 회수" },
  { value: "22 / 22", label: "전체 Devnet 시나리오 통과" },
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
    title: "연계 한도 초과 쪼개기 차단",
    badge: "0원 차단",
    tone: "red",
    detail: "GroupLimitExceeded (6001)",
    match: (p) => p.id === "R2",
    signature:
      "21upLxMjn6tfXHy4VuU1dkXphWCJX81ggv1xsx5UWrL4RFUiDsBjjaWWXykHjo2wDL8xjPJDN5o6qhZMY5h3T4gM",
    slot: 531468862,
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
    a: "네. 라이브 데모는 브라우저 안에서 바로 쓰는 데모 지갑과 가상 사례(해운대수산 17번, 남포유통 42번, 태종호 선주)를 제공합니다. 설치나 가입 없이 휴대폰이나 노트북에서 다섯 단계를 직접 눌러 볼 수 있습니다.",
  },
  {
    q: "금융규제나 가상자산(토큰증권) 이슈는 어떻게 다루나요?",
    a: "새벽은 실물 어획물 위판대금 정산에 연결되는 15일 만기 사모 단기사채(토큰증권 1단계 구조 검토 중) 모델을 전제로 설계했습니다. 일반 가상자산이 아닌 B2B 매출채권 정산 장부로, 상용화 단계에서 자본시장법상 STO 규율 체계 안에서 금융당국 협의 및 인가 요건을 검토합니다.",
  },
  {
    q: "기존 전자어음(B2B 외상매출채권)과는 무엇이 다른가요?",
    a: "전자어음은 거래가 끝난 뒤 사후 발행되는 지급 수단이라 낙찰 현장에서 상인의 연계 한도와 쪼개기 시도를 즉시 막지 못합니다. 새벽은 낙찰 직전 3중 한도 게이트로 한도를 넘긴 부실 채권 발생 자체를 차단합니다.",
  },
  {
    q: "선주 원화 입금과 투자자 지분 토큰은 어떻게 연결되나요?",
    a: "온체인 장부는 한도 판정과 채권 원장 무결성을 담당하며, 태종호 선주가 받는 선지급 1,970만 원은 제휴 정산 계좌에서 원화로 당일 이체됩니다. 향후 투자자 지분(srToken)은 Token-2022 TransferHook과 연동해 적격 투자자 화이트리스트 내에서만 양도되도록 확장할 수 있습니다.",
  },
];
