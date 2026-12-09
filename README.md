# 새벽 (SAEBYEOK)

매일 새벽 4시 30분, 부산공동어시장(연간 위판액 3,800억 원)의 경매에서 **외상 한도**(개인 4억 원 · 동일 자금주 합산 · 시장 전체 88억 원)를 넘는 낙찰을 즉시 차단하고 **15일 만기 어대금**을 자동 정산하는 Solana 온체인 원장입니다.

**[라이브 데모](https://saebyeok.web-three.net)** · [검증 체험](https://saebyeok.web-three.net/guide) · [모바일 현장 단말](https://saebyeok.web-three.net/mobile) · [실무 콘솔](https://saebyeok.web-three.net/console)

[![외상 한도와 15일 정산 조건을 보여 주는 새벽 메인 화면](docs/screenshots/live-landing.png)](https://saebyeok.web-three.net)

*Busan Blockchain Hackathon 2026 — Track 01 (Busan RWA)*

## 어선은 오늘 대금을 받고, 중도매인은 15일 뒤에 갚습니다

2024년 6월, 부산공동어시장에서 어대금 약 20억 원을 회수하지 못했습니다.<br>
개인 4억 원·시장 전체 88억 원 한도를 두어도 같은 자금주가 여러 중도매인 명의로 나눠 사면 개인 한도를 우회할 수 있습니다.<br>
성어기에 외상을 일괄 줄이면 정상 낙찰에 필요한 자금도 부족해집니다.

## 한 건의 낙찰에서 정산까지

| 단계 | Devnet 체험에서 일어나는 일 |
| --- | --- |
| **01 · 정상 낙찰** | 개인·자금주·시장 한도 안에서 낙찰을 승인하고 어선 대금을 당일 선지급합니다. |
| **02 · 쪼개기 차단** | 두 번째 중도매인의 개인 한도는 남아 있어도 같은 자금주의 합산 한도를 넘으면 거절합니다. 체험 화면의 판정 시간은 **0.4초**, 자금 이동은 **0원**입니다. |
| **03 · 연체 즉시 동결** | 만기와 유예기간이 지나 연체가 확정되면 해당 중도매인의 외상 거래를 즉시 동결합니다. |
| **04 · 후순위부터 손실 흡수** | 이 회차에서는 어시장 후순위가 손실 925 dKRW를 먼저 부담했습니다. 선순위 투자자는 원금 3,000과 쿠폰 30을 합쳐 **3,030 dKRW 전액(100%)**을 회수했습니다. |

[![같은 자금주의 추가 매수를 합산 한도 초과로 거절한 화면](docs/screenshots/live-step2.png)](https://saebyeok.web-three.net/guide)

## 위판 현장에서 보는 두 화면

<p align="center">
  <a href="https://saebyeok.web-three.net/mobile"><img src="docs/screenshots/live-mobile-tab1.png" width="35%" alt="모바일 현황 탭. 시장 외상 총액과 중도매인별 잔여 한도"></a>
  <a href="https://saebyeok.web-three.net/mobile"><img src="docs/screenshots/live-mobile-tab3.png" width="35%" alt="모바일 증빙 탭. 동일 자금주 쪼개기를 차단한 R2 거래와 자금 이동 0원"></a>
</p>

**현황**에서 중도매인의 남은 한도를 확인합니다. **증빙**에서 차단 사례를 고르면 실패 사유와 해당 거래의 Solana Explorer 링크가 나옵니다.

| [실무 콘솔](https://saebyeok.web-three.net/console) | [공공데이터로 본 21개월 위판액](https://www.data.go.kr/data/15130234/fileData.do) |
| :--- | :--- |
| ![실무 콘솔의 시장 한도와 위판 회차](docs/screenshots/live-console-final.png) | ![2024년 1월부터 2025년 9월까지 추적 품목의 월별 위판액](docs/screenshots/live-bcfm-chart.png) |
| 운영자는 한도 사용액과 위판 회차를 확인합니다. | 해양수산부 자료에서 11개 품목의 위판 중량과 kg당 단가를 곱해 월별로 합산했습니다. |

## 온체인 검증

Devnet 검증 결과는 **진실성 게이트 22/22 통과**입니다. 개인 한도 초과, 동일 자금주 쪼개기, 동결 후 재낙찰 등 8종 위반(R1~R8)의 차단 거래가 Solana Devnet에서 확정됐습니다. [거래별 증빙](data/devnet-proofs.json)

Devnet 프로그램 ID · [`6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG`](https://explorer.solana.com/address/6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG?cluster=devnet)

저장소 루트에서 `npm install` 후 다음 한 줄로 검증 결과를 다시 확인할 수 있습니다.

```bash
npx tsx scripts/verify-truth-gate.ts
```

## 로컬에서 웹 실행

```bash
cd apps/web
npm install
npm run dev
```

새벽은 부산공동어시장 도입을 제안하는 Solana Devnet 실증 프로젝트이며 모든 정산에는 시험용 dKRW를 사용합니다.
