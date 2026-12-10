/**
 * Copy + constants for the unified 새벽 demo (TripFit-style 6-step stage).
 * Plain Korean only: no unexplained industry jargon.
 */

export const STEP_COUNT = 6;

export interface StepCopy {
  no: number;
  /** Short tag for the progress pill tooltip. */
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
    body: "부산 어시장에서는 도매 상인이 생선을 외상으로 사고 15일 뒤에 갚습니다. 예전엔 남의 이름을 빌려 한도를 쪼개 쓰다 큰 사고가 났습니다.",
    cta: "정상 낙찰 먼저 해보기",
  },
  {
    no: 2,
    tag: "정상 낙찰",
    title: ["한도 안이면", "어선에 당일 입금"],
    body: "낙찰 버튼을 1초 길게 누르면 개인, 합산, 시장 전체 한도를 한 번에 검사합니다. 셋 다 통과하면 생선 대금이 그날 바로 어선에 들어갑니다.",
    cta: "이름 빌려 더 사보면?",
  },
  {
    no: 3,
    tag: "쪼개기 차단",
    title: ["이름 빌려 쪼개면?", "0원 차단"],
    body: "같은 돈줄로 묶인 다른 상인 이름으로 더 사려 하면, 솔라나 프로그램이 합산 한도를 넘는 순간 거래를 거절합니다. 돈은 1원도 움직이지 않습니다.",
    cta: "15일 뒤 정산과 투자자 보호 보기",
  },
  {
    no: 4,
    tag: "투자자 보호",
    title: ["15일 뒤 연체가 나도", "투자자 먼저"],
    body: "외상이 안 갚아지면 시장이 미리 맡겨 둔 안전 보증금이 손실을 먼저 떠안습니다. 투자자 원금과 약속한 이자는 그 다음 순서로 지켜집니다.",
    cta: "현장 한도와 증빙 실시간으로 보기",
  },
  {
    no: 5,
    tag: "실시간 원장",
    title: ["경매 현장", "실시간 원장"],
    body: "지금 솔라나 Devnet에 올라가 있는 실제 한도와, 규칙을 어기려다 거절된 8건의 기록입니다. 모든 줄은 누구나 Explorer에서 다시 확인할 수 있습니다.",
    cta: "요약 및 폰으로 열기 (QR)",
  },
  {
    no: 6,
    tag: "직접 해보기",
    title: ["Saebyeok", "직접 해보기"],
    body: "폰으로 QR을 찍으면 같은 데모가 앱처럼 열립니다. 공개 코드와 솔라나 프로그램도 바로 확인할 수 있습니다.",
    cta: "처음부터 다시 보기",
  },
];

/** Illustrative KRW limits (the on-chain console market uses its own scaled numbers). */
export const LIMITS = {
  personal: 400_000_000,
  group: 1_000_000_000,
  market: 8_800_000_000,
  /** Group usage before the split-purchase attempt in step 3. */
  groupUsedBeforeSplit: 920_000_000,
  splitAttempt: 100_000_000,
  /** B's own usage before the split attempt. */
  bPersonalUsed: 160_000_000,
  /** Market-wide usage already on the books at 04:30. */
  marketUsed: 3_150_000_000,
};

export const AMOUNT_PRESETS = [
  { label: "1,000만", value: 10_000_000 },
  { label: "2,000만", value: 20_000_000 },
  { label: "3,500만", value: 35_000_000 },
];

export const DEMO_URL = "https://saebyeok.web-three.net/demo";
export const REPO_URL = "https://github.com/jungjipdo/saebyeok-ledger";
export const FALLBACK_PROGRAM_ID = "6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG";

/** Revert proof plain-Korean labels (same ids as data/devnet-proofs.json). */
export const REVERT_PLAIN: Record<string, { title: string; code: string }> = {
  R1: { title: "개인 한도 4억 초과 구매", code: "LineLimitExceeded" },
  R2: { title: "이름 빌린 쪼개기 구매", code: "GroupLimitExceeded" },
  R3: { title: "다른 사람 명의로 낙찰", code: "BuyerMismatch" },
  R4: { title: "연체로 묶인 계좌로 구매", code: "LineFrozen" },
  R5: { title: "갚을 날 전에 연체 처리", code: "NotYetDefaultable" },
  R6: { title: "모은 투자금보다 큰 낙찰", code: "SeriesCapacityExceeded" },
  R7: { title: "갚을 돈보다 많이 상환", code: "RepayExceedsOutstanding" },
  R8: { title: "정산 전에 투자금 인출", code: "SeriesNotSettled" },
};

/** Known finalized Devnet signatures (data/devnet-proofs.json) for instant render. */
export const FALLBACK_REVERTS: Record<string, { signature: string; slot: number }> = {
  R2: {
    signature:
      "3W4iB83rsCoBs53r8AEZER7FdK3GDACzNmZDGpXZnHQ1XPM2hqTkpxgMFzfGYXUHcAyoJodtpgwb6TyFjNbi7n4A",
    slot: 531076581,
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
