import "server-only";
import { isAddressEqual, type Address } from "viem";
import type { SupportedChainId } from "@/config/chains";
import { getDex, type DexDeployment, type DexId } from "@/config/dex";
import { AppError } from "@/lib/api/errors";
import {
  available,
  computeArbitrage,
  routeEconomics,
  convertWithRate,
  gasCostWei as calcGasCostWei,
  unavailable,
  type ArbitrageBreakdown,
  type RouteEconomics,
  type Availability,
} from "@/lib/calculations";
import { checkFlashLoanAvailability, type FlashLoanAsset } from "@/services/flash-loans/aave";
import { getVerifiedDexes } from "@/services/quotes/dex-status";
import { legOptions, quoteMany, type LegQuote, type QuoteRequest } from "@/services/quotes";
import { getVerifiedTokens, requireVerifiedToken, type VerifiedToken } from "@/services/tokens";
import { getGasPrice, getNativeToAssetRate, modeledRouteGas, type NativeRate } from "./gas";

export interface MarketContext {
  chainId: SupportedChainId;
  asset: VerifiedToken;
  flashAsset: FlashLoanAsset;
  amount: bigint;
  premiumBps: bigint;
  dexes: DexDeployment[];
  gasPriceWei: Availability<bigint>;
  nativeRate: Availability<NativeRate>;
}

/** Loads everything route evaluation needs; throws a typed error when flash-loaning is impossible. */
async function loadMarketContext(chainId: SupportedChainId, assetAddress: Address, amount: bigint): Promise<MarketContext> {
  const asset = await requireVerifiedToken(chainId, assetAddress);
  const availability = await checkFlashLoanAvailability(chainId, asset.address, amount);
  if (!availability.available) {
    throw new AppError("UNAVAILABLE", `Flash loan unavailable for ${asset.symbol}: ${availability.reason}`, { reason: availability.reason });
  }
  const dexes = await getVerifiedDexes(chainId);
  if (dexes.length === 0) throw new AppError("UNAVAILABLE", "No verified DEX integrations on this network.");
  const [gasPriceWei, nativeRate] = await Promise.all([
    getGasPrice(chainId).then(
      (v) => available(v, "eth_gasPrice"),
      () => unavailable("Gas price could not be fetched."),
    ),
    getNativeToAssetRate(chainId, asset, dexes),
  ]);
  return { chainId, asset, flashAsset: availability.asset, amount, premiumBps: availability.premiumBps, dexes, gasPriceWei, nativeRate };
}

export interface GasEstimate {
  gasUnits: bigint;
  gasUnitsSource: "model" | "eth_estimateGas";
  gasPriceWei: Availability<bigint>;
  gasCostWei: Availability<bigint>;
  gasCostInAsset: Availability<bigint>;
}

export function buildGasEstimate(ctx: MarketContext, gasUnits: bigint, source: GasEstimate["gasUnitsSource"]): GasEstimate {
  const gasCostWei: Availability<bigint> = ctx.gasPriceWei.available
    ? available(calcGasCostWei(gasUnits, ctx.gasPriceWei.value), "gasUnits × eth_gasPrice")
    : unavailable(ctx.gasPriceWei.reason);
  let gasCostInAsset: Availability<bigint>;
  if (!gasCostWei.available) gasCostInAsset = unavailable(gasCostWei.reason);
  else if (!ctx.nativeRate.available) gasCostInAsset = unavailable(ctx.nativeRate.reason);
  else
    gasCostInAsset = available(
      convertWithRate(gasCostWei.value, ctx.nativeRate.value.quoteIn, ctx.nativeRate.value.quoteOut),
      `converted via ${ctx.nativeRate.value.dexName}`,
    );
  return { gasUnits, gasUnitsSource: source, gasPriceWei: ctx.gasPriceWei, gasCostWei, gasCostInAsset };
}

export interface RouteEvaluation {
  chainId: SupportedChainId;
  blockNumber: bigint;
  quotedAt: string;
  asset: { address: Address; symbol: string; decimals: number };
  intermediate: { address: Address; symbol: string; decimals: number };
  premiumBps: bigint;
  availableLiquidity: bigint | null;
  leg1: LegQuote;
  leg2: LegQuote;
  gas: GasEstimate;
  breakdown: ArbitrageBreakdown;
  /** Why the result is what it is: price gap between pools vs. fees. */
  economics: RouteEconomics;
  slippageBps: number;
  warnings: string[];
}

function tokenRef(t: VerifiedToken) {
  return { address: t.address, symbol: t.symbol, decimals: t.decimals };
}

export function evaluateRoute(
  ctx: MarketContext,
  intermediate: VerifiedToken,
  leg1: LegQuote,
  leg2: LegQuote,
  opts: { slippageBps: number; minProfit: bigint; blockNumber: bigint; quotedAt: string; gas?: GasEstimate },
): RouteEvaluation {
  const gas = opts.gas ?? buildGasEstimate(ctx, modeledRouteGas(leg1, leg2), "model");
  const breakdown = computeArbitrage({
    amount: ctx.amount,
    premiumBps: ctx.premiumBps,
    leg1Out: leg1.amountOut,
    leg2Out: leg2.amountOut,
    slippageBps: opts.slippageBps,
    minProfit: opts.minProfit,
    gasCostInAsset: gas.gasCostInAsset,
  });
  const warnings: string[] = [];
  if (gas.gasUnitsSource === "model") warnings.push("Gas units are approximate (quote-based model), not an on-chain simulation.");
  if (!gas.gasCostInAsset.available) warnings.push(`Gas cost could not be converted: ${gas.gasCostInAsset.reason}`);
  if (ctx.flashAsset.frozen) warnings.push(`${ctx.asset.symbol} reserve is frozen (flash loans still permitted by Aave).`);
  return {
    chainId: ctx.chainId,
    blockNumber: opts.blockNumber,
    quotedAt: opts.quotedAt,
    asset: tokenRef(ctx.asset),
    intermediate: tokenRef(intermediate),
    premiumBps: ctx.premiumBps,
    availableLiquidity: ctx.flashAsset.availableLiquidity,
    leg1,
    leg2,
    gas,
    breakdown,
    economics: routeEconomics(ctx.amount, leg2.amountOut, leg1.lpFee, leg2.lpFee, ctx.premiumBps),
    slippageBps: opts.slippageBps,
    warnings,
  };
}

export interface FixedRouteParams {
  chainId: SupportedChainId;
  asset: Address;
  intermediate: Address;
  amount: bigint;
  leg1: { dex: DexId; fee: number };
  leg2: { dex: DexId; fee: number };
  slippageBps: number;
  minProfit: bigint;
}

function resolveLeg(ctx: MarketContext, leg: { dex: DexId; fee: number }, label: string): { dex: DexDeployment; fee: number } {
  const cfg = getDex(ctx.chainId, leg.dex);
  if (!cfg) throw new AppError("VALIDATION_FAILED", `${label}: ${leg.dex} is not available on this network.`);
  if (!ctx.dexes.some((d) => d.id === cfg.id)) throw new AppError("UNAVAILABLE", `${label}: ${cfg.name} failed on-chain verification.`);
  if (cfg.kind === "v3" && !cfg.feeTiers.includes(leg.fee)) throw new AppError("VALIDATION_FAILED", `${label}: unsupported fee tier ${leg.fee} for ${cfg.name}.`);
  return { dex: cfg, fee: cfg.kind === "v3" ? leg.fee : 0 };
}

/** Quotes a fixed two-leg route (as configured in a strategy) at a single block. */
export async function quoteFixedRoute(p: FixedRouteParams): Promise<{ ctx: MarketContext; evaluation: RouteEvaluation }> {
  if (isAddressEqual(p.asset, p.intermediate)) throw new AppError("VALIDATION_FAILED", "Asset and intermediate token must differ.");
  const ctx = await loadMarketContext(p.chainId, p.asset, p.amount);
  const intermediate = await requireVerifiedToken(p.chainId, p.intermediate);
  const l1 = resolveLeg(ctx, p.leg1, "Leg 1");
  const l2 = resolveLeg(ctx, p.leg2, "Leg 2");

  const first = await quoteMany(p.chainId, [{ ...l1, tokenIn: ctx.asset.address, tokenOut: intermediate.address, amountIn: p.amount }]);
  const r1 = first.results[0]!;
  if (!r1.ok) throw new AppError("UNAVAILABLE", `Leg 1 (${l1.dex.name}) quote unavailable: ${r1.reason}`);
  const second = await quoteMany(
    p.chainId,
    [{ ...l2, tokenIn: intermediate.address, tokenOut: ctx.asset.address, amountIn: r1.quote.amountOut }],
    first.blockNumber,
  );
  const r2 = second.results[0]!;
  if (!r2.ok) throw new AppError("UNAVAILABLE", `Leg 2 (${l2.dex.name}) quote unavailable: ${r2.reason}`);
  const evaluation = evaluateRoute(ctx, intermediate, r1.quote, r2.quote, {
    slippageBps: p.slippageBps,
    minProfit: p.minProfit,
    blockNumber: first.blockNumber,
    quotedAt: second.quotedAt,
  });
  return { ctx, evaluation };
}

export interface ScanParams {
  chainId: SupportedChainId;
  asset: Address;
  amount: bigint;
  slippageBps: number;
  /** Optional subset of intermediate tokens; defaults to all verified tokens. */
  intermediates?: Address[];
  /** Restrict to a subset of DEXes. */
  dexIds?: DexId[];
}

export interface ScanResult {
  chainId: SupportedChainId;
  blockNumber: bigint;
  quotedAt: string;
  asset: { address: Address; symbol: string; decimals: number };
  amount: bigint;
  premiumBps: bigint;
  routesEvaluated: number;
  quotesFailed: number;
  routes: RouteEvaluation[];
  gasPriceWei: Availability<bigint>;
}

/**
 * Two-leg cyclic route scan: asset → X on DEX A, X → asset on DEX B.
 * For each intermediate X, the best 2 first-leg quotes are combined with
 * every second-leg option. All quotes are pinned to one block.
 */
export async function scanOpportunities(p: ScanParams): Promise<ScanResult> {
  const ctx = await loadMarketContext(p.chainId, p.asset, p.amount);
  const tokens = (await getVerifiedTokens(p.chainId)).filter(
    (t) =>
      t.verified &&
      !isAddressEqual(t.address, ctx.asset.address) &&
      (!p.intermediates || p.intermediates.some((a) => isAddressEqual(a, t.address))),
  );
  const dexes = p.dexIds ? ctx.dexes.filter((d) => p.dexIds!.includes(d.id)) : ctx.dexes;
  if (dexes.length === 0) throw new AppError("UNAVAILABLE", "None of the selected DEXes are verified on this network.");
  const options = legOptions(dexes);

  const leg1Reqs: (QuoteRequest & { tokenIdx: number })[] = tokens.flatMap((t, tokenIdx) =>
    options.map((o) => ({ ...o, tokenIn: ctx.asset.address, tokenOut: t.address, amountIn: p.amount, tokenIdx })),
  );
  const first = await quoteMany(p.chainId, leg1Reqs);
  let failed = first.results.filter((r) => !r.ok).length;

  const leg1Best: { tokenIdx: number; quote: LegQuote }[] = [];
  tokens.forEach((_, tokenIdx) => {
    const ok = first.results
      .map((r, i) => ({ r, req: leg1Reqs[i]! }))
      .filter((x) => x.req.tokenIdx === tokenIdx && x.r.ok)
      .map((x) => (x.r as { ok: true; quote: LegQuote }).quote)
      .sort((a, b) => (b.amountOut > a.amountOut ? 1 : b.amountOut < a.amountOut ? -1 : 0))
      .slice(0, 2);
    for (const quote of ok) leg1Best.push({ tokenIdx, quote });
  });

  const leg2Reqs: (QuoteRequest & { leg1Idx: number })[] = leg1Best.flatMap((l1, leg1Idx) =>
    options
      .filter((o) => !(o.dex.id === l1.quote.dexId && o.fee === l1.quote.fee))
      .map((o) => ({ ...o, tokenIn: l1.quote.tokenOut, tokenOut: ctx.asset.address, amountIn: l1.quote.amountOut, leg1Idx })),
  );
  const second = await quoteMany(p.chainId, leg2Reqs, first.blockNumber);
  failed += second.results.filter((r) => !r.ok).length;

  const routes: RouteEvaluation[] = [];
  second.results.forEach((r, i) => {
    if (!r.ok) return;
    const l1 = leg1Best[leg2Reqs[i]!.leg1Idx]!;
    routes.push(
      evaluateRoute(ctx, tokens[l1.tokenIdx]!, l1.quote, r.quote, {
        slippageBps: p.slippageBps,
        minProfit: 0n,
        blockNumber: first.blockNumber,
        quotedAt: second.quotedAt,
      }),
    );
  });
  const key = (e: RouteEvaluation) => e.breakdown.netProfit ?? e.breakdown.grossProfit;
  routes.sort((a, b) => (key(b) > key(a) ? 1 : key(b) < key(a) ? -1 : 0));

  return {
    chainId: p.chainId,
    blockNumber: first.blockNumber,
    quotedAt: second.quotedAt,
    asset: { address: ctx.asset.address, symbol: ctx.asset.symbol, decimals: ctx.asset.decimals },
    amount: p.amount,
    premiumBps: ctx.premiumBps,
    routesEvaluated: routes.length,
    quotesFailed: failed,
    routes: routes.slice(0, 25),
    gasPriceWei: ctx.gasPriceWei,
  };
}
