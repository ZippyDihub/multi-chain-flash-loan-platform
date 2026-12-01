import "server-only";
import type { Address } from "viem";
import type { SupportedChainId } from "@/config/chains";
import { TOKENS, type TokenConfig } from "@/config/tokens";
import { AppError } from "@/lib/api/errors";
import { cached } from "@/lib/cache";
import { erc20Abi } from "@/lib/web3/abis";
import { getPublicClient, toRpcError } from "@/lib/web3/server-client";

export interface VerifiedToken extends TokenConfig {
  /** True when on-chain decimals() matched the configured decimals. */
  verified: boolean;
  issue?: string;
}

/**
 * Reads decimals() for every configured token on the chain and flags any
 * mismatch. Tokens that fail verification are excluded from quoting/execution.
 */
export function getVerifiedTokens(chainId: SupportedChainId): Promise<VerifiedToken[]> {
  return cached(`tokens:${chainId}`, 60 * 60_000, async () => {
    const client = getPublicClient(chainId);
    const tokens = TOKENS[chainId];
    let results;
    try {
      results = await client.multicall({
        contracts: tokens.map((t) => ({ address: t.address, abi: erc20Abi, functionName: "decimals" as const })),
        allowFailure: true,
      });
    } catch (e) {
      throw toRpcError(e, "Token verification failed");
    }
    return tokens.map((t, i) => {
      const r = results[i]!;
      if (r.status !== "success") return { ...t, verified: false, issue: "decimals() call failed" };
      if (Number(r.result) !== t.decimals)
        return { ...t, verified: false, issue: `on-chain decimals ${r.result} differ from configured ${t.decimals}` };
      return { ...t, verified: true };
    });
  });
}

export async function requireVerifiedToken(chainId: SupportedChainId, address: Address | string): Promise<VerifiedToken> {
  const tokens = await getVerifiedTokens(chainId);
  const t = tokens.find((x) => x.address.toLowerCase() === address.toLowerCase());
  if (!t) {
    throw new AppError("VALIDATION_FAILED", "Token is not in the supported token list for this network.");
  }
  if (!t.verified) {
    throw new AppError("UNAVAILABLE", `${t.symbol} failed on-chain verification: ${t.issue}`);
  }
  return t;
}
