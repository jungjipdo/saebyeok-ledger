"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Copy,
  ExternalLink,
  Gavel,
  Lock,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Ship,
  Store,
  Wallet,
} from "lucide-react";
import { useWallet } from "@/components/WalletContext";
import { explorerAddressUrl, shortenPubkey } from "@/lib/format";
import type { ChainStateResponse, ProofTxRecord } from "@/lib/types";
import type { WaterfallNumbers } from "@/lib/walkthrough";
import {
  AMOUNT_PRESETS,
  DEMO_URL,
  LIMITS,
  REPO_URL,
  REVERT_PLAIN,
  eok,
  num,
} from "./demo-data";
import { SCENARIO_ACTORS, calcNetAdvance } from "./scenario";
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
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

export function Step1({ onNext }: { onNext: () => void }) {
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
      <Cta label="첫 번째 낙찰 확인하기" onClick={onNext} />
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
                disabled={approved || busy}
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

        <div className="tf-hold-wrap">
          <HoldButton
            label={busy ? "검사 중" : "1초 길게 눌러 승인"}
            doneLabel="승인 완료"
            done={approved}
            disabled={busy}
            onConfirm={onApprove}
          />
        </div>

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
          </div>
        ) : null}
      </div>
      <Cta label="42번 명의로 더 사보면?" onClick={onNext} />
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
          <TopHead no={3} tag="연계 한도 차단" heading="42번 명의로 더 사면?" />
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
          <div className="tf-b red tf-stop-card" key={stopped} ref={stopCardRef}>
            <span className="tf-stop-stamp">Stop</span>
            <div className="tf-row" style={{ gap: 6 }}>
              <span className="tf-cap-up">{plain.title}</span>
              {stopMeta ? (
                <span className="tf-mode-pill dark">{MODE_LABEL_KO[stopMeta.mode]}</span>
              ) : null}
            </div>
            <b className="tf-stop-t">자금 이동 0원</b>
            <div className="tf-stop-meta tf-gr">
              {displayMs ? `${(displayMs / 1000).toFixed(1)}초 만에 거절` : "즉시 거절"}
            </div>
            <small className="tf-stop-code tf-gr">{plain.code}</small>
            {displaySig ? (
              <div className="tf-stop-proof">
                Slot {displaySlot ? displaySlot.toLocaleString("en-US") : "—"}{" "}
                <TxLink signature={displaySig} label="기록 보기" />
              </div>
            ) : null}
          </div>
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
          <div className="tf-split">
            {(["R1", "R4"] as StopKind[]).map((k) => (
              <button key={k} type="button" className="tf-try-sub" onClick={() => onTry(k)} disabled={busy}>
                {k === "R4" ? <Lock size={14} /> : <Gavel size={14} />}
                <span>
                  <b>{STOP_SCEN[k].label}</b>
                  <small>{STOP_SCEN[k].desc}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <Cta label="15일 뒤 연체 보호 보기" onClick={onNext} />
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
      <Cta label="실시간 원장 보기" onClick={onNext} />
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

/* ---------- 05 (원장 + QR 마무리 통합) ---------- */

export function Step5({
  chain,
  live,
  revertProofs,
  programId,
  onRestart,
}: {
  chain: ChainStateResponse | null;
  live: boolean;
  revertProofs: ProofTxRecord[];
  programId: string;
  onRestart: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const lines = chain?.lines ?? [];
  const group = chain?.groups?.[0] ?? null;
  const market = chain?.market ?? null;

  const buyerAPk = chain?.roles?.find((r) => r.role === "buyerA")?.pubkey;
  const buyerBPk = chain?.roles?.find((r) => r.role === "buyerB")?.pubkey;
  const labelForLine = (buyer: string, idx: number, frozen: boolean) => {
    const base =
      buyer === buyerAPk || (idx === 0 && buyer !== buyerBPk)
        ? SCENARIO_ACTORS.broker17Full
        : buyer === buyerBPk || idx === 1
          ? SCENARIO_ACTORS.broker42Full
          : `중도매인 ${idx + 1}`;
    return `${base}${frozen ? ", 동결" : ""}`;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(programId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="tf-scr tf-end">
      <div className="tf-b tf-top sky tf-cut tf-cr">
        <TopHead no={5} tag="실시간 원장" heading="Devnet 실시간 한도" />
        <div className="tf-row between tf-small" style={{ marginTop: 6 }}>
          <span className={`tf-badge dark ${live ? "live" : ""}`}>
            {live ? "Live" : "검증 기록"}
          </span>
          <span className="tf-gr">Slot #{chain?.slot ? chain.slot.toLocaleString("en-US") : "—"}</span>
        </div>
      </div>

      <div className="tf-b cream tf-tab tf-tr">
        <span className="tf-cap-up">3중 한도 현황</span>
        {live && market ? (
          <>
            {lines.slice(0, 2).map((l, i) => (
              <LiveBar
                key={l.address}
                label={labelForLine(l.buyer, i, l.state === "Frozen")}
                used={l.exposureKrw}
                limit={l.limitKrw}
              />
            ))}
            {group ? <LiveBar label="17번과 42번 연계 합산" used={group.exposureKrw} limit={group.limitKrw} /> : null}
            <LiveBar label="시장 총한도" used={market.totalExposureKrw} limit={market.totalLimitKrw} />
          </>
        ) : (
          <p className="tf-small">Devnet 상태 조회 중</p>
        )}
      </div>

      <div className="tf-b navy2">
        <div className="tf-row between">
          <span className="tf-cap-up">거절 기록</span>
          <span className="tf-gr tf-small">{revertProofs.length}건</span>
        </div>
        <ul className="tf-rlist">
          {revertProofs.map((p) => {
            const plain = REVERT_PLAIN[p.id];
            return (
              <li key={p.id}>
                <span className="tf-rid tf-gr">{p.id}</span>
                <span className="tf-rbody">
                  <b>{plain?.title ?? p.labelKo}</b>
                  <small className="tf-gr">{plain?.code ?? p.expectedError}</small>
                </span>
                <TxLink signature={p.signature} label="보기" />
              </li>
            );
          })}
        </ul>
      </div>

      <div className="tf-b cream tf-receipt">
        <div className="tf-receipt-head">
          <Receipt size={18} />
          <strong>프로그램 주소</strong>
        </div>
        <div className="tf-receipt-line">
          <code className="tf-gr">{shortenPubkey(programId, 4, 4)}</code>
          <button type="button" className="tf-copy" onClick={copy}>
            <Copy size={12} /> {copied ? "복사됨" : "복사"}
          </button>
        </div>
        <a className="tf-pill-btn fill" href={explorerAddressUrl(programId, "devnet")} target="_blank" rel="noreferrer">
          Solana Explorer <ExternalLink size={13} />
        </a>
      </div>

      <a className="tf-b cream tf-end-link tf-qr-card" href={DEMO_URL} target="_blank" rel="noreferrer">
        <div>
          <h3>폰으로 열기</h3>
          <span className="tf-end-url tf-gr">saebyeok.web-three.net/demo</span>
        </div>
        <span className="tf-end-qr">
          <QRCodeSVG value={DEMO_URL} size={96} bgColor="#FFFFFF" fgColor="#0B1528" level="M" />
        </span>
      </a>
      <a className="tf-b navy2 tf-end-link" href={REPO_URL} target="_blank" rel="noreferrer">
        <div>
          <h3>공개 코드</h3>
          <span className="tf-end-url tf-gr">github.com/jungjipdo/saebyeok-ledger</span>
        </div>
        <span className="tf-end-qr">
          <QRCodeSVG value={REPO_URL} size={96} bgColor="#FFFFFF" fgColor="#0B1528" level="M" />
        </span>
      </a>

      <div className="tf-end-credits">
        <div className="tf-end-logo"><SaebyeokLogo size="md" /></div>
      </div>

      <Link href="/app" className="tf-btn navy tf-end-btn">
        <span>실제 서비스로 이동</span>
        <span className="go">
          <ArrowRight size={18} strokeWidth={2.4} />
        </span>
      </Link>
      <button type="button" className="tf-btn lime tf-end-btn" onClick={onRestart}>
        <span>처음부터 다시 보기</span>
        <span className="go">
          <RotateCcw size={18} strokeWidth={2.4} />
        </span>
      </button>
      <Link href="/" className="tf-end-restart">
        <ArrowLeft size={13} /> 소개 페이지로 돌아가기
      </Link>
    </div>
  );
}

function LiveBar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="tf-bar">
      <div className="tf-row between tf-bar-h">
        <span>{label}</span>
        <span className="tf-gr">
          <Odo value={num(used)} /> / {num(limit)}
        </span>
      </div>
      <div className="tf-track">
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
