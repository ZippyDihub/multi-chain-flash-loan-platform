/**
 * FlashForge financial calculation engine.
 *
 * All token amounts are `bigint` in token base units. No value in this module
 * is ever converted to a JavaScript floating-point number. Display formatting
 * is handled separately (see ./format.ts).
 */

const BPS_DENOMINATOR = 10_000n;
const HALF_BPS = 5_000n;

/**
 * Aave V3 flash-loan premium: `amount.percentMul(premiumBps)` — identical to
 * Aave's PercentageMath (round half up).
 */
export function aavePremium(amount: bigint, premiumBps: bigint): bigint {
  if (amount < 0n || premiumBps < 0n) throw new RangeError("negative input");
  if (amount === 0n || premiumBps === 0n) return 0n;
  return (amount * premiumBps + HALF_BPS) / BPS_DENOMINATOR;
}

/** Minimum acceptable output after applying slippage tolerance (rounded down). */
function applySlippage(expectedOut: bigint, slippageBps: number): bigint {
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps >= 10_000) {
    throw new RangeError("slippageBps must be an integer in [0, 10000)");
  }
  return (expectedOut * (BPS_DENOMINATOR - BigInt(slippageBps))) / BPS_DENOMINATOR;
}

/**
 * Scales a quote to another amount using integer math:
 * value * quoteOut / quoteIn (rounded down).
 */
export function convertWithRate(value: bigint, quoteIn: bigint, quoteOut: bigint): bigint {
  if (quoteIn <= 0n) throw new RangeError("quoteIn must be positive");
  return (value * quoteOut) / quoteIn;
}

export type Availability<T> = { available: true; value: T; source: string } | { available: false; reason: string };

export const unavailable = (reason: string): { available: false; reason: string } => ({ available: false, reason });
export const available = <T>(value: T, source: string): Availability<T> => ({ available: true, value, source });

export interface ArbitrageInputs {
  /** Flash-loaned amount of the borrowed asset. */
  amount: bigint;
  /** Aave premium in bps (FLASHLOAN_PREMIUM_TOTAL). */
  premiumBps: bigint;
  /** Expected intermediate tokens from leg 1 (live quote). */
  leg1Out: bigint;
  /** Expected borrowed-asset tokens from leg 2 (live quote, fed with leg1Out). */
  leg2Out: bigint;
  slippageBps: number;
  /** Absolute minimum profit (borrowed-asset base units) required by the strategy. */
  minProfit: bigint;
  /** Gas cost converted into borrowed-asset units, when it could be determined. */
  gasCostInAsset: Availability<bigint>;
}

export interface ArbitrageBreakdown {
  amount: bigint;
  premium: bigint;
  repayment: bigint;
  leg1Out: bigint;
  leg2Out: bigint;
  leg1MinOut: bigint;
  /** Minimum leg2 output enforced on-chain: never below repayment + minProfit. */
  leg2MinOut: bigint;
  /** leg2Out - repayment (before gas). Negative => loss. */
  grossProfit: bigint;
  /** grossProfit - gas cost in asset; null when gas could not be priced. */
  netProfit: bigint | null;
  /** Worst case within slippage tolerance (gas included when available). */
  worstCaseNetProfit: bigint | null;
  minProfit: bigint;
  /**
   * "profitable": net profit (after gas) > 0 and >= minProfit.
   * "unprofitable": costs exceed proceeds or minProfit not met.
   * "indeterminate": gross is positive but gas could not be priced.
   */
  verdict: "profitable" | "unprofitable" | "indeterminate";
  /** Execution would revert on-chain at the quoted prices (gross below repayment + minProfit). */
  wouldRevert: boolean;
}

export function computeArbitrage(i: ArbitrageInputs): ArbitrageBreakdown {
  if (i.amount <= 0n) throw new RangeError("amount must be positive");
  if (i.minProfit < 0n) throw new RangeError("minProfit must be non-negative");
  const premium = aavePremium(i.amount, i.premiumBps);
  const repayment = i.amount + premium;
  const grossProfit = i.leg2Out - repayment;
  const leg1MinOut = applySlippage(i.leg1Out, i.slippageBps);
  const slippedLeg2 = applySlippage(i.leg2Out, i.slippageBps);
  const floor = repayment + i.minProfit;
  const leg2MinOut = slippedLeg2 > floor ? slippedLeg2 : floor;

  const gas = i.gasCostInAsset.available ? i.gasCostInAsset.value : null;
  const netProfit = gas === null ? null : grossProfit - gas;
  const worstCaseNetProfit = gas === null ? null : slippedLeg2 - repayment - gas;
  const wouldRevert = i.leg2Out < floor;

  let verdict: ArbitrageBreakdown["verdict"];
  if (grossProfit <= 0n || wouldRevert) verdict = "unprofitable";
  else if (netProfit === null) verdict = "indeterminate";
  else verdict = netProfit > 0n && netProfit >= i.minProfit ? "profitable" : "unprofitable";

  return {
    amount: i.amount,
    premium,
    repayment,
    leg1Out: i.leg1Out,
    leg2Out: i.leg2Out,
    leg1MinOut,
    leg2MinOut,
    grossProfit,
    netProfit,
    worstCaseNetProfit,
    minProfit: i.minProfit,
    verdict,
    wouldRevert,
  };
}

/** Gas cost in wei. */
export function gasCostWei(gasUnits: bigint, gasPriceWei: bigint): bigint {
  if (gasUnits < 0n || gasPriceWei < 0n) throw new RangeError("negative gas input");
  return gasUnits * gasPriceWei;
}

const PPM = 1_000_000n;

export interface RouteEconomics {
  /** Price difference between the two pools after price impact, before any fees (parts per million, signed). */
  priceGapPpm: bigint;
  /** Combined pool fees of both swaps (ppm). */
  swapFeesPpm: bigint;
  /** Aave flash-loan premium (ppm). */
  premiumPpm: bigint;
  /** Gap needed just to break even before gas: swap fees + premium (ppm, approximate sum). */
  breakEvenPpm: bigint;
}

/**
 * Splits a round trip into "price gap" and "costs" so users can see why a route
 * is negative. Pool fees are in hundredths of a bip, which are ppm.
 * Integer math only.
 */
export function routeEconomics(amount: bigint, leg2Out: bigint, fee1Ppm: number, fee2Ppm: number, premiumBps: bigint): RouteEconomics {
  if (amount <= 0n) throw new RangeError("amount must be positive");
  const ratioPpm = (leg2Out * PPM) / amount; // final / initial
  const feeFactorPpm = ((PPM - BigInt(fee1Ppm)) * (PPM - BigInt(fee2Ppm))) / PPM; // share kept after both fees
  const priceGapPpm = feeFactorPpm > 0n ? (ratioPpm * PPM) / feeFactorPpm - PPM : -PPM;
  const swapFeesPpm = PPM - feeFactorPpm;
  const premiumPpm = premiumBps * 100n;
  return { priceGapPpm, swapFeesPpm, premiumPpm, breakEvenPpm: swapFeesPpm + premiumPpm };
}
