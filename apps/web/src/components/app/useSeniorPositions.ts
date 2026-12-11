"use client";

import { useCallback, useEffect, useState } from "react";
import { Connection, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import type { OnChainSeries } from "@/lib/types";

const DEVNET_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

/** Senior share balances (Token-2022) of the connected wallet, keyed by series senior mint. */
export function useSeniorPositions(publicKey: string | null, series: OnChainSeries[]) {
  const [positions, setPositions] = useState<Record<string, number>>({});
  const mintsKey = series.map((s) => s.seniorMint).join(",");

  const reload = useCallback(async () => {
    if (!publicKey || !mintsKey) {
      setPositions({});
      return;
    }
    try {
      const conn = new Connection(DEVNET_RPC, "confirmed");
      const res = await conn.getParsedTokenAccountsByOwner(new PublicKey(publicKey), {
        programId: TOKEN_2022_PROGRAM_ID,
      });
      const mints = new Set(mintsKey.split(","));
      const next: Record<string, number> = {};
      for (const item of res.value) {
        const parsed = item.account.data.parsed as {
          info?: { mint?: string; tokenAmount?: { uiAmount?: number | null } };
        };
        const mint = parsed?.info?.mint;
        if (mint && mints.has(mint)) {
          next[mint] = (next[mint] ?? 0) + (parsed?.info?.tokenAmount?.uiAmount ?? 0);
        }
      }
      setPositions(next);
    } catch {
      setPositions({});
    }
  }, [publicKey, mintsKey]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const total = Object.values(positions).reduce((a, b) => a + b, 0);
  return { positions, total, reload };
}
