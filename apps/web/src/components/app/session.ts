"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChainStateResponse } from "@/lib/types";

/** A transaction this device ran (kept in localStorage, newest first). */
export interface SessionTx {
  signature: string;
  label: string;
  tone: "pass" | "stop";
  ts: number;
}

const TXS_KEY = "saebyeok.app.txs.v1";
const MAX_TXS = 30;

export function useSessionTxs() {
  const [txs, setTxs] = useState<SessionTx[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(TXS_KEY);
      const parsed = raw ? (JSON.parse(raw) as SessionTx[]) : [];
      if (Array.isArray(parsed)) setTxs(parsed.filter((t) => t && typeof t.signature === "string"));
    } catch {
      /* storage unavailable */
    }
  }, []);

  const add = useCallback((tx: Omit<SessionTx, "ts">) => {
    setTxs((prev) => {
      const next = [{ ...tx, ts: Date.now() }, ...prev.filter((p) => p.signature !== tx.signature)].slice(0, MAX_TXS);
      try {
        window.localStorage.setItem(TXS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  return { txs, add };
}

/** Small persisted value in localStorage. */
export function useStoredState<T extends string | boolean>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      /* ignore */
    }
  }, [key]);
  const set = useCallback(
    (v: T) => {
      setValue(v);
      try {
        window.localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* ignore */
      }
    },
    [key],
  );
  return [value, set] as const;
}

export const eok = (v: number) => {
  const e = v / 100_000_000;
  if (Math.abs(e) >= 1) return `${e.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}억`;
  return `${Math.round(v / 10_000).toLocaleString("ko-KR")}만`;
};

export const num = (v: number | null | undefined) =>
  typeof v === "number" ? Math.round(v).toLocaleString("ko-KR") : "-";

/** Maps the stage-v1 buyer pubkeys to the scenario broker names. */
export function brokerNamer(chain: ChainStateResponse | null) {
  const roles = chain?.roles ?? [];
  const a = roles.find((r) => r.role === "buyerA")?.pubkey;
  const b = roles.find((r) => r.role === "buyerB")?.pubkey;
  return (buyer: string) =>
    buyer === a ? "해운대수산 17번" : buyer === b ? "남포유통 42번" : `중도매인 ${buyer.slice(0, 4)}`;
}
