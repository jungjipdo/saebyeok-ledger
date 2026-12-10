"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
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
  /** True when the in-browser Devnet demo keypair is the active signer. */
  isDemoWallet: boolean;
  /** Connects the browser-local Devnet demo keypair (no extension needed). */
  connectDemoWallet: () => Promise<void>;
  /** Short status line for the demo wallet fee top-up (null when idle). */
  demoFundingNote: string | null;
}

export const DEMO_WALLET_NAME = "브라우저 지갑";
const DEMO_SECRET_KEY = "saebyeok.demoWallet.secretKey.v1";
const DEMO_ACTIVE_KEY = "saebyeok.demoWallet.active.v1";

/**
 * Loads the Devnet-only demo keypair from localStorage, or generates one with
 * Keypair.generate() and stores its 64-byte secretKey as a number array.
 * Falls back to an in-memory keypair if storage is unavailable.
 */
function loadOrCreateDemoKeypair(): Keypair {
  try {
    const raw = window.localStorage.getItem(DEMO_SECRET_KEY);
    if (raw) {
      const arr = JSON.parse(raw) as unknown;
      if (
        Array.isArray(arr) &&
        arr.length === 64 &&
        arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
      ) {
        return Keypair.fromSecretKey(Uint8Array.from(arr as number[]));
      }
    }
  } catch {
    // Corrupt or unreadable entry: regenerate below
  }
  const kp = Keypair.generate();
  try {
    window.localStorage.setItem(
      DEMO_SECRET_KEY,
      JSON.stringify(Array.from(kp.secretKey)),
    );
  } catch {
    // Private mode / storage disabled: keep the in-memory keypair for this tab
  }
  return kp;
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
  const [demoKeypair, setDemoKeypair] = useState<Keypair | null>(null);
  const [demoFundingNote, setDemoFundingNote] = useState<string | null>(null);
  const [balanceTick, setBalanceTick] = useState(0);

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
  }, [refreshBalances, balanceTick]);

  const connectDemoWallet = useCallback(async () => {
    setWalletError(null);
    setConnecting(true);
    let kp: Keypair;
    try {
      kp = loadOrCreateDemoKeypair();
      const pk = kp.publicKey.toBase58();
      setDemoKeypair(kp);
      setPublicKey(pk);
      setWalletName(DEMO_WALLET_NAME);
      setActiveProviderId("demo");
      setModalOpen(false);
      try {
        window.localStorage.setItem(DEMO_ACTIVE_KEY, "1");
      } catch {
        // Auto-reconnect is optional
      }
    } catch (err) {
      setWalletError(
        sanitizeUiError(
          err instanceof Error ? err.message : "브라우저 지갑을 만들지 못했습니다.",
        ),
      );
      setConnecting(false);
      return;
    }
    setConnecting(false);

    // Fee top-up: the server faucet sends ~0.02 Devnet SOL only when this
    // wallet holds < 0.01 SOL. Failure never blocks the connection.
    setDemoFundingNote("수수료용 Devnet SOL 확인 중");
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: kp.publicKey.toBase58(), mode: "sol" }),
      });
      const data = (await res.json()) as {
        sol?: { status?: string; amountSol?: number; error?: string };
      };
      const st = data.sol?.status;
      if (st === "CONFIRMED") {
        setDemoFundingNote(
          `수수료용 ${data.sol?.amountSol ?? 0.02} SOL을 받았습니다`,
        );
      } else if (st === "SKIPPED_SUFFICIENT") {
        setDemoFundingNote(null);
      } else {
        setDemoFundingNote(
          sanitizeUiError(
            data.sol?.error || "수수료용 SOL을 받지 못했습니다. 잠시 후 다시 시도해 주세요.",
          ),
        );
      }
    } catch {
      setDemoFundingNote("수수료용 SOL 요청에 실패했습니다.");
    } finally {
      setBalanceTick((t) => t + 1);
    }
  }, []);

  // Restore a previously connected demo wallet after reload.
  useEffect(() => {
    try {
      if (
        window.localStorage.getItem(DEMO_ACTIVE_KEY) === "1" &&
        window.localStorage.getItem(DEMO_SECRET_KEY)
      ) {
        const kp = loadOrCreateDemoKeypair();
        setDemoKeypair(kp);
        setPublicKey(kp.publicKey.toBase58());
        setWalletName(DEMO_WALLET_NAME);
        setActiveProviderId("demo");
      }
    } catch {
      // Storage unavailable: stay disconnected
    }
  }, []);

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
        setDemoKeypair(null);
        setDemoFundingNote(null);
        try {
          window.localStorage.removeItem(DEMO_ACTIVE_KEY);
        } catch {
          // ignore
        }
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
      if (activeProviderId === "demo") {
        // Keep the stored keypair so the same Devnet address (and its
        // balances) comes back next time; only drop the active flag.
        try {
          window.localStorage.removeItem(DEMO_ACTIVE_KEY);
        } catch {
          // ignore
        }
        return;
      }
      const target = providers.find((p) => p.id === activeProviderId);
      if (target?.disconnect) await target.disconnect();
    } catch {
      // Ignore disconnect errors from extension
    } finally {
      setPublicKey(null);
      setWalletName(null);
      setActiveProviderId(null);
      setDemoKeypair(null);
      setDemoFundingNote(null);
      setSolBalance(null);
      setDkrwBalance(null);
    }
  }, [providers, activeProviderId]);

  const signAndSendBase64Tx = useCallback(
    async (txBase64: string): Promise<string> => {
      if (!activeProviderId) {
        throw new Error("먼저 Solana 브라우저 지갑을 연결해 주세요.");
      }
      const raw = Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0));
      const tx = Transaction.from(raw);
      const conn = new Connection(DEVNET_RPC, "confirmed");

      let signature: string;
      if (activeProviderId === "demo") {
        if (!demoKeypair) {
          throw new Error("브라우저 지갑 키를 불러오지 못했습니다. 다시 연결해 주세요.");
        }
        if (!tx.feePayer) tx.feePayer = demoKeypair.publicKey;
        if (!tx.recentBlockhash) {
          const { blockhash, lastValidBlockHeight } =
            await conn.getLatestBlockhash("confirmed");
          tx.recentBlockhash = blockhash;
          tx.lastValidBlockHeight = lastValidBlockHeight;
        }
        // partialSign keeps any signatures the server already attached and
        // throws if the demo key is not a required signer of this message.
        try {
          tx.partialSign(demoKeypair);
        } catch {
          throw new Error("이 트랜잭션은 브라우저 지갑 서명 대상이 아닙니다.");
        }
        try {
          signature = await conn.sendRawTransaction(tx.serialize(), {
            skipPreflight: false,
            preflightCommitment: "confirmed",
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          if (/prior credit|insufficient (funds|lamports)/i.test(msg)) {
            throw new Error(
              "브라우저 지갑에 수수료용 Devnet SOL이 부족합니다. 시험용 dKRW 받기를 누르면 수수료용 SOL도 함께 받습니다.",
            );
          }
          throw err;
        }
        if (tx.recentBlockhash && tx.lastValidBlockHeight) {
          try {
            await conn.confirmTransaction(
              {
                signature,
                blockhash: tx.recentBlockhash,
                lastValidBlockHeight: tx.lastValidBlockHeight,
              },
              "confirmed",
            );
          } catch {
            // Fall through to the status poll below for the final verdict
          }
        }
      } else {
        const target = getInjectedProviders().find(
          (p) => p.id === activeProviderId,
        );
        if (!target?.signAndSendTransaction) {
          throw new Error("현재 연결된 지갑이 트랜잭션 서명을 지원하지 않습니다.");
        }
        ({ signature } = await target.signAndSendTransaction(tx));
      }

      // Confirm over HTTP polling (max 35s) before reporting success to caller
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
    [activeProviderId, demoKeypair],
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
      isDemoWallet: activeProviderId === "demo",
      connectDemoWallet,
      demoFundingNote,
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
      activeProviderId,
      connectDemoWallet,
      demoFundingNote,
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
