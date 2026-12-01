import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CHAINS, isSupportedChainId } from "@/config/chains";
import { AddressDisplay } from "@/components/shared/address-display";
import { ChainLabel } from "@/components/shared/chain-icon";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";
import { SectionCard } from "@/components/shared/section-card";
import { formatBps } from "@/lib/calculations/format";
import { getAuthenticatedUser, isAdminUser } from "@/lib/supabase/server";
import { getDiagnostics } from "@/services/diagnostics";

export const metadata: Metadata = { title: "Diagnostics" };
export const dynamic = "force-dynamic";

function Mark({ state }: { state: "ok" | "warn" | "bad" }) {
  return state === "ok" ? <CheckCircle2 className="size-4 text-success" /> : state === "warn" ? <CircleSlash className="size-4 text-warning" /> : <XCircle className="size-4 text-danger" />;
}

/** Admin-only operational health. Authorization: server-side lookup in app_admins. */
export default async function DiagnosticsPage() {
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login");
  if (!(await isAdminUser(auth.user.id))) notFound();
  const d = await getDiagnostics();

  return (
    <PageTransition className="space-y-6">
      <PageHeader title="Diagnostics" description={`Generated ${new Date(d.generatedAt).toLocaleString()}. Shows presence and health only — never secret values.`} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard title="Platform" flush>
          <ul className="divide-y divide-border text-sm">
            <li className="flex items-center justify-between px-5 py-3">
              <span>Supabase configured</span>
              <Mark state={d.supabase.configured ? "ok" : "bad"} />
            </li>
            <li className="flex items-center justify-between gap-4 px-5 py-3">
              <span>Database (server key)</span>
              <span className="flex items-center gap-2 text-xs text-muted">
                {d.supabase.database.detail}
                <Mark state={d.supabase.database.status === "ok" ? "ok" : d.supabase.database.status === "not_configured" ? "warn" : "bad"} />
              </span>
            </li>
            <li className="flex items-center justify-between px-5 py-3">
              <span>WalletConnect project id</span>
              <Mark state={d.walletConnect ? "ok" : "warn"} />
            </li>
          </ul>
        </SectionCard>
        <SectionCard title="RPC connectivity" flush>
          <ul className="divide-y divide-border text-sm">
            {d.chains.map((c) => (
              <li key={c.chainId} className="flex items-center justify-between gap-4 px-5 py-3">
                <ChainLabel chainId={c.chainId} />
                <span className="flex items-center gap-2 text-xs text-muted">
                  {c.status === "online" ? `block ${c.blockNumber.toString()} · ${c.latencyMs} ms${c.usingFallback ? " · ON BACKUP" : ""}` : c.reason}
                  {c.endpoints.map((e) => ` · ${e.role}: ${e.status}`).join("")}
                  <Mark state={c.status === "online" ? "ok" : c.status === "not_configured" ? "warn" : "bad"} />
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
      {d.providers.map((p) => (
        <SectionCard key={p.chainId} title={isSupportedChainId(p.chainId) ? CHAINS[p.chainId].name : String(p.chainId)} description="Protocol deployment verification" flush>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <tbody>
                <tr className="border-b border-border">
                  <td className="px-5 py-3 font-medium">Aave V3</td>
                  <td className="px-3 py-3">{p.aave.status === "verified" ? <AddressDisplay value={p.aave.pool} chainId={p.chainId} /> : <span className="text-muted">{p.aave.reason}</span>}</td>
                  <td className="px-3 py-3 text-muted">{p.aave.status === "verified" ? `premium ${formatBps(p.aave.premiumBps)}` : ""}</td>
                  <td className="px-5 py-3 text-right">
                    <Mark state={p.aave.status === "verified" ? "ok" : p.aave.status === "not_configured" ? "warn" : "bad"} />
                  </td>
                </tr>
                {p.dexes.map((x) => (
                  <tr key={x.id} className="border-b border-border">
                    <td className="px-5 py-3 font-medium">{x.name}</td>
                    <td className="px-3 py-3">
                      <AddressDisplay value={x.router} chainId={p.chainId} />
                    </td>
                    <td className="px-3 py-3 text-muted">{x.verified ? "factory linkage verified" : x.reason}</td>
                    <td className="px-5 py-3 text-right">
                      <Mark state={x.verified ? "ok" : x.reason === "RPC endpoint not configured." ? "warn" : "bad"} />
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="px-5 py-3 font-medium">Receiver</td>
                  <td className="px-3 py-3">{"address" in p.receiver && p.receiver.address ? <AddressDisplay value={p.receiver.address} chainId={p.chainId} /> : "—"}</td>
                  <td className="px-3 py-3 text-muted">
                    {p.receiver.status === "ready" ? `${p.receiver.routers.filter((r) => r.approved).length}/${p.receiver.routers.length} routers approved` : p.receiver.reason}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Mark state={p.receiver.status === "ready" ? "ok" : p.receiver.status === "not_deployed" ? "warn" : "bad"} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </SectionCard>
      ))}
    </PageTransition>
  );
}
