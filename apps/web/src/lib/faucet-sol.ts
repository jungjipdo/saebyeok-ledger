import {
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  createDevnetConnection,
  getRpcUrl,
  loadDeploymentManifest,
  loadRoleKeypair,
} from "./solana-server";
import { explorerTxUrl, sanitizeUiError } from "./format";

/** Only top up when the recipient holds less than this. */
const MIN_RECIPIENT_LAMPORTS = Math.round(0.01 * LAMPORTS_PER_SOL);
/** Amount sent per top-up (enough for dozens of Devnet transactions). */
const TOPUP_LAMPORTS = Math.round(0.02 * LAMPORTS_PER_SOL);
/**
 * The faucet key must keep this much after the transfer so it can still pay
 * rent + fees for dKRW ATA creation and mintTo.
 */
const FAUCET_RESERVE_LAMPORTS = Math.round(0.25 * LAMPORTS_PER_SOL);
/** Per-recipient cooldown (process memory) to slow down repeated draining. */
const COOLDOWN_MS = 60_000;

const lastTopUpAt = new Map<string, number>();

export type SolTopUpStatus =
  | "CONFIRMED"
  | "SKIPPED_SUFFICIENT"
  | "SKIPPED_COOLDOWN"
  | "FAUCET_LOW"
  | "UNAVAILABLE"
  | "FAILED";

export interface SolTopUpResult {
  status: SolTopUpStatus;
  amountSol?: number;
  balanceSol?: number;
  signature?: string;
  explorerUrl?: string;
  error?: string;
}

/**
 * Sends a small amount of Devnet SOL for transaction fees from the isolated
 * `faucet` key, only when the recipient holds < 0.01 SOL. Never throws: every
 * failure is reported as a status so dKRW minting can proceed independently.
 */
export async function topUpFeeSol(walletAddress: string): Promise<SolTopUpResult> {
  let recipient: PublicKey;
  try {
    recipient = new PublicKey(walletAddress);
  } catch {
    return { status: "FAILED", error: "유효하지 않은 Solana 지갑 주소입니다." };
  }

  const faucet = loadRoleKeypair("faucet");
  if (!faucet) {
    return {
      status: "UNAVAILABLE",
      error: "수수료용 SOL을 보낼 faucet 키가 설정되지 않았습니다.",
    };
  }
  if (faucet.publicKey.equals(recipient)) {
    return { status: "SKIPPED_SUFFICIENT" };
  }

  try {
    const conn = createDevnetConnection(getRpcUrl(loadDeploymentManifest()));

    const recipientLamports = await conn.getBalance(recipient, "confirmed");
    if (recipientLamports >= MIN_RECIPIENT_LAMPORTS) {
      return {
        status: "SKIPPED_SUFFICIENT",
        balanceSol: recipientLamports / LAMPORTS_PER_SOL,
      };
    }

    const key = recipient.toBase58();
    const last = lastTopUpAt.get(key);
    if (last && Date.now() - last < COOLDOWN_MS) {
      return {
        status: "SKIPPED_COOLDOWN",
        balanceSol: recipientLamports / LAMPORTS_PER_SOL,
        error: "방금 수수료용 SOL을 보냈습니다. 잠시 후 다시 시도해 주세요.",
      };
    }

    const faucetLamports = await conn.getBalance(faucet.publicKey, "confirmed");
    if (faucetLamports < TOPUP_LAMPORTS + FAUCET_RESERVE_LAMPORTS) {
      return {
        status: "FAUCET_LOW",
        balanceSol: recipientLamports / LAMPORTS_PER_SOL,
        error: "서버 faucet의 Devnet SOL 잔액이 부족해 수수료용 SOL을 보내지 못했습니다.",
      };
    }

    lastTopUpAt.set(key, Date.now());
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: faucet.publicKey,
        toPubkey: recipient,
        lamports: TOPUP_LAMPORTS,
      }),
    );
    const signature = await sendAndConfirmTransaction(conn, tx, [faucet], {
      commitment: "confirmed",
    });

    return {
      status: "CONFIRMED",
      amountSol: TOPUP_LAMPORTS / LAMPORTS_PER_SOL,
      balanceSol: (recipientLamports + TOPUP_LAMPORTS) / LAMPORTS_PER_SOL,
      signature,
      explorerUrl: explorerTxUrl(signature, "devnet"),
    };
  } catch (err) {
    return {
      status: "FAILED",
      error: sanitizeUiError(
        err instanceof Error ? err.message : "수수료용 SOL 전송에 실패했습니다.",
      ),
    };
  }
}
