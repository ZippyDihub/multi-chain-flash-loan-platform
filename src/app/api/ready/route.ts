import { NextResponse } from "next/server";
import { CHAIN_LIST } from "@/config/chains";
import { publicRoute } from "@/lib/api/route";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { getRpcEndpoints, getSupabaseSecretKey } from "@/lib/env.server";

/**
 * Readiness probe: reports which integrations are configured and whether the
 * Supabase Auth service answers. Never returns secret values.
 */
export const GET = publicRoute({}, async () => {
  let supabase: "not_configured" | "reachable" | "unreachable" = "not_configured";
  if (isSupabaseConfigured) {
    try {
      const res = await fetch(`${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      supabase = res.ok ? "reachable" : "unreachable";
    } catch {
      supabase = "unreachable";
    }
  }
  const endpoints = CHAIN_LIST.map((c) => [c.id, getRpcEndpoints(c.id).map((e) => e.role)] as const);
  const rpc = Object.fromEntries(endpoints.map(([id, roles]) => [id, roles.length > 0]));
  const rpcFallback = Object.fromEntries(endpoints.map(([id, roles]) => [id, roles.includes("fallback")]));
  const body = {
    ready: supabase === "reachable",
    supabase,
    supabaseServerKey: Boolean(getSupabaseSecretKey()),
    walletConnect: Boolean(publicEnv.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID),
    rpcConfigured: rpc,
    rpcFallbackConfigured: rpcFallback,
  };
  return NextResponse.json(body, { status: body.ready ? 200 : 503, headers: { "cache-control": "no-store" } });
});
