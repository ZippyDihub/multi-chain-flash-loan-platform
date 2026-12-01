import "server-only";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { configurationSummary } from "@/lib/env.server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getAllChainConnections } from "@/services/chains/status";
import { getProviderOverview } from "@/services/providers/overview";

/** Operational diagnostics. Reports presence/health only — never secret values. */
export async function getDiagnostics() {
  let database: { status: "not_configured" | "ok" | "error"; detail?: string } = { status: "not_configured" };
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { error } = await admin.from("saved_strategies").select("id", { count: "exact", head: true });
    database = error ? { status: "error", detail: `Query failed (${error.code ?? "unknown"}). Has supabase/supabase.sql been run?` } : { status: "ok" };
  }
  const [chains, providers] = await Promise.all([getAllChainConnections(), getProviderOverview()]);
  return {
    generatedAt: new Date().toISOString(),
    supabase: { configured: isSupabaseConfigured, database },
    walletConnect: Boolean(publicEnv.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID),
    configuration: configurationSummary(),
    chains,
    providers,
  };
}
