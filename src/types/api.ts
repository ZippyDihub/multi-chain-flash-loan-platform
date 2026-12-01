/**
 * JSON shapes returned by the API (bigints are serialized as decimal strings).
 * Type-only imports from server modules are erased at compile time.
 */
import type { Serialized } from "@/lib/serialize";
import type { ScanResult, RouteEvaluation } from "@/services/arbitrage/engine";
import type { ChainConnection } from "@/services/chains/status";
import type { FlashLoanAsset, ProviderStatus } from "@/services/flash-loans/aave";
import type { ProviderOverview } from "@/services/providers/overview";
import type { LegQuote } from "@/services/quotes";
import type { StrategyWithSimulation } from "@/services/strategies";
import type { SimulationResult } from "@/services/strategies/simulate";
import type { ExecutionEventRow, ExecutionRow, StrategyRow, StrategySimulationRow, UserPreferencesRow, WalletLinkRow } from "./database";

export type ChainStatusResponse = { chains: Serialized<ChainConnection>[] };
export type ProvidersResponse = { chains: Serialized<ProviderOverview>[] };
export type AssetsResponse = { chainId: number; provider: Serialized<ProviderStatus>; assets: Serialized<FlashLoanAsset>[]; fetchedAt: string };
export type ScanResponse = Serialized<ScanResult>;
export type RouteEvaluationJson = Serialized<RouteEvaluation>;
export type LegQuoteJson = Serialized<LegQuote>;
export type QuotesResponse = {
  chainId: number;
  blockNumber: string;
  quotedAt: string;
  tokenIn: { address: string; symbol: string; decimals: number };
  tokenOut: { address: string; symbol: string; decimals: number };
  amountIn: string;
  quotes: ((LegQuoteJson & { ok: true }) | { ok: false; dexId: string; dexName: string; fee: number; reason: string })[];
};
export type StrategiesResponse = { strategies: StrategyWithSimulation[] };
export type StrategyResponse = { strategy: StrategyRow; simulations?: StrategySimulationRow[] };
export type SimulateResponse = { result: Serialized<SimulationResult>; record: StrategySimulationRow | null };
export type PrepareResponse = {
  execution: ExecutionRow;
  evaluation: RouteEvaluationJson;
  /** True when sent despite a failing simulation (expected to revert on-chain). */
  forced: boolean;
  transaction: { chainId: number; to: `0x${string}`; data: `0x${string}`; gas: string; value: string };
};
export type ExecutionsResponse = { executions: ExecutionRow[] };
export type ExecutionResponse = { execution: ExecutionRow; events: ExecutionEventRow[] };
export type WalletsResponse = { wallets: WalletLinkRow[] };
export type PreferencesResponse = { preferences: UserPreferencesRow | null };
