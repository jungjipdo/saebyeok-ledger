const EXPLORER_BASE = "https://explorer.solana.com";

export const TOKEN_DECIMALS = 6;
export const DKRW_BASE_UNIT = 1_000_000;

export function explorerTxUrl(signature: string, cluster = "devnet"): string {
  return `${EXPLORER_BASE}/tx/${encodeURIComponent(signature)}?cluster=${cluster}`;
}

export function explorerAddressUrl(address: string, cluster = "devnet"): string {
  return `${EXPLORER_BASE}/address/${encodeURIComponent(address)}?cluster=${cluster}`;
}

export function rawUnitsToDkrw(raw: number | bigint | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  return Number(raw) / DKRW_BASE_UNIT;
}

export function shortenPubkey(key: string | null | undefined, head = 4, tail = 4): string {
  if (!key) return "—";
  if (tail <= 0) return key.length <= head + 1 ? key : `${key.slice(0, head)}…`;
  if (key.length <= head + tail + 3) return key;
  return `${key.slice(0, head)}...${key.slice(-tail)}`;
}

export function formatKrw(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  return `${Math.round(amount).toLocaleString("ko-KR")}원`;
}

export function formatEok(amountKrw: number | null | undefined, digits = 2): string {
  if (amountKrw === null || amountKrw === undefined || Number.isNaN(amountKrw)) return "—";
  const eok = amountKrw / 100_000_000;
  return `${eok.toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}억`;
}

export function formatDkrw(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  return `${Math.round(amount).toLocaleString("ko-KR")} dKRW`;
}

export function formatWeightTon(weightKg: number | null | undefined): string {
  if (weightKg === null || weightKg === undefined || Number.isNaN(weightKg)) return "—";
  const tons = weightKg / 1000;
  return `${tons.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}톤`;
}

export function formatTimestampKst(epochSecondsOrIso: number | string | null | undefined): string {
  if (!epochSecondsOrIso) return "—";
  const date =
    typeof epochSecondsOrIso === "number"
      ? new Date(epochSecondsOrIso * 1000)
      : new Date(epochSecondsOrIso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Sanitizes technical RPC/runtime errors so raw developer jargon
 * (PDA, Anchor, instruction, lamports, IDL) never leaks into user-facing banners.
 */
export function sanitizeUiError(raw: string | null | undefined): string {
  if (!raw) return "요청을 처리하는 중 오류가 발생했습니다.";
  return raw
    .replace(/\bPDAs?\b/gi, "원장 계정")
    .replace(/\bAnchor\b/gi, "온체인 프로그램")
    .replace(/\binstructions?\b/gi, "실행 명령")
    .replace(/\blamports\b/gi, "네트워크 수수료 단위")
    .replace(/\bIDLs?\b/gi, "프로그램 명세")
    .replace(/InstructionError/gi, "실행 오류");
}
