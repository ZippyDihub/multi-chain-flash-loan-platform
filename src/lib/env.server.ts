import "server-only";
import { getAddress, isAddress, type Address } from "viem";
import { CHAIN_LIST, CHAINS, type SupportedChainId } from "@/config/chains";

/**
 * Server-only environment access. Never import this module from client code
 * (the `server-only` import enforces that at build time). Secret values are
 * never logged or returned to callers — only whether they are present.
 */

const read = (name: string): string | undefined => {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
};

/** Modern secret key (sb_secret_…) preferred; legacy service_role JWT accepted. */
export function getSupabaseSecretKey(): string | undefined {
  return read("SUPABASE_SECRET_KEY") ?? read("SUPABASE_SERVICE_ROLE_KEY");
}

function validUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? raw : undefined;
  } catch {
    return undefined;
  }
}

export interface RpcEndpoint {
  role: "primary" | "fallback";
  url: string;
}

/**
 * RPC endpoints for a chain, in priority order: the primary
 * (<CHAIN>_RPC_URL) then the optional fallback (<CHAIN>_RPC_URL_FALLBACK).
 * Duplicates and invalid URLs are dropped. URLs are never logged or returned
 * to clients — they may contain API keys.
 */
export function getRpcEndpoints(chainId: SupportedChainId): RpcEndpoint[] {
  const primary = validUrl(read(CHAINS[chainId].rpcEnvVar));
  const fallback = validUrl(read(CHAINS[chainId].rpcFallbackEnvVar));
  const out: RpcEndpoint[] = [];
  if (primary) out.push({ role: "primary", url: primary });
  if (fallback && fallback !== primary) out.push({ role: "fallback", url: fallback });
  return out;
}

export type ReceiverConfig =
  | { status: "configured"; address: Address }
  | { status: "missing" }
  | { status: "invalid" };

export function getReceiverConfig(chainId: SupportedChainId): ReceiverConfig {
  const v = read(CHAINS[chainId].receiverEnvVar);
  if (!v) return { status: "missing" };
  if (!isAddress(v)) return { status: "invalid" };
  return { status: "configured", address: getAddress(v) };
}

export function configurationSummary() {
  return {
    supabaseSecretKey: Boolean(getSupabaseSecretKey()),
    rpc: Object.fromEntries(
      CHAIN_LIST.map((c) => {
        const roles = getRpcEndpoints(c.id).map((e) => e.role);
        return [c.id, { primary: roles.includes("primary"), fallback: roles.includes("fallback") }];
      }),
    ),
  };
}
