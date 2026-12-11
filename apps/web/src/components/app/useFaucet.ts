"use client";

import { useCallback, useState } from "react";
import { useWallet } from "@/components/WalletContext";
import { sanitizeUiError } from "@/lib/format";

export const FAUCET_AMOUNT = 10_000_000;

export interface FaucetResult {
  ok: boolean;
  text: string;
  signature?: string;
  amount?: number;
}

/** Devnet test dKRW faucet for the connected wallet. */
export function useFaucet(onDone?: (r: FaucetResult) => void) {
  const { publicKey, refreshBalances } = useWallet();
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<FaucetResult | null>(null);

  const request = useCallback(async (): Promise<FaucetResult | null> => {
    if (!publicKey || busy) return null;
    setBusy(true);
    let out: FaucetResult;
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey, amount: FAUCET_AMOUNT }),
      });
      const data = (await res.json()) as { signature?: string; amountDkrw?: number; error?: string };
      if (!res.ok) {
        out = { ok: false, text: sanitizeUiError(data.error) || "dKRW를 받지 못했습니다." };
      } else {
        const amount = data.amountDkrw ?? FAUCET_AMOUNT;
        out = {
          ok: true,
          text: `${Math.round(amount).toLocaleString("ko-KR")} dKRW를 받았습니다.`,
          signature: data.signature,
          amount,
        };
        await refreshBalances();
      }
    } catch {
      out = { ok: false, text: "요청에 실패했습니다. 잠시 후 다시 시도해 주세요." };
    }
    setLast(out);
    setBusy(false);
    onDone?.(out);
    return out;
  }, [publicKey, busy, refreshBalances, onDone]);

  return { request, busy, last, clear: () => setLast(null) };
}
