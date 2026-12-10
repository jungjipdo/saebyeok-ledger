"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { shortenPubkey } from "@/lib/format";
import { FALLBACK_PROGRAM_ID } from "./landing-data";

const SCENES = [
  { no: "01", tab: "시작", title: "경매 시작", slot: "대기" },
  { no: "02", tab: "승인", title: "정상 낙찰 승인", slot: "531076554" },
  { no: "03", tab: "차단", title: "쪼개기 0원 차단", slot: "531468862" },
  { no: "04", tab: "보호", title: "투자자 100% 보호", slot: "531076914" },
  { no: "05", tab: "원장", title: "실시간 Devnet 원장", slot: "531076904" },
] as const;

const AUTO_MS = 3200;

const LIMIT_BARS = [
  { label: "17번 개인 한도", foot: "3.8억 / 4억", pct: 95 },
  { label: "같은 돈줄 합산", foot: "5.4억 / 6억", pct: 90 },
  { label: "시장 전체", foot: "총한도 88억 이내", pct: 32 },
];

const BLOCK_LOG = [
  { id: "R1", label: "해운대수산 개인 4억 초과", code: "LineLimitExceeded" },
  { id: "R2", label: "남포유통 합산 6억 초과", code: "GroupLimitExceeded" },
  { id: "R3", label: "타인 명의 낙찰 시도", code: "BuyerMismatch" },
  { id: "R4", label: "연체 동결 계좌 구매", code: "LineFrozen" },
];

function SceneStart() {
  return (
    <div className="lds-scene-body">
      <div className="lds-bubble lds-bubble-left">
        <span className="lds-bubble-who">태종호 선주</span>
        오늘 위판 고등어 2,000만 원어치, 오늘 바로 입금되나요?
      </div>
      <div className="lds-bubble lds-bubble-right">
        <span className="lds-bubble-who">부산 어시장</span>
        새벽 4시 30분 경매 시작합니다. 한도 내 낙찰이면 당일 선지급됩니다
      </div>
      <div className="lds-bubble lds-bubble-left lds-bubble-ledger">
        <span className="lds-bubble-who">새벽 장부</span>
        낙찰 순간 개인, 같은 돈줄, 시장 3중 한도를 검사합니다
      </div>
      <div className="lds-card lds-card-soft">
        <div className="lds-card-kicker">한도 검사 대기</div>
        <ul className="lds-wait-list">
          {["해운대수산 17번 4억", "같은 돈줄 합산 6억", "시장 총한도 88억"].map((t) => (
            <li key={t}>
              <span>{t}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#5b6782" }}>대기</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SceneApprove() {
  return (
    <div className="lds-scene-body">
      <div className="lds-card lds-card-white">
        <div className="lds-card-kicker">해운대수산 17번 낙찰</div>
        <div className="lds-amount">2,000만 원</div>
      </div>
      <div className="lds-card lds-card-soft">
        {LIMIT_BARS.map((b) => (
          <div key={b.label} className="lds-bar-row">
            <div className="lds-bar-head">
              <span>{b.label}</span>
              <span className="lds-pass">통과</span>
            </div>
            <div className="lds-bar-track">
              <div className="lds-bar-fill" style={{ width: `${Math.max(b.pct, 4)}%` }} />
            </div>
            <div className="lds-bar-foot">
              {b.foot}
            </div>
          </div>
        ))}
      </div>
      <div className="lds-card lds-card-dark">
        <span className="lds-check" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 6.2 5 8.5l4.5-5" stroke="#000" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div>
          <div className="lds-dark-title">태종호 선주 1,970만 원 선지급</div>
          <div className="lds-dark-sub">당일 원화 입금</div>
        </div>
      </div>
    </div>
  );
}

function SceneBlock() {
  return (
    <div className="lds-scene-body">
      <div className="lds-card lds-card-white lds-card-stamped">
        <div className="lds-card-kicker">남포유통 42번 추가 구매</div>
        <div className="lds-amount">1억 원</div>
        <div className="lds-card-note">17번과 같은 자금주 합산 6.2억 / 6억</div>
        <span className="lds-stamp" aria-hidden="true">STOP</span>
      </div>
      <div className="lds-card lds-card-soft">
        <div className="lds-bar-row">
          <div className="lds-bar-head">
            <span>같은 돈줄 합산</span>
            <span className="lds-fail">초과</span>
          </div>
          <div className="lds-bar-track">
            <div className="lds-bar-fill lds-bar-fill-stop" style={{ width: "100%" }} />
          </div>
          <div className="lds-bar-foot">합산 한도를 넘는 순간 거절</div>
        </div>
      </div>
      <div className="lds-card lds-card-stop">
        <div className="lds-stop-code">GroupLimitExceeded</div>
        <div className="lds-stop-big">자금 이동 0원</div>
      </div>
    </div>
  );
}

function SceneProtect() {
  return (
    <div className="lds-scene-body">
      <div className="lds-split">
        <div>
          <div className="lds-split-num">100%</div>
          <div className="lds-split-label">투자자 회수</div>
        </div>
        <div className="lds-split-colon" aria-hidden="true">:</div>
        <div>
          <div className="lds-split-num lds-split-num-muted">925</div>
          <div className="lds-split-label">보증금 흡수</div>
        </div>
      </div>
      <div className="lds-card lds-card-soft">
        <div className="lds-wf-row">
          <span className="lds-wf-rank">1순위</span>
          <div className="lds-wf-text">
            <strong>시장 보증금 선차감</strong>
            <span>연체 손실을 먼저 떠안음</span>
          </div>
          <span className="lds-wf-num">−925</span>
        </div>
        <div className="lds-wf-row">
          <span className="lds-wf-rank lds-wf-rank-mint">2순위</span>
          <div className="lds-wf-text">
            <strong>투자자 원금과 이자</strong>
            <span>전액 회수</span>
          </div>
          <span className="lds-wf-num">3,030</span>
        </div>
      </div>
      <div className="lds-card lds-card-dark">
        <div>
          <div className="lds-dark-title">투자자 3,030 dKRW 전액 회수</div>
          <div className="lds-dark-sub">15일 만기 뒤 연체 정산 결과</div>
        </div>
      </div>
    </div>
  );
}

function SceneLedger({ programId }: { programId: string }) {
  return (
    <div className="lds-scene-body">
      <div className="lds-card lds-card-white">
        <div className="lds-card-kicker">
          차단 기록 <span className="lds-count">8건 중 4건</span>
        </div>
        <ul className="lds-log">
          {BLOCK_LOG.map((r) => (
            <li key={r.id}>
              <span className="lds-log-id">{r.id}</span>
              <span className="lds-log-text">
                <strong>{r.label}</strong>
                <span>{r.code}</span>
              </span>
              <span className="lds-log-zero">0원</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="lds-card lds-card-dark lds-receipt">
        <div className="lds-dark-sub">프로그램 주소</div>
        <div className="lds-dark-title">{shortenPubkey(programId)}</div>
        <div className="lds-receipt-rule" />
        <div className="lds-receipt-row">
          <span>Solana Devnet</span>
        </div>
      </div>
    </div>
  );
}

export function LiveDemoShowcase({ programId }: { programId?: string | null }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [rpcState, setRpcState] = useState<{ slot: number | null; ms: number | null; loaded: boolean }>({
    slot: null,
    ms: null,
    loaded: false,
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Measure real Devnet RPC state once on mount (no fake slot fabrication).
  useEffect(() => {
    let cancelled = false;
    const started = typeof performance !== "undefined" ? performance.now() : Date.now();
    fetch("/api/chain/state?seedTag=stage-v1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        const slot = typeof data?.slot === "number" ? data.slot : null;
        setRpcState({
          slot,
          ms: slot ? Math.round(now - started) : null,
          loaded: true,
        });
      })
      .catch(() => {
        if (!cancelled) setRpcState({ slot: null, ms: null, loaded: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const autoplay = playing && !reducedMotion;

  const last = SCENES.length - 1;

  // One-shot: 0 -> 1 -> 2 -> 3 -> 4, then stop on the last slide.
  useEffect(() => {
    if (!autoplay) return;
    const id = window.setTimeout(() => {
      if (active >= last) setPlaying(false);
      else setActive(active + 1);
    }, AUTO_MS);
    return () => window.clearTimeout(id);
  }, [autoplay, active, last]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (active >= last) setActive(0);
    setPlaying(true);
  };

  const scene = SCENES[active];
  const pid = programId || FALLBACK_PROGRAM_ID;
  const blocked = active === 2;
  const liveSlot =
    scene.slot !== "대기"
      ? scene.slot
      : rpcState.slot != null
        ? rpcState.slot.toLocaleString("en-US")
        : "기록 대기";
  const isLiveMeasured = scene.slot === "대기" && rpcState.slot != null && rpcState.ms != null;
  const telemetryLead = isLiveMeasured ? `${(rpcState.ms! / 1000).toFixed(1)}s` : null;

  return (
    <div className="lds">
      <div
        className="lds-phone"
        role="region"
        aria-roledescription="carousel"
        aria-label="라이브 데모 미리보기"
      >
        <div className="lds-screen">
          <div className={`lds-status ${blocked ? "is-dim" : ""}`} aria-hidden="true">
            <span className="tabular-nums">4:30</span>
            <span className="lds-status-icons">
              <i />
              <i />
              <i />
            </span>
          </div>

          <div className={`lds-island ${blocked ? "is-alert" : ""}`} aria-live="polite">
            {blocked ? <span>합산 한도 초과 거래 차단</span> : null}
          </div>

          <div className="lds-telemetry">
            <span className="lds-flow-bar" aria-hidden="true" />
            <span className="lds-live">{isLiveMeasured ? "Devnet Live" : "Devnet 기록"}</span>
            <span className="lds-telemetry-meta tabular-nums">
              {telemetryLead ? (
                <>
                  {telemetryLead}
                  <span className="lds-telemetry-sep" aria-hidden="true" />
                </>
              ) : null}
              slot {liveSlot}
            </span>
          </div>

          <div className="lds-viewport">
            <div
              className="lds-track"
              style={{ transform: `translate3d(-${active * 100}%, 0, 0)` }}
            >
              {SCENES.map((s, i) => (
                <section
                  key={s.no}
                  className={`lds-slide ${i === active ? "is-current" : ""}`}
                  aria-roledescription="slide"
                  aria-label={`${s.no} ${s.title}`}
                  aria-hidden={i !== active}
                >
                  <header className="lds-slide-head">
                    <span className="lds-slide-no tabular-nums">{s.no}</span>
                    <h3>{s.title}</h3>
                  </header>
                  {i === 0 && <SceneStart />}
                  {i === 1 && <SceneApprove />}
                  {i === 2 && <SceneBlock />}
                  {i === 3 && <SceneProtect />}
                  {i === 4 && <SceneLedger programId={pid} />}
                </section>
              ))}
            </div>
          </div>
          <div className="lds-home-bar" aria-hidden="true" />
        </div>
      </div>

      <div className="lds-controls">
        <div className="lds-tabs" role="tablist" aria-label="데모 단계">
          {SCENES.map((s, i) => {
            const isActive = i === active;
            return (
              <button
                key={s.no}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`lds-tab ${isActive ? "is-active" : ""}`}
                onClick={() => setActive(i)}
              >
                {isActive ? (
                  autoplay ? (
                    <span
                      key={`fill-${active}`}
                      className="lds-tab-fill is-animated"
                      style={{ animationDuration: `${AUTO_MS}ms` } as React.CSSProperties}
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="lds-tab-fill is-full" aria-hidden="true" />
                  )
                ) : null}
                <span className="lds-tab-label tabular-nums">
                  {s.no} {s.tab}
                </span>
              </button>
            );
          })}
        </div>

        <div className="lds-actions">
          {!reducedMotion ? (
            <button
              type="button"
              className="lds-play"
              onClick={togglePlay}
              aria-label={playing ? "자동 넘김 멈춤" : "자동 넘김 재생"}
            >
              {playing ? (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
                  <rect x="7.4" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 1.8v8.4c0 .5.5.8.9.5l6.4-4.2a.6.6 0 0 0 0-1L3.9 1.3c-.4-.3-.9 0-.9.5Z" fill="currentColor" />
                </svg>
              )}
            </button>
          ) : null}
          <Link href={`/demo?step=${active + 1}`} className="lds-direct">
            이 단계 직접 눌러보기 ↗
          </Link>
        </div>
      </div>
    </div>
  );
}
