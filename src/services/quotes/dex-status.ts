import "server-only";
import { isAddressEqual } from "viem";
import type { SupportedChainId } from "@/config/chains";
import { DEX_DEPLOYMENTS, type DexDeployment } from "@/config/dex";
import { cached } from "@/lib/cache";
import { factoryGetterAbi } from "@/lib/web3/abis";
import { getPublicClient, hasRpc, toRpcError } from "@/lib/web3/server-client";

export interface DexStatus {
  dex: DexDeployment;
  verified: boolean;
  reason?: string;
  checkedAt: string;
}

/**
 * Verifies each configured DEX on a chain: router, factory (and quoter for V3)
 * must have bytecode, and router.factory() / quoter.factory() must equal the
 * configured factory. Only verified DEXes are used for quotes or execution.
 */
export function getDexStatuses(chainId: SupportedChainId): Promise<DexStatus[]> {
  if (!hasRpc(chainId)) {
    const checkedAt = new Date().toISOString();
    return Promise.resolve(DEX_DEPLOYMENTS[chainId].map((dex) => ({ dex, verified: false, reason: "RPC endpoint not configured.", checkedAt })));
  }
  return cached(`dex:${chainId}`, 10 * 60_000, async () => {
    const client = getPublicClient(chainId);
    const checkedAt = new Date().toISOString();
    try {
      return await Promise.all(
        DEX_DEPLOYMENTS[chainId].map(async (dex): Promise<DexStatus> => {
          const addrs = [dex.factory, dex.router, ...(dex.kind === "v3" ? [dex.quoter] : [])];
          const codes = await Promise.all(addrs.map((address) => client.getCode({ address })));
          if (codes.some((c) => !c || c === "0x")) return { dex, verified: false, reason: "Missing contract bytecode.", checkedAt };
          const linked = await client.multicall({
            contracts: [
              { address: dex.router, abi: factoryGetterAbi, functionName: "factory" as const },
              ...(dex.kind === "v3" ? [{ address: dex.quoter, abi: factoryGetterAbi, functionName: "factory" as const }] : []),
            ],
            allowFailure: true,
          });
          const ok = linked.every((r) => r.status === "success" && isAddressEqual(r.result, dex.factory));
          return ok ? { dex, verified: true, checkedAt } : { dex, verified: false, reason: "Router/quoter factory linkage mismatch.", checkedAt };
        }),
      );
    } catch (e) {
      throw toRpcError(e, "DEX verification failed");
    }
  });
}

export async function getVerifiedDexes(chainId: SupportedChainId): Promise<DexDeployment[]> {
  return (await getDexStatuses(chainId)).filter((s) => s.verified).map((s) => s.dex);
}
