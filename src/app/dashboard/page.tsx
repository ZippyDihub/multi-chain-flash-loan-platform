import { ArrowRight, CheckCircle2, Compass, History, Layers, Plus, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChartCard } from "@/components/charts/chart-card";
import { AssetsStat } from "@/components/dashboard/assets-stat";
import { ConnectionStatus } from "@/components/dashboard/connection-status";
import { LiveDataPanel } from "@/components/dashboard/live-data-panel";
import { Onboarding } from "@/components/dashboard/onboarding";
import { OverviewHero } from "@/components/dashboard/overview-hero";
import { ExecutionList } from "@/components/executions/execution-list";
import { ChainLabel } from "@/components/shared/chain-icon";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { SimulationBadge } from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { isSupportedChainId } from "@/config/chains";
import { dailyActivity, successRate } from "@/lib/analytics";
import { formatAmount, formatSigned } from "@/lib/calculations/format";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/utils";
import { refreshPending } from "@/services/executions";
import { listStrategies } from "@/services/strategies";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage() {
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login");
  const { supabase } = auth;

  const [strategiesRes, executionsRes, walletsRes] = await Promise.allSettled([
    listStrategies(supabase),
    supabase.from("executions").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("wallet_links").select("id", { count: "exact", head: true }),
  ]);
  const strategies = strategiesRes.status === "fulfilled" ? strategiesRes.value : null;
  const executions =
    executionsRes.status === "fulfilled" && !executionsRes.value.error ? await refreshPending(supabase, executionsRes.value.data) : null;
  const linkedWallets = walletsRes.status === "fulfilled" ? (walletsRes.value.count ?? 0) : 0;
  const dbError = strategies === null || executions === null;

  const isNew = !dbError && strategies.length === 0 && executions.length === 0;
  const rate = executions ? successRate(executions) : null;
  const activity = executions ? dailyActivity(executions, 14) : [];

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Overview"
        description="Live network status, flash-loan liquidity and your saved activity."
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link href="/dashboard/opportunities">
                <Compass />
                Find opportunities
              </Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/strategies/new">
                <Plus />
                New strategy
              </Link>
            </Button>
          </>
        }
      />

      {dbError && (
        <ErrorState
          title="Could not load your data"
          message="The database query failed. Confirm that supabase/supabase.sql has been run in your Supabase SQL editor."
        />
      )}

      {isNew && <Onboarding linkedWallets={linkedWallets} strategies={0} />}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <OverviewHero
          strategies={strategies?.length ?? 0}
          simulated={strategies?.filter((s) => s.last_simulation).length ?? 0}
          executions={executions?.length ?? 0}
          confirmed={rate?.confirmed ?? 0}
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <StatCard label="Linked wallets" icon={Wallet} value={linkedWallets} hint={linkedWallets ? "Verified with a signed message" : "Link one in Settings to execute"} />
          <AssetsStat />
          <StatCard label="Saved strategies" icon={Layers} value={strategies ? strategies.length : "—"} hint={strategies ? `${strategies.filter((s) => s.last_simulation).length} simulated` : "Unavailable"} />
          <StatCard
            label="Executions"
            icon={History}
            value={executions ? executions.length : "—"}
            hint={rate && rate.finalized > 0 ? `${rate.confirmed}/${rate.finalized} finalized confirmed` : "No finalized transactions yet"}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <SectionCard
            title="Recent executions"
            description="Status verified from on-chain receipts"
            actions={
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/executions">
                  View all <ArrowRight />
                </Link>
              </Button>
            }
            flush
          >
            {executions && executions.length > 0 ? (
              <ExecutionList executions={executions.slice(0, 6)} compact />
            ) : (
              <EmptyState
                icon={History}
                title="No executions yet"
                description="Executions appear here after you prepare a strategy and approve the transaction in your wallet."
              />
            )}
          </SectionCard>

          <SectionCard
            title="Strategy summary"
            description="Latest simulation result for each saved strategy"
            actions={
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/strategies">
                  All strategies <ArrowRight />
                </Link>
              </Button>
            }
            flush
          >
            {strategies && strategies.length > 0 ? (
              <ul className="divide-y divide-border">
                {strategies.slice(0, 5).map((s) => {
                  const sim = s.last_simulation;
                  return (
                    <li key={s.id}>
                      <Link href={`/dashboard/strategies/${s.id}`} className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-white/[0.035] sm:flex-row sm:items-center sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{s.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                            {isSupportedChainId(s.chain_id) && <ChainLabel chainId={s.chain_id} />}
                            <span>
                              {formatAmount(s.amount_raw, s.asset_decimals)} {s.asset_symbol} → {s.intermediate_symbol}
                            </span>
                            {sim && <span>Simulated {formatRelative(sim.created_at)}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {sim?.net_profit_raw && (
                            <span className="tabular text-sm text-muted">
                              Est. net {formatSigned(sim.net_profit_raw, s.asset_decimals)} {s.asset_symbol}
                            </span>
                          )}
                          <SimulationBadge outcome={sim?.outcome} />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                icon={Layers}
                title="No strategies yet"
                description="Create a strategy to save a route and re-simulate it against live quotes at any time."
                action={
                  <Button size="sm" asChild>
                    <Link href="/dashboard/strategies/new">Create strategy</Link>
                  </Button>
                }
              />
            )}
          </SectionCard>

          {executions && executions.length >= 3 && (
            <ChartCard
              title="Execution activity"
              description="Executions recorded per day, last 14 days (UTC)"
              valueLabel="Executions"
              data={activity.map((d) => ({
                label: d.day.slice(5),
                value: d.total,
                details: [
                  ["Confirmed", String(d.confirmed)],
                  ["Reverted/failed", String(d.reverted)],
                ],
              }))}
            />
          )}
        </div>

        <div className="space-y-6">
          <ConnectionStatus />
          <LiveDataPanel />
          {!isNew && linkedWallets === 0 && (
            <SectionCard title="Link a wallet" description="Required to simulate on-chain and execute">
              <p className="text-sm text-muted">Sign a one-time message to attribute transactions from your wallet to this account.</p>
              <Button size="sm" variant="secondary" className="mt-3" asChild>
                <Link href="/dashboard/settings#wallets">
                  <CheckCircle2 />
                  Link wallet
                </Link>
              </Button>
            </SectionCard>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
