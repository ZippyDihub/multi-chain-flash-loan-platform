import "server-only";
import { createPublicClient, fallback, http, type PublicClient, type Transport } from "viem";
import { CHAIN_LIST, CHAINS, type SupportedChainId } from "@/config/chains";
import { AppError } from "@/lib/api/errors";
import { getRpcEndpoints, type RpcEndpoint } from "@/lib/env.server";
import { logger } from "@/lib/logger";

const clients = new Map<SupportedChainId, PublicClient>();

/** Whether at least one RPC endpoint (primary or fallback) is configured for the chain. */
export function hasRpc(chainId: SupportedChainId): boolean {
  return getRpcEndpoints(chainId).length > 0;
}

/** Single-endpoint transport. Shorter timeout when a fallback exists, so failover is quick. */
export function endpointTransport(e: RpcEndpoint, hasFallback: boolean): Transport {
  return http(e.url, { key: e.role, name: e.role, timeout: hasFallback ? 8_000 : 12_000, retryCount: hasFallback ? 0 : 1, batch: { wait: 10 } });
}

type FallbackState = { state: "unchecked" | "ok" | "mismatch" | "unreachable"; checkedAt: number };
const fallbackState = new Map<SupportedChainId, FallbackState>();
const RECHECK_MS = 60_000;

/**
 * The fallback only joins the rotation after it has proven it serves the right
 * chain, so a misconfigured URL can never return another network's data.
 */
function validateFallback(chainId: SupportedChainId, e: RpcEndpoint) {
  const current = fallbackState.get(chainId);
  if (current && (current.state === "ok" || current.state === "mismatch")) return;
  if (current && Date.now() - current.checkedAt < RECHECK_MS) return;
  fallbackState.set(chainId, { state: "unchecked", checkedAt: Date.now() });
  const probe = createPublicClient({ chain: CHAINS[chainId].viemChain, transport: endpointTransport(e, true) });
  probe.getChainId().then(
    (id) => {
      if (id === chainId) {
        fallbackState.set(chainId, { state: "ok", checkedAt: Date.now() });
        clients.delete(chainId); // rebuild with the fallback on the next request
      } else {
        fallbackState.set(chainId, { state: "mismatch", checkedAt: Date.now() });
        logger.error("fallback RPC serves a different chain and will not be used", { chainId, reportedChainId: id, env: CHAINS[chainId].rpcFallbackEnvVar });
      }
    },
    () => fallbackState.set(chainId, { state: "unreachable", checkedAt: Date.now() }),
  );
}

/**
 * Server-side viem client for a supported chain.
 *
 * Uses the operator's primary RPC (<CHAIN>_RPC_URL). When a fallback
 * (<CHAIN>_RPC_URL_FALLBACK) is configured and has been verified to serve the
 * same chain, requests that fail on the primary — timeouts, network errors,
 * HTTP 429/5xx — are retried on the fallback automatically. Contract reverts
 * are NOT retried (they are real answers). If only one endpoint is configured
 * it is used directly. Throws NOT_CONFIGURED when none is configured.
 */
export function getPublicClient(chainId: SupportedChainId): PublicClient {
  const configured = getRpcEndpoints(chainId);
  if (configured.length === 0) {
    throw new AppError(
      "NOT_CONFIGURED",
      `No RPC endpoint configured for ${CHAINS[chainId].name}. Set ${CHAINS[chainId].rpcEnvVar}.`,
      { chainId },
    );
  }
  const fb = configured.length > 1 ? configured[1]! : null;
  if (fb && fallbackState.get(chainId)?.state !== "ok") validateFallback(chainId, fb);

  const existing = clients.get(chainId);
  if (existing) return existing;

  const endpoints = fb && fallbackState.get(chainId)?.state === "ok" ? configured : [configured[0]!];
  const hasFallback = endpoints.length > 1;
  const transport = hasFallback
    ? fallback(
        endpoints.map((e) => endpointTransport(e, true)),
        { rank: false, retryCount: 1, retryDelay: 150 },
      )
    : endpointTransport(endpoints[0]!, Boolean(fb));

  const client = createPublicClient({
    chain: CHAINS[chainId].viemChain,
    transport,
    batch: { multicall: { wait: 10 } },
  }) as PublicClient;

  if (hasFallback) {
    // Log (without URLs) when the primary fails and the fallback serves requests; at most once a minute.
    const t = client.transport as unknown as {
      onResponse?: (fn: (r: { status: "success" | "error"; method: string; transport: { config: { key: string } } }) => void) => void;
    };
    let lastLog = 0;
    t.onResponse?.((r) => {
      if (r.transport.config.key === "fallback" && r.status === "success" && Date.now() - lastLog > 60_000) {
        lastLog = Date.now();
        logger.warn("primary RPC failed; request served by fallback endpoint", { chainId, method: r.method });
      }
    });
  }

  clients.set(chainId, client);
  return client;
}

// Validate configured fallbacks as soon as the server module loads, so failover is
// available from the first request rather than only after a later one.
for (const c of CHAIN_LIST) {
  const eps = getRpcEndpoints(c.id);
  if (eps.length > 1) validateFallback(c.id, eps[1]!);
}

/** Normalizes RPC/contract errors into AppErrors without leaking endpoint URLs. */
export function toRpcError(e: unknown, context: string): AppError {
  if (e instanceof AppError) return e;
  const msg = e instanceof Error ? (e as Error & { shortMessage?: string }).shortMessage ?? e.message : String(e);
  return new AppError("RPC_ERROR", `${context}: ${msg.split("\n")[0]?.replace(/https?:\/\/\S+/g, "[rpc]")}`);
}
