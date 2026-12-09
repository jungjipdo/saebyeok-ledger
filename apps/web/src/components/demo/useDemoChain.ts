"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChainStateResponse } from "@/lib/types";

/**
 * Live console-market state from the existing `/api/chain/state` route.
 * Returns the measured round-trip so the engine panel shows real latency.
 */
export function useDemoChain() {
  const [chain, setChain] = useState<ChainStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const inflight = useRef<Promise<{ chain: ChainStateResponse | null; ms: number }> | null>(null);

  const refresh = useCallback(async () => {
    if (inflight.current) return inflight.current;
    const p = (async () => {
      setLoading(true);
      const t0 = performance.now();
      try {
        const res = await fetch("/api/chain/state?seedTag=console", { cache: "no-store" });
        const json = (await res.json()) as ChainStateResponse;
        const ms = performance.now() - t0;
        if (json && "status" in json) {
          setChain(json);
          setFailed(json.status === "RPC_ERROR");
        }
        setLastMs(ms);
        return { chain: json, ms };
      } catch {
        setFailed(true);
        const ms = performance.now() - t0;
        return { chain: null, ms };
      } finally {
        setLoading(false);
        inflight.current = null;
      }
    })();
    inflight.current = p;
    return p;
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const live = chain?.status === "LIVE" && Boolean(chain.rpcConnected) && !failed;
  return { chain, loading, failed, live, lastMs, refresh };
}
