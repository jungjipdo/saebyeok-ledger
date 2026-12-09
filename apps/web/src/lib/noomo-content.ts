export interface NoomoCaseItem {
  id: "auction" | "blocked" | "waterfall" | "terminal";
  sceneTitle: string;
  mainTag: string;
  tags: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: "/guide" | "/console" | "/mobile";
  mobileThumb: string;
}

export interface NoomoProofCard {
  id: string;
  tag: string;
  title: string;
  quote: string;
  metric: string;
  meta: string;
  tone: "normal" | "block";
}

export interface NoomoMilestone {
  id: string;
  headline: string;
  subline: string;
  detail: string;
}

export interface NoomoServiceItem {
  id: string;
  title: string;
  description: string;
}

export interface NoomoLaunchItem {
  id: string;
  label: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: "/guide" | "/console" | "/mobile";
}

export interface NoomoPageContent {
  heroTitleLines: [string, string, string];
  heroKicker: string;
  heroDescription: string;
  cases: [NoomoCaseItem, NoomoCaseItem, NoomoCaseItem, NoomoCaseItem];
  infoBlock: {
    mainText: string;
    mainDescription: string;
    rightDescription: string;
    col1Title: string;
    col1Lines: string[];
    col2Title: string;
    col2Lines: string[];
    col3Title: string;
    col3Lines: string[];
  };
  showreel: {
    videoSrc: string;
    caption: string;
  };
  proofsSection: {
    titleLines: [string, string];
    description: string;
    cards: [NoomoProofCard, NoomoProofCard, NoomoProofCard, NoomoProofCard];
  };
  milestonesSection: {
    title: string;
    description: string;
    items: [NoomoMilestone, NoomoMilestone, NoomoMilestone, NoomoMilestone];
  };
  servicesSection: {
    titleLines: string[];
    items: NoomoServiceItem[];
    hoverImages: string[];
  };
  insightsSection: {
    title: string;
    subtitle: string;
    revertsTitle: string;
    revertsDescription: string;
  };
  launchpad: {
    title: string;
    description: string;
    items: NoomoLaunchItem[];
  };
  footer: {
    brand: string;
    tagline: string;
    location: string;
    githubUrl: string;
    programId: string;
  };
}

export const NOOMO_CONTENT: NoomoPageContent = {
  heroTitleLines: ["04:30 BUSAN", "외상은", "한도까지만"],
  heroKicker: "새벽 · SAEBYEOK / TRACK 01 · BUSAN RWA",
  heroDescription:
    "연 3,800억 원이 거래되는 부산공동어시장에서 2024년 6월 약 20억 원의 미수가 발생했습니다. 새벽은 낙찰 전에 외상 한도를 확인합니다.",
  cases: [
    {
      id: "auction",
      sceneTitle: "AUCTION",
      mainTag: "위판",
      tags: "중도매인 · 어선",
      title: "어선은 낙찰 당일에 받습니다",
      description: "개인·자금주·시장 한도를 모두 통과하면 어시장이 위판대금을 먼저 지급합니다. 중도매인의 상환 기한은 15일입니다.",
      ctaLabel: "정상 낙찰 보기",
      href: "/guide",
      mobileThumb: "/thumbs/p1.jpg",
    },
    {
      id: "blocked",
      sceneTitle: "BLOCKED",
      mainTag: "한도 초과",
      tags: "동일 자금주 · 외상 합산",
      title: "명의를 나눠도 한도는 하나입니다",
      description: "개인 한도가 남은 중도매인도 같은 자금주의 합산 한도를 넘으면 추가 외상을 받을 수 없습니다.",
      ctaLabel: "쪼개기 차단 보기",
      href: "/guide",
      mobileThumb: "/thumbs/p2.jpg",
    },
    {
      id: "waterfall",
      sceneTitle: "WATERFALL",
      mainTag: "15일 정산",
      tags: "어시장 후순위 · 기관 선순위",
      title: "손실은 어시장 후순위부터",
      description: "만기에 회수한 대금은 기관 투자자에게 먼저 지급합니다. 어시장은 남은 금액에서 후순위 출자금을 회수합니다.",
      ctaLabel: "회차 정산 보기",
      href: "/console",
      mobileThumb: "/thumbs/p4.jpg",
    },
    {
      id: "terminal",
      sceneTitle: "TERMINAL",
      mainTag: "현장 단말",
      tags: "모바일 · 거래 증빙",
      title: "경매 현장에서 거절 사유를 확인합니다",
      description: "휴대전화에서 한도 사용량과 차단 사유를 확인합니다. 각 거래의 서명으로 Devnet 기록을 열 수 있습니다.",
      ctaLabel: "현장 단말 열기",
      href: "/mobile",
      mobileThumb: "/thumbs/p5.jpg",
    },
  ],
  infoBlock: {
    mainText: "외상이 생기기 전에 한도를 확인합니다",
    mainDescription: "낙찰 뒤 ERP에 미수를 기록해도 이미 지급한 어대금은 남습니다. 소송으로 회수를 청구할 때는 어시장이 손실 위험을 떠안은 뒤입니다.",
    rightDescription: "새벽은 한도 확인과 선지급을 한 거래로 처리합니다. 어시장은 하루치 외상 채권을 한 회차로 묶어 다음 위판에 쓸 자금을 조달합니다.",
    col1Title: "핵심 한도 기준",
    col1Lines: ["개인 4억 원", "동일 자금주 연계 10억 원(설계 예시)", "시장 총한도 88억 원", "만기 연체 시 추가 외상 동결"],
    col2Title: "줄이는 손실",
    col2Lines: ["담보 한도를 넘는 외상", "명의를 나눈 중복 차입", "연체 후 추가 미수", "후순위로 흡수할 수 있는 선순위 손실"],
    col3Title: "가져오는 이득",
    col3Lines: ["어선의 당일 대금 수령", "중도매인의 15일 결제 기한", "어시장의 선지급 재원 확보", "기관 투자자의 회차별 상환 확인"],
  },
  showreel: {
    videoSrc: "/media/saebyeok-showreel.mp4",
    caption: "부산 새벽 위판의 한 회차 · 낙찰 승인부터 15일 정산까지",
  },
  proofsSection: {
    titleLines: ["ON-CHAIN PROOFS", "VERIFIED ON SOLANA"],
    description: "Solana Devnet에 남은 실행 기록입니다. 금액은 시험용 원화 토큰 dKRW 기준입니다.",
    cards: [
      {
        id: "01", tag: "당일 선지급", title: "정상 낙찰 승인",
        quote: "한도를 확인한 뒤 어선에 대금을 지급했습니다.",
        metric: "2,000 dKRW", meta: "낙찰 · SLOT 531076554", tone: "normal",
      },
      {
        id: "02", tag: "동일 자금주", title: "명의 쪼개기 차단",
        quote: "다른 명의의 매수도 자금주 합산 한도에 걸렸습니다.",
        metric: "0 dKRW 이동", meta: "R2 · SLOT 531076581", tone: "block",
      },
      {
        id: "03", tag: "15일 정산", title: "선순위 원리금 100% 회수",
        quote: "이 회차의 손실 925 dKRW는 후순위가 부담했습니다.",
        metric: "3,030 dKRW 상환", meta: "정산 531076914 · 상환 531076924", tone: "normal",
      },
      {
        id: "04", tag: "규칙 위반", title: "위반 거래 8건 자동 거절",
        quote: "동결 계좌의 재낙찰을 포함해 모든 위반 거래에서 토큰 잔액을 보전했습니다.",
        metric: "8 / 8 차단", meta: "R4 동결 계좌 · SLOT 531076904", tone: "block",
      },
    ],
  },
  milestonesSection: {
    title: "실증에 사용한 데이터와 검증 결과",
    description: "위판 규모는 해양수산부 공공데이터로 집계했습니다. 승인·차단·정산 결과는 Devnet 거래로 확인했습니다.",
    items: [
      { id: "volume", headline: "142,852.887 TON", subline: "21개월 · 11개 품목", detail: "2024년 1월부터 2025년 9월까지 부산공동어시장 위판중량 합계입니다." },
      { id: "limits", headline: "3-TIER GATE", subline: "개인 · 동일 자금주 · 시장", detail: "이번 낙찰액을 더한 잔액이 어느 한도든 넘으면 선지급을 거절합니다." },
      { id: "checks", headline: "22 / 22 PASS", subline: "Devnet 검증 기준 전 항목 통과", detail: "위반 거래도 예상한 오류 코드와 토큰 잔액을 함께 확인했습니다." },
      { id: "timing", headline: "0.4S DECISION", subline: "체험 화면의 한도 판정 시간", detail: "거래의 최종 확정 여부는 Devnet 거래 서명으로 별도 확인합니다." },
    ],
  },
  servicesSection: {
    titleLines: ["위판 현장의 질문", "한도와 정산의 근거"],
    items: [
      {
        id: "prevention", title: "미수 약 20억 원을 왜 사전에 막지 못했습니까?",
        description: "2024년 6월에는 담보 한도를 넘긴 외상 대금이 미수로 남았습니다. 사후 기록용 ERP는 낙찰 승인을 통제하지 않습니다. 소송은 이미 생긴 채권을 회수하는 절차입니다.",
      },
      {
        id: "constraints", title: "세 한도를 적용하면 성어기 경매는 어떻게 됩니까?",
        description: "시장 총한도에 도달하면 정상 매수도 거절합니다. 회차별 기관 자금은 어선 선지급에 쓰되 외상 총한도는 그대로 적용합니다. 명의 쪼개기를 막으려면 어시장이 같은 자금주의 계좌를 미리 연결해야 합니다.",
      },
      {
        id: "participants", title: "누가 자금을 부담하고 누가 먼저 받습니까?",
        description: "어선은 외상 만기까지 기다리지 않고 대금을 받습니다. 중도매인은 한도 안에서 매수하고 15일 안에 갚습니다. 어시장은 선지급 재원을 확보하는 대신 후순위 출자금으로 손실을 먼저 부담합니다. 기관은 회차에 자금을 묶고 원리금을 우선 회수합니다.",
      },
      {
        id: "data", title: "위판 실적과 한도 기준은 어디에서 왔습니까?",
        description: "해양수산부 위판정보(15130234)에서 21개월간 11개 품목의 중량을 합산했습니다. 개인 4억 원과 시장 전체 88억 원은 미수 발생 후 어시장이 정한 기준입니다. 같은 자금주의 외상을 합산하는 규칙은 새벽의 설계입니다.",
      },
      {
        id: "seniority", title: "연체가 생기면 선순위는 어디까지 보호받습니까?",
        description: "실증 회차에서 어시장 후순위 출자금 1,000 dKRW가 손실 925 dKRW를 흡수했습니다. 기관은 원금 3,000 dKRW와 약정 수익 30 dKRW를 회수했습니다. 다만 정산 재원이 선순위 원리금보다 적으면 선순위에도 미상환액이 남습니다.",
      },
      {
        id: "verification", title: "22/22 Devnet 검증을 어떻게 확인합니까?",
        description: "공개 저장소의 검증 스크립트에서 평가 항목을 확인할 수 있습니다. 체험 화면에서 거래 서명을 열면 Solana Explorer에 같은 슬롯과 실행 결과가 표시됩니다. 차단 8건은 예상 오류 코드와 토큰 잔액 변동 여부를 대조합니다.",
      },
    ],
    hoverImages: ["/thumbs/p1.jpg", "/thumbs/p2.jpg", "/thumbs/p3.jpg", "/thumbs/p4.jpg", "/thumbs/p5.jpg", "/thumbs/p6.jpg"],
  },
  insightsSection: {
    title: "한 회차의 공개 원장",
    subtitle: "낙찰·상환·연체·정산 기록을 거래 서명으로 확인하세요.",
    revertsTitle: "차단한 거래 8건",
    revertsDescription: "R1부터 R8까지 거절 사유와 토큰 잔액 변동을 확인하세요.",
  },
  launchpad: {
    title: "첫 낙찰부터 만기 정산까지",
    description: "체험 가이드에서 한 회차를 따라가세요. 한도와 정산 내역은 실무 콘솔에서, 현장 판정은 모바일 단말에서 확인할 수 있습니다.",
    items: [
      { id: "guide", label: "체험 시작", title: "위판 한 회차 따라가기", description: "정상 낙찰부터 쪼개기 차단과 연체 후 상환까지 순서대로 봅니다.", ctaLabel: "체험 시작", href: "/guide" },
      { id: "console", label: "실무 콘솔", title: "한도와 정산 원장", description: "중도매인별 한도와 회차별 상환 내역을 조회합니다.", ctaLabel: "실무 콘솔 열기", href: "/console" },
      { id: "mobile", label: "모바일 현장 단말", title: "경매 현장 조회", description: "휴대전화에서 한도 판정과 차단 거래의 증빙을 확인합니다.", ctaLabel: "현장 단말 열기", href: "/mobile" },
    ],
  },
  footer: {
    brand: "새벽 · SAEBYEOK",
    tagline: "위판 외상 한도와 15일 정산 원장",
    location: "부산 · Busan RWA · Solana Devnet 실증",
    githubUrl: "https://github.com/jungjipdo/saebyeok-ledger",
    programId: "6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG",
  },
};
