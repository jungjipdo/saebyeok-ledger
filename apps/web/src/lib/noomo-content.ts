export type NoomoHref = "/demo" | "/mobile" | "/guide" | "/console";

export interface NoomoCaseItem {
  id: "auction" | "blocked" | "waterfall" | "terminal";
  sceneTitle: string;
  mainTag: string;
  tags: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: NoomoHref;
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
  href: NoomoHref;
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
    showReverts: boolean;
    revertsTitle: string;
    revertsDescription: string;
  };
  launchpad: {
    title: string;
    description: string;
    qrUrl: string;
    qrSize: number;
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
  heroTitleLines: ["부산 새벽 경매", "한도 넘는 외상을", "낙찰 순간 막습니다"],
  heroKicker: "새벽 · SAEBYEOK · 부산 수산물 경매 안전 결제 장부",
  heroDescription:
    "부산 수산물 경매장에서는 15일 안에 받아야 할 생선 대금 약 20억 원을 돌려받지 못한 일이 있습니다. 새벽은 낙찰할 때 상인 한 명, 같은 자금주, 시장 전체의 외상을 계산해 한도를 넘는 거래를 막습니다.",
  cases: [
    {
      id: "auction",
      sceneTitle: "BUKANG-I",
      mainTag: "북항 상어 부캉이",
      tags: "부산 새벽 경매 · 당일 입금",
      title: "어선에는 그날 바로 입금합니다",
      description: "세 한도 안에서 낙찰되면 시장이 어선에 생선 대금을 먼저 보냅니다. 도매 상인은 15일 안에 갚습니다.",
      ctaLabel: "모바일 데모 열기",
      href: "/demo",
      mobileThumb: "/thumbs/p1.jpg",
    },
    {
      id: "blocked",
      sceneTitle: "STOP 0",
      mainTag: "솔라나 한도 확인",
      tags: "개인 4억 · 합산 한도 · 0원 차단",
      title: "이름을 빌려 쪼개도 그 자리에서 막습니다",
      description: "돈을 대는 사람이 같다고 시장에 등록된 상인들의 외상은 합쳐서 셉니다. 합산 한도를 넘으면 생선 대금은 한 푼도 나가지 않습니다.",
      ctaLabel: "차단 데모 해보기",
      href: "/demo",
      mobileThumb: "/thumbs/p2.jpg",
    },
    {
      id: "waterfall",
      sceneTitle: "GWANGAN",
      mainTag: "광안대교",
      tags: "15일 정산 · 투자자 원금 먼저 보호",
      title: "못 갚은 돈은 시장 보증금부터 메꿉니다",
      description: "15일 뒤 정산할 때 투자자에게 원금과 약속한 이자를 먼저 돌려줍니다. 손실이 생기면 시장이 맡긴 보증금으로 먼저 메웁니다.",
      ctaLabel: "정산 구조 보기",
      href: "/demo",
      mobileThumb: "/thumbs/p4.jpg",
    },
    {
      id: "terminal",
      sceneTitle: "SOLANA",
      mainTag: "현장 휴대전화",
      tags: "Solana 실거래 기록 · 22/22 통과",
      title: "경매 현장 폰 한 화면에서 바로 확인합니다",
      description: "휴대전화에서 남은 외상 한도와 거래를 막은 이유를 확인하세요. 솔라나 시험망에 남은 거래 기록도 열어볼 수 있습니다.",
      ctaLabel: "현장 폰 열기",
      href: "/demo",
      mobileThumb: "/thumbs/p5.jpg",
    },
  ],
  infoBlock: {
    mainText: "거래 뒤에 적는 장부로는 외상 사고를 막을 수 없습니다",
    mainDescription: "2024년 6월 부산 수산물 경매장은 생선 대금 약 20억 원을 돌려받지 못했습니다.",
    rightDescription: "연 3,800억 원 규모의 경매장입니다. 새벽은 이번 낙찰액까지 더해 한도를 확인한 뒤에만 어선에 돈을 보냅니다.",
    col1Title: "세 가지 안전 한도",
    col1Lines: ["상인 한 명 4억 원", "같은 자금주 합산 10억 원(예시)", "시장 전체 88억 원"],
    col2Title: "사전에 막는 사고",
    col2Lines: ["개인 한도를 넘긴 외상", "이름을 나눠 합산 한도를 넘긴 외상", "연체로 거래가 정지된 상인의 추가 외상"],
    col3Title: "참여자 모두가 얻는 변화",
    col3Lines: ["어선은 그날 생선 대금을 받습니다", "상인은 15일 안에 갚습니다", "시장은 지급 전 남은 한도를 봅니다", "투자자는 돌려받은 금액을 확인합니다"],
  },
  showreel: {
    videoSrc: "/media/saebyeok-showreel.mp4",
    caption: "14초 요약 · 부산 새벽 경매 외상 사고를 막는 방식",
  },
  proofsSection: {
    titleLines: ["SOLANA DEVNET", "실거래 기록"],
    description: "솔라나 시험망에 남은 거래입니다. 금액은 시험용 원화 단위인 dKRW로 표시합니다.",
    cards: [
      {
        id: "01",
        tag: "당일 입금",
        title: "첫 낙찰은 한도 안입니다",
        quote: "어선은 낙찰 당일에 생선 대금을 받았습니다.",
        metric: "낙찰액 2,000 dKRW",
        meta: "낙찰 · SLOT 531076554",
        tone: "normal",
      },
      {
        id: "02",
        tag: "같은 자금주",
        title: "다른 이름으로 산 외상도 합칩니다",
        quote: "상인 개인의 한도는 남았지만 합산 한도를 넘어 추가 거래를 막았습니다.",
        metric: "생선 대금 0 dKRW",
        meta: "R2 · SLOT 531076581",
        tone: "block",
      },
      {
        id: "03",
        tag: "정산",
        title: "투자자가 원금과 이자를 받았습니다",
        quote: "이 회차에서는 시장 보증금이 손실 925 dKRW를 부담했습니다.",
        metric: "3,030 dKRW 회수",
        meta: "정산 531076914 · 상환 531076924",
        tone: "normal",
      },
      {
        id: "04",
        tag: "연체",
        title: "연체가 확정된 상인의 외상을 막았습니다",
        quote: "같은 상인이 다시 낙찰을 시도했지만 생선 대금은 나가지 않았습니다.",
        metric: "추가 지급 0 dKRW",
        meta: "R4 · SLOT 531076904",
        tone: "block",
      },
    ],
  },
  milestonesSection: {
    title: "얼마나 거래했고 무엇을 확인했나요?",
    description: "경매 물량은 해양수산부 자료로 집계했습니다. 결제와 정산은 솔라나 시험망에서 확인했습니다.",
    items: [
      {
        id: "volume",
        headline: "142,852 TON",
        subline: "21개월 · 11개 품목 · 142,852.887톤",
        detail: "2024년 1월부터 2025년 9월까지 부산 수산물 경매장에서 거래한 11개 품목의 합계입니다.",
      },
      {
        id: "limits",
        headline: "3중 안전 한도",
        subline: "상인 한 명 · 같은 자금주 · 시장 전체",
        detail: "이번 낙찰로 한 곳이라도 한도를 넘으면 외상을 승인하지 않습니다.",
      },
      {
        id: "checks",
        headline: "22 / 22 통과",
        subline: "시험망 검증 22개 항목 통과",
        detail: "거절해야 할 거래 8건은 거절 사유와 생선 대금이 움직이지 않은 것까지 확인했습니다.",
      },
      {
        id: "timing",
        headline: "15일 자동 정산",
        subline: "어선은 오늘 받고 상인은 15일 안에 갚습니다",
        detail: "만기에는 정해진 순서대로 돈을 나눕니다. 시험 회차는 만기까지 걸리는 시간을 줄여 실행했습니다.",
      },
    ],
  },
  servicesSection: {
    titleLines: ["경매 현장에서", "궁금한 점"],
    items: [
      {
        id: "prevention",
        title: "낙찰할 때 확인하면 무엇이 달라지나요?",
        description: "거래 뒤에 적는 기존 장부에는 이미 나간 돈이 남습니다. 새벽은 낙찰액을 더하면 한도를 넘는지 먼저 확인합니다. 넘으면 대금을 보내지 않습니다.",
      },
      {
        id: "data",
        title: "4억 원과 10억 원은 누가 정했나요?",
        description: "개인 4억 원과 시장 전체 88억 원은 외상 사고 뒤 시장이 정한 기준입니다. 같은 자금주 합산 10억 원은 새벽이 제안한 예시입니다.",
      },
      {
        id: "constraints",
        title: "다른 사람 이름으로 사면 어떻게 알 수 있나요?",
        description: "시장이 돈을 대는 사람을 확인해 상인들을 미리 묶어 둬야 합니다. 등록한 상인들은 외상을 합쳐서 셉니다. 등록에서 빠지면 이 검사로는 찾아낼 수 없습니다.",
      },
      {
        id: "participants",
        title: "생선이 많이 잡혀 시장 한도가 꽉 차면요?",
        description: "제때 갚아 온 상인도 시장 전체 한도를 넘는 외상 거래는 할 수 없습니다. 투자자가 어선에 보낼 돈을 더 대더라도 외상 한도는 그대로입니다.",
      },
      {
        id: "seniority",
        title: "시장 보증금보다 손실이 크면 누가 부담하나요?",
        description: "시장 보증금을 다 쓰면 투자자도 원금을 잃을 수 있습니다. 시험 회차에서는 시장이 925 dKRW를 부담했고 투자자는 원금 3,000 dKRW와 이자 30 dKRW를 모두 받았습니다.",
      },
      {
        id: "verification",
        title: "실제 경매 자료와 시험 거래는 어떻게 구분하나요?",
        description: "경매 물량은 해양수산부 공개 자료(부산공동어시장, 자료번호 15130234)로 집계했습니다. 결제와 정산은 시험용 돈으로 실행했습니다. 데모에서 솔라나 거래 기록을 열어 결과를 확인할 수 있습니다.",
      },
    ],
    hoverImages: ["/thumbs/p1.jpg", "/thumbs/p2.jpg", "/thumbs/p3.jpg", "/thumbs/p4.jpg", "/thumbs/p5.jpg", "/thumbs/p6.jpg"],
  },
  insightsSection: {
    title: "부산 새벽 경매에서 거래한 생선",
    subtitle: "21개월 동안 11개 품목이 얼마나 거래됐는지 확인하세요.",
    showReverts: false,
    revertsTitle: "거래를 막은 이유",
    revertsDescription: "거래를 고르면 솔라나 시험망에서 거절 사유를 확인할 수 있습니다.",
  },
  launchpad: {
    title: "내 폰에서 첫 낙찰을 해보세요",
    description: "휴대전화 카메라로 QR 코드를 비추거나 아래 버튼을 눌러 데모를 여세요.",
    qrUrl: "https://saebyeok.web-three.net/demo",
    qrSize: 256,
    items: [
      {
        id: "demo",
        label: "모바일 데모",
        title: "낙찰부터 15일 뒤 정산까지",
        description: "첫 낙찰을 승인하고 다음 외상이 왜 막히는지 확인하세요. 정산이 끝나면 투자자가 돌려받은 금액도 볼 수 있습니다.",
        ctaLabel: "모바일 데모 열기",
        href: "/demo",
      },
    ],
  },
  footer: {
    brand: "새벽 · SAEBYEOK",
    tagline: "부산 새벽 경매의 외상 한도와 15일 정산",
    location: "부산 · 솔라나 시험망",
    githubUrl: "https://github.com/jungjipdo/saebyeok-ledger",
    programId: "6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG",
  },
};
