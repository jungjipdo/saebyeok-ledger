/**
 * Single source of truth for the Saebyeok 5-step demonstration scenario.
 * Shared across the `/` landing phone preview and `/demo` interactive experience.
 * Rule: zero middle dots (`·`), plain Korean, numbers synchronized 1:1 with `stage-v1` on Devnet.
 */

export const SCENARIO_STEP_COUNT = 5;

/** Two 5-step storylines: normal settlement, and over-limit block + default defense. */
export type ScenarioMode = "success" | "defense";

export const SCENARIO_MODES: ScenarioMode[] = ["success", "defense"];

export const SCENARIO_META: Record<ScenarioMode, { label: string; no: string }> = {
  success: { label: "정상 정산", no: "시나리오 1" },
  defense: { label: "초과 차단과 연체 방어", no: "시나리오 2" },
};

export function parseScenarioMode(raw: unknown): ScenarioMode {
  return raw === "defense" ? "defense" : "success";
}

export const SCENARIO_ACTORS = {
  noticeChip: "가상 사례",
  shipowner: "태종호 선주",
  broker17Name: "해운대수산",
  broker17Full: "해운대수산 17번",
  broker17No: "17번",
  broker42Name: "남포유통",
  broker42Full: "남포유통 42번",
  broker42No: "42번",
} as const;

export const STAGE_LIMITS = {
  personal: 400_000_000, // 4억
  group: 600_000_000, // 17번 + 42번 연계 한도 6억 (`stage-v1` group1 실값)
  market: 8_800_000_000, // 88억
  /** `stage-v1` pre-seeded exposure on 17번 (해운대수산) */
  broker17UsedBeforeSale: 360_000_000, // 3.6억
  /** `stage-v1` pre-seeded exposure on 42번 (남포유통) */
  broker42UsedBeforeSplit: 160_000_000, // 1.6억
  /** Group total on `stage-v1` before Step 3 attempt */
  groupUsedBeforeSplit: 520_000_000, // 5.2억 (3.6억 + 1.6억)
  /** Step 3 split purchase attempt on 42번 */
  splitAttempt: 100_000_000, // 1억 (42번 2.6억<=4억, 합산 6.2억>6억 -> 6001)
  /** Market-wide baseline exposure displayed alongside */
  marketUsedBase: 3_150_000_000, // 31.5억
  /** Step 2 discount rate (1.5%, same as `discBps = 150`) */
  discountBps: 150,
} as const;

export function calcNetAdvance(faceAmount: number, discBps = STAGE_LIMITS.discountBps): number {
  return Math.round(faceAmount - (faceAmount * discBps) / 10_000);
}

export const ROLE_LABEL_SHORT: Record<string, string> = {
  operator: "운영자",
  auctioneer: "경매사",
  liquidator: "청산인",
  buyerA: "중도매인 17번",
  buyerB: "중도매인 42번",
  investor: "투자자",
  faucet: "발행기",
};
