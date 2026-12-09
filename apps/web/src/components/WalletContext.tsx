"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { sanitizeUiError } from "@/lib/format";

export interface DetectedWalletProvider {
  id: string;
  name: string;
  installed: boolean;
  installUrl: string;
  connect: () => Promise<{ publicKey: { toBase58(): string; toString(): string } }>;
  disconnect?: () => Promise<void>;
  signAndSendTransaction?: (
    tx: Transaction,
  ) => Promise<{ signature: string }>;
}

interface WalletContextValue {
  connected: boolean;
  connecting: boolean;
  publicKey: string | null;
  walletName: string | null;
  solBalance: number | null;
  dkrwBalance: number | null;
  dkrwMint: string | null;
  setDkrwMint: (mint: string | null) => void;
  modalOpen: boolean;
  setModalOpen: (open: boolean) => void;
  providers: DetectedWalletProvider[];
  connectProvider: (providerId: string) => Promise<void>;
  disconnect: () => Promise<void>;
  refreshBalances: () => Promise<void>;
  signAndSendBase64Tx: (txBase64: string) => Promise<string>;
  walletError: string | null;
}

const WalletContext = createContext<WalletContextValue | null>(null);

interface InjectedSolana {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toBase58(): string; toString(): string };
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{
    publicKey?: { toBase58(): string; toString(): string };
  }>;
  disconnect?: () => Promise<void>;
  signAndSendTransaction?: (
    tx: Transaction,
  ) => Promise<{ signature: string } | string>;
}

function getInjectedProviders(): DetectedWalletProvider[] {
  if (typeof window === "undefined") return [];
  const win = window as unknown as {
    phantom?: { solana?: InjectedSolana };
    solflare?: InjectedSolana;
    backpack?: { solana?: InjectedSolana };
    solana?: InjectedSolana;
  };

  const phantomRaw = win.phantom?.solana ?? (win.solana?.isPhantom ? win.solana : undefined);
  const solflareRaw = win.solflare?.isSolflare ? win.solflare : undefined;
  const backpackRaw = win.backpack?.solana ?? (win.solana?.isBackpack ? win.solana : undefined);

  const list: DetectedWalletProvider[] = [
    {
      id: "phantom",
      name: "Phantom",
      installed: Boolean(phantomRaw),
      installUrl: "https://phantom.app/",
      connect: async () => {
        if (!phantomRaw) throw new Error("Phantom 지갑 확장이 설치되어 있지 않습니다.");
        const res = await phantomRaw.connect();
        const pk = res?.publicKey ?? phantomRaw.publicKey;
        if (!pk) throw new Error("지갑 공개키를 가져오지 못했습니다.");
        return { publicKey: pk };
      },
      disconnect: phantomRaw?.disconnect?.bind(phantomRaw),
      signAndSendTransaction: phantomRaw?.signAndSendTransaction
        ? async (tx: Transaction) => {
            const res = await phantomRaw.signAndSendTransaction!(tx);
            return typeof res === "string" ? { signature: res } : res;
          }
        : undefined,
    },
    {
      id: "solflare",
      name: "Solflare",
      installed: Boolean(solflareRaw),
      installUrl: "https://solflare.com/",
      connect: async () => {
        if (!solflareRaw) throw new Error("Solflare 지갑 확장이 설치되어 있지 않습니다.");
        const res = await solflareRaw.connect();
        const pk = res?.publicKey ?? solflareRaw.publicKey;
        if (!pk) throw new Error("지갑 공개키를 가져오지 못했습니다.");
        return { publicKey: pk };
      },
      disconnect: solflareRaw?.disconnect?.bind(solflareRaw),
      signAndSendTransaction: solflareRaw?.signAndSendTransaction
        ? async (tx: Transaction) => {
            const res = await solflareRaw.signAndSendTransaction!(tx);
            return typeof res === "string" ? { signature: res } : res;
          }
        : undefined,
    },
    {
      id: "backpack",
      name: "Backpack / Standard",
      installed: Boolean(backpackRaw || (win.solana && !win.solana.isPhantom && !win.solana.isSolflare)),
      installUrl: "https://backpack.app/",
      connect: async () => {
        const target = backpackRaw ?? win.solana;
        if (!target) throw new Error("호환되는 Solana 브라우저 지갑이 감지되지 않았습니다.");
        const res = await target.connect();
        const pk = res?.publicKey ?? target.publicKey;
        if (!pk) throw new Error("지갑 공개키를 가져오지 못했습니다.");
        return { publicKey: pk };
      },
      disconnect: (backpackRaw ?? win.solana)?.disconnect?.bind(backpackRaw ?? win.solana),
      signAndSendTransaction: (backpackRaw ?? win.solana)?.signAndSendTransaction
        ? async (tx: Transaction) => {
            const target = backpackRaw ?? win.solana;
            const res = await target!.signAndSendTransaction!(tx);
            return typeof res === "string" ? { signature: res } : res;
          }
        : undefined,
    },
  ];

  return list;
}

const DEVNET_RPC =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [walletName, setWalletName] = useState<string | null>(null);
  const [activeProviderId, setActiveProviderId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [dkrwBalance, setDkrwBalance] = useState<number | null>(null);
  const [dkrwMint, setDkrwMint] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [providers, setProviders] = useState<DetectedWalletProvider[]>([]);

  useEffect(() => {
    const sync = () => setProviders(getInjectedProviders());
    sync();
    const timer = setTimeout(sync, 400);
    return () => clearTimeout(timer);
  }, []);

  const refreshBalances = useCallback(async () => {
    if (!publicKey) {
      setSolBalance(null);
      setDkrwBalance(null);
      return;
    }
    try {
      const conn = new Connection(DEVNET_RPC, "confirmed");
      const owner = new PublicKey(publicKey);
      const lamports = await conn.getBalance(owner);
      setSolBalance(lamports / 1_000_000_000);

      if (dkrwMint) {
        const tokenAccounts = await conn.getParsedTokenAccountsByOwner(owner, {
          programId: TOKEN_2022_PROGRAM_ID,
        });
        let total = 0;
        for (const item of tokenAccounts.value) {
          const parsed = item.account.data.parsed as {
            info?: { mint?: string; tokenAmount?: { uiAmount?: number | null } };
          };
          if (parsed?.info?.mint === dkrwMint) {
            total += parsed?.info?.tokenAmount?.uiAmount ?? 0;
          }
        }
        setDkrwBalance(total);
      } else {
        setDkrwBalance(null);
      }
    } catch {
      // Keep honest null if RPC fails
      setSolBalance(null);
      setDkrwBalance(null);
    }
  }, [publicKey, dkrwMint]);

  useEffect(() => {
    refreshBalances();
  }, [refreshBalances]);

  const connectProvider = useCallback(
    async (providerId: string) => {
      setWalletError(null);
      setConnecting(true);
      try {
        const latest = getInjectedProviders();
        setProviders(latest);
        const target = latest.find((p) => p.id === providerId);
        if (!target) throw new Error("선택한 지갑 공급자를 찾을 수 없습니다.");
        const res = await target.connect();
        setPublicKey(res.publicKey.toBase58());
        setWalletName(target.name);
        setActiveProviderId(target.id);
        setModalOpen(false);
      } catch (err) {
        setWalletError(
          sanitizeUiError(
            err instanceof Error ? err.message : "지갑 연결에 실패했습니다.",
          ),
        );
      } finally {
        setConnecting(false);
      }
    },
    [],
  );

  const disconnect = useCallback(async () => {
    try {
      const target = providers.find((p) => p.id === activeProviderId);
      if (target?.disconnect) await target.disconnect();
    } catch {
      // Ignore disconnect errors from extension
    } finally {
      setPublicKey(null);
      setWalletName(null);
      setActiveProviderId(null);
      setSolBalance(null);
      setDkrwBalance(null);
    }
  }, [providers, activeProviderId]);

  const signAndSendBase64Tx = useCallback(
    async (txBase64: string): Promise<string> => {
      if (!activeProviderId) {
        throw new Error("먼저 Solana 브라우저 지갑을 연결해 주세요.");
      }
      const target = getInjectedProviders().find(
        (p) => p.id === activeProviderId,
      );
      if (!target?.signAndSendTransaction) {
        throw new Error("현재 연결된 지갑이 트랜잭션 서명을 지원하지 않습니다.");
      }
      const raw = Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0));
      const tx = Transaction.from(raw);
      const { signature } = await target.signAndSendTransaction(tx);

      // Confirm over HTTP polling (max 35s) before reporting success to caller
      const conn = new Connection(DEVNET_RPC, "confirmed");
      const deadline = Date.now() + 35_000;
      while (Date.now() < deadline) {
        const res = await conn.getSignatureStatuses([signature], {
          searchTransactionHistory: true,
        });
        const st = res.value[0];
        if (st) {
          if (st.err !== null) {
            throw new Error(
              sanitizeUiError(
                `온체인 트랜잭션이 거절되었습니다 (${JSON.stringify(st.err)}).`,
              ),
            );
          }
          if (
            st.confirmationStatus === "confirmed" ||
            st.confirmationStatus === "finalized"
          ) {
            return signature;
          }
        }
        await new Promise((r) => setTimeout(r, 1_200));
      }

      throw new Error(
        "Devnet RPC에서 트랜잭션 확정 상태를 35초 내에 확인하지 못했습니다.",
      );
    },
    [activeProviderId],
  );

  const value = useMemo<WalletContextValue>(
    () => ({
      connected: Boolean(publicKey),
      connecting,
      publicKey,
      walletName,
      solBalance,
      dkrwBalance,
      dkrwMint,
      setDkrwMint,
      modalOpen,
      setModalOpen,
      providers,
      connectProvider,
      disconnect,
      refreshBalances,
      signAndSendBase64Tx,
      walletError,
    }),
    [
      publicKey,
      connecting,
      walletName,
      solBalance,
      dkrwBalance,
      dkrwMint,
      modalOpen,
      providers,
      connectProvider,
      disconnect,
      refreshBalances,
      signAndSendBase64Tx,
      walletError,
    ],
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return ctx;
}
