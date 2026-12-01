import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { CHAINS, isSupportedChainId } from "@/config/chains";
import { AddressDisplay } from "@/components/shared/address-display";
import { ChainLabel } from "@/components/shared/chain-icon";
import { TransactionStatusBadge } from "@/components/shared/status-badges";
import { formatAmount, formatSigned } from "@/lib/calculations/format";
import { cn, formatDateTime } from "@/lib/utils";
import type { ExecutionRow } from "@/types/database";

function Profit({ e }: { e: ExecutionRow }) {
  if (e.status === "confirmed" && e.realized_profit_raw !== null) {
    return (
      <span className="tabular font-medium text-success">
        {formatSigned(e.realized_profit_raw, e.asset_decimals)} {e.asset_symbol}
      </span>
    );
  }
  return <span className="text-subtle">—</span>;
}

/** Responsive execution history: table on md+, stacked cards on small screens. */
export function ExecutionList({ executions, compact }: { executions: ExecutionRow[]; compact?: boolean }) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted">
              <th className="px-5 py-2.5 font-medium">Strategy</th>
              <th className="px-3 py-2.5 font-medium">Network</th>
              <th className="px-3 py-2.5 font-medium">Pair</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              {!compact && <th className="px-3 py-2.5 font-medium">Transaction</th>}
              {!compact && <th className="px-3 py-2.5 text-right font-medium">Gas paid</th>}
              <th className="px-3 py-2.5 text-right font-medium">Realized profit</th>
              <th className="px-3 py-2.5 font-medium">Time</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {executions.map((e) => (
              <tr key={e.id} className="group border-b border-border last:border-0 hover:bg-white/[0.035]">
                <td className="max-w-[220px] px-5 py-3">
                  <Link href={`/dashboard/executions/${e.id}`} className="block truncate font-medium text-foreground">
                    {e.strategy_name}
                  </Link>
                </td>
                <td className="px-3 py-3">{isSupportedChainId(e.chain_id) && <ChainLabel chainId={e.chain_id} />}</td>
                <td className="whitespace-nowrap px-3 py-3 text-muted">
                  {e.asset_symbol} → {e.intermediate_symbol}
                </td>
                <td className="px-3 py-3">
                  <TransactionStatusBadge status={e.status} />
                </td>
                {!compact && (
                  <td className="px-3 py-3">
                    {e.tx_hash && isSupportedChainId(e.chain_id) ? <AddressDisplay value={e.tx_hash} chainId={e.chain_id} kind="tx" /> : <span className="text-subtle">—</span>}
                  </td>
                )}
                {!compact && (
                  <td className="tabular whitespace-nowrap px-3 py-3 text-right text-muted">
                    {e.gas_cost_wei && isSupportedChainId(e.chain_id) ? `${formatAmount(e.gas_cost_wei, 18, 6)} ${CHAINS[e.chain_id].nativeSymbol}` : "—"}
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-3 text-right">
                  <Profit e={e} />
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-muted">{formatDateTime(e.created_at)}</td>
                <td className="pr-4">
                  <Link href={`/dashboard/executions/${e.id}`} aria-label={`Open execution ${e.strategy_name}`} className="text-subtle group-hover:text-foreground">
                    <ChevronRight className="size-4" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-border md:hidden">
        {executions.map((e) => (
          <li key={e.id}>
            <Link href={`/dashboard/executions/${e.id}`} className="flex flex-col gap-2 px-4 py-3.5 active:bg-white/[0.06]">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 truncate font-medium text-foreground">{e.strategy_name}</span>
                <TransactionStatusBadge status={e.status} />
              </div>
              <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted")}>
                {isSupportedChainId(e.chain_id) && <ChainLabel chainId={e.chain_id} />}
                <span>
                  {e.asset_symbol} → {e.intermediate_symbol}
                </span>
                <span>{formatDateTime(e.created_at)}</span>
              </div>
              <div className="text-sm">
                <Profit e={e} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
