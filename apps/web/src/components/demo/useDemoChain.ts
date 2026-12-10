"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChainStateResponse } from "@/lib/types";

/**
 * Live console + stage-v1 market state from `/api/chain/state`.
 * Defaults to `console` (which carries live series#1 Active + series#2 Funding),
 * and also fetches `stage-v1` when needed for live step 2/3 pre-checks & rejection proofs.
 */
export function useDemoChain(seedTag: "console" | "stage-v1" = "console") {
  const [chain, setChain] = useState<ChainStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const inflight = useRef<Promise<{ chain: ChainStateResponse | null; ms: number }> | null>(null);

  const refresh = useCallback(
    async (opts?: { bypassCache?: boolean }) => {
      if (inflight.current) return inflight.current;
      const p = (async () => {
        setLoading(true);
        const t0 = performance.now();
        try {
          const qs = opts?.bypassCache ? "&fresh=1" : "";
          const res = await fetch(`/api/chain/state?seedTag=${seedTag}${qs}`, {
            cache: "no-store",
          });
          const json = (await res.json()) as ChainStateResponse;
          const ms = performance.now() - t0;
          if (json && "status" in json) {
            setChain(json);
            setFailed(json.status === "RPC_ERROR");
            if (json.status === "LIVE") setLastSyncAt(Date.now());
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
    },
    [seedTag],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const live = chain?.status === "LIVE" && Boolean(chain.rpcConnected) && !failed;
  return { chain, loading, failed, live, lastMs, lastSyncAt, refresh };
}
