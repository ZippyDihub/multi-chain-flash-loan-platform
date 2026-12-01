"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Copy, Eye, Layers, MoreHorizontal, Pencil, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CHAIN_LIST, isSupportedChainId } from "@/config/chains";
import { ChainLabel } from "@/components/shared/chain-icon";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { SimulationBadge } from "@/components/shared/status-badges";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useStrategies } from "@/hooks/queries";
import { api } from "@/lib/api/client";
import { formatAmount } from "@/lib/calculations/format";
import { formatDateTime, formatRelative } from "@/lib/utils";
import type { StrategyResponse } from "@/types/api";
import type { StrategyWithSimulation } from "@/services/strategies";

export function StrategyList() {
  const [showArchived, setShowArchived] = useState(false);
  const { data, isLoading, error, refetch } = useStrategies(showArchived);
  const [q, setQ] = useState("");
  const [chain, setChain] = useState("all");
  const [toDelete, setToDelete] = useState<StrategyWithSimulation | null>(null);
  const qc = useQueryClient();
  const router = useRouter();

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.strategies ?? []).filter(
      (r) =>
        (chain === "all" || String(r.chain_id) === chain) &&
        (!s || [r.name, r.asset_symbol, r.intermediate_symbol].some((x) => x.toLowerCase().includes(s))),
    );
  }, [data, q, chain]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["strategies"] });

  async function duplicate(id: string) {
    try {
      const { strategy } = await api<StrategyResponse>(`/api/strategies/${id}/duplicate`, { method: "POST" });
      await refresh();
      toast.success("Strategy duplicated", { action: { label: "Open", onClick: () => router.push(`/dashboard/strategies/${strategy.id}`) } });
    } catch (e) {
      toast.error("Could not duplicate", { description: (e as Error).message });
    }
  }

  async function setArchived(id: string, archived: boolean) {
    try {
      await api(`/api/strategies/${id}`, { method: "PATCH", body: { archived } });
      await refresh();
      toast.success(archived ? "Strategy archived" : "Strategy restored");
    } catch (e) {
      toast.error("Could not update", { description: (e as Error).message });
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/strategies/${id}`, { method: "DELETE" });
      await refresh();
      toast.success("Strategy deleted");
    } catch (e) {
      toast.error("Could not delete", { description: (e as Error).message });
      throw e;
    }
  }

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input className="pl-9" placeholder="Search by name or token" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search strategies" />
        </div>
        <div className="flex items-center gap-3">
          <Select value={chain} onValueChange={setChain}>
            <SelectTrigger className="w-[170px]" aria-label="Filter by network">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All networks</SelectItem>
              {CHAIN_LIST.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.shortName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 whitespace-nowrap text-sm text-muted">
            <Switch checked={showArchived} onCheckedChange={setShowArchived} aria-label="Include archived" />
            Archived
          </label>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} className="p-5" />
      ) : error ? (
        <div className="p-4">
          <ErrorState
            message={error.message}
            action={
              <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                Retry
              </Button>
            }
          />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={data?.strategies.length ? "No matching strategies" : "No strategies yet"}
          description={data?.strategies.length ? "Try a different search or network filter." : "Start from a curated template, save a route from Opportunities, or build one from scratch."}
          action={
            !data?.strategies.length && (
              <Button size="sm" asChild>
                <Link href="/dashboard/strategies/new#templates">Browse templates</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="px-5 py-2.5 font-medium">Strategy</th>
                  <th className="px-3 py-2.5 font-medium">Network</th>
                  <th className="px-3 py-2.5 font-medium">Route</th>
                  <th className="px-3 py-2.5 font-medium">Last simulation</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Updated</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0 hover:bg-white/[0.035]">
                    <td className="max-w-[260px] px-5 py-3">
                      <Link href={`/dashboard/strategies/${s.id}`} className="block truncate font-medium text-foreground hover:text-primary">
                        {s.name}
                      </Link>
                      <span className="text-xs text-muted">Created {formatDateTime(s.created_at)}</span>
                    </td>
                    <td className="px-3 py-3">{isSupportedChainId(s.chain_id) && <ChainLabel chainId={s.chain_id} />}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">
                      <span className="tabular text-foreground">{formatAmount(s.amount_raw, s.asset_decimals)}</span> {s.asset_symbol} → {s.intermediate_symbol}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{s.last_simulation ? formatRelative(s.last_simulation.created_at) : "Never"}</td>
                    <td className="px-3 py-3">
                      {s.archived ? <span className="text-xs text-subtle">Archived</span> : <SimulationBadge outcome={s.last_simulation?.outcome} />}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{formatRelative(s.updated_at)}</td>
                    <td className="pr-3">
                      <RowMenu s={s} onDuplicate={duplicate} onArchive={setArchived} onDelete={() => setToDelete(s)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-border lg:hidden">
            {rows.map((s) => (
              <li key={s.id} className="flex items-start gap-3 px-4 py-3.5">
                <Link href={`/dashboard/strategies/${s.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{s.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {isSupportedChainId(s.chain_id) && <ChainLabel chainId={s.chain_id} />}
                    <span>
                      {formatAmount(s.amount_raw, s.asset_decimals)} {s.asset_symbol} → {s.intermediate_symbol}
                    </span>
                  </div>
                  <div className="mt-2">
                    <SimulationBadge outcome={s.last_simulation?.outcome} />
                  </div>
                </Link>
                <RowMenu s={s} onDuplicate={duplicate} onArchive={setArchived} onDelete={() => setToDelete(s)} />
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete strategy?"
        description={toDelete ? `“${toDelete.name}” and its simulation history will be permanently removed.` : ""}
        confirmLabel="Delete"
        onConfirm={() => (toDelete ? remove(toDelete.id) : undefined)}
      />
    </Card>
  );
}

function RowMenu({
  s,
  onDuplicate,
  onArchive,
  onDelete,
}: {
  s: StrategyWithSimulation;
  onDuplicate: (id: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/strategies/${s.id}`}>
            <Eye />
            Open
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/strategies/${s.id}/edit`}>
            <Pencil />
            Edit
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onDuplicate(s.id)}>
          <Copy />
          Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onArchive(s.id, !s.archived)}>
          {s.archived ? <ArchiveRestore /> : <Archive />}
          {s.archived ? "Restore" : "Archive"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem tone="danger" onSelect={onDelete}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
