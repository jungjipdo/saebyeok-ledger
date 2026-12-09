import type { NoomoPageContent, NoomoProofCard } from "@/lib/noomo-content";

/** Proof card enriched with the live Devnet record its meta line refers to. */
export interface ProofCardView extends NoomoProofCard {
  slot: number | null;
  signature: string | null;
  explorerUrl: string | null;
}

/** One of the eight on-chain rejections, already flattened on the server. */
export interface RevertRow {
  id: string;
  label: string;
  code: string;
  slot: number | null;
  signature: string;
  explorerUrl: string;
}

export interface MonthlyVolume {
  month: string;
  totalKrw: number;
  weightKg: number;
}

export interface EngineOptions {
  mode: "desktop" | "mobile";
  content: NoomoPageContent;
  proofCards: ProofCardView[];
  monthly: MonthlyVolume[];
  /** Called after the #transition curtain has covered the screen. */
  navigate: (href: string) => void;
}

export interface EngineHandle {
  destroy: () => void;
  /** Plays the case fly-away + curtain and navigates to the case route. */
  triggerCaseExit: (caseId: string, href: string) => void;
  /** Plays the route curtain and navigates. */
  leaveTo: (href: string, label: string) => void;
  /** Smooth scroll back to the top (ScrollSmoother-aware). */
  scrollToTop: () => void;
  /** Debounced ScrollTrigger.refresh (accordion height changes). */
  refresh: () => void;
}
