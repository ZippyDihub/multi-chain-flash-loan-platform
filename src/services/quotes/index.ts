import "server-only";
import type { Address } from "viem";
import type { SupportedChainId } from "@/config/chains";
import type { DexDeployment, DexId, DexKind } from "@/config/dex";
import { quoterV2Abi, v2RouterAbi } from "@/lib/web3/abis";
import { getPublicClient, toRpcError } from "@/lib/web3/server-client";

export interface QuoteRequest {
  dex: DexDeployment;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  /** Fee tier (hundredths of a bip) for V3; ignored for V2. */
  fee: number;
}

export interface LegQuote {
  dexId: DexId;
  dexName: string;
  kind: DexKind;
  /** Fee tier passed to the router (0 for V2). */
  fee: number;
  /** Pool/LP fee actually charged, hundredths of a bip (for display). */
  lpFee: number;
  router: Address;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  amountOut: bigint;
  /** Swap gas reported by QuoterV2; null for V2 routers (not reported). */
  quoterGasEstimate: bigint | null;
  source: string;
}

export type QuoteResult = { ok: true; quote: LegQuote } | { ok: false; request: QuoteRequest; reason: string };

export interface QuoteBatch {
  chainId: SupportedChainId;
  blockNumber: bigint;
  quotedAt: string;
  results: QuoteResult[];
}

/** V2 swaps use a 0.30% (Sushi) / 0.25% (Pancake) LP fee encoded in the router math. */
function effectiveFee(dex: DexDeployment, fee: number): number {
  return dex.kind === "v2" ? dex.lpFee : fee;
}

/**
 * Fetches live quotes for many legs in a single Multicall3 eth_call pinned to
 * one block, so all quotes in a batch are mutually consistent.
 */
export async function quoteMany(chainId: SupportedChainId, requests: QuoteRequest[], blockNumber?: bigint): Promise<QuoteBatch> {
  const client = getPublicClient(chainId);
  try {
    const block = blockNumber ?? (await client.getBlockNumber());
    if (requests.length === 0) return { chainId, blockNumber: block, quotedAt: new Date().toISOString(), results: [] };
    const contracts = requests.map((r) =>
      r.dex.kind === "v3"
        ? {
            address: r.dex.quoter,
            abi: quoterV2Abi,
            functionName: "quoteExactInputSingle" as const,
            args: [{ tokenIn: r.tokenIn, tokenOut: r.tokenOut, amountIn: r.amountIn, fee: r.fee, sqrtPriceLimitX96: 0n }] as const,
          }
        : {
            address: r.dex.router,
            abi: v2RouterAbi,
            functionName: "getAmountsOut" as const,
            args: [r.amountIn, [r.tokenIn, r.tokenOut]] as const,
          },
    );
    const raw = await client.multicall({ contracts, allowFailure: true, blockNumber: block });
    const quotedAt = new Date().toISOString();
    const results = requests.map((r, i): QuoteResult => {
      const res = raw[i]!;
      if (res.status !== "success") {
        return { ok: false, request: r, reason: r.dex.kind === "v3" ? "No pool or insufficient liquidity for this fee tier." : "No pair or insufficient liquidity." };
      }
      let amountOut: bigint;
      let gas: bigint | null = null;
      if (r.dex.kind === "v3") {
        const out = res.result as readonly [bigint, bigint, number, bigint];
        amountOut = out[0];
        gas = out[3];
      } else {
        const amounts = res.result as readonly bigint[];
        amountOut = amounts[amounts.length - 1] ?? 0n;
      }
      if (amountOut === 0n) return { ok: false, request: r, reason: "Quote returned zero output." };
      return {
        ok: true,
        quote: {
          dexId: r.dex.id,
          dexName: r.dex.name,
          kind: r.dex.kind,
          fee: r.dex.kind === "v3" ? r.fee : 0,
          lpFee: effectiveFee(r.dex, r.fee),
          router: r.dex.router,
          tokenIn: r.tokenIn,
          tokenOut: r.tokenOut,
          amountIn: r.amountIn,
          amountOut,
          quoterGasEstimate: gas,
          source: r.dex.kind === "v3" ? `${r.dex.name} QuoterV2.quoteExactInputSingle` : `${r.dex.name} Router.getAmountsOut`,
        },
      };
    });
    return { chainId, blockNumber: block, quotedAt, results };
  } catch (e) {
    throw toRpcError(e, "Quote request failed");
  }
}

/** All leg options (DEX × fee tier) for a token pair on a set of verified DEXes. */
export function legOptions(dexes: readonly DexDeployment[]): { dex: DexDeployment; fee: number }[] {
  return dexes.flatMap((dex): { dex: DexDeployment; fee: number }[] =>
    dex.kind === "v3" ? dex.feeTiers.map((fee) => ({ dex, fee })) : [{ dex, fee: 0 }],
  );
}
