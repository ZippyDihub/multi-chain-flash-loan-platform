import type { SupportedChainId } from "@/config/chains";
import type { DexId } from "@/config/dex";

/** Values that pre-fill the strategy builder (human-readable amounts). */
export interface StrategyFormDefaults {
  name: string;
  description: string;
  chainId: SupportedChainId;
  assetAddress: `0x${string}`;
  intermediateAddress: `0x${string}`;
  amount: string;
  leg1: { dex: DexId; fee: number };
  leg2: { dex: DexId; fee: number };
  slippageBps: number;
  minProfit: string;
}

export interface TemplateVariant {
  chainId: SupportedChainId;
  assetSymbol: string;
  intermediateSymbol: string;
  amount: string;
  minProfit: string;
  slippageBps: number;
  leg1Label: string;
  leg2Label: string;
  note: string | null;
  defaults: StrategyFormDefaults;
}

/** A network-independent template with its resolved per-network variants. */
export interface ResolvedTemplate {
  id: string;
  name: string;
  summary: string;
  rationale: string;
  category: "stablecoin" | "blue-chip" | "cross-dex";
  riskLevel: "lower" | "medium" | "higher";
  variants: TemplateVariant[];
}
