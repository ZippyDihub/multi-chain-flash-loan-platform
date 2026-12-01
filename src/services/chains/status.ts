import "server-only";
import { createPublicClient } from "viem";
import { CHAIN_LIST, CHAINS, type SupportedChainId } from "@/config/chains";
import { cached } from "@/lib/cache";
import { getRpcEndpoints, type RpcEndpoint } from "@/lib/env.server";
import { endpointTransport } from "@/lib/web3/server-client";

export interface EndpointHealth {
  role: RpcEndpoint["role"];
  status: "online" | "offline" | "mismatch";
  latencyMs?: number;
  blockNumber?: bigint;
}

export type ChainConnection =
  | {
      chainId: SupportedChainId;
      status: "online";
      blockNumber: bigint;
      latencyMs: number;
      /** True when the primary RPC is down and the fallback is serving requests. */
      usingFallback: boolean;
      endpoints: EndpointHealth[];
      checkedAt: string;
    }
  | {
      chainId: SupportedChainId;
      status: "not_configured" | "offline" | "mismatch";
      reason: string;
      endpoints: EndpointHealth[];
      checkedAt: string;
    };

/** Probes one endpoint directly (no fallback) so each can be reported separately. URLs are never returned. */
async function probe(chainId: SupportedChainId, e: RpcEndpoint): Promise<EndpointHealth> {
  const client = createPublicClient({ chain: CHAINS[chainId].viemChain, transport: endpointTransport(e, true) });
  const started = performance.now();
  try {
    const [rpcChainId, blockNumber] = await Promise.all([client.getChainId(), client.getBlockNumber({ cacheTime: 0 })]);
    const latencyMs = Math.round(performance.now() - started);
    if (rpcChainId !== chainId) return { role: e.role, status: "mismatch" };
    return { role: e.role, status: "online", latencyMs, blockNumber };
  } catch {
    return { role: e.role, status: "offline" };
  }
}

/** Live RPC health per supported chain: each configured endpoint's reachability, chain id, head block and latency. */
function getChainConnection(chainId: SupportedChainId): Promise<ChainConnection> {
  const endpoints = getRpcEndpoints(chainId);
  if (endpoints.length === 0) {
    return Promise.resolve({ chainId, status: "not_configured", reason: "RPC endpoint not configured.", endpoints: [], checkedAt: new Date().toISOString() });
  }
  return cached(`chain-status:${chainId}`, 15_000, async (): Promise<ChainConnection> => {
    const health = await Promise.all(endpoints.map((e) => probe(chainId, e)));
    const checkedAt = new Date().toISOString();
    const serving = health.find((h) => h.status === "online");
    if (serving) {
      return {
        chainId,
        status: "online",
        blockNumber: serving.blockNumber!,
        latencyMs: serving.latencyMs!,
        usingFallback: serving.role === "fallback",
        endpoints: health.map(({ blockNumber: _b, ...h }) => h),
        checkedAt,
      };
    }
    const mismatch = health.some((h) => h.status === "mismatch");
    return {
      chainId,
      status: mismatch ? "mismatch" : "offline",
      reason: mismatch ? "An RPC endpoint reports a different chain id." : `All configured RPC endpoints are unreachable (${health.length}).`,
      endpoints: health.map(({ blockNumber: _b, ...h }) => h),
      checkedAt,
    };
  });
}

export function getAllChainConnections(): Promise<ChainConnection[]> {
  return Promise.all(CHAIN_LIST.map((c) => getChainConnection(c.id)));
}
