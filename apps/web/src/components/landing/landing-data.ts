/**
 * Static copy for the Pangram landing page.
 * Rule: no middle dots, no uppercase transforms, plain Korean.
 */

export const FALLBACK_PROGRAM_ID = "6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG";
export const REPO_URL = "https://github.com/jungjipdo/saebyeok-ledger";
export const DEMO_PUBLIC_URL = "https://saebyeok.web-three.net/demo";

export const NAV_LINKS = [
  { href: "#guards", label: "핵심 가치" },
  { href: "#proofs", label: "작동 구조" },
  { href: "#market", label: "시장 데이터" },
  { href: "#faq", label: "질문" },
] as const;

export const HERO_METRICS = [
  { value: "20억 원", label: "부산 수산물 시장 외상 미수 위험 규모" },
  { value: "0원", label: "한도 초과 시 실제 자금 이동" },
  { value: "15일", label: "어시장 외상 정산 주기" },
] as const;

export interface GuardCard {
  key: string;
  tag: string;
  title: string;
  metric: string;
  body: string;
}

export const GUARDS: GuardCard[] = [
  {
    key: "payout",
    tag: "선주",
    title: "위판 당일 대금 수령",
    metric: "당일",
    body: "낙찰이 승인되면 대금을 그날 받습니다. 15일을 기다리지 않습니다.",
  },
  {
    key: "block",
    tag: "어시장",
    title: "한도 넘는 외상 차단",
    metric: "0원",
    body: "한도를 넘는 낙찰은 기록되지 않습니다. 명의를 나눠도 합산해서 막습니다.",
  },
  {
    key: "investor",
    tag: "투자자",
    title: "15일 뒤 투자자 먼저 상환",
    metric: "15일",
    body: "연체가 나면 어시장 보증금이 손실을 먼저 부담합니다.",
  },
  {
    key: "ledger",
    tag: "모두",
    title: "같은 장부, 공개 기록",
    metric: "공개",
    body: "낙찰, 상환, 연체, 정산이 원장 하나에 남고 누구나 확인합니다.",
  },
];

export const COMPARISON = [
  {
    key: "legacy",
    label: "기존 방식",
    steps: ["낙찰 때 한도 확인 없음", "명의를 나눈 외상이 쌓임", "15일 뒤 연체가 나서야 발견"],
  },
  {
    key: "saebyeok",
    label: "Saebyeok",
    steps: ["낙찰 순간 한도 검사", "초과 거래는 기록되지 않음", "선주 당일 지급, 15일 뒤 자동 정산"],
  },
];

export interface FlowStep {
  no: string;
  title: string;
  product: string;
  /** Plain text; identifiers wrapped in backticks render as <code>. */
  onchain: string[];
}

/** Grounded in programs/saebyeok_ledger/src/lib.rs (deposit_junior, subscribe_senior, record_sale, repay, mark_default, settle_series, redeem_senior). */
export const FLOW_STEPS: FlowStep[] = [
  {
    no: "01",
    title: "투자금과 보증금 예치",
    product: "어시장이 보증금을 넣고 투자자가 15일 회차에 청약합니다.",
    onchain: [
      "`deposit_junior`, `subscribe_senior` 실행",
      "Series 계정의 `junior_deposited`, `senior_subscribed` 증가, 투자자에게 `srToken` 1:1 발행",
      "회차 금고(vault PDA)에 dKRW 입금",
    ],
  },
  {
    no: "02",
    title: "낙찰 순간 한도 검사",
    product: "경매사와 상인이 함께 서명한 낙찰을 상인, 연계 그룹, 시장 순서로 검사합니다.",
    onchain: [
      "`record_sale` 실행",
      "초과 시 `LineLimitExceeded(6000)`, `GroupLimitExceeded(6001)`, `MarketLimitExceeded(6002)`로 거래 전체 실패",
      "실패한 거래는 계정 변화 없음",
    ],
  },
  {
    no: "03",
    title: "채권 기록과 당일 지급",
    product: "통과한 낙찰은 같은 거래 안에서 채권으로 기록되고 할인액을 뺀 대금이 바로 나갑니다.",
    onchain: [
      "Receivable 계정 생성(`face_amount`, `advance_amount`, Open)",
      "CreditLine, Group, Market의 exposure 증가",
      "금고에서 어시장 정산계정으로 이체",
    ],
  },
  {
    no: "04",
    title: "15일 뒤 상환과 정산",
    product: "상인이 갚으면 한도가 돌아오고, 못 갚으면 계좌가 동결됩니다. 정산은 투자자 몫부터 확정합니다.",
    onchain: [
      "`repay`로 `paid` 증가와 exposure 감소",
      "`mark_default`로 Receivable Defaulted, CreditLine Frozen",
      "`settle_series`가 `senior_pool_total`, `junior_loss` 기록",
      "`redeem_senior`로 지분 소각과 dKRW 지급",
    ],
  },
];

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
