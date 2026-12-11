import { SCENARIO_STEP_COUNT, STAGE_LIMITS, type ScenarioMode } from "./scenario";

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

const STEP_START: StepCopy = {
  no: 1,
  tag: "경매 시작",
  title: ["새벽 4시 30분,", "경매 시작"],
  body: "외상으로 사고 15일 뒤 갚는 부산 어시장입니다. 새벽은 낙찰 순간 한도를 검사하고 선주에게 당일 지급합니다.",
  cta: "첫 번째 낙찰 확인하기",
};

export const STEP_COPY_BY_MODE: Record<ScenarioMode, StepCopy[]> = {
  success: [
    STEP_START,
    {
      no: 2,
      tag: "정상 낙찰",
      title: ["한도 안이면", "당일 바로 선지급"],
      body: "해운대수산 17번이 고등어를 낙찰받습니다. 개인, 연계, 시장 한도를 통과하면 할인 뒤 대금이 당일 지급됩니다.",
      cta: "15일 뒤 상환 보기",
    },
    {
      no: 3,
      tag: "만기 완납",
      title: ["15일 뒤 완납하면", "한도가 돌아옵니다"],
      body: "해운대수산 17번이 만기에 외상을 모두 갚습니다. 갚은 만큼 외상이 줄고 개인 한도가 그대로 복원됩니다.",
      cta: "투자자 수익 보기",
    },
    {
      no: 4,
      tag: "투자자 수익",
      title: ["정산이 끝나면", "투자자가 먼저 받습니다"],
      body: "회차가 정산되면 투자자는 원금과 이자를 받습니다. Devnet 실증 회차에서 투자자는 3,030 dKRW를 받았습니다.",
      cta: "정산 결과 보기",
    },
    {
      no: 5,
      tag: "정산 완료",
      title: ["이번 새벽 경매", "정산 완료"],
      body: "선주는 당일 지급을 받았고, 상인 한도는 다시 채워졌고, 투자자는 원금과 이자를 받았습니다.",
      cta: "연체 방어 시나리오 해보기",
    },
  ],
  defense: [
    STEP_START,
    {
      no: 2,
      tag: "쪼개기 차단",
      title: ["42번 명의로 더 사면", "바로 거절"],
      body: "남포유통 42번 혼자 한도는 여유가 있지만 17번과 합산 6억을 넘으면 거래가 거절됩니다. 자금 이동은 0원입니다.",
      cta: "15일 뒤 연체 보기",
    },
    {
      no: 3,
      tag: "연체 동결",
      title: ["15일 뒤 연체가 나면", "계좌가 멈춥니다"],
      body: "만기에 외상을 다 갚지 못하면 연체로 처리되고 그 계좌는 동결됩니다. 동결된 계좌로 다시 주문하면 바로 거절됩니다.",
      cta: "투자자 보호 보기",
    },
    {
      no: 4,
      tag: "투자자 보호",
      title: ["연체가 나도", "투자자 먼저 보호"],
      body: "연체 손실은 어시장 보증금이 먼저 부담합니다. 투자자 원금과 이자는 그다음 순서로 지켜집니다.",
      cta: "방어 결과 보기",
    },
    {
      no: 5,
      tag: "방어 완료",
      title: ["연체 상황에서도", "투자자 보호 완료"],
      body: "쪼개기 시도는 0원으로 막혔고, 연체 계좌는 동결됐고, 투자자는 보증금 덕분에 먼저 회수했습니다.",
      cta: "정상 정산 시나리오 해보기",
    },
  ],
};

/** Compatibility alias (scenario 1). */
export const STEP_COPY: StepCopy[] = STEP_COPY_BY_MODE.success;

/** Short tab labels per scenario (landing tabs, mobile step pills). */
export const STEP_TABS: Record<ScenarioMode, string[]> = {
  success: ["시작", "승인", "완납", "수익", "완료"],
  defense: ["시작", "차단", "동결", "보호", "완료"],
};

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
  R1: { title: "17번 개인 한도 4억 초과", code: "LineLimitExceeded" },
  R2: { title: "17번과 42번 합산 6억 초과", code: "GroupLimitExceeded" },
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
