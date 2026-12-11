"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Gavel,
  Lock,
  RotateCcw,
  ShieldCheck,
  Ship,
  Store,
  Wallet,
} from "lucide-react";
import { useWallet } from "@/components/WalletContext";
import { shortenPubkey } from "@/lib/format";
import type { ChainStateResponse } from "@/lib/types";
import type { WaterfallNumbers } from "@/lib/walkthrough";
import { AMOUNT_PRESETS, LIMITS, REVERT_PLAIN, eok, num } from "./demo-data";
import {
  SCENARIO_ACTORS,
  SCENARIO_META,
  SCENARIO_MODES,
  calcNetAdvance,
  type ScenarioMode,
} from "./scenario";
import { HoldButton, Odo, TxLink } from "./primitives";

export interface StageCheckBadge {
  mode: "PRECHECK" | "DEVNET_CONFIRMED" | "RECORDED_PROOF";
  signature: string | null;
  slot: number | null;
  ms: number | null;
}

const MODE_LABEL_KO: Record<StageCheckBadge["mode"], string> = {
  PRECHECK: "사전 검사",
  DEVNET_CONFIRMED: "온체인 확정",
  RECORDED_PROOF: "기록 조회",
};

/* ---------- shared bits ---------- */

export function Cta({
  label,
  onClick,
  variant = "lime",
}: {
  label: string;
  onClick: () => void;
  variant?: "lime" | "navy";
}) {
  return (
    <div className="tf-cta-wrap">
      <button type="button" className={`tf-btn ${variant}`} onClick={onClick}>
        <span>{label}</span>
        <span className="go">
          <ArrowRight size={20} strokeWidth={2.4} />
        </span>
      </button>
    </div>
  );
}

function TopHead({
  no,
  tag,
  heading,
  showChip = false,
}: {
  no: number;
  tag: string;
  heading: React.ReactNode;
  showChip?: boolean;
}) {
  return (
    <>
      <div className="tf-row between">
        <span className="tf-cap-up">
          <span className="tf-step-no">{String(no).padStart(2, "0")}</span> <span>{tag}</span>
        </span>
        {showChip ? <span className="tf-scenario-chip">{SCENARIO_ACTORS.noticeChip}</span> : null}
      </div>
      <h2 className="tf-h">{heading}</h2>
    </>
  );
}

function Bar({
  label,
  used,
  limit,
  add = 0,
  tone,
}: {
  label: string;
  used: number;
  limit: number;
  add?: number;
  tone?: "ok" | "over";
}) {
  const usedPct = Math.min(100, (used / limit) * 100);
  const addPct = Math.max(0, Math.min(100 - usedPct, (add / limit) * 100));
  const over = used + add > limit;
  return (
    <div className={`tf-bar ${over || tone === "over" ? "over" : ""}`}>
      <div className="tf-row between tf-bar-h">
        <span>{label}</span>
        <span className="tf-gr">
          <Odo value={eok(used + add)} /> / {eok(limit)}
        </span>
      </div>
      <div className="tf-track">
        <i style={{ width: `${usedPct}%` }} />
        {add > 0 ? <i className="add" style={{ width: `${addPct}%` }} /> : null}
      </div>
    </div>
  );
}

/* ---------- 01 ---------- */

/** 2-option scenario switcher card (Step 1). */
function ScenarioSwitch({ mode, onMode }: { mode: ScenarioMode; onMode: (m: ScenarioMode) => void }) {
  return (
    <div className="tf-b cream tf-scen" role="radiogroup" aria-label="시나리오 선택">
      <span className="tf-cap-up">시나리오 선택</span>
      <div className="tf-scen-opts">
        {SCENARIO_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            className={`tf-scen-opt ${mode === m ? "on" : ""}`}
            onClick={() => onMode(m)}
          >
            <small>{SCENARIO_META[m].no}</small>
            <b>{SCENARIO_META[m].label}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Step1({
  mode,
  onMode,
  onNext,
}: {
  mode: ScenarioMode;
  onMode: (m: ScenarioMode) => void;
  onNext: () => void;
}) {
  const { connected, publicKey, isDemoWallet, connectDemoWallet, setModalOpen, connecting, solBalance } =
    useWallet();
  return (
    <>
      <div className="tf-scr">
        <div className="tf-b tf-top lime tf-cut">
          <TopHead no={1} tag="경매 시작" heading={<>새벽 4시 30분,<br />어시장 경매 시작</>} showChip />
          <p className="tf-lead">낙찰 순간 한도를 검사합니다.</p>
        </div>

        <div className="tf-b cream tf-tab tf-chat">
          <div className="tf-msg">
            <span className="tf-av sky"><Ship size={18} /></span>
            <div>
              <small>{SCENARIO_ACTORS.shipowner}</small>
              <p>고등어 2,000만 원어치, 오늘 바로 입금되나요?</p>
            </div>
          </div>
          <div className="tf-msg">
            <span className="tf-av peach"><Store size={18} /></span>
            <div>
              <small>부산 어시장</small>
              <p>한도 안 낙찰이면 오늘 지급됩니다.</p>
            </div>
          </div>
          <div className="tf-msg me">
            <div>
              <small>새벽 장부</small>
              <p>낙찰 순간 개인, 연계, 시장 한도를 함께 검사합니다.</p>
            </div>
            <span className="tf-av lime"><ShieldCheck size={18} /></span>
          </div>
        </div>

        <ScenarioSwitch mode={mode} onMode={onMode} />

        <div className="tf-b lilac">
          <div className="tf-row between">
            <span className="tf-row"><Wallet size={18} />내 지갑</span>
            <span className="tf-cap-up">Solana Devnet</span>
          </div>
          {connected && publicKey ? (
            <>
              <div className="tf-wallet-big tf-gr">{shortenPubkey(publicKey, 5, 5)}</div>
              <p className="tf-small">
                {isDemoWallet ? "브라우저 지갑" : "연결된 지갑"}
                {solBalance !== null ? ` (${solBalance.toFixed(3)} SOL)` : ""}
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                className="tf-pill-btn fill"
                style={{ marginTop: 10 }}
                onClick={() => connectDemoWallet()}
                disabled={connecting}
              >
                {connecting ? "연결 중" : "지갑 없이 시작"}
              </button>
              <button type="button" className="tf-link-btn" onClick={() => setModalOpen(true)}>
                Phantom 등 다른 지갑
              </button>
            </>
          )}
        </div>
      </div>
      <Cta label={mode === "success" ? "첫 번째 낙찰 확인하기" : "명의 쪼개기 시도 보기"} onClick={onNext} />
    </>
  );
}

/* ---------- 02 ---------- */

export function Step2({
  amount,
  setAmount,
  approved,
  approveMeta,
  stageChain,
  busy,
  onApprove,
  onNext,
}: {
  amount: number;
  setAmount: (v: number) => void;
  approved: boolean;
  approveMeta?: StageCheckBadge | null;
  stageChain?: ChainStateResponse | null;
  busy: boolean;
  onApprove: () => void;
  onNext: () => void;
}) {
  const b17Base = stageChain?.lines?.[0]?.exposureKrw ?? LIMITS.broker17UsedBeforeSale;
  const grpBase = stageChain?.groups?.[0]?.exposureKrw ?? LIMITS.groupUsedBeforeSplit;
  const mktBase = stageChain?.market?.totalExposureKrw ?? LIMITS.marketUsedBase;
  const personalLimit = stageChain?.lines?.[0]?.limitKrw ?? LIMITS.personal;
  const groupLimit = stageChain?.groups?.[0]?.limitKrw ?? LIMITS.group;
  const marketLimit = stageChain?.market?.totalLimitKrw ?? LIMITS.market;

  const add = approved ? 0 : amount;
  const inc = approved ? amount : 0;
  const netAdvance = calcNetAdvance(amount);
  const passCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!approved) return;
    const raf = requestAnimationFrame(() => {
      const scr = passCardRef.current?.closest(".tf-scr");
      if (scr) scr.scrollTo({ top: scr.scrollHeight, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(raf);
  }, [approved]);

  return (
    <>
      <div className="tf-scr">
        <div className={`tf-b tf-top ${approved ? "mint" : "sky"} tf-cut tf-cr`}>
          <TopHead no={2} tag="정상 낙찰" heading={`${SCENARIO_ACTORS.broker17Full} 낙찰`} />
          <div className="tf-bn tf-gr">
            <Odo value={num(amount / 10_000)} />
            <em>만 원</em>
          </div>
          <div className="tf-chips" role="group" aria-label="낙찰 금액">
            {AMOUNT_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                className={`tf-chip ${amount === p.value ? "on" : ""}`}
                onClick={() => setAmount(p.value)}
                disabled={busy}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="tf-b cream tf-tab tf-tr">
          <span className="tf-cap-up">3중 한도 검사</span>
          <Bar label="17번 개인 한도" used={b17Base + inc} add={add} limit={personalLimit} />
          <Bar label="17번과 42번 연계 합산" used={grpBase + inc} add={add} limit={groupLimit} />
          <Bar label="시장 총한도" used={mktBase + inc} add={add} limit={marketLimit} />
        </div>

        {!approved ? (
          <div className="tf-hold-wrap">
            <HoldButton
              label={busy ? "검사 중" : "1초 길게 눌러 승인"}
              disabled={busy}
              onConfirm={onApprove}
            />
          </div>
        ) : null}

        {approved ? (
          <div className="tf-b lime tf-pass-card" ref={passCardRef}>
            <div className="tf-pass-top">
              <ShieldCheck size={24} />
              <div>
                <div className="tf-row" style={{ gap: 6 }}>
                  <b>승인 완료</b>
                  {approveMeta ? (
                    <span className="tf-mode-pill">{MODE_LABEL_KO[approveMeta.mode]}</span>
                  ) : null}
                </div>
                <small>1.5% 할인 뒤 당일 지급</small>
              </div>
            </div>
            <div className="tf-payout-strip">
              <div className="tf-payout-seg is-onchain">
                <span className="tf-cap-up">온체인</span>
                <b className="tf-gr">{eok(netAdvance)} dKRW 이체</b>
              </div>
              <div className="tf-payout-seg is-offchain">
                <span className="tf-cap-up">원화 계좌</span>
                <b className="tf-gr">{eok(netAdvance)}원 당일 입금</b>
              </div>
            </div>
            <small>다른 금액을 누르면 다시 검사합니다</small>
          </div>
        ) : null}
      </div>
      <Cta label="15일 뒤 상환 보기" onClick={onNext} />
    </>
  );
}

/* ---------- 03 ---------- */

export type StopKind = "R2" | "R1" | "R4";

const STOP_SCEN: Record<StopKind, { label: string; desc: string }> = {
  R2: {
    label: "42번 명의로 1억 추가",
    desc: "17번과 합산 6억 초과",
  },
  R1: { label: "17번 개인 한도 초과", desc: "7,000만 원 추가 낙찰" },
  R4: { label: "동결 계좌 낙찰", desc: "연체로 동결된 계좌" },
};

const STOP_TITLE: Record<StopKind, string> = {
  R2: "합산 한도 초과로 거래가 거절되었습니다",
  R1: "개인 한도 초과로 거래가 거절되었습니다",
  R4: "동결된 계좌라 거래가 거절되었습니다",
};

/** Fintech-style rejection card (no stamp, no raw error code). */
function StopCard({
  kind,
  plainTitle,
  meta,
  ms,
  signature,
  slot,
  cardRef,
}: {
  kind: StopKind;
  plainTitle: string;
  meta: StageCheckBadge | null;
  ms: number | null;
  signature: string | null;
  slot: number | null;
  cardRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div className="tf-b red tf-stop-card" ref={cardRef}>
      <div className="tf-row" style={{ gap: 6 }}>
        <span className="tf-cap-up">{plainTitle}</span>
        {meta ? <span className="tf-mode-pill dark">{MODE_LABEL_KO[meta.mode]}</span> : null}
      </div>
      <b className="tf-stop-t">{STOP_TITLE[kind]}</b>
      <div className="tf-stop-zero">자금 이동 0원</div>
      <div className="tf-stop-meta tf-gr">
        {ms ? `${(ms / 1000).toFixed(1)}초 만에 거절` : "즉시 거절"}
      </div>
      {signature ? (
        <div className="tf-stop-proof">
          Slot {slot ? slot.toLocaleString("en-US") : "-"} <TxLink signature={signature} label="기록 보기" />
        </div>
      ) : null}
    </div>
  );
}

export function Step3({
  stopped,
  stopMs,
  stopMeta,
  stageChain,
  busy,
  onTry,
  proofFor,
  onNext,
}: {
  stopped: StopKind | null;
  stopMs: number | null;
  stopMeta?: StageCheckBadge | null;
  stageChain?: ChainStateResponse | null;
  busy: boolean;
  onTry: (k: StopKind) => void;
  proofFor: (id: StopKind) => { signature: string; slot: number | null } | null;
  onNext: () => void;
}) {
  const proof = stopped ? proofFor(stopped) : null;
  const plain = stopped ? REVERT_PLAIN[stopped] : null;
  const stopCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!stopped) return;
    const raf = requestAnimationFrame(() => {
      const scr = stopCardRef.current?.closest(".tf-scr");
      if (scr) scr.scrollTo({ top: scr.scrollHeight, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(raf);
  }, [stopped]);

  const b42Used = stageChain?.lines?.[1]?.exposureKrw ?? LIMITS.broker42UsedBeforeSplit;
  const b42Limit = stageChain?.lines?.[1]?.limitKrw ?? LIMITS.personal;
  const grpUsed = stageChain?.groups?.[0]?.exposureKrw ?? LIMITS.groupUsedBeforeSplit;
  const grpLimit = stageChain?.groups?.[0]?.limitKrw ?? LIMITS.group;

  const displaySig = stopMeta?.signature || proof?.signature || null;
  const displaySlot = stopMeta?.slot ?? proof?.slot ?? null;
  const displayMs = stopMeta?.ms ?? stopMs;

  return (
    <>
      <div className="tf-scr">
        <div className={`tf-b tf-top ${stopped ? "red" : "peach"} tf-cut tf-cl`}>
          <TopHead no={2} tag="쪼개기 차단" heading="42번 명의로 더 사면?" />
          <p className="tf-lead">
            같은 돈줄 <b>{SCENARIO_ACTORS.broker42Full} 명의로 1억</b>을 더 삽니다.
          </p>
        </div>

        <div className="tf-b cream tf-tab tf-tl">
          <span className="tf-cap-up">낙찰 직전 장부</span>
          <Bar label="42번 개인 한도" used={b42Used} add={LIMITS.splitAttempt} limit={b42Limit} />
          <Bar label="17번과 42번 연계 합산" used={grpUsed} add={LIMITS.splitAttempt} limit={grpLimit} />
          <p className="tf-small">
            42번 혼자는 2.6억으로 여유지만, 17번과 합산하면 6억을 넘습니다.
          </p>
        </div>

        {stopped && plain ? (
          <StopCard
            key={stopped}
            kind={stopped}
            plainTitle={plain.title}
            meta={stopMeta ?? null}
            ms={displayMs ?? null}
            signature={displaySig}
            slot={displaySlot}
            cardRef={stopCardRef}
          />
        ) : null}

        <div className="tf-try">
          <button
            type="button"
            className="tf-try-main"
            onClick={() => onTry("R2")}
            disabled={busy}
          >
            <Ban size={20} />
            {busy ? "검사 중" : STOP_SCEN.R2.label}
          </button>
          <button type="button" className="tf-try-sub" onClick={() => onTry("R1")} disabled={busy}>
            <Gavel size={14} />
            <span>
              <b>{STOP_SCEN.R1.label}</b>
              <small>{STOP_SCEN.R1.desc}</small>
            </span>
          </button>
        </div>
      </div>
      <Cta label="15일 뒤 연체 보기" onClick={onNext} />
    </>
  );
}

/* ---------- 04 ---------- */

export function Step4({
  wf,
  loss,
  setLoss,
  onNext,
}: {
  wf: WaterfallNumbers;
  loss: number;
  setLoss: (v: number) => void;
  onNext: () => void;
}) {
  const buffer = wf.juniorDepositKrw;
  const senior = wf.seniorPrincipalKrw + wf.seniorCouponKrw;
  const absorbed = Math.min(loss, buffer);
  const seniorLoss = Math.max(0, loss - buffer);
  const recovered = Math.max(0, senior - seniorLoss);
  const pct = (recovered / senior) * 100;
  const pctStr = pct >= 99.95 ? "100" : pct.toFixed(1);
  const over = seniorLoss > 0;
  const max = Math.round(buffer * 1.8);
  const marks = [
    { v: 0, l: "정상 상환" },
    { v: wf.juniorAbsorbedKrw, l: "실제 기록" },
    { v: max, l: "극한 상황" },
  ];

  return (
    <>
      <div className="tf-scr">
        <div className={`tf-b tf-top ${over ? "peach" : "mint"} tf-cut`}>
          <TopHead no={4} tag="투자자 보호" heading="연체 시 투자자 보호" />
          <div className="tf-split-num">
            <div>
              <div className="tf-bn tf-gr">
                <Odo value={pctStr} />
                <em>%</em>
              </div>
              <small>투자자 회수</small>
            </div>
            <span className="tf-colon tf-gr">:</span>
            <div>
              <div className="tf-bn tf-gr">
                <Odo value={num(absorbed)} />
              </div>
              <small>보증금 부담</small>
            </div>
          </div>
        </div>

        <div className="tf-b cream tf-tab">
          <div className="tf-row between">
            <span className="tf-cap-up">연체 손실</span>
            <span className="tf-gr tf-strong">{num(loss)} dKRW</span>
          </div>
          <input
            type="range"
            className="tf-range"
            min={0}
            max={max}
            step={5}
            value={loss}
            onChange={(e) => setLoss(Number(e.target.value))}
            aria-label="연체 손실 금액"
          />
          <div className="tf-marks">
            {marks.map((m) => (
              <button key={m.l} type="button" onClick={() => setLoss(m.v)} className={loss === m.v ? "on" : ""}>
                {m.l}
              </button>
            ))}
          </div>
          <dl className="tf-checks">
            <div>
              <dt>1순위</dt>
              <dd className="tf-row between">
                <span>시장 보증금</span>
                <b className="tf-gr">{num(absorbed)} / {num(buffer)}</b>
              </dd>
            </div>
            <div data-pass={!over}>
              <dt>2순위</dt>
              <dd className="tf-row between">
                <span>투자자 회수</span>
                <b className="tf-gr">{num(recovered)} / {num(senior)}</b>
              </dd>
            </div>
          </dl>
          <p className="tf-small">
            {over
              ? `보증금 ${num(absorbed)} 부담, 투자자 ${num(seniorLoss)} 분담`
              : `보증금 ${num(absorbed)} 부담, 투자자 ${num(recovered)} 전액 회수`}
          </p>
        </div>
      </div>
      <Cta label="방어 결과 보기" onClick={onNext} />
    </>
  );
}

export type OnchainLogger = (e: {
  /** Same key upserts the existing row instead of appending a new one. */
  key?: string;
  src?: string;
  text: string;
  detail?: string;
  tone: "rpc" | "pass" | "stop" | "info" | "wallet";
  signature?: string;
  right?: string;
  kind?: "live" | "proof" | "precheck";
  roleLabelKo?: string;
}) => void;

/* ---------- success 03: full repayment ---------- */

export function StepRepay({
  amount,
  repaid,
  busy,
  stageChain,
  proof,
  onRepay,
  onNext,
}: {
  amount: number;
  repaid: boolean;
  busy: boolean;
  stageChain?: ChainStateResponse | null;
  proof: { signature: string; slot: number | null } | null;
  onRepay: () => void;
  onNext: () => void;
}) {
  const b17Base = stageChain?.lines?.[0]?.exposureKrw ?? LIMITS.broker17UsedBeforeSale;
  const grpBase = stageChain?.groups?.[0]?.exposureKrw ?? LIMITS.groupUsedBeforeSplit;
  const personalLimit = stageChain?.lines?.[0]?.limitKrw ?? LIMITS.personal;
  const groupLimit = stageChain?.groups?.[0]?.limitKrw ?? LIMITS.group;
  const owed = repaid ? 0 : amount;
  const cardRef = useScrollIntoEnd(repaid);

  return (
    <>
      <div className="tf-scr">
        <div className={`tf-b tf-top ${repaid ? "mint" : "sky"} tf-cut tf-cl`}>
          <TopHead no={3} tag="만기 완납" heading="15일 뒤, 외상 전액 상환" />
          <div className="tf-bn tf-gr">
            <Odo value={num(owed / 10_000)} />
            <em>만 원 남음</em>
          </div>
          <p className="tf-lead">{SCENARIO_ACTORS.broker17Full}이 낙찰 대금을 만기에 갚습니다.</p>
        </div>

        <div className="tf-b cream tf-tab tf-tl">
          <span className="tf-cap-up">상환 뒤 한도</span>
          <Bar label="17번 개인 한도" used={b17Base + owed} limit={personalLimit} />
          <Bar label="17번과 42번 연계 합산" used={grpBase + owed} limit={groupLimit} />
        </div>

        {!repaid ? (
          <div className="tf-try">
            <button type="button" className="tf-try-main is-pass" onClick={onRepay} disabled={busy}>
              <CheckCircle2 size={20} />
              {busy ? "상환 처리 중" : `${eok(amount)} 원 상환하기`}
            </button>
          </div>
        ) : (
          <div className="tf-b lime tf-pass-card" ref={cardRef}>
            <div className="tf-pass-top">
              <ShieldCheck size={24} />
              <div>
                <b>한도 100% 복원</b>
                <small>갚은 {eok(amount)}원만큼 외상이 줄었습니다</small>
              </div>
            </div>
            {proof ? (
              <div className="tf-row between tf-small" style={{ marginTop: 0 }}>
                <span>Devnet 실증 회차 상환 기록</span>
                <TxLink signature={proof.signature} label="기록 조회" />
              </div>
            ) : null}
          </div>
        )}
      </div>
      <Cta label="투자자 수익 보기" onClick={onNext} />
    </>
  );
}

/* ---------- success 04: investor payout ---------- */

export function StepPayout({
  wf,
  proof,
  onNext,
}: {
  wf: WaterfallNumbers;
  proof: { signature: string; slot: number | null } | null;
  onNext: () => void;
}) {
  const principal = wf.seniorPrincipalKrw;
  const coupon = wf.seniorCouponKrw;
  return (
    <>
      <div className="tf-scr">
        <div className="tf-b tf-top mint tf-cut">
          <TopHead no={4} tag="투자자 수익" heading="원금과 이자를 받습니다" />
          <div className="tf-bn tf-gr">
            <Odo value={num(principal + coupon)} />
            <em>dKRW 수령</em>
          </div>
        </div>

        <div className="tf-b cream tf-tab">
          <span className="tf-cap-up">수익 배분</span>
          <dl className="tf-checks">
            <div>
              <dt>원금</dt>
              <dd className="tf-row between">
                <span>투자 원금</span>
                <b className="tf-gr">{num(principal)} dKRW</b>
              </dd>
            </div>
            <div>
              <dt>이자</dt>
              <dd className="tf-row between">
                <span>15일 회차 이자</span>
                <b className="tf-gr">{num(coupon)} dKRW</b>
              </dd>
            </div>
            <div>
              <dt>합계</dt>
              <dd className="tf-row between">
                <span>원금 {num(principal)} + 이자 {num(coupon)}</span>
                <b className="tf-gr">{num(principal + coupon)} dKRW 수령</b>
              </dd>
            </div>
          </dl>
          <p className="tf-small">수령액은 Devnet 실증 회차 기준입니다.</p>
          {proof ? (
            <div className="tf-row between tf-small">
              <span>투자자 상환 기록</span>
              <TxLink signature={proof.signature} label="기록 조회" />
            </div>
          ) : null}
        </div>

        <div className="tf-b lilac">
          <div className="tf-row between">
            <span className="tf-strong">보증금 손실</span>
            <b className="tf-gr">0원</b>
          </div>
          <p className="tf-small">모든 외상이 만기에 상환된 정상 정산 가정입니다.</p>
        </div>
      </div>
      <Cta label="정산 결과 보기" onClick={onNext} />
    </>
  );
}

/* ---------- defense 03: default + frozen account ---------- */

export function StepFreeze({
  stop,
  busy,
  markProof,
  onTry,
  onNext,
}: {
  stop: { kind: StopKind; ms: number; meta: StageCheckBadge } | null;
  busy: boolean;
  markProof: { signature: string; slot: number | null } | null;
  onTry: () => void;
  onNext: () => void;
}) {
  const cardRef = useScrollIntoEnd(Boolean(stop));
  return (
    <>
      <div className="tf-scr">
        <div className={`tf-b tf-top ${stop ? "red" : "peach"} tf-cut tf-cr`}>
          <TopHead no={3} tag="연체 동결" heading="15일 뒤 연체, 계좌 동결" />
          <p className="tf-lead">만기에 다 갚지 못한 외상은 연체로 처리되고 그 계좌는 바로 멈춥니다.</p>
        </div>

        <div className="tf-b cream tf-tab tf-tr">
          <span className="tf-cap-up">연체 처리 결과</span>
          <dl className="tf-checks">
            <div>
              <dt>상태</dt>
              <dd className="tf-row between">
                <span>연체 계좌 자동 동결</span>
                <b className="tf-gr">동결</b>
              </dd>
            </div>
            <div>
              <dt>주문</dt>
              <dd className="tf-row between">
                <span>추가 주문 차단</span>
                <b className="tf-gr">0원</b>
              </dd>
            </div>
          </dl>
          {markProof ? (
            <div className="tf-row between tf-small">
              <span>Devnet 실증 회차 연체 처리 기록</span>
              <TxLink signature={markProof.signature} label="기록 조회" />
            </div>
          ) : null}
        </div>

        {stop ? (
          <StopCard
            key={stop.kind}
            kind={stop.kind}
            plainTitle={REVERT_PLAIN[stop.kind].title}
            meta={stop.meta}
            ms={stop.meta.ms ?? stop.ms}
            signature={stop.meta.signature}
            slot={stop.meta.slot}
            cardRef={cardRef}
          />
        ) : null}

        <div className="tf-try">
          <button type="button" className="tf-try-main" onClick={onTry} disabled={busy}>
            <Lock size={20} />
            {busy ? "검사 중" : "동결된 계좌로 다시 주문해 보기"}
          </button>
        </div>
      </div>
      <Cta label="투자자 보호 보기" onClick={onNext} />
    </>
  );
}

/* ---------- 05: completion ---------- */

export function StepDone({
  mode,
  netAdvance,
  onSwitch,
  onRestart,
}: {
  mode: ScenarioMode;
  netAdvance: number;
  onSwitch: () => void;
  onRestart: () => void;
}) {
  const success = mode === "success";
  const rows = success
    ? [
        { k: "선주 당일 지급", v: `${eok(netAdvance)}원` },
        { k: "상인 한도 복원", v: "100%" },
        { k: "투자자 수령", v: "원금과 이자 전액" },
      ]
    : [
        { k: "쪼개기 시도", v: "0원 차단" },
        { k: "연체 계좌", v: "자동 동결" },
        { k: "투자자 회수", v: "100% 우선 회수" },
      ];
  return (
    <div className="tf-scr tf-end">
      <div className="tf-b tf-top lime tf-cut">
        <div className="tf-row between">
          <span className="tf-cap-up">
            <span className="tf-step-no">05</span> <span>{success ? "정산 완료" : "방어 완료"}</span>
          </span>
          <span className="tf-mode-pill">완료</span>
        </div>
        <h2 className="tf-h">
          {success ? "이번 새벽 경매 정산이 끝났습니다" : "연체 상황에서도 투자자 보호를 마쳤습니다"}
        </h2>
        <p className="tf-lead">{SCENARIO_META[mode].no} {SCENARIO_META[mode].label}</p>
      </div>

      <div className="tf-b cream tf-done-receipt">
        <ul className="tf-done-rows">
          {rows.map((r) => (
            <li key={r.k}>
              <span>
                <CheckCircle2 size={16} aria-hidden />
                {r.k}
              </span>
              <b className="tf-gr">{r.v}</b>
            </li>
          ))}
        </ul>
      </div>

      <button type="button" className="tf-btn tf-done-primary tf-end-btn" onClick={onSwitch}>
        <span>{success ? "연체 방어 시나리오 해보기" : "정상 정산 시나리오 해보기"}</span>
        <span className="go">
          <ArrowRight size={18} strokeWidth={2.4} />
        </span>
      </button>
      <Link href="/app" className="tf-btn tf-done-navy tf-end-btn">
        <span>앱에서 직접 써보기</span>
        <span className="go">
          <ArrowRight size={18} strokeWidth={2.4} />
        </span>
      </Link>
      <div className="tf-done-links">
        <button type="button" className="tf-end-restart" onClick={onRestart}>
          <RotateCcw size={13} /> 처음부터 다시 보기
        </button>
        <Link href="/" className="tf-end-restart">
          <ArrowLeft size={13} /> 소개 페이지로 돌아가기
        </Link>
      </div>
    </div>
  );
}

/** Scroll the step's screen to its end when a result card appears. */
function useScrollIntoEnd(active: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!active) return;
    const raf = requestAnimationFrame(() => {
      const scr = ref.current?.closest(".tf-scr");
      if (scr) scr.scrollTo({ top: scr.scrollHeight, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(raf);
  }, [active]);
  return ref;
}
