import "server-only";
import type { SupportedChainId } from "@/config/chains";
import type { DexDeployment } from "@/config/dex";
import { getWrappedNative } from "@/config/tokens";
import { available, unavailable, type Availability } from "@/lib/calculations";
import { cached } from "@/lib/cache";
import { GAS_MODEL } from "@/lib/calculations/gas-model";
import { getPublicClient, toRpcError } from "@/lib/web3/server-client";
import { legOptions, quoteMany, type LegQuote } from "@/services/quotes";
import type { VerifiedToken } from "@/services/tokens";

function modeledLegGas(q: LegQuote): bigint {
  return q.kind === "v3" && q.quoterGasEstimate !== null ? q.quoterGasEstimate + GAS_MODEL.v3RouterOverhead : GAS_MODEL.v2Swap;
}

export function modeledRouteGas(leg1: LegQuote, leg2: LegQuote): bigint {
  return GAS_MODEL.flashLoanOverhead + modeledLegGas(leg1) + modeledLegGas(leg2);
}

export function getGasPrice(chainId: SupportedChainId): Promise<bigint> {
  return cached(`gasprice:${chainId}`, 12_000, async () => {
    try {
      return await getPublicClient(chainId).getGasPrice();
    } catch (e) {
      throw toRpcError(e, "Gas price unavailable");
    }
  });
}

export interface NativeRate {
  /** amountIn of wrapped native (base units) */
  quoteIn: bigint;
  /** amountOut of the asset for quoteIn */
  quoteOut: bigint;
  dexName: string;
}

/**
 * Live conversion rate from the chain's native gas token into `asset`, used to
 * express gas cost in the borrowed asset. Derived from the best live DEX quote
 * for exactly 1 wrapped-native unit; unavailable if no verified pool exists.
 */
export async function getNativeToAssetRate(
  chainId: SupportedChainId,
  asset: VerifiedToken,
  dexes: readonly DexDeployment[],
): Promise<Availability<NativeRate>> {
  const native = getWrappedNative(chainId);
  const one = 10n ** BigInt(native.decimals);
  if (asset.address.toLowerCase() === native.address.toLowerCase()) {
    return available({ quoteIn: one, quoteOut: one, dexName: "1:1 (wrapped native)" }, "identity");
  }
  try {
    return await cached(`native-rate:${chainId}:${asset.address}`, 30_000, async () => {
      const batch = await quoteMany(
        chainId,
        legOptions(dexes).map((o) => ({ dex: o.dex, fee: o.fee, tokenIn: native.address, tokenOut: asset.address, amountIn: one })),
      );
      let best: LegQuote | null = null;
      for (const r of batch.results) if (r.ok && (!best || r.quote.amountOut > best.amountOut)) best = r.quote;
      if (!best) return unavailable(`No verified ${native.symbol}/${asset.symbol} pool to price gas.`);
      return available({ quoteIn: one, quoteOut: best.amountOut, dexName: best.dexName }, best.source);
    });
  } catch {
    return unavailable(`Could not fetch a live ${native.symbol}/${asset.symbol} rate.`);
  }
}
