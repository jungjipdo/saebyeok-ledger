"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  ChevronDown,
  Copy,
  ExternalLink,
  Gavel,
  Lock,
  Play,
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
import type { TwoPhaseState } from "@/components/useTwoPhaseGuideRun";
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
  PRECHECK: "Devnet 사전검증",
  DEVNET_CONFIRMED: "Devnet 확정",
  RECORDED_PROOF: "Devnet 기록 재생",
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

function TopHead({ no, tag, heading }: { no: number; tag: string; heading: React.ReactNode }) {
  return (
    <>
      <div className="tf-row between">
        <span className="tf-cap-up">
          <span className="tf-step-no">{String(no).padStart(2, "0")}</span> <span>{tag}</span>
        </span>
        <span className="tf-scenario-chip">{SCENARIO_ACTORS.noticeChip}</span>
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
          <TopHead no={1} tag="경매 시작" heading={<>새벽 4시 30분,<br />어시장 경매 시작</>} />
          <p className="tf-lead">15일 외상 거래, 낙찰 순간 한도를 검사합니다.</p>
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
              <p>한도 내 낙찰이면 오늘 선지급됩니다. 예전엔 이름 빌린 외상으로 큰 미수 사고가 났습니다.</p>
            </div>
          </div>
          <div className="tf-msg me">
            <div>
              <small>새벽 장부</small>
              <p>이제 낙찰 순간 개인, 연계, 시장 3중 한도를 자동으로 막습니다.</p>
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
                {isDemoWallet ? "데모 지갑" : "브라우저 지갑"}
                {solBalance !== null ? ` (${solBalance.toFixed(3)} SOL)` : ""}
              </p>
            </>
          ) : (
            <>
              <p className="tf-small" style={{ marginTop: 8 }}>
                지갑 없이 바로 체험 가능
              </p>
              <button
                type="button"
                className="tf-pill-btn fill"
                onClick={() => connectDemoWallet()}
                disabled={connecting}
              >
                {connecting ? "연결 중" : "데모 지갑 연결 (0.02 SOL 무료)"}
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
          <span className="tf-cap-up">3중 한도 검사 (가상 사례 누적 포함)</span>
          <Bar label="17번 개인 한도" used={b17Base + inc} add={add} limit={personalLimit} />
          <Bar label="17번과 42번 연계 합산" used={grpBase + inc} add={add} limit={groupLimit} />
          <Bar label="시장 총한도" used={mktBase + inc} add={add} limit={marketLimit} />
        </div>

        <div className="tf-hold-wrap">
          <HoldButton
            label={busy ? "검사 중" : "1초 길게 눌러 승인"}
            doneLabel="승인 완료 (다시 눌러 재검사)"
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
                  <b>3중 한도 통과</b>
                  {approveMeta ? (
                    <span className="tf-mode-pill">{MODE_LABEL_KO[approveMeta.mode]}</span>
                  ) : null}
                </div>
                <small>할인율 1.5% 차감 뒤 당일 선지급 확정</small>
              </div>
            </div>
            <div className="tf-payout-strip">
              <div className="tf-payout-seg is-onchain">
                <span className="tf-cap-up">온체인 풀 지급</span>
                <b>투자 금고 → 어시장 정산계정</b>
                <small className="tf-gr">{eok(netAdvance)} dKRW 이체 확정</small>
              </div>
              <div className="tf-payout-seg is-offchain">
                <span className="tf-cap-up">원화 정산 (온체인 외)</span>
                <b>어시장 정산계정 → {SCENARIO_ACTORS.shipowner}</b>
                <small className="tf-gr">선지급 {eok(netAdvance)} 원 당일 계좌 입금</small>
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
    label: "연계 한도 초과 쪼개기 시도",
    desc: "같은 돈줄 42번으로 1억 추가",
  },
  R1: { label: "17번 개인 한도 초과", desc: "4억 초과 구매 시도" },
  R4: { label: "동결 계좌 차단", desc: "연체 계좌 구매 시도" },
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
            같은 돈줄 <b>{SCENARIO_ACTORS.broker42Full} 명의로 1억 추가 주문</b>을 넣습니다.
          </p>
        </div>

        <div className="tf-b cream tf-tab tf-tl">
          <span className="tf-cap-up">구매 직전 장부</span>
          <Bar label="42번 개인 한도" used={b42Used} add={LIMITS.splitAttempt} limit={b42Limit} />
          <Bar label="17번과 42번 연계 합산" used={grpUsed} add={LIMITS.splitAttempt} limit={grpLimit} />
          <p className="tf-small">
            42번 개인은 2.6억으로 여유지만, 17번과 합산 6억을 2,000만 원 넘습니다.
          </p>
        </div>

        {stopped && plain ? (
          <div className="tf-b red tf-stop-card" key={stopped} ref={stopCardRef}>
            <span className="tf-stop-stamp">Stop</span>
            <div className="tf-row" style={{ gap: 6 }}>
              <span className="tf-cap-up">거래 자동 차단</span>
              {stopMeta ? (
                <span className="tf-mode-pill dark">{MODE_LABEL_KO[stopMeta.mode]}</span>
              ) : null}
            </div>
            <b className="tf-stop-t">{plain.title}</b>
            <div className="tf-stop-meta tf-gr">
              {plain.code} (자금 이동 0원) {displayMs ? `${(displayMs / 1000).toFixed(1)}초 판정` : "즉시 차단"}
            </div>
            {displaySig ? (
              <div className="tf-stop-proof">
                Slot {displaySlot ? displaySlot.toLocaleString("en-US") : "—"}{" "}
                <TxLink signature={displaySig} label={`sig ${displaySig.slice(0, 6)}…`} />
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
  chain,
  onLog,
  onNext,
}: {
  wf: WaterfallNumbers;
  loss: number;
  setLoss: (v: number) => void;
  chain: ChainStateResponse | null;
  onLog: OnchainLogger;
  onNext: () => void;
}) {
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      drawerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);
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
    { v: wf.juniorAbsorbedKrw, l: `실증 ${num(wf.juniorAbsorbedKrw)}` },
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
              <small>보증금 흡수</small>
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
              ? `보증금 초과분 ${num(seniorLoss)} dKRW만 투자자 분담`
              : `Devnet 실증: 보증금 ${num(wf.juniorAbsorbedKrw)} 흡수, 투자자 ${num(wf.seniorRecoveredKrw)} 전액 회수`}
          </p>
        </div>

        <div className="tf-b lilac" ref={drawerRef}>
          <button type="button" className="tf-drawer-h" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            <span>
              <span className="tf-cap-up">선택</span>
              <b>직접 온체인 테스트 (Devnet)</b>
            </span>
            <ChevronDown size={20} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .3s" }} />
          </button>
          {open ? <OnchainTest chain={chain} onLog={onLog} /> : null}
        </div>
      </div>
      <Cta label="실시간 원장 보기" onClick={onNext} />
    </>
  );
}

export type OnchainLogger = (e: {
  src: string;
  text: string;
  tone: "rpc" | "pass" | "stop" | "info" | "wallet";
  signature?: string;
  right?: string;
  kind?: "live" | "proof" | "precheck";
  roleLabelKo?: string;
}) => void;

function OnchainTest({ chain, onLog }: { chain: ChainStateResponse | null; onLog: OnchainLogger }) {
  const {
    connected,
    publicKey,
    connectDemoWallet,
    setModalOpen,
    connecting,
    dkrwBalance,
    solBalance,
    refreshBalances,
    signAndSendBase64Tx,
  } = useWallet();
  const [busy, setBusy] = useState<null | "faucet" | "sub">(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const live = chain?.status === "LIVE" && chain.market !== null;
  const activeSeries = useMemo(
    () => chain?.series.find((s) => s.state === "Active") ?? null,
    [chain],
  );
  const fundingSeries = useMemo(
    () => chain?.series.find((s) => s.state === "Funding") ?? null,
    [chain],
  );

  const faucet = async () => {
    if (!publicKey) return;
    setBusy("faucet");
    setMsg(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey, amount: 10_000_000 }),
      });
      const data = (await res.json()) as { signature?: string; amountDkrw?: number; error?: string };
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || "테스트 원화를 받지 못했습니다." });
        onLog({ src: "FAUCET", text: "테스트 원화 발급 실패", tone: "stop", roleLabelKo: "발행기" });
      } else {
        setMsg({ ok: true, text: `테스트 원화 ${num(data.amountDkrw ?? 10_000_000)} dKRW를 받았습니다. 실제 돈이 아닙니다.`, sig: data.signature });
        onLog({ src: "FAUCET", text: "테스트 원화(dKRW) 발급 확정", tone: "pass", signature: data.signature, kind: "live", roleLabelKo: "발행기" });
        await refreshBalances();
      }
    } catch {
      setMsg({ ok: false, text: "요청에 실패했습니다. 잠시 후 다시 시도해 주세요." });
    } finally {
      setBusy(null);
    }
  };

  const subscribe = async () => {
    if (!publicKey || !fundingSeries) return;
    setBusy("sub");
    setMsg(null);
    try {
      const res = await fetch("/api/console/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "subscribe_senior",
          role: "investor",
          params: { seriesId: fundingSeries.seriesId, amount: 1_000_000, wallet: publicKey },
        }),
      });
      const data = (await res.json()) as { txBase64?: string; signature?: string; error?: string; message?: string };
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || "청약 트랜잭션을 만들지 못했습니다." });
        onLog({ src: "INVEST", text: "청약 요청 거절", tone: "stop", roleLabelKo: "투자자" });
        return;
      }
      let sig = data.signature;
      if (data.txBase64) {
        onLog({ src: "WALLET", text: "지갑 서명 요청", tone: "wallet", roleLabelKo: "투자자" });
        sig = await signAndSendBase64Tx(data.txBase64);
      }
      setMsg({ ok: true, text: `${fundingSeries.seriesId}회차에 100만 dKRW 청약 서명이 확정되었습니다.`, sig });
      onLog({ src: "INVEST", text: `${fundingSeries.seriesId}회차 투자 청약 확정`, tone: "pass", signature: sig, kind: "live", roleLabelKo: "투자자" });
      await refreshBalances();
    } catch (err) {
      const text = err instanceof Error ? err.message : "서명 중 오류가 발생했습니다.";
      setMsg({ ok: false, text });
      onLog({ src: "WALLET", text: "서명 실패 또는 취소", tone: "stop", roleLabelKo: "투자자" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="tf-otest">
      <div className="tf-accel-note">
        <b>가속 시연 회차 안내</b>
        <span>
          실거래 서명용 콘솔 회차는 현장 시연을 위해 <b>75초 단축 만기</b>(쿠폰 0.5%, 연율 환산 아님)로 운용됩니다.
          {activeSeries ? ` ${activeSeries.seriesId}회차 운용 중(후순위 ${num(activeSeries.juniorDepositedKrw)}, 선순위 ${num(activeSeries.seniorSubscribedKrw)} dKRW)` : ""}
          {fundingSeries ? `, ${fundingSeries.seriesId}회차 청약 가능(현재 선순위 ${num(fundingSeries.seniorSubscribedKrw)} dKRW)` : ""}
        </span>
      </div>
      {!live ? (
        <p className="tf-small">Devnet 연결을 확인하는 중이거나 연결되지 않아 실거래 버튼이 잠겨 있습니다.</p>
      ) : null}
      {!connected ? (
        <>
          <button type="button" className="tf-pill-btn fill" onClick={() => connectDemoWallet()} disabled={connecting}>
            {connecting ? "연결 중" : "데모 지갑 바로 연결 (0.02 SOL 무료 충전)"}
          </button>
          <button type="button" className="tf-link-btn" onClick={() => setModalOpen(true)}>
            Phantom 등 다른 지갑으로 연결
          </button>
        </>
      ) : (
        <>
          <div className="tf-row between tf-small">
            <span className="tf-gr">{shortenPubkey(publicKey, 4, 4)}</span>
            <span className="tf-gr">
              {solBalance !== null ? `${solBalance.toFixed(3)} SOL` : "— SOL"} /{" "}
              {dkrwBalance !== null ? `${num(dkrwBalance)} dKRW` : "— dKRW"}
            </span>
          </div>
          <button type="button" className="tf-pill-btn" onClick={faucet} disabled={!live || busy !== null}>
            {busy === "faucet" ? "받는 중" : "① 테스트 원화(dKRW) 받기"}
          </button>
          <button
            type="button"
            className="tf-pill-btn fill"
            onClick={subscribe}
            disabled={!live || !fundingSeries || busy !== null}
          >
            {busy === "sub"
              ? "서명 확인 중"
              : fundingSeries
                ? `② ${fundingSeries.seriesId}회차 투자 청약 서명 (100만)`
                : "② 현재 청약 가능한 Funding 회차 없음"}
          </button>
          {live && !fundingSeries ? (
            <p className="tf-small">청약 마감 또는 대기 회차가 없어 ②번 버튼이 비활성화되어 있습니다.</p>
          ) : null}
        </>
      )}
      {msg ? (
        <p className={`tf-small tf-msg-line ${msg.ok ? "ok" : "bad"}`}>
          {msg.text} {msg.sig ? <TxLink signature={msg.sig} /> : null}
        </p>
      ) : null}
    </div>
  );
}

/* ---------- 05 (원장 + QR 마무리 통합) ---------- */

export function Step5({
  chain,
  live,
  revertProofs,
  programId,
  guideRun,
  onRestart,
}: {
  chain: ChainStateResponse | null;
  live: boolean;
  revertProofs: ProofTxRecord[];
  programId: string;
  guideRun: TwoPhaseState;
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
        ? `${SCENARIO_ACTORS.broker17Name}(${SCENARIO_ACTORS.broker17No})`
        : buyer === buyerBPk || idx === 1
          ? `${SCENARIO_ACTORS.broker42Name}(${SCENARIO_ACTORS.broker42No})`
          : `중도매인 ${idx + 1}`;
    return `${base}${frozen ? " (동결)" : ""}`;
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
        <span className="tf-cap-up">3중 한도 현황 (stage-v1 원화 기준 dKRW)</span>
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
          <span className="tf-cap-up">거절 기록 8건</span>
          <span className="tf-gr tf-small">{revertProofs.length}/8</span>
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
          <strong>온체인 영수증</strong>
          <small>Solana 프로그램 주소</small>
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
        <div className="tf-receipt-live">
          {guideRun.resumableSeedTag && !guideRun.running ? (
            <button
              type="button"
              className="tf-pill-btn fill"
              onClick={() => guideRun.resumePhase2()}
              style={{ marginBottom: 6 }}
            >
              <Play size={13} /> 정산 2단계 이어서 실행 ({guideRun.resumableSeedTag})
            </button>
          ) : null}
          <button
            type="button"
            className="tf-pill-btn"
            onClick={() => guideRun.run()}
            disabled={guideRun.running}
          >
            <Play size={13} />
            {guideRun.running
              ? guideRun.countdownSecs !== null
                ? `만기 대기 ${guideRun.countdownSecs}초`
                : "새 회차 실행 중"
              : "Devnet 새 회차 전체 실행 (40초)"}
          </button>
          {guideRun.phaseLabel ? <p className="tf-small">{guideRun.phaseLabel}</p> : null}
          {guideRun.result?.status === "FAILED" || guideRun.result?.status === "PENDING_DEPLOY" ? (
            <p className="tf-small bad">{guideRun.result.error ?? "실행하지 못했습니다."}</p>
          ) : null}
          {guideRun.result?.status === "COMPLETED" ? (
            <p className="tf-small">새 회차 {guideRun.result.steps.length}건 확정 완료</p>
          ) : null}
        </div>
      </div>

      <a className="tf-b cream tf-end-link" href={DEMO_URL} target="_blank" rel="noreferrer">
        <div>
          <h3>폰에서 바로 열기</h3>
          <p>카메라로 찍어 앱처럼 실행</p>
          <span className="tf-end-url tf-gr">saebyeok.web-three.net/demo</span>
        </div>
        <span className="tf-end-qr">
          <QRCodeSVG value={DEMO_URL} size={96} bgColor="#FFFFFF" fgColor="#0B1528" level="M" />
        </span>
      </a>
      <a className="tf-b navy2 tf-end-link" href={REPO_URL} target="_blank" rel="noreferrer">
        <div>
          <h3>Solana 공개 코드</h3>
          <p>규칙이 담긴 프로그램 원문</p>
          <span className="tf-end-url tf-gr">github.com/jungjipdo/saebyeok-ledger</span>
        </div>
        <span className="tf-end-qr">
          <QRCodeSVG value={REPO_URL} size={96} bgColor="#FFFFFF" fgColor="#0B1528" level="M" />
        </span>
      </a>

      <div className="tf-end-credits">
        <div className="tf-end-logo"><SaebyeokLogo size="md" /></div>
        {["Solana Devnet", "22/22 검증 통과", "21개월 142,852톤", "Busan RWA"].map((t) => (
          <span key={t} className="tf-pill on-dark">
            {t}
          </span>
        ))}
      </div>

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
