# 새벽장부 (Saebyeok Ledger)

> **담보만큼만 열리는 부산 새벽 위판 외상 원장** — 부산공동어시장 15일 어대금(외상 매출채권)을 위한 Solana 온체인 실시간 3중 신용한도 엔진 및 회차별 선·후순위 채권(RWA) 정산 원장

- **트랙:** Busan Blockchain Hackathon 2026 — Track 01 (`Busan RWA`)
- **라이브 데모:** [https://saebyeok-ledger.vercel.app](https://saebyeok-ledger.vercel.app) (`/` 실시간 위판·정산 보드 · `/mobile` 모바일 현장 단말 · `/guide` 검증 워크플로 · `/console` 실사용 콘솔)
- **Solana Devnet Program ID:** `6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG` ([Explorer](https://explorer.solana.com/address/6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG?cluster=devnet))
- **결제 토큰 (`dKRW`):** [`4GxbPvdzf4KWJ5HfxMknr9MeB6DbCkjKRNyuKA3a6LQy`](https://explorer.solana.com/address/4GxbPvdzf4KWJ5HfxMknr9MeB6DbCkjKRNyuKA3a6LQy?cluster=devnet) (Token-2022 무확장 82 bytes, decimals 6, Devnet 시험용 원화 토큰)
- **배포 ELF SHA-256 (511,376 bytes):** `364fa9fe70de92610f4da901533f2dd6f12d09a13d5382bf712e478e6a87bd62` (온체인 ProgramData 바이트 일치 검증 완료)

---

## 1. 해결하는 부산 현장 문제

부산공동어시장은 2025년 연간 위판 실적 **3,800억 원**(13년 만의 최고치) 규모의 국내 최대 연근해 수산물 산지 위판장입니다. 어선에는 위판 당일 대금을 선지급하고 중도매인에게는 15일 외상(어대금)을 부여하는 구조로 운영됩니다.

- **2024년 6월 미수 사고:** 담보 한도를 넘긴 관행적 외상 거래로 약 20억 원 규모의 어대금 미회수가 발생했습니다.
- **2026년 2월 1심 무죄 판결:** 부산지방법원은 내부 규정상 면허 취소 조항이 재량 규정이라는 취지로 무죄를 선고했습니다. 사후 처벌이나 인적 주의만으로는 새벽 위판 현장의 한도 초과와 타인 명의 쪼개기 매수를 막을 수 없음이 드러났습니다.
- **한도 도입 이후의 병목** — 사고 이후 어시장은 중도매인 개인 4억 원 · 전체 88억 원의 신용한도를 도입했습니다. 다만 성어기 물량 급증 시 유동성이 경색되고 동일 자금주가 타인 명의 중도매인으로 분할 매수하는 우회 위험이 남았습니다.

---

## 2. 온체인 아키텍처 (Solana Anchor 0.31 + Token-2022)

### 2.1 결정론적 3중 한도 게이트 (`record_sale`)
매 위판 낙찰 기록 시 경매사(`auctioneer`)와 중도매인(`buyer`)의 공동 서명을 요구하며 다음 순서대로 온체인 원장이 한도를 검증합니다.

1. **개인 한도 (`CreditLine`)** — 한시 증액(`override_expiry`)이 만료되면 원래 기본 한도(`base_limit`)로 자동 복귀하며 초과 시 `LineLimitExceeded (6000)`로 거부합니다.
2. **연계 한도 (`CreditGroup`)** — 동일 자금주 그룹에 속한 중도매인들의 노출을 실시간 합산해 초과 시 `GroupLimitExceeded (6001)`로 차단합니다.
3. **시장 총한도 (`Market`)** — 어시장 전체 누적 외상 노출이 총한도(88억 기준)를 넘으면 `MarketLimitExceeded (6002)`로 거부합니다.
4. **원자적 할인 선지급** — 위판 기록과 동시에 `fee = floor(F * disc_bps / 10000)`, `adv = F - fee`를 계산해 Vault에서 `operator_treasury`로 선지급하며 `committed_advance + adv <= J + S`를 초과하면 `SeriesCapacityExceeded (6011)`로 차단합니다.

### 2.2 회차별 선·후순위 워터폴 정산 (`settle_series`, `redeem_senior`)
- **후순위 (`J`):** 어시장 운영자가 자기자본을 먼저 예치해 연체 시 1차 손실을 흡수합니다.
- **선순위 (`S`):** 기관투자자가 `dKRW`를 청약하고 `srToken`(Token-2022, mint/freeze authority = `Series` PDA)을 수령합니다.
- **워터폴 정산 공식:**
  - `cash = J + S - A + R`
  - `coupon_cap = floor(S * coupon_bps / 10000)` (회차 쿠폰율, 연율 환산 아님)
  - `senior_pool = min(cash, S + coupon_cap)`
  - `junior_pool = cash - senior_pool`
- **제로 더스트 상환 (`redeem_senior`):** `pay = floor(amount * senior_pool_rem / senior_mint.supply)`를 적용해 마지막 투자자 상환 시 `vault == 0`, `srToken supply == 0`, `senior_pool_rem == 0`을 보장합니다.
- **안전장치:** Funding 단계에서 미활성화 회차 취소 시 1:1 환불 경로(`settle_series`), 정산 완료 후 연체 채권의 그룹·시장 노출 잠식을 해소하는 상각 명령(`write_off_receivable`)을 포함합니다.

---

## 3. 물리 분리 8개 역할 키 구조

단일 키 대리 서명을 배제하고 6개 런타임 역할 키와 2개 인프라 키를 물리적으로 분리했습니다. 개인키는 Git에 포함되지 않습니다(`keys/*.json` gitignored).

| 구분 | 역할 | 공개키 (Solana Devnet) | 온체인 권한 |
| --- | --- | --- | --- |
| 런타임 | `operator` (시장 운영자) | `35cB79hJ5cX4zkP1bcDMejHfdPpbfh7Jq3z4mKaj6j3u` | 시장·그룹·라인·회차 개설, 후순위 예치, 한도 한시 조정 |
| 런타임 | `auctioneer` (위판 경매사) | `4AEwn2AaBiV96D5CrRAHt3ToBUgopWwXCYfouf9R9ZDh` | 위판 낙찰 기록 (`record_sale`, 구매자 공동 서명) |
| 런타임 | `liquidator` (청산 관리인) | `BYuxUARQkiTWE6Q2427c8YVPYVfR7Z3u4frgR7is35U7` | 만기·유예 경과 연체 처리, 회차 정산, 연체 상각 |
| 런타임 | `buyerA` (중도매인 A) | `Cn8fNsiE1x1swbi6bcAJJDwY2zgcV9TvSXmHJeStExE5` | 위판 공동 서명 및 어대금 상환 |
| 런타임 | `buyerB` (중도매인 B) | `54BYFHcs29mW3h2hYxx9thWCEQDtCV2FUgLSeNHbHUYj` | 위판 공동 서명 및 부분 상환·연체 검증 대상 |
| 런타임 | `investor` (선순위 투자자) | `6mzArLecMNLQ9ZFHybdoFFmMaGNcEhRhfPVsZcwWVJLQ` | 선순위 청약 및 만기 원리금 회수 |
| 인프라 | `faucet` (시험 토큰 발행) | `8QuVGStD4zeH7Ee3ASWV8LGttcH1h5vQM9LboccEVbzm` | Devnet 시험용 `dKRW` 민트 전용 권한 (운영자와 분리) |
| 인프라 | `deploy` (프로그램 배포) | `Cf3SVJAk3TjbP2K6FEnb2SivNffS1RavQpqHTp1u3seW` | 프로그램 배포 전용 키 (런타임 권한 없음) |

---

## 4. 실제 Devnet 차단 증빙 (R1~R8) 및 독립 검증

모든 차단 증빙은 `skipPreflight: true`로 실제 Solana Devnet에 전송해 `finalized` 상태로 착지시켰습니다. 각 트랜잭션은 예상 `Custom` 에러코드 일치, 토큰 변동량 `0`, 수수료 외 lamport 변동 없음을 독립 스크립트(`scripts/verify-truth-gate.ts`)로 검증합니다.

| ID | 공격·위반 시나리오 | 명령 | 기대 에러코드 | Devnet Explorer |
| --- | --- | --- | --- | --- |
| R1 | 개인 외상 한도 초과 낙찰 | `record_sale` | `LineLimitExceeded (6000)` | [`455My1kc…VroXKpk`](https://explorer.solana.com/tx/455My1kcFve53opGvreF9uiXb1EDmzpLwkj4uYRBuDKjVwL2cUjowEG1bAy47CPJB27wgVr6tAPYV7uztVroXKpk?cluster=devnet) |
| R2 | 개인 한도 여유 상태에서 연계 그룹 한도 초과 | `record_sale` | `GroupLimitExceeded (6001)` | [`3W4iB83r…Nbi7n4A`](https://explorer.solana.com/tx/3W4iB83rsCoBs53r8AEZER7FdK3GDACzNmZDGpXZnHQ1XPM2hqTkpxgMFzfGYXUHcAyoJodtpgwb6TyFjNbi7n4A?cluster=devnet) |
| R3 | 운영자 키가 구매자 슬롯 서명 후 타인 라인 대입 | `record_sale` | `BuyerMismatch (6003)` | [`3v4C3D8X…NPkSmvx`](https://explorer.solana.com/tx/3v4C3D8XNJyUejFkjPLxEDMb7PztLwLnKZSDV4soi5ujSsCHR9LkVsiBbVWk7nBCqhqyhLYvbP3ihuw91NPkSmvx?cluster=devnet) |
| R4 | 연체로 동결(`Frozen`)된 라인에서 신규 낙찰 시도 | `record_sale` | `LineFrozen (6005)` | [`4PL7aswD…qncinC6`](https://explorer.solana.com/tx/4PL7aswDPPxBqMJo7jwCLMHepNo6sfGCvnhYwo1prCbghPmwkxMbmyzYMALBy45mXsU6j1rvJ9dMhE8J8qncinC6?cluster=devnet) |
| R5 | 만기 + 유예기간 경과 전 조기 연체 판정 시도 | `mark_default` | `NotYetDefaultable (6007)` | [`3XTmNoW8…18Cwcf4`](https://explorer.solana.com/tx/3XTmNoW8C2BLj1yJdPcHf7HzYDFFjtw8QCvc5Noyi6VZpvhSs4yo75zSRswxztivCDDXWVzsWLJpsPx8V18Cwcf4?cluster=devnet) |
| R6 | 회차 선지급 용량(`J + S`) 초과 낙찰 시도 | `record_sale` | `SeriesCapacityExceeded (6011)` | [`4Nxek6Cw…99RFqZEq`](https://explorer.solana.com/tx/4Nxek6CwoKSnj7u7o8f362vCARjqWJbaWzUVCyUwhiBesox541Wcxe3iuh4gJ2T2UW9j7s8MY2YLmqiQ99RFqZEq?cluster=devnet) |
| R7 | 미상환 채권 잔액을 초과하는 과다 상환 시도 | `repay` | `RepayExceedsOutstanding (6010)` | [`5CSUEXB4…SughMHn`](https://explorer.solana.com/tx/5CSUEXB4xUuAmXqGmSUi5RMMjed7CTAD8fKrVxpMg5eqZK6H2JKZnXvSWByVS9boVaKRXZYT16vcv72qVSughMHn?cluster=devnet) |
| R8 | 회차 정산 완료 전 선순위 조기 상환 시도 | `redeem_senior` | `SeriesNotSettled (6006)` | [`GURi7H9V…r5qw98Z`](https://explorer.solana.com/tx/GURi7H9VggUmGriJiG3g8MofXQAWY4V4VTo6mxeCHfMnBRhoKQTnBevWm5cUxJHiWDGWtrmV9dzoP8udr5qw98Z?cluster=devnet) |

### 주요 정산 트랜잭션 (Guide Canonical · `guide-canonical-v1`)
- **회차 정산 (`settle_series`, 후순위 손실 925 dKRW 흡수 · 선순위 풀 3,030 dKRW 확보):** [`2zbYhSBW…43M93H`](https://explorer.solana.com/tx/2zbYhSBWBYjm8WBmXYUqQBbBwJuHSNM9deNLPFgR5Y12xy2hwkbqDUt1dK3iwWbkbTGi9nzuW9oa6bukgx43M93H?cluster=devnet)
- **선순위 전량 상환 (`redeem_senior`, 원금 3,000 + 쿠폰 30 회수 · 최종 Vault 0 · 공급량 0):** [`oWScaJCM…rwf3w5YY`](https://explorer.solana.com/tx/oWScaJCM2xFYxnsGEQX8cAXyKf4fGLxodnesnp67TbccPdAQHTYn35At6fxfwbpPQVqeQ6rKuy5RfFmrwf3w5YY?cluster=devnet)

### 심사위원 독립 재검증 명령
```bash
npm install
npx tsx scripts/verify-truth-gate.ts
```
`verify-truth-gate.ts`는 저장소에 포함된 `idl/saebyeok_ledger.json`(별도 Rust 빌드 불필요)과 `data/deployment.json` · `data/devnet-proofs.json`을 읽은 뒤 실제 Solana Devnet RPC(`getGenesisHash`, `getAccountInfo`, ProgramData ELF SHA-256, `getTransaction(finalized)`)에서 **22개 진실성 게이트(`T0`, `T1~T3`, `I1~I10`, `R1~R8`)**를 처음부터 다시 검증합니다.

---

## 5. 공공데이터 검산 및 정직한 데모 경계 고지

- **공공데이터 원천:** 해양수산부 수산물유통종합정보 부산공동어시장 위판정보([data.go.kr/15130234](https://www.data.go.kr/data/15130234/fileData.do), 원자료 3,634행, 2024~2025년 정제 2,369행). 원자료의 `위판금액` 컬럼은 kg당 단가(KRW/kg)이므로 건별 총 위판액은 `위판중량 × 위판금액`으로 검산했습니다(2024년 추적 12개 품목 합계 1,446.21억 원, 2025년 1~9월 2,326.26억 원).
- **제휴 및 상용 경계:** 본 프로젝트는 부산공동어시장과 공식 제휴된 상용 서비스가 아닌 도입 제안 및 Solana Devnet 실증 구현입니다.
- **시험용 토큰 및 가속 회차:** 결제 토큰 `dKRW`는 실제 원화나 법정 스테이블코인이 아닌 Devnet 시험용 Token-2022 자산입니다. `/guide`의 회차 만기는 실제 Solana `Clock` 기반 가속 회차이며, `/console`의 표준 회차는 실제 15일 만기와 4억/88억 1:1 한도를 사용합니다.
- **규제 및 신뢰 가정:** 실제 국내 토큰증권(STO) 상용 발행은 2027년 2월 시행 예정인 토큰증권 법제와 인가·신탁 요건을 전제로 합니다. 또한 온체인 역할 키 분리는 키 상이성과 권한 경계를 강제하며, 운영 주체 내부의 물리적 키 보관 및 오프체인 KYC·담보 평가 절차는 제도권 신탁·증권사 거버넌스와 결합하는 것을 전제로 합니다.

---

## 6. 로컬 실행 및 디렉터리 구조

```text
saebyeok-ledger/
├── programs/saebyeok_ledger/src/lib.rs   # Anchor 0.31 온체인 프로그램 (14 instructions, 5 PDAs, 26 fixed errors)
├── sdk/client.ts                         # TypeScript SDK (PDA, ix 빌더, 디코더, skipPreflight/delta 헬퍼)
├── scripts/
│   ├── setup-keys.ts                     # 물리 분리 8개 역할 키 생성 (공개키만 data/roles.public.json 기록)
│   ├── run-devnet-e2e.ts                 # Console + Guide Canonical Devnet E2E 및 R1~R8 실증빙 생성
│   └── verify-truth-gate.ts              # 22개 항목(T0, T1~T3, I1~I10, R1~R8) 독립 RPC 진실성 게이트
├── idl/saebyeok_ledger.json              # 컴파일된 Anchor 0.31 IDL (로컬 Rust 빌드 없이 Truth Gate 재검산)
├── apps/web/                             # Next.js 16 + Tailwind v4 웹·모바일 앱 (/, /mobile, /guide, /console)
├── data/                                 # 공공데이터 정제 JSON, 배포 매니페스트, Devnet 실증빙
└── docs/                                 # Noomo 모노크롬 피치덱(HTML/PDF), 제출폼 문구, 영상 스크립트, 스크린샷
```

```bash
# 웹 앱 로컬 실행
cd apps/web
npm install
npm run dev
```
