"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, FlaskConical, MoreHorizontal, Pencil, Rocket, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAccount } from "wagmi";
import { CHAINS, type SupportedChainId } from "@/config/chains";
import { getDex } from "@/config/dex";
import { ExecutionList } from "@/components/executions/execution-list";
import { AddressDisplay } from "@/components/shared/address-display";
import { ChainLabel } from "@/components/shared/chain-icon";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState, ErrorState, UnavailableState } from "@/components/shared/states";
import { DataLabelBadge, SimulationBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useIsLinked } from "@/components/web3/wallet-linker";
import { api } from "@/lib/api/client";
import { formatAmount, formatBps, formatFeeTier } from "@/lib/calculations/format";
import { formatDateTime, formatRelative } from "@/lib/utils";
import type { SimulateResponse, StrategyResponse } from "@/types/api";
import type { ExecutionRow, StrategyRow, StrategySimulationRow } from "@/types/database";
import { ExecuteDialog } from "./execute-dialog";
import { FeeBreakdown, ProfitSummary, RouteLine } from "./fee-breakdown";

type SimJson = SimulateResponse["result"];

function legLabel(chainId: SupportedChainId, dex: string, fee: number) {
  const d = getDex(chainId, dex);
  if (!d) return dex;
  return d.kind === "v3" ? `${d.name} · ${formatFeeTier(fee)}` : `${d.name} · ${formatFeeTier(d.lpFee)} LP`;
}

function SimulationView({ sim }: { sim: SimJson }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SimulationBadge outcome={sim.outcome} />
        <DataLabelBadge label={sim.method === "eth_call" ? "simulated" : "estimated"} />
        <span className="text-xs text-muted">{sim.method === "eth_call" ? "eth_call + eth_estimateGas from your linked wallet" : "Quote-based estimate"}</span>
      </div>
      {sim.onChain.status === "reverted" && (
        <ErrorState title={`On-chain simulation reverted${sim.onChain.errorName ? ` (${sim.onChain.errorName})` : ""}`} message={sim.onChain.reason} />
      )}
      {sim.onChain.status === "skipped" && sim.onChain.reason && sim.evaluation && (
        <p className="rounded-md bg-surface-muted px-3 py-2 text-xs text-muted">On-chain simulation skipped: {sim.onChain.reason}</p>
      )}
      {sim.evaluation ? (
        <>
          <ProfitSummary ev={sim.evaluation} />
          <FeeBreakdown ev={sim.evaluation} />
        </>
      ) : (
        <UnavailableState title="Simulation could not run" message={sim.error ?? "Live data was unavailable."} />
      )}
    </div>
  );
}

export function StrategyDetail({ strategy, simulations, executions }: { strategy: StrategyRow; simulations: StrategySimulationRow[]; executions: ExecutionRow[] }) {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const chainId = strategy.chain_id as SupportedChainId;
  const { address } = useAccount();
  const { linked } = useIsLinked(address);
  const [latest, setLatest] = useState<SimJson | null>((simulations[0]?.result as unknown as SimJson) ?? null);
  const [latestAt, setLatestAt] = useState<string | null>(simulations[0]?.created_at ?? null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [executeOpen, setExecuteOpen] = useState(false);
  const autoRan = useRef(false);

  const simulate = useMutation({
    mutationFn: () => api<SimulateResponse>(`/api/strategies/${strategy.id}/simulate`, { body: linked && address ? { walletAddress: address } : {} }),
    onSuccess: (r) => {
      setLatest(r.result);
      setLatestAt(r.record?.created_at ?? new Date().toISOString());
      void qc.invalidateQueries({ queryKey: ["strategies"] });
      router.refresh();
    },
    onError: (e) => toast.error("Simulation failed", { description: (e as Error).message }),
  });

  useEffect(() => {
    if (params.get("simulate") === "1" && !autoRan.current) {
      autoRan.current = true;
      simulate.mutate();
      router.replace(`/dashboard/strategies/${strategy.id}`, { scroll: false });
    }
  }, [params, simulate, router, strategy.id]);

  async function duplicate() {
    try {
      const { strategy: copy } = await api<StrategyResponse>(`/api/strategies/${strategy.id}/duplicate`, { method: "POST" });
      await qc.invalidateQueries({ queryKey: ["strategies"] });
      toast.success("Strategy duplicated");
      router.push(`/dashboard/strategies/${copy.id}`);
    } catch (e) {
      toast.error("Could not duplicate", { description: (e as Error).message });
    }
  }

  async function remove() {
    try {
      await api(`/api/strategies/${strategy.id}`, { method: "DELETE" });
      await qc.invalidateQueries({ queryKey: ["strategies"] });
      toast.success("Strategy deleted");
      router.push("/dashboard/strategies");
      router.refresh();
    } catch (e) {
      toast.error("Could not delete", { description: (e as Error).message });
    }
  }

  const config: [string, React.ReactNode][] = [
    ["Network", <ChainLabel key="c" chainId={chainId} />],
    ["Flash-loan provider", "Aave V3 · flashLoanSimple"],
    ["Borrowed asset", <span key="a" className="inline-flex items-center gap-1">{strategy.asset_symbol} <AddressDisplay value={strategy.asset_address} chainId={chainId} /></span>],
    ["Loan amount", <span key="amt" className="tabular">{formatAmount(strategy.amount_raw, strategy.asset_decimals, strategy.asset_decimals)} {strategy.asset_symbol}</span>],
    ["Intermediate token", <span key="i" className="inline-flex items-center gap-1">{strategy.intermediate_symbol} <AddressDisplay value={strategy.intermediate_address} chainId={chainId} /></span>],
    ["Leg 1", legLabel(chainId, strategy.leg1_dex, strategy.leg1_fee)],
    ["Leg 2", legLabel(chainId, strategy.leg2_dex, strategy.leg2_fee)],
    ["Slippage tolerance", formatBps(strategy.slippage_bps)],
    ["Minimum profit", <span key="mp" className="tabular">{formatAmount(strategy.min_profit_raw, strategy.asset_decimals, strategy.asset_decimals)} {strategy.asset_symbol}</span>],
    ["Created", formatDateTime(strategy.created_at)],
    ["Updated", formatDateTime(strategy.updated_at)],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link href="/dashboard/strategies" className="text-sm text-muted hover:text-foreground">
            ← My strategies
          </Link>
        }
        title={strategy.name}
        description={strategy.description ?? `${strategy.asset_symbol} → ${strategy.intermediate_symbol} → ${strategy.asset_symbol} on ${CHAINS[chainId].name}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => simulate.mutate()} loading={simulate.isPending}>
              <FlaskConical />
              Simulate
            </Button>
            <Button onClick={() => setExecuteOpen(true)}>
              <Rocket />
              Execute…
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/dashboard/strategies/${strategy.id}/edit`}>
                    <Pencil />
                    Edit
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void duplicate()}>
                  <Copy />
                  Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem tone="danger" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <SectionCard
            title="Latest simulation"
            description={latestAt ? `Run ${formatRelative(latestAt)} · ${formatDateTime(latestAt)}` : "Not simulated yet"}
            actions={latest?.evaluation ? <Badge tone="neutral">Block {Number(latest.evaluation.blockNumber).toLocaleString("en")}</Badge> : undefined}
          >
            {simulate.isPending ? (
              <p className="text-sm text-muted">Fetching live quotes and simulating…</p>
            ) : latest ? (
              <SimulationView sim={latest} />
            ) : (
              <EmptyState
                icon={FlaskConical}
                title="Run a simulation"
                description={
                  linked
                    ? "Quotes both legs at one block and simulates the exact call from your linked wallet when the receiver is deployed."
                    : "Quotes both legs at one block. Link a wallet in Settings to also run an on-chain eth_call simulation."
                }
                action={
                  <Button size="sm" onClick={() => simulate.mutate()}>
                    Simulate now
                  </Button>
                }
              />
            )}
          </SectionCard>

          <SectionCard title="Related executions" description="Transactions prepared from this strategy" flush>
            {executions.length ? (
              <ExecutionList executions={executions} compact />
            ) : (
              <EmptyState title="No executions yet" description="Use Execute to prepare a transaction. Nothing is sent without your wallet approval." />
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard title="Configuration" flush>
            <dl className="divide-y divide-border">
              {config.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
                  <dt className="text-muted">{k}</dt>
                  <dd className="min-w-0 truncate text-right text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </SectionCard>

          <SectionCard title="Simulation history" flush>
            {simulations.length ? (
              <ul className="divide-y divide-border">
                {simulations.map((s) => {
                  const r = s.result as unknown as SimJson;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.035]"
                        onClick={() => {
                          setLatest(r);
                          setLatestAt(s.created_at);
                        }}
                      >
                        <div className="min-w-0">
                          <p className="text-sm text-foreground">{formatDateTime(s.created_at)}</p>
                          <p className="truncate text-xs text-muted">
                            {s.method === "eth_call" ? "On-chain simulation" : "Quote estimate"}
                            {r?.evaluation ? <> · <RouteLine ev={r.evaluation} className="inline-flex text-xs" /></> : null}
                          </p>
                        </div>
                        <SimulationBadge outcome={s.outcome} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-muted">No simulations recorded.</p>
            )}
          </SectionCard>
        </div>
      </div>

      <ExecuteDialog strategyId={strategy.id} chainId={chainId} open={executeOpen} onOpenChange={setExecuteOpen} />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete strategy?"
        description="The strategy and its simulation history are removed. Recorded executions are kept with their snapshot."
        confirmLabel="Delete"
        onConfirm={remove}
      />
    </div>
  );
}
