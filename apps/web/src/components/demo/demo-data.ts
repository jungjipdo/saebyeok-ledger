import { SCENARIO_STEP_COUNT, STAGE_LIMITS } from "./scenario";

/**
 * Copy + constants for the unified Saebyeok demo (5-step stage).
 * Plain Korean only, zero middle dots (`·`), aligned 1:1 with `scenario.ts` and `stage-v1`.
 */

export const STEP_COUNT = SCENARIO_STEP_COUNT;

export interface StepCopy {
  no: number;
  tag: string;
  title: string[];
  body: string;
  cta: string;
}

export const STEP_COPY: StepCopy[] = [
  {
    no: 1,
    tag: "경매 시작",
    title: ["새벽 4시 30분,", "경매 시작"],
    body: "도매상이 생선을 외상으로 사고 15일 뒤에 갚는 부산 어시장입니다. 선주는 당일 정산받고, 외상 한도는 낙찰 순간 검사합니다.",
    cta: "첫 번째 낙찰 확인하기",
  },
  {
    no: 2,
    tag: "정상 낙찰",
    title: ["한도 안이면", "당일 바로 선지급"],
    body: "해운대수산(17번)이 고등어를 낙찰받습니다. 개인, 연계, 시장 한도를 모두 통과하면 할인 선지급금이 어시장 정산계정에 도착하고 선주에게 당일 이체됩니다.",
    cta: "다른 이름으로 더 사면?",
  },
  {
    no: 3,
    tag: "연계 한도 차단",
    title: ["42번 명의로 더 사면", "바로 거절"],
    body: "남포유통(42번) 혼자 한도는 2.6억으로 여유가 있지만, 17번과 합산 6억을 넘는 순간 솔라나 프로그램이 거래를 거절합니다. 토큰 이동은 0원입니다.",
    cta: "15일 뒤 연체 보호 보기",
  },
  {
    no: 4,
    tag: "투자자 보호",
    title: ["15일 뒤 연체돼도", "투자자 먼저 보호"],
    body: "만기일에 외상이 연체되면 경매장이 미리 예치한 보증금이 손실을 먼저 떠안습니다. 선지급 투자자 원금과 약속 이자는 다음 순서로 보호됩니다.",
    cta: "실제 원장과 영수증 보기",
  },
  {
    no: 5,
    tag: "실시간 원장",
    title: ["경매 현장", "실시간 원장"],
    body: "지금 Devnet에 올라간 실제 한도와 8건 거절 기록입니다. 아래 QR로 폰에서 바로 열거나 공개 코드를 확인할 수 있습니다.",
    cta: "처음부터 다시 보기",
  },
];

export const LIMITS = STAGE_LIMITS;

export const AMOUNT_PRESETS = [
  { label: "1,000만", value: 10_000_000 },
  { label: "2,000만", value: 20_000_000 },
  { label: "3,500만", value: 35_000_000 },
];

export const DEMO_URL = "https://saebyeok.web-three.net/demo";
export const REPO_URL = "https://github.com/jungjipdo/saebyeok-ledger";
export const FALLBACK_PROGRAM_ID = "6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG";

/** Revert proof plain-Korean labels (`devnet-proofs.json` honest mapping). */
export const REVERT_PLAIN: Record<string, { title: string; code: string }> = {
  R1: { title: "17번 한도(4억) 초과 주문", code: "LineLimitExceeded" },
  R2: { title: "연계 한도 초과 (단독/합산 6억 초과)", code: "GroupLimitExceeded" },
  R3: { title: "다른 사람 명의로 낙찰 시도", code: "BuyerMismatch" },
  R4: { title: "연체로 동결된 계좌 재주문", code: "LineFrozen" },
  R5: { title: "만기 전에 미리 연체 처리", code: "NotYetDefaultable" },
  R6: { title: "모인 투자금보다 큰 금액 낙찰", code: "SeriesCapacityExceeded" },
  R7: { title: "남은 외상보다 더 많이 상환", code: "RepayExceedsOutstanding" },
  R8: { title: "정산 전에 투자금 미리 출금", code: "SeriesNotSettled" },
};

/** Known finalized Devnet rejection signatures (from stage-proofs.json / devnet-proofs.json). */
export const FALLBACK_REVERTS: Record<string, { signature: string; slot: number }> = {
  R2: {
    signature:
      "21upLxMjn6tfXHy4VuU1dkXphWCJX81ggv1xsx5UWrL4RFUiDsBjjaWWXykHjo2wDL8xjPJDN5o6qhZMY5h3T4gM",
    slot: 531468862,
  },
  R1: {
    signature:
      "3tKu1XRs8kmdg9ayi3hdVGLAQ7JLtGidRWxzjEd7dgLeyygFumUdVi34kxivjw99gsvXw2eDRswL1WnzsVy784vW",
    slot: 531468870,
  },
  R4: {
    signature:
      "4PL7aswDPPxBqMJo7jwCLMHepNo6sfGCvnhYwo1prCbghPmwkxMbmyzYMALBy45mXsU6j1rvJ9dMhE8J8qncinC6",
    slot: 531076904,
  },
};

export const eok = (krw: number) => {
  const e = krw / 100_000_000;
  if (e >= 1) {
    const s = e.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
    return `${s}억`;
  }
  return `${Math.round(krw / 10_000).toLocaleString("ko-KR")}만`;
};

export const num = (v: number) => Math.round(v).toLocaleString("ko-KR");
