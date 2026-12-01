"use client";

import { CheckCircle2, CircleDashed, ExternalLink, FileText, Info, Send, TimerOff, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { CHAINS, explorerTxUrl, type SupportedChainId } from "@/config/chains";
import { AddressDisplay } from "@/components/shared/address-display";
import { ChainLabel } from "@/components/shared/chain-icon";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { ErrorState, InlineSpinner, UnavailableState } from "@/components/shared/states";
import { DataLabelBadge, TransactionStatusBadge } from "@/components/shared/status-badges";
import { FeeBreakdown } from "@/components/strategies/fee-breakdown";
import { Button } from "@/components/ui/button";
import { useExecution } from "@/hooks/queries";
import { simulatedProfit } from "@/lib/analytics";
import { formatAmount, formatGwei, formatSigned } from "@/lib/calculations/format";
import { cn, formatDateTime } from "@/lib/utils";
import type { ExecutionResponse, RouteEvaluationJson } from "@/types/api";
import type { ExecutionEventType } from "@/types/database";

const EVENT_ICON: Record<ExecutionEventType, { icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  prepared: { icon: CircleDashed, tone: "text-muted bg-surface-muted" },
  submitted: { icon: Send, tone: "text-info bg-info-soft" },
  confirmed: { icon: CheckCircle2, tone: "text-success bg-success-soft" },
  reverted: { icon: XCircle, tone: "text-danger bg-danger-soft" },
  failed: { icon: XCircle, tone: "text-danger bg-danger-soft" },
  expired: { icon: TimerOff, tone: "text-muted bg-surface-muted" },
  log: { icon: FileText, tone: "text-muted bg-surface-muted" },
  verification: { icon: Info, tone: "text-info bg-info-soft" },
};

export function ExecutionDetail({ initial }: { initial: ExecutionResponse }) {
  const { data, error, isFetching } = useExecution(initial.execution.id, initial);
  const ex = data?.execution ?? initial.execution;
  const events = data?.events ?? initial.events;
  const chainId = ex.chain_id as SupportedChainId;
  const native = CHAINS[chainId].nativeSymbol;
  const estimate = ex.estimate as { evaluation?: RouteEvaluationJson; gasLimit?: string; forced?: boolean; forcedReason?: string } | null;
  const sim = simulatedProfit(ex);
  const pending = ex.status === "submitted";

  const facts: [string, React.ReactNode][] = [
    ["Network", <ChainLabel key="n" chainId={chainId} />],
    ["Status", <TransactionStatusBadge key="s" status={ex.status} />],
    ["Transaction", ex.tx_hash ? <AddressDisplay key="t" value={ex.tx_hash} chainId={chainId} kind="tx" chars={6} /> : "Not submitted"],
    ["Sender (linked wallet)", <AddressDisplay key="w" value={ex.wallet_address} chainId={chainId} />],
    ["Receiver contract", <AddressDisplay key="r" value={ex.receiver_address} chainId={chainId} />],
    ["Block", ex.block_number ? Number(ex.block_number).toLocaleString("en") : "—"],
    ["Gas used", ex.gas_used ? `${Number(ex.gas_used).toLocaleString("en")} of ${estimate?.gasLimit ? Number(estimate.gasLimit).toLocaleString("en") : "?"} limit` : "—"],
    ["Effective gas price", ex.effective_gas_price ? `${formatGwei(BigInt(ex.effective_gas_price))} gwei` : "—"],
    ["Gas paid", ex.gas_cost_wei ? `${formatAmount(ex.gas_cost_wei, 18, 8)} ${native}` : "—"],
    ["Prepared", formatDateTime(ex.created_at)],
    ["Submitted", formatDateTime(ex.submitted_at)],
    ["Finalized", formatDateTime(ex.finalized_at)],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link href="/dashboard/executions" className="text-sm text-muted hover:text-foreground">
            ← Executions
          </Link>
        }
        title={ex.strategy_name}
        description={`${formatAmount(ex.amount_raw, ex.asset_decimals)} ${ex.asset_symbol} → ${ex.intermediate_symbol} → ${ex.asset_symbol}`}
        actions={
          <>
            {pending && <InlineSpinner label={isFetching ? "Checking receipt…" : "Awaiting receipt"} />}
            {ex.tx_hash && (
              <Button variant="secondary" asChild>
                <a href={explorerTxUrl(chainId, ex.tx_hash)} target="_blank" rel="noopener noreferrer">
                  <ExternalLink />
                  View on {CHAINS[chainId].explorerName}
                </a>
              </Button>
            )}
            {ex.strategy_id && (
              <Button variant="secondary" asChild>
                <Link href={`/dashboard/strategies/${ex.strategy_id}`}>Open strategy</Link>
              </Button>
            )}
          </>
        }
      />

      {error && <ErrorState title="Could not refresh status" message={error.message} />}
      {estimate?.forced && (
        <UnavailableState
          title="Sent at your request despite a failing simulation"
          message={`This transaction was expected to revert (gas only). Simulation said: ${estimate.forcedReason ?? "route not profitable at the latest quote"}`}
        />
      )}
      {ex.failure_reason && <ErrorState title={ex.status === "reverted" ? "Transaction reverted" : "Execution failed"} message={ex.failure_reason} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <SectionCard title="Estimated vs. realized" description="Realized figures come from the receipt and the receiver's ArbitrageExecuted event">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Figure label="Simulated profit (pre-gas)" badge="simulated" value={sim !== null ? `${formatAmount(sim, ex.asset_decimals)} ${ex.asset_symbol}` : "—"} />
              <Figure
                label="Realized profit (pre-gas)"
                badge="realized"
                value={ex.realized_profit_raw !== null ? `${formatSigned(ex.realized_profit_raw, ex.asset_decimals)} ${ex.asset_symbol}` : ex.status === "confirmed" ? "Not decoded" : "—"}
                tone={ex.realized_profit_raw !== null ? "success" : undefined}
              />
              <Figure label="Gas paid" badge={ex.gas_cost_wei ? "confirmed" : "estimated"} value={ex.gas_cost_wei ? `${formatAmount(ex.gas_cost_wei, 18, 8)} ${native}` : "—"} />
            </div>
            <p className="mt-3 text-xs text-muted">
              Realized profit is paid to your wallet in {ex.asset_symbol}; gas is paid in {native}. They are shown separately and not netted, because converting between them would require a price assumption.
            </p>
          </SectionCard>

          {estimate?.evaluation && (
            <SectionCard title="Prepared estimate" description="Snapshot taken when the transaction was prepared">
              <FeeBreakdown ev={estimate.evaluation} />
            </SectionCard>
          )}

          <SectionCard title="Strategy snapshot" description="Configuration at preparation time" flush>
            <pre className="max-h-72 overflow-auto px-5 py-4 font-mono text-xs leading-relaxed text-muted">{JSON.stringify(ex.strategy_snapshot, null, 2)}</pre>
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard title="Timeline">
            <ol className="relative space-y-5">
              <AnimatePresence initial={false}>
                {events.map((e, i) => {
                  const meta = EVENT_ICON[e.type];
                  return (
                    <motion.li key={e.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="relative flex gap-3">
                      {i < events.length - 1 && <span className="absolute left-[13px] top-8 h-[calc(100%-12px)] w-px bg-border" aria-hidden />}
                      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", meta.tone)}>
                        <meta.icon className="size-3.5" />
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <p className="text-sm font-medium capitalize text-foreground">{e.type}</p>
                        <p className="text-sm text-muted">{e.message}</p>
                        <p className="mt-0.5 text-xs text-subtle">{formatDateTime(e.created_at)}</p>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ol>
          </SectionCard>

          <SectionCard title="Receipt" flush>
            <dl className="divide-y divide-border">
              {facts.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
                  <dt className="text-muted">{k}</dt>
                  <dd className="tabular min-w-0 text-right text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

function Figure({ label, value, badge, tone }: { label: string; value: string; badge: "simulated" | "realized" | "confirmed" | "estimated"; tone?: "success" }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        {label} <DataLabelBadge label={badge} />
      </p>
      <p className={cn("tabular mt-1.5 text-base font-semibold text-foreground", tone === "success" && "text-success")}>{value}</p>
    </div>
  );
}
