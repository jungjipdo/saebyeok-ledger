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
import { SaebyeokLogo } from "@/components/SaebyeokLogo";
import { HoldButton, Odo, TxLink } from "./primitives";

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
        <span className="tf-cap-up">Saebyeok</span>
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
  const { connected, publicKey, isDemoWallet, connectDemoWallet, setModalOpen, connecting, solBalance, demoFundingNote } =
    useWallet();
  return (
    <>
      <div className="tf-scr">
        <div className="tf-b tf-top lime tf-cut">
          <TopHead no={1} tag="경매 시작" heading={<>새벽 4시 30분,<br />부산 어시장 경매가 시작됩니다</>} />
          <p className="tf-lead">생선은 외상으로 팔리고, 도매 상인은 15일 뒤에 갚습니다.</p>
        </div>

        <div className="tf-b cream tf-tab tf-chat">
          <div className="tf-msg">
            <span className="tf-av sky"><Ship size={18} /></span>
            <div>
              <small>선주 어선</small>
              <p>오늘 잡은 고등어 2,000만 원어치, 오늘 바로 입금되나요?</p>
            </div>
          </div>
          <div className="tf-msg">
            <span className="tf-av peach"><Store size={18} /></span>
            <div>
              <small>경매장 운영</small>
              <p>도매 상인이 15일 뒤 갚을 외상인데, 예전엔 이름을 빌려 쪼개 쓰다 20억 사고가 났어요.</p>
            </div>
          </div>
          <div className="tf-msg me">
            <div>
              <small>Saebyeok</small>
              <p>이제 낙찰 순간에 개인, 합산, 시장 전체 한도를 자동으로 검사합니다.</p>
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
                {isDemoWallet ? "데모 지갑 연결됨" : "브라우저 지갑 연결됨"}
                {solBalance !== null ? ` (${solBalance.toFixed(3)} SOL)` : ""}
                {demoFundingNote ? ` ${demoFundingNote}` : ""}
              </p>
            </>
          ) : (
            <>
              <p className="tf-small" style={{ marginTop: 8 }}>
                지갑 없이도 끝까지 볼 수 있습니다. 4단계에서 직접 서명해 보려면 연결해 두세요.
              </p>
              <button
                type="button"
                className="tf-pill-btn fill"
                onClick={() => connectDemoWallet()}
                disabled={connecting}
              >
                {connecting ? "연결 중" : "데모 지갑 바로 연결 (0.02 SOL 무료 충전)"}
              </button>
              <button type="button" className="tf-link-btn" onClick={() => setModalOpen(true)}>
                Phantom 등 다른 지갑으로 연결
              </button>
            </>
          )}
        </div>
      </div>
      <Cta label="정상 낙찰 먼저 해보기" onClick={onNext} />
    </>
  );
}

/* ---------- 02 ---------- */

export function Step2({
  amount,
  setAmount,
  approved,
  busy,
  onApprove,
  onNext,
}: {
  amount: number;
  setAmount: (v: number) => void;
  approved: boolean;
  busy: boolean;
  onApprove: () => void;
  onNext: () => void;
}) {
  const add = approved ? 0 : amount;
  const used = approved ? amount : 0;
  return (
    <>
      <div className="tf-scr">
        <div className={`tf-b tf-top ${approved ? "mint" : "sky"} tf-cut tf-cr`}>
          <TopHead no={2} tag="정상 낙찰" heading={<>상인 A, 고등어<br />{eok(amount)} 원 낙찰</>} />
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
          <Bar label="상인 A 개인 한도" used={used} add={add} limit={LIMITS.personal} />
          <Bar label="같은 돈줄 상인들의 합산 한도" used={used} add={add} limit={LIMITS.group} />
          <Bar label="부산 어시장 총한도" used={LIMITS.marketUsed + used} add={add} limit={LIMITS.market} />
          <p className="tf-small">
            {approved
              ? `개인 한도 4억과 합산 한도 10억에서 각각 ${eok(amount)} 원을 사용했습니다. 시장 총한도에도 여유가 있습니다.`
              : "버튼을 1초 길게 누르면 세 한도를 동시에 검사합니다."}
          </p>
        </div>

        {approved ? (
          <div className="tf-b lime tf-pass-card">
            <ShieldCheck size={28} />
            <div>
              <b>3중 한도 통과, 어선 당일 입금 완료</b>
              <small>생선 대금 {eok(amount)} 원이 오늘 바로 어선에 들어갔습니다.</small>
            </div>
          </div>
        ) : null}

        <div className="tf-hold-wrap">
          <HoldButton
            label={busy ? "검사 중" : "1초 길게 눌러 승인하기"}
            doneLabel="승인 완료 (다시 누르면 재검사)"
            done={approved}
            disabled={busy}
            onConfirm={onApprove}
          />
        </div>
      </div>
      <Cta label="이름 빌려 더 사보면?" onClick={onNext} />
    </>
  );
}

/* ---------- 03 ---------- */

export type StopKind = "R2" | "R1" | "R4";

const STOP_SCEN: Record<StopKind, { label: string; desc: string }> = {
  R2: {
    label: "쪼개기 구매 시도하기",
    desc: "상인 A와 같은 돈줄로 묶인 상인 B 이름으로 1억 원 추가 구매",
  },
  R1: { label: "개인 한도 초과 시도", desc: "상인 A 혼자 4억을 넘겨 4억 5,000만 원 구매" },
  R4: { label: "동결 계좌 시도", desc: "15일 뒤 안 갚아 묶인 계좌로 다시 구매" },
};

export function Step3({
  stopped,
  stopMs,
  busy,
  onTry,
  proofFor,
  onNext,
}: {
  stopped: StopKind | null;
  stopMs: number | null;
  busy: boolean;
  onTry: (k: StopKind) => void;
  proofFor: (id: StopKind) => { signature: string; slot: number | null } | null;
  onNext: () => void;
}) {
  const proof = stopped ? proofFor(stopped) : null;
  const plain = stopped ? REVERT_PLAIN[stopped] : null;
  return (
    <>
      <div className="tf-scr">
        <div className={`tf-b tf-top ${stopped ? "red" : "peach"} tf-cut tf-cl`}>
          <TopHead no={3} tag="쪼개기 차단" heading={<>개인 한도는 남았는데,<br />다른 이름으로 더 사면?</>} />
          <p className="tf-lead">
            상인 A의 개인 한도는 남았지만, <b>같은 자금으로 묶인 상인 B 이름으로 1억 원 추가 구매</b>를 시도합니다.
          </p>
        </div>

        <div className="tf-b cream tf-tab tf-tl">
          <span className="tf-cap-up">구매 직전 장부</span>
          <Bar label="상인 B 개인 한도" used={LIMITS.bPersonalUsed} add={LIMITS.splitAttempt} limit={LIMITS.personal} />
          <Bar
            label="A와 B의 합산 한도 (같은 돈줄)"
            used={LIMITS.groupUsedBeforeSplit}
            add={LIMITS.splitAttempt}
            limit={LIMITS.group}
          />
          <p className="tf-small">B 혼자 보면 통과지만, 묶어서 보면 10억을 2,000만 원 넘습니다.</p>
        </div>

        {stopped && plain ? (
          <div className="tf-b red tf-stop-card" key={stopped}>
            <span className="tf-stop-stamp">Stop</span>
            <span className="tf-cap-up">거래 자동 차단</span>
            <b className="tf-stop-t">{plain.title}</b>
            <div className="tf-stop-meta tf-gr">
              {plain.code} (자금 이동 0원) {stopMs ? `${(stopMs / 1000).toFixed(1)}초 차단` : "즉시 차단"}
            </div>
            {proof ? (
              <div className="tf-stop-proof">
                Slot {proof.slot ? proof.slot.toLocaleString("en-US") : "—"}{" "}
                <TxLink signature={proof.signature} label={`sig ${proof.signature.slice(0, 6)}…`} />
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
      <Cta label="15일 뒤 정산과 투자자 보호 보기" onClick={onNext} />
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
          <TopHead no={4} tag="투자자 보호" heading={<>연체가 나도<br />투자자 원금 먼저 보호</>} />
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
              <small>시장 보증금 흡수</small>
            </div>
          </div>
        </div>

        <div className="tf-b cream tf-tab">
          <div className="tf-row between">
            <span className="tf-cap-up">연체 손실 시뮬레이션</span>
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
              <dd>
                시장 안전 보증금 {num(buffer)} 중 <b>{num(absorbed)}</b> 먼저 차감
              </dd>
            </div>
            <div data-pass={!over}>
              <dt>2순위</dt>
              <dd>
                투자자 원금+이자 {num(senior)} 중 <b>{num(recovered)}</b> 회수
              </dd>
            </div>
          </dl>
          <p className="tf-small">
            {over
              ? `손실이 보증금 ${num(buffer)}을 넘으면, 넘은 ${num(seniorLoss)}은 투자자가 나눠 집니다. 숨기지 않고 그대로 보여 드립니다.`
              : `실제 Devnet 회차에서는 ${num(wf.juniorAbsorbedKrw)} dKRW 연체를 보증금이 모두 떠안고, 투자자는 ${num(wf.seniorRecoveredKrw)} dKRW를 100% 돌려받았습니다.`}
          </p>
        </div>

        <div className="tf-b lilac" ref={drawerRef}>
          <button type="button" className="tf-drawer-h" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            <span>
              <span className="tf-cap-up">선택</span>
              <b>직접 온체인 테스트하기 (Devnet 실거래)</b>
            </span>
            <ChevronDown size={20} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .3s" }} />
          </button>
          {open ? <OnchainTest chain={chain} onLog={onLog} /> : null}
        </div>
      </div>
      <Cta label="현장 한도와 증빙 실시간으로 보기" onClick={onNext} />
    </>
  );
}

export type OnchainLogger = (e: {
  src: string;
  text: string;
  tone: "rpc" | "pass" | "stop" | "info" | "wallet";
  signature?: string;
  right?: string;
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
        onLog({ src: "FAUCET", text: "테스트 원화 발급 실패", tone: "stop" });
      } else {
        setMsg({ ok: true, text: `테스트 원화 ${num(data.amountDkrw ?? 10_000_000)} dKRW를 받았습니다. 실제 돈이 아닙니다.`, sig: data.signature });
        onLog({ src: "FAUCET", text: "테스트 원화(dKRW) 발급 확정", tone: "pass", signature: data.signature });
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
        onLog({ src: "INVEST", text: "청약 요청 거절", tone: "stop" });
        return;
      }
      let sig = data.signature;
      if (data.txBase64) {
        onLog({ src: "WALLET", text: "지갑 서명 요청", tone: "wallet" });
        sig = await signAndSendBase64Tx(data.txBase64);
      }
      setMsg({ ok: true, text: `${fundingSeries.seriesId}회차에 100만 dKRW 청약 서명이 확정되었습니다.`, sig });
      onLog({ src: "INVEST", text: `${fundingSeries.seriesId}회차 투자 청약 확정`, tone: "pass", signature: sig });
      await refreshBalances();
    } catch (err) {
      const text = err instanceof Error ? err.message : "서명 중 오류가 발생했습니다.";
      setMsg({ ok: false, text });
      onLog({ src: "WALLET", text: "서명 실패 또는 취소", tone: "stop" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="tf-otest">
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
                : "② 지금 청약 받는 회차 없음"}
          </button>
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

/* ---------- 05 ---------- */

export function Step5({
  chain,
  live,
  revertProofs,
  programId,
  guideRun,
  onNext,
}: {
  chain: ChainStateResponse | null;
  live: boolean;
  revertProofs: ProofTxRecord[];
  programId: string;
  guideRun: TwoPhaseState;
  onNext: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const lines = chain?.lines ?? [];
  const group = chain?.groups?.[0] ?? null;
  const market = chain?.market ?? null;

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
    <>
      <div className="tf-scr">
        <div className="tf-b tf-top sky tf-cut tf-cr">
          <TopHead no={5} tag="실시간 원장" heading={<>지금 Devnet에 올라간<br />실제 한도</>} />
          <div className="tf-row between tf-small" style={{ marginTop: 6 }}>
            <span className={`tf-badge dark ${live ? "live" : ""}`}>
              {live ? "Live" : "검증 기록"}
            </span>
            <span className="tf-gr">Slot #{chain?.slot ? chain.slot.toLocaleString("en-US") : "—"}</span>
          </div>
        </div>

        <div className="tf-b cream tf-tab tf-tr">
          <span className="tf-cap-up">콘솔 시장의 3중 한도 (dKRW)</span>
          {live && market ? (
            <>
              {lines.slice(0, 2).map((l, i) => (
                <LiveBar key={l.address} label={`상인 ${i === 0 ? "A" : "B"} 개인 한도${l.state === "Frozen" ? " (동결)" : ""}`} used={l.exposureKrw} limit={l.limitKrw} />
              ))}
              {group ? <LiveBar label="합산 한도 (같은 돈줄)" used={group.exposureKrw} limit={group.limitKrw} /> : null}
              <LiveBar label="시장 전체 총한도" used={market.totalExposureKrw} limit={market.totalLimitKrw} />
            </>
          ) : (
            <p className="tf-small">Devnet 상태를 불러오는 중이거나 연결되지 않았습니다. 추정 숫자는 보여 드리지 않습니다.</p>
          )}
        </div>

        <div className="tf-b navy2">
          <div className="tf-row between">
            <span className="tf-cap-up">Devnet 거래 거절 기록 8건</span>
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
            <Receipt size={20} />
            <strong>온체인 영수증</strong>
            <small>규칙을 지키는 솔라나 프로그램 주소</small>
          </div>
          <div className="tf-receipt-line">
            <code className="tf-gr">{shortenPubkey(programId, 4, 4)}</code>
            <button type="button" className="tf-copy" onClick={copy}>
              <Copy size={12} /> {copied ? "복사됨" : "복사"}
            </button>
          </div>
          <a className="tf-pill-btn fill" href={explorerAddressUrl(programId, "devnet")} target="_blank" rel="noreferrer">
            Solana Explorer에서 보기 <ExternalLink size={13} />
          </a>
          <div className="tf-receipt-live">
            <button
              type="button"
              className="tf-pill-btn"
              onClick={() => guideRun.run()}
              disabled={guideRun.running}
            >
              <Play size={13} />
              {guideRun.running
                ? guideRun.countdownSecs !== null
                  ? `15일 만기 압축 대기 ${guideRun.countdownSecs}초`
                  : "새 회차 실행 중"
                : "Devnet에서 새 회차 처음부터 실행 (약 40초)"}
            </button>
            {guideRun.phaseLabel ? <p className="tf-small">{guideRun.phaseLabel}</p> : null}
            {guideRun.result?.status === "FAILED" || guideRun.result?.status === "PENDING_DEPLOY" ? (
              <p className="tf-small bad">{guideRun.result.error ?? "실행하지 못했습니다."}</p>
            ) : null}
            {guideRun.result?.status === "COMPLETED" ? (
              <p className="tf-small">새 회차 {guideRun.result.steps.length}건이 모두 확정되었습니다. 오른쪽 기록에서 확인하세요.</p>
            ) : null}
          </div>
        </div>
      </div>
      <Cta label="요약 및 폰으로 열기 (QR)" onClick={onNext} />
    </>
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

/* ---------- 06 ---------- */

export function Step6({ onRestart }: { onRestart: () => void }) {
  return (
    <div className="tf-scr tf-end">
      <div className="tf-b tf-top lime">
        <div className="tf-end-logo"><SaebyeokLogo size="lg" /></div>
        <p className="tf-end-intro">부산 수산물 경매의 외상 사고를 낙찰 순간 막고, 15일 정산까지 자동으로 지킵니다.</p>
      </div>
      <a className="tf-b cream tf-end-link" href={DEMO_URL} target="_blank" rel="noreferrer">
        <div>
          <h3>내 폰에서 바로 열기</h3>
          <p>카메라로 찍으면 이 데모가 앱처럼 열립니다.</p>
          <span className="tf-end-url tf-gr">saebyeok.web-three.net/demo</span>
        </div>
        <span className="tf-end-qr">
          <QRCodeSVG value={DEMO_URL} size={96} bgColor="#FFFFFF" fgColor="#0B1528" level="M" />
        </span>
      </a>
      <a className="tf-b navy2 tf-end-link" href={REPO_URL} target="_blank" rel="noreferrer">
        <div>
          <h3>Solana 프로그램 공개 코드 보기</h3>
          <p>규칙이 적힌 코드를 누구나 읽을 수 있습니다.</p>
          <span className="tf-end-url tf-gr">github.com/jungjipdo/saebyeok-ledger</span>
        </div>
        <span className="tf-end-qr">
          <QRCodeSVG value={REPO_URL} size={96} bgColor="#FFFFFF" fgColor="#0B1528" level="M" />
        </span>
      </a>
      <div className="tf-end-credits">
        {["Solana Devnet", "22/22 검증 통과", "142,852톤 실데이터", "Busan RWA"].map((t) => (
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
