"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useWallet } from "./WalletContext";
import type { ChainStateResponse, ProofTxRecord } from "@/lib/types";
import {
  explorerAddressUrl,
  explorerTxUrl,
  formatDkrw,
  formatEok,
  formatKrw,
  formatTimestampKst,
  sanitizeUiError,
  shortenPubkey,
} from "@/lib/format";
import { sortRevertProofs } from "./useTwoPhaseGuideRun";

/* ------------------------------------------------------------------ */
/* Task catalogue                                                      */
/* ------------------------------------------------------------------ */

type RoleId = "operator" | "auction" | "investor" | "audit";
type Values = Record<string, string>;

interface Option {
  label: string;
  value: string;
  note?: string;
}

interface FieldDef {
  key: string;
  question: string;
  hint?: string;
  kind: "amount" | "number" | "text" | "choice" | "secret";
  unit?: string;
  optional?: boolean;
  options?: (chain: ChainStateResponse | null) => Option[];
}

interface TaskDef {
  id: string;
  title: string;
  note: string;
  /** operator: server signs after token / role-wallet check. wallet: browser wallet signs. faucet: test token mint. */
  signer: "operator" | "wallet" | "faucet";
  action: string;
  apiRole: (v: Values) => string;
  fields: FieldDef[];
  defaults: (seriesId: string) => Values;
  params: (v: Values) => Record<string, unknown>;
  confirm: (v: Values) => string;
  runLabel: string;
}

const ROLES: { id: RoleId; title: string; note: string }[] = [
  {
    id: "operator",
    title: "어시장 운영",
    note: "후순위 예치, 회차 개설·활성화, 한도 조정, 연체·정산",
  },
  { id: "auction", title: "위판 경매", note: "중도매인 낙찰 기록, 어대금 상환" },
  {
    id: "investor",
    title: "기관 투자",
    note: "테스트 dKRW 받기, 선순위 청약, 만기 원리금 회수",
  },
  { id: "audit", title: "감사 원장", note: "온체인 회차·중도매인·채권 원장 조회" },
];

const AMOUNTS: Option[] = [
  { label: "5천만", value: "50000000" },
  { label: "1억", value: "100000000" },
  { label: "2억", value: "200000000" },
  { label: "4억", value: "400000000" },
];

const BUYERS: Option[] = [
  { label: "중도매인 A", value: "buyerA" },
  { label: "중도매인 B", value: "buyerB" },
];

const SPECIES: Option[] = [
  { label: "갈고등어", value: "101" },
  { label: "살오징어", value: "102" },
  { label: "고등어", value: "103" },
  { label: "방어류", value: "104" },
];

const buyerName = (role: string) =>
  BUYERS.find((b) => b.value === role)?.label ?? role;
const speciesName = (code: string) =>
  SPECIES.find((s) => s.value === code)?.label ?? code;
const won = (v: string) => formatKrw(Number(v) || 0);

const seriesField = (question: string): FieldDef => ({
  key: "seriesId",
  question,
  kind: "number",
  unit: "회차",
  options: (chain) =>
    (chain?.series ?? []).map((s) => ({
      label: `${s.seriesId}회차`,
      value: String(s.seriesId),
      note: s.stateKo,
    })),
});

const lotField = (question: string): FieldDef => ({
  key: "lotId",
  question,
  kind: "number",
  unit: "번",
  options: (chain) =>
    (chain?.receivables ?? []).map((r) => ({
      label: `${r.lotId}번`,
      value: String(r.lotId),
      note: `${formatKrw(r.faceAmountKrw)} ${r.statusKo}`,
    })),
});

const TASKS: Record<Exclude<RoleId, "audit">, TaskDef[]> = {
  operator: [
    {
      id: "deposit_junior",
      title: "후순위 예치",
      note: "어시장이 먼저 손실을 떠안을 자금을 넣습니다",
      signer: "operator",
      action: "deposit_junior",
      apiRole: () => "operator",
      fields: [
        seriesField("몇 회차에 예치할까요?"),
        {
          key: "amount",
          question: "얼마를 예치할까요?",
          kind: "amount",
          unit: "dKRW",
          options: () => AMOUNTS,
        },
      ],
      defaults: (seriesId) => ({ seriesId, amount: "50000000" }),
      params: (v) => ({
        seriesId: Number(v.seriesId),
        amount: Number(v.amount),
      }),
      confirm: (v) => `${v.seriesId}회차에 후순위 ${won(v.amount)}을 예치합니다`,
      runLabel: "예치하기",
    },
    {
      id: "open_series",
      title: "회차 개설",
      note: "새 정산 회차를 엽니다",
      signer: "operator",
      action: "open_series",
      apiRole: () => "operator",
      fields: [
        {
          key: "seriesId",
          question: "몇 회차를 열까요?",
          kind: "number",
          unit: "회차",
        },
        {
          key: "tenorSecs",
          question: "만기는 얼마로 할까요?",
          hint: "초 단위로 입력합니다. 최소 10초.",
          kind: "number",
          unit: "초",
          options: () => [
            { label: "15일", value: "1296000", note: "표준" },
            { label: "1시간", value: "3600" },
            { label: "1분", value: "60", note: "시험용" },
          ],
        },
      ],
      defaults: (seriesId) => ({ seriesId, tenorSecs: "1296000" }),
      params: (v) => ({
        seriesId: Number(v.seriesId),
        tenorSecs: Number(v.tenorSecs),
      }),
      confirm: (v) =>
        `${v.seriesId}회차를 만기 ${Number(v.tenorSecs).toLocaleString("ko-KR")}초로 개설합니다`,
      runLabel: "개설하기",
    },
    {
      id: "activate_series",
      title: "회차 활성화",
      note: "청약을 마감하고 경매 선지급을 시작합니다",
      signer: "operator",
      action: "activate_series",
      apiRole: () => "operator",
      fields: [seriesField("몇 회차를 활성화할까요?")],
      defaults: (seriesId) => ({ seriesId }),
      params: (v) => ({ seriesId: Number(v.seriesId) }),
      confirm: (v) => `${v.seriesId}회차를 활성화합니다`,
      runLabel: "활성화하기",
    },
    {
      id: "override_limit",
      title: "한도 재량 조정",
      note: "사유를 감사 기록으로 남기고 한도를 바꿉니다",
      signer: "operator",
      action: "override_limit",
      apiRole: () => "operator",
      fields: [
        {
          key: "buyerRole",
          question: "누구의 한도를 조정할까요?",
          kind: "choice",
          options: () => BUYERS,
        },
        {
          key: "newLimitKrw",
          question: "새 한도는 얼마인가요?",
          kind: "amount",
          unit: "원",
          options: () => AMOUNTS,
        },
        {
          key: "reason",
          question: "조정 사유를 적어 주세요",
          hint: "감사 원장에 그대로 기록됩니다.",
          kind: "text",
        },
      ],
      defaults: () => ({
        buyerRole: "buyerA",
        newLimitKrw: "300000000",
        reason: "",
      }),
      params: (v) => ({
        buyerRole: v.buyerRole,
        newLimitKrw: Number(v.newLimitKrw),
        reason: v.reason.trim(),
      }),
      confirm: (v) =>
        `${buyerName(v.buyerRole)}의 한도를 ${won(v.newLimitKrw)}으로 조정합니다`,
      runLabel: "조정하고 기록하기",
    },
    {
      id: "mark_default",
      title: "연체 처리",
      note: "만기와 유예가 지난 미상환 채권을 연체로 확정합니다",
      signer: "operator",
      action: "mark_default",
      apiRole: () => "liquidator",
      fields: [
        seriesField("몇 회차의 채권인가요?"),
        lotField("어느 낙찰 건을 연체 처리할까요?"),
      ],
      defaults: (seriesId) => ({ seriesId, lotId: "101" }),
      params: (v) => ({
        seriesId: Number(v.seriesId),
        lotId: Number(v.lotId),
      }),
      confirm: (v) => `${v.seriesId}회차 ${v.lotId}번 낙찰 건을 연체 처리합니다`,
      runLabel: "연체 처리하기",
    },
    {
      id: "settle_series",
      title: "회차 정산",
      note: "후순위가 먼저 손실을 흡수하는 워터폴 정산을 실행합니다",
      signer: "operator",
      action: "settle_series",
      apiRole: () => "liquidator",
      fields: [seriesField("몇 회차를 정산할까요?")],
      defaults: (seriesId) => ({ seriesId }),
      params: (v) => ({ seriesId: Number(v.seriesId) }),
      confirm: (v) => `${v.seriesId}회차를 정산합니다`,
      runLabel: "정산하기",
    },
  ],
  auction: [
    {
      id: "record_sale",
      title: "중도매인 낙찰 기록",
      note: "한도를 통과한 낙찰만 외상 채권으로 기록됩니다",
      signer: "operator",
      action: "record_sale",
      apiRole: () => "auctioneer",
      fields: [
        {
          key: "buyerRole",
          question: "누가 낙찰받았나요?",
          kind: "choice",
          options: () => BUYERS,
        },
        {
          key: "speciesCode",
          question: "어종은 무엇인가요?",
          kind: "choice",
          options: () => SPECIES,
        },
        seriesField("몇 회차에 기록할까요?"),
        {
          key: "lotId",
          question: "낙찰 번호는 몇 번인가요?",
          kind: "number",
          unit: "번",
        },
        {
          key: "weightKg",
          question: "중량은 몇 kg인가요?",
          kind: "number",
          unit: "kg",
        },
        {
          key: "unitPrice",
          question: "kg당 단가는 얼마인가요?",
          kind: "number",
          unit: "원",
        },
      ],
      defaults: (seriesId) => ({
        buyerRole: "buyerA",
        speciesCode: "101",
        seriesId,
        lotId: "101",
        weightKg: "20000",
        unitPrice: "5000",
      }),
      params: (v) => ({
        seriesId: Number(v.seriesId),
        buyerRole: v.buyerRole,
        lotId: Number(v.lotId),
        speciesCode: Number(v.speciesCode),
        weightKg: Number(v.weightKg),
        unitPrice: Number(v.unitPrice),
      }),
      confirm: (v) =>
        `${buyerName(v.buyerRole)}의 ${speciesName(v.speciesCode)} ${formatKrw(
          (Number(v.weightKg) || 0) * (Number(v.unitPrice) || 0),
        )} 낙찰을 ${v.seriesId}회차 ${v.lotId}번으로 기록합니다`,
      runLabel: "낙찰 기록하기",
    },
    {
      id: "repay",
      title: "어대금 상환",
      note: "중도매인이 외상 대금을 갚습니다",
      signer: "operator",
      action: "repay",
      apiRole: (v) => v.buyerRole,
      fields: [
        {
          key: "buyerRole",
          question: "누가 상환하나요?",
          kind: "choice",
          options: () => BUYERS,
        },
        seriesField("몇 회차의 채권인가요?"),
        lotField("어느 낙찰 건을 상환할까요?"),
        {
          key: "amountKrw",
          question: "얼마를 상환할까요?",
          kind: "amount",
          unit: "dKRW",
          options: () => AMOUNTS.slice(0, 3),
        },
      ],
      defaults: (seriesId) => ({
        buyerRole: "buyerA",
        seriesId,
        lotId: "101",
        amountKrw: "100000000",
      }),
      params: (v) => ({
        seriesId: Number(v.seriesId),
        lotId: Number(v.lotId),
        amountKrw: Number(v.amountKrw),
      }),
      confirm: (v) =>
        `${buyerName(v.buyerRole)}이 ${v.seriesId}회차 ${v.lotId}번 낙찰 건에 ${won(v.amountKrw)}을 상환합니다`,
      runLabel: "상환하기",
    },
  ],
  investor: [
    {
      id: "faucet",
      title: "테스트 dKRW 받기",
      note: "시험용 원화 토큰입니다. 실제 돈이 아닙니다",
      signer: "faucet",
      action: "faucet",
      apiRole: () => "investor",
      fields: [
        {
          key: "amount",
          question: "얼마를 받을까요?",
          hint: "한 번에 최대 1억까지 받을 수 있습니다.",
          kind: "amount",
          unit: "dKRW",
          options: () => [
            { label: "1천만", value: "10000000" },
            { label: "5천만", value: "50000000" },
            { label: "1억", value: "100000000" },
          ],
        },
      ],
      defaults: () => ({ amount: "50000000" }),
      params: (v) => ({ amount: Number(v.amount) }),
      confirm: (v) => `연결한 지갑으로 시험용 ${won(v.amount)}을 받습니다`,
      runLabel: "받기",
    },
    {
      id: "subscribe_senior",
      title: "선순위 청약",
      note: "연결한 지갑으로 직접 서명합니다",
      signer: "wallet",
      action: "subscribe_senior",
      apiRole: () => "investor",
      fields: [
        seriesField("몇 회차에 청약할까요?"),
        {
          key: "amount",
          question: "얼마를 청약할까요?",
          kind: "amount",
          unit: "dKRW",
          options: () => AMOUNTS,
        },
      ],
      defaults: (seriesId) => ({ seriesId, amount: "50000000" }),
      params: (v) => ({
        seriesId: Number(v.seriesId),
        amount: Number(v.amount),
      }),
      confirm: (v) => `${v.seriesId}회차 선순위에 ${won(v.amount)}을 청약합니다`,
      runLabel: "지갑으로 서명하고 청약하기",
    },
    {
      id: "redeem_senior",
      title: "만기 원리금 회수",
      note: "정산이 끝난 회차의 선순위 원리금을 돌려받습니다",
      signer: "wallet",
      action: "redeem_senior",
      apiRole: () => "investor",
      fields: [
        seriesField("몇 회차에서 회수할까요?"),
        {
          key: "amount",
          question: "얼마를 회수할까요?",
          kind: "amount",
          unit: "dKRW",
          options: () => AMOUNTS,
        },
      ],
      defaults: (seriesId) => ({ seriesId, amount: "50000000" }),
      params: (v) => ({
        seriesId: Number(v.seriesId),
        amount: Number(v.amount),
      }),
      confirm: (v) => `${v.seriesId}회차 선순위 ${won(v.amount)}을 회수합니다`,
      runLabel: "지갑으로 서명하고 회수하기",
    },
  ],
};

const TOKEN_FIELD: FieldDef = {
  key: "__token",
  question: "운영자 인증 토큰을 입력해 주세요",
  hint: "연결한 지갑이 해당 역할의 지갑이면 비워 두어도 됩니다. 토큰은 이 브라우저 메모리에만 머뭅니다.",
  kind: "secret",
  optional: true,
};

const LEDGERS = [
  { id: "series", title: "회차", note: "선순위·후순위 예치와 만기" },
  { id: "lines", title: "중도매인 한도", note: "개인 한도와 자금주 합산 한도" },
  { id: "receivables", title: "외상 채권", note: "낙찰 건별 액면과 상환" },
  { id: "signatures", title: "최근 트랜잭션", note: "시장 계정의 실시간 서명 기록" },
  { id: "roles", title: "역할 키", note: "분리된 서명 권한 주소" },
  { id: "proofs", title: "검증 증빙", note: "정상 흐름과 차단 여덟 건" },
] as const;

type LedgerId = (typeof LEDGERS)[number]["id"];

interface Outcome {
  ok: boolean;
  text: string;
  signature?: string;
}

/* ------------------------------------------------------------------ */
/* Workspace                                                           */
/* ------------------------------------------------------------------ */

export function ConsoleWorkspace() {
  const {
    connected,
    publicKey,
    walletName,
    solBalance,
    dkrwBalance,
    setDkrwMint,
    setModalOpen,
    refreshBalances,
    signAndSendBase64Tx,
    isDemoWallet,
  } = useWallet();

  const [chainState, setChainState] = useState<ChainStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [canonicalProofs, setCanonicalProofs] = useState<ProofTxRecord[]>([]);

  const [role, setRole] = useState<RoleId | null>(null);
  const [task, setTask] = useState<TaskDef | null>(null);
  const [ledger, setLedger] = useState<LedgerId | null>(null);
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({});
  const [operatorToken, setOperatorToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const loadChainState = useCallback(async () => {
    setLoading(true);
    setFetchFailed(false);
    try {
      const res = await fetch("/api/chain/state?seedTag=console", {
        cache: "no-store",
      });
      const json = (await res.json()) as ChainStateResponse;
      setChainState(json);
      if (json.dkrwMint) setDkrwMint(json.dkrwMint);
    } catch {
      setFetchFailed(true);
      setChainState(null);
    } finally {
      setLoading(false);
    }
  }, [setDkrwMint]);

  const loadCanonicalProofs = useCallback(async () => {
    try {
      const res = await fetch("/api/proofs", { cache: "no-store" });
      const json = (await res.json()) as {
        proofs?: {
          normalE2E?: ProofTxRecord[];
          revertProofs?: ProofTxRecord[];
        } | null;
      };
      setCanonicalProofs(
        json.proofs
          ? [
              ...(json.proofs.normalE2E ?? []),
              ...sortRevertProofs(json.proofs.revertProofs ?? []),
            ]
          : [],
      );
    } catch {
      setCanonicalProofs([]);
    }
  }, []);

  useEffect(() => {
    loadChainState();
    loadCanonicalProofs();
  }, [loadChainState, loadCanonicalProofs]);

  const rpcBlocked = fetchFailed || chainState?.status === "RPC_ERROR";
  const isLiveMarket =
    !rpcBlocked && chainState?.status === "LIVE" && chainState.market !== null;
  const market = isLiveMarket ? chainState?.market ?? null : null;
  const totalJunior = isLiveMarket
    ? (chainState?.series ?? []).reduce((sum, s) => sum + s.juniorDepositedKrw, 0)
    : null;
  const defaultSeriesId = String(chainState?.series?.[0]?.seriesId ?? 1);

  const blockedText = rpcBlocked
    ? sanitizeUiError(chainState?.error) ||
      "Devnet에 연결하지 못했습니다. 추정치는 보여 드리지 않으며 실행이 잠겨 있습니다."
    : chainState?.status === "PENDING_DEPLOY"
      ? "프로그램이 아직 Devnet에 배포되지 않아 실행이 잠겨 있습니다."
      : chainState?.status === "UNINITIALIZED"
        ? "콘솔 시장 계정이 아직 초기화되지 않아 실행이 잠겨 있습니다."
        : null;

  const flow = useMemo<FieldDef[]>(
    () =>
      task
        ? task.signer === "operator"
          ? [...task.fields, TOKEN_FIELD]
          : task.fields
        : [],
    [task],
  );
  const onConfirm = task !== null && step >= flow.length;
  const field = task && !onConfirm ? flow[step] : null;

  const runAction = async (
    action: string,
    apiRole: string,
    params: Record<string, unknown>,
  ): Promise<Outcome | null> => {
    if (!isLiveMarket) return null;
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (operatorToken.trim()) {
        headers["x-operator-token"] = operatorToken.trim();
      }
      const enrichedParams =
        connected && publicKey && !params.wallet
          ? { ...params, wallet: publicKey }
          : params;

      const res = await fetch("/api/console/action", {
        method: "POST",
        headers,
        body: JSON.stringify({ action, role: apiRole, params: enrichedParams }),
      });
      const data = (await res.json()) as {
        status?: string;
        signature?: string;
        txBase64?: string;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        return {
          ok: false,
          text: sanitizeUiError(data.error || "온체인 작업 실행에 실패했습니다."),
          signature: data.signature,
        };
      }

      let result: Outcome;
      if (data.txBase64) {
        const sig = await signAndSendBase64Tx(data.txBase64);
        result = {
          ok: true,
          text: "지갑 서명과 Devnet 전송이 끝났습니다.",
          signature: sig,
        };
      } else {
        result = {
          ok: true,
          text: data.message || "Devnet 트랜잭션이 확정되었습니다.",
          signature: data.signature,
        };
      }

      await loadChainState();
      await refreshBalances();
      return result;
    } catch (err) {
      return {
        ok: false,
        text: sanitizeUiError(
          err instanceof Error
            ? err.message
            : "실행 중 예기치 않은 오류가 발생했습니다.",
        ),
      };
    }
  };

  const runFaucet = async (amount: number): Promise<Outcome | null> => {
    if (!isLiveMarket || !chainState?.dkrwMint || !publicKey) return null;
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: publicKey,
          amount: amount || 50_000_000,
        }),
      });
      const data = (await res.json()) as {
        signature?: string;
        amountDkrw?: number;
        error?: string;
        sol?: { status?: string; amountSol?: number };
      };
      if (!res.ok) {
        return {
          ok: false,
          text: sanitizeUiError(data.error || "시험용 dKRW 수령에 실패했습니다."),
          signature: data.signature,
        };
      }
      await refreshBalances();
      return {
        ok: true,
        text: `시험용 원화 토큰 ${formatDkrw(data.amountDkrw)}을 받았습니다${
          data.sol?.status === "CONFIRMED"
            ? ` (수수료용 ${data.sol.amountSol ?? 0.02} Devnet SOL 포함)`
            : ""
        }. 실제 원화가 아닙니다.`,
        signature: data.signature,
      };
    } catch (err) {
      return {
        ok: false,
        text: sanitizeUiError(
          err instanceof Error ? err.message : "토큰 수령 요청에 실패했습니다.",
        ),
      };
    }
  };

  const needsWallet = task !== null && task.signer !== "operator" && !publicKey;

  const execute = async () => {
    if (!task || busy) return;
    if (needsWallet) {
      setModalOpen(true);
      return;
    }
    setBusy(true);
    const params = task.params(values);
    const result =
      task.signer === "faucet"
        ? await runFaucet(Number(params.amount))
        : await runAction(
            task.action,
            task.apiRole(values),
            task.signer === "wallet" ? { ...params, wallet: publicKey } : params,
          );
    setBusy(false);
    if (result) setOutcome(result);
  };

  const pickRole = (id: RoleId) => {
    setRole(id);
    setTask(null);
    setLedger(null);
    setOutcome(null);
  };

  const pickTask = (t: TaskDef) => {
    setTask(t);
    setValues(t.defaults(defaultSeriesId));
    setStep(0);
    setOutcome(null);
  };

  const reset = () => {
    setRole(null);
    setTask(null);
    setLedger(null);
    setOutcome(null);
    setStep(0);
  };

  const back = () => {
    if (outcome) {
      setOutcome(null);
      return;
    }
    if (ledger) {
      setLedger(null);
      return;
    }
    if (task) {
      if (step > 0) setStep((s) => s - 1);
      else setTask(null);
      return;
    }
    setRole(null);
  };

  const fieldValue = field
    ? field.key === "__token"
      ? operatorToken
      : values[field.key] ?? ""
    : "";
  const setFieldValue = (v: string) => {
    if (!field) return;
    if (field.key === "__token") setOperatorToken(v);
    else setValues((prev) => ({ ...prev, [field.key]: v }));
  };
  const fieldValid = field
    ? field.optional ||
      (field.kind === "text" || field.kind === "choice" || field.kind === "secret"
        ? fieldValue.trim().length > 0
        : Number.isFinite(Number(fieldValue)) && Number(fieldValue) > 0)
    : false;

  const canGoBack = role !== null && !busy;
  const screenKey = outcome
    ? "done"
    : ledger
      ? `ledger-${ledger}`
      : task
        ? `${task.id}-${step}`
        : role ?? "roles";

  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-xl flex-col px-5 pb-8 pt-28 sm:pt-36">
      {/* One-line live status: text only */}
      <div className="border-b border-[#181520]/25 pb-4 text-sm text-[#181520]">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1.5">
          <span>
            총 노출{" "}
            <span className="font-medium">
              {market ? formatEok(market.totalExposureKrw, 2) : "—"} /{" "}
              {market ? formatEok(market.totalLimitKrw, 0) : "88억"}
            </span>
          </span>
          <span>
            후순위{" "}
            <span className="font-medium">
              {totalJunior !== null ? formatEok(totalJunior, 0) : "—"}
            </span>
          </span>
          <span className="font-mono-tech text-xs text-[#494B5C]">
            {chainState?.rpcConnected
              ? `슬롯 #${chainState.slot?.toLocaleString("ko-KR") ?? "—"}`
              : loading
                ? "Devnet 연결 중"
                : "Devnet 연결 끊김"}
          </span>
          <button
            type="button"
            onClick={loadChainState}
            disabled={loading}
            className="text-action text-xs"
          >
            새로고침
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="text-action ml-auto text-sm"
          >
            {connected && publicKey
              ? `${isDemoWallet ? "데모 지갑 " : ""}${shortenPubkey(publicKey, 4, 4)}`
              : "지갑 연결"}
          </button>
        </div>
        {blockedText && (
          <p role="alert" className="mt-2 text-sm font-medium text-[#9B1C1C]">
            {blockedText}
          </p>
        )}
      </div>

      <div className="mt-5 h-6">
        {canGoBack && !(outcome && outcome.ok) && (
          <button type="button" onClick={back} className="text-action text-sm">
            뒤로
          </button>
        )}
      </div>

      <div key={screenKey} className="stage-in flex flex-1 flex-col">
        {/* 4. Result */}
        {outcome ? (
          <>
            <div className="flex flex-1 flex-col justify-center py-10">
              <h1
                className={`font-display text-[clamp(2.25rem,7vw,3.75rem)] font-medium leading-[1.08] tracking-[-0.04em] ${
                  outcome.ok ? "text-[#181520]" : "text-[#9B1C1C]"
                }`}
              >
                {outcome.ok ? `${task?.title ?? "작업"} 완료` : "실행되지 않았습니다"}
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#231B35]">
                {outcome.text}
              </p>
              {outcome.signature && (
                <p className="mt-6 text-sm">
                  <a
                    href={explorerTxUrl(outcome.signature, "devnet")}
                    target="_blank"
                    rel="noreferrer"
                    className="text-action"
                  >
                    <span className="font-mono-tech">
                      {shortenPubkey(outcome.signature, 8, 8)}
                    </span>{" "}
                    Solana Explorer에서 확인 ↗
                  </a>
                </p>
              )}
            </div>
            <div className="action-bar">
              <button type="button" onClick={reset} className="btn-primary">
                다른 작업 하기
              </button>
            </div>
          </>
        ) : role === null ? (
          /* 1. What do you want to do? */
          <div className="py-6">
            <h1 className="font-display text-[clamp(2.1rem,6.4vw,3.4rem)] font-medium leading-[1.1] tracking-[-0.04em] text-[#181520]">
              무엇을 하시겠습니까?
            </h1>
            <div className="mt-8 border-t border-[#181520]">
              {ROLES.map((r) => (
                <PickRow
                  key={r.id}
                  title={r.title}
                  note={r.note}
                  onClick={() => pickRole(r.id)}
                />
              ))}
            </div>
          </div>
        ) : role === "audit" ? (
          ledger ? (
            <LedgerView
              id={ledger}
              chain={isLiveMarket ? chainState : null}
              roles={chainState?.roles ?? []}
              proofs={canonicalProofs}
            />
          ) : (
            <div className="py-6">
              <h1 className="font-display text-[clamp(2.1rem,6.4vw,3.4rem)] font-medium leading-[1.1] tracking-[-0.04em] text-[#181520]">
                어떤 원장을 볼까요?
              </h1>
              <div className="mt-8 border-t border-[#181520]">
                {LEDGERS.map((l) => (
                  <PickRow
                    key={l.id}
                    title={l.title}
                    note={l.note}
                    onClick={() => setLedger(l.id)}
                  />
                ))}
              </div>
            </div>
          )
        ) : task === null ? (
          /* 2. Which task? */
          <div className="py-6">
            <h1 className="font-display text-[clamp(2.1rem,6.4vw,3.4rem)] font-medium leading-[1.1] tracking-[-0.04em] text-[#181520]">
              {ROLES.find((r) => r.id === role)?.title}, 어떤 작업인가요?
            </h1>
            {role === "investor" && (
              <p className="mt-4 text-sm text-[#494B5C]">
                {connected && publicKey
                  ? `${walletName ?? "지갑"} ${shortenPubkey(publicKey, 4, 4)}   SOL ${
                      solBalance !== null ? solBalance.toFixed(4) : "—"
                    }   ${dkrwBalance !== null ? formatDkrw(dkrwBalance) : "dKRW —"}`
                  : "청약과 회수는 Phantom·Solflare 또는 확장 없이 쓰는 데모 지갑으로 직접 서명합니다."}
              </p>
            )}
            <div className="mt-8 border-t border-[#181520]">
              {TASKS[role].map((t) => (
                <PickRow
                  key={t.id}
                  title={t.title}
                  note={t.note}
                  onClick={() => pickTask(t)}
                />
              ))}
            </div>
          </div>
        ) : field ? (
          /* 3. Exactly one input */
          <form
            className="flex flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (fieldValid) setStep((s) => s + 1);
            }}
          >
            <div className="flex flex-1 flex-col justify-center py-10">
              <p className="text-sm text-[#494B5C]">
                {task.title}{" "}
                <span className="font-mono-tech">
                  {step + 1} / {flow.length}
                </span>
              </p>
              <h1 className="font-display mt-3 text-[clamp(1.9rem,5.6vw,3rem)] font-medium leading-[1.12] tracking-[-0.04em] text-[#181520]">
                <label htmlFor="console-field">{field.question}</label>
              </h1>
              {field.hint && (
                <p className="mt-3 text-sm leading-relaxed text-[#494B5C]">
                  {field.hint}
                </p>
              )}

              {field.kind === "choice" ? (
                <div className="mt-8 border-t border-[#181520]">
                  {(field.options?.(chainState) ?? []).map((o) => (
                    <PickRow
                      key={o.value}
                      title={o.label}
                      note={o.note}
                      current={fieldValue === o.value}
                      onClick={() => {
                        setFieldValue(o.value);
                        setStep((s) => s + 1);
                      }}
                    />
                  ))}
                </div>
              ) : (
                <>
                  <div className="mt-10 flex items-baseline gap-3 border-b border-[#181520] pb-3">
                    <input
                      id="console-field"
                      name={field.key}
                      autoFocus
                      autoComplete="off"
                      type={
                        field.kind === "secret"
                          ? "password"
                          : field.kind === "text"
                            ? "text"
                            : "number"
                      }
                      inputMode={
                        field.kind === "amount" || field.kind === "number"
                          ? "numeric"
                          : undefined
                      }
                      value={fieldValue}
                      onChange={(e) => setFieldValue(e.target.value)}
                      className="font-display w-full min-w-0 bg-transparent text-[clamp(1.75rem,6vw,2.75rem)] font-medium tracking-[-0.03em] text-[#181520] placeholder:text-[#7E7F8F] focus:outline-none"
                      placeholder={field.kind === "secret" ? "비워 둘 수 있습니다" : ""}
                    />
                    {field.unit && (
                      <span className="shrink-0 text-base text-[#494B5C]">
                        {field.unit}
                      </span>
                    )}
                  </div>
                  {field.kind === "amount" && (
                    <p className="mt-3 text-sm text-[#494B5C]">
                      {formatEok(Number(fieldValue) || 0, 2)}
                    </p>
                  )}
                  {field.options && (
                    <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-base">
                      {field.options(chainState).map((o) => (
                        <button
                          key={o.value}
                          type="button"
                          onClick={() => setFieldValue(o.value)}
                          className={
                            fieldValue === o.value
                              ? "font-semibold text-[#181520] underline decoration-[#181520] underline-offset-[5px]"
                              : "text-action font-normal"
                          }
                        >
                          {o.label}
                          {o.note ? (
                            <span className="ml-1.5 text-xs text-[#494B5C]">
                              {o.note}
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            {field.kind !== "choice" && (
              <div className="action-bar">
                <button type="submit" disabled={!fieldValid} className="btn-primary">
                  다음
                </button>
              </div>
            )}
          </form>
        ) : (
          /* 3b. Confirm + the single run button */
          <>
            <div className="flex flex-1 flex-col justify-center py-10">
              <p className="text-sm text-[#494B5C]">{task.title}</p>
              <h1 className="font-display mt-3 text-[clamp(1.9rem,5.6vw,3rem)] font-medium leading-[1.14] tracking-[-0.04em] text-[#181520]">
                {task.confirm(values)}
              </h1>
              <p className="mt-5 text-sm leading-relaxed text-[#494B5C]">
                {task.signer === "operator"
                  ? operatorToken.trim()
                    ? "운영자 인증 토큰으로 서버 역할 키가 서명합니다."
                    : "연결한 지갑이 해당 역할의 지갑일 때만 실행됩니다."
                  : needsWallet
                    ? "먼저 지갑을 연결해 주세요."
                    : task.signer === "wallet"
                      ? "연결한 지갑에서 서명 요청을 승인해 주세요."
                      : "연결한 지갑으로 시험용 토큰이 발행됩니다."}
              </p>
            </div>
            <div className="action-bar">
              <button
                type="button"
                onClick={execute}
                disabled={busy || !isLiveMarket}
                className="btn-primary"
              >
                {busy
                  ? "Devnet에서 실행 중"
                  : needsWallet
                    ? "지갑 연결하기"
                    : task.runLabel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function PickRow({
  title,
  note,
  current = false,
  onClick,
}: {
  title: string;
  note?: string;
  current?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="pick-row group">
      <span className="min-w-0">
        <span
          className={`font-display block text-[1.6rem] leading-tight tracking-[-0.03em] ${
            current ? "font-semibold" : "font-medium"
          }`}
        >
          {title}
        </span>
        {note && (
          <span className="mt-1.5 block text-sm leading-snug text-[#494B5C]">
            {note}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className="font-display shrink-0 text-xl transition-transform duration-300 group-hover:translate-x-1"
      >
        →
      </span>
    </button>
  );
}

function LedgerRow({
  head,
  sub,
  value,
  alert = false,
  href,
}: {
  head: React.ReactNode;
  sub?: React.ReactNode;
  value?: React.ReactNode;
  alert?: boolean;
  href?: string;
}) {
  return (
    <li className="flex items-baseline justify-between gap-4 border-b border-[#181520]/25 py-4">
      <span className="min-w-0">
        <span className="block text-base font-medium text-[#181520]">{head}</span>
        {sub && (
          <span
            className={`mt-1 block text-sm ${alert ? "font-medium text-[#9B1C1C]" : "text-[#494B5C]"}`}
          >
            {sub}
          </span>
        )}
      </span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-action shrink-0 text-sm"
        >
          {value} ↗
        </a>
      ) : (
        value && (
          <span className="shrink-0 text-right text-sm font-medium text-[#181520]">
            {value}
          </span>
        )
      )}
    </li>
  );
}

function LedgerView({
  id,
  chain,
  roles,
  proofs,
}: {
  id: LedgerId;
  chain: ChainStateResponse | null;
  roles: ChainStateResponse["roles"];
  proofs: ProofTxRecord[];
}) {
  const meta = LEDGERS.find((l) => l.id === id);
  const nowSec = chain?.chainNowTs ?? Math.floor(Date.now() / 1000);
  let rows: React.ReactNode[] = [];

  if (id === "series") {
    rows = (chain?.series ?? []).map((s) => (
      <LedgerRow
        key={s.address}
        head={`${s.seriesId}회차  ${s.stateKo}`}
        sub={`선순위 ${formatKrw(s.seniorSubscribedKrw)}  후순위 ${formatKrw(s.juniorDepositedKrw)}  금리 ${(s.couponBps / 100).toFixed(2)}%`}
        value={s.dueTs > 0 ? `만기 ${formatTimestampKst(s.dueTs)}` : "활성화 대기"}
      />
    ));
  } else if (id === "lines") {
    rows = [
      ...(chain?.groups ?? []).map((g) => (
        <LedgerRow
          key={g.address}
          head={`자금주 합산 한도 ${g.groupId}번`}
          sub={`합산 노출 ${formatKrw(g.exposureKrw)}`}
          value={`상한 ${formatKrw(g.limitKrw)}`}
        />
      )),
      ...(chain?.lines ?? []).map((line) => {
        const expired =
          line.overrideExpiry > 0 &&
          nowSec > line.overrideExpiry &&
          line.baseLimitKrw > 0;
        const limit = expired ? line.baseLimitKrw : line.limitKrw;
        const frozen = line.state === "Frozen";
        const label =
          roles.find((r) => r.pubkey === line.buyer)?.labelKo ??
          shortenPubkey(line.buyer, 5, 5);
        return (
          <LedgerRow
            key={line.address}
            head={label}
            alert={frozen}
            sub={`${frozen ? "동결됨" : "정상 거래 가능"}  현재 외상 ${formatKrw(line.exposureKrw)}${
              expired ? "  한시 증액 만료, 기본 한도 적용" : ""
            }`}
            value={`한도 ${formatKrw(limit)}`}
          />
        );
      }),
    ];
  } else if (id === "receivables") {
    rows = (chain?.receivables ?? []).map((r) => (
      <LedgerRow
        key={r.address}
        head={`${r.lotId}번  ${r.statusKo}`}
        alert={r.status === "Defaulted" || r.status === "WrittenOff"}
        sub={`중도매인 ${shortenPubkey(r.buyer, 5, 5)}  상환 ${formatKrw(r.paidKrw)}`}
        value={`액면 ${formatKrw(r.faceAmountKrw)}`}
      />
    ));
  } else if (id === "signatures") {
    rows = (chain?.recentSignatures ?? []).map((sig) => (
      <LedgerRow
        key={sig.signature}
        head={sig.err ? "거절됨" : "확정"}
        alert={Boolean(sig.err)}
        sub={`슬롯 ${sig.slot.toLocaleString("ko-KR")}  ${formatTimestampKst(sig.blockTime)}`}
        value={<span className="font-mono-tech">{shortenPubkey(sig.signature, 6, 4)}</span>}
        href={explorerTxUrl(sig.signature, "devnet")}
      />
    ));
  } else if (id === "roles") {
    rows = roles.map((r) => (
      <LedgerRow
        key={r.role}
        head={r.labelKo}
        sub={r.description}
        value={<span className="font-mono-tech">{shortenPubkey(r.pubkey, 5, 4)}</span>}
        href={explorerAddressUrl(r.pubkey, "devnet")}
      />
    ));
  } else {
    rows = proofs.map((p) => (
      <LedgerRow
        key={p.id}
        head={`${p.id}  ${p.labelKo}`}
        alert={p.category === "REVERT"}
        sub={
          p.category === "REVERT"
            ? `차단 ${p.actualError || p.expectedError || ""}`
            : p.rpcVerified
              ? "Devnet 확인됨"
              : "Devnet 확정 기록"
        }
        value={<span className="font-mono-tech">{shortenPubkey(p.signature, 6, 4)}</span>}
        href={explorerTxUrl(p.signature, "devnet")}
      />
    ));
  }

  return (
    <div className="py-6">
      <h1 className="font-display text-[clamp(2.1rem,6.4vw,3.4rem)] font-medium leading-[1.1] tracking-[-0.04em] text-[#181520]">
        {meta?.title}
      </h1>
      <p className="mt-3 text-sm text-[#494B5C]">{meta?.note}</p>
      {rows.length > 0 ? (
        <ul className="mt-8 border-t border-[#181520]">{rows}</ul>
      ) : (
        <p className="mt-8 text-base text-[#231B35]">
          지금 Devnet에서 조회된 기록이 없습니다.
        </p>
      )}
    </div>
  );
}
