"use client";

import { Activity, CheckCircle2, FlaskConical, Fuel } from "lucide-react";
import { useMemo, useState } from "react";
import { CHAINS, isSupportedChainId } from "@/config/chains";
import { ChartCard, type BarDatum } from "@/components/charts/chart-card";
import { ChainLabel } from "@/components/shared/chain-icon";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
import { DataLabelBadge } from "@/components/shared/status-badges";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { byStrategy, dailyActivity, gasByChain, inRange, profitByAsset, successRate } from "@/lib/analytics";
import { formatAmount, formatBps, formatSigned } from "@/lib/calculations/format";
import type { ExecutionRow } from "@/types/database";

const RANGES = [
  { id: "7", label: "7D", days: 7 },
  { id: "30", label: "30D", days: 30 },
  { id: "90", label: "90D", days: 90 },
  { id: "all", label: "All", days: null },
] as const;

export function AnalyticsView({ executions, simulationCount }: { executions: ExecutionRow[]; simulationCount: number }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("30");
  const days = RANGES.find((r) => r.id === range)!.days;
  const rows = useMemo(() => inRange(executions, days), [executions, days]);
  const rate = successRate(rows);
  const activity = useMemo(() => dailyActivity(rows, days ?? 90), [rows, days]);
  const strategies = useMemo(() => byStrategy(rows), [rows]);
  const gas = useMemo(() => gasByChain(rows), [rows]);
  const profits = useMemo(() => profitByAsset(rows), [rows]);

  const strategyData: BarDatum[] = useMemo(() => {
    const top = strategies.slice(0, 7);
    const rest = strategies.slice(7);
    const data: BarDatum[] = top.map((s) => ({ label: s.name.length > 22 ? `${s.name.slice(0, 21)}…` : s.name, value: s.total, details: [["Confirmed", String(s.confirmed)]] }));
    if (rest.length) data.push({ label: `Other (${rest.length})`, value: rest.reduce((a, s) => a + s.total, 0), details: [["Confirmed", String(rest.reduce((a, s) => a + s.confirmed, 0))]] });
    return data;
  }, [strategies]);

  if (executions.length === 0) {
    return (
      <SectionCard title="No execution data yet">
        <EmptyState
          icon={Activity}
          title="Analytics appear after your first execution"
          description="Charts are built only from your recorded executions and on-chain receipts — nothing is inferred or simulated here."
        />
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={range} onValueChange={(v) => setRange(v as typeof range)}>
          <TabsList aria-label="Time range">
            {RANGES.map((r) => (
              <TabsTrigger key={r.id} value={r.id}>
                {r.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <p className="text-xs text-muted">{rows.length} executions in range · UTC days</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Executions" icon={Activity} value={rows.length} hint="Prepared, submitted and finalized" />
        <StatCard label="Confirmed" icon={CheckCircle2} tone="success" value={rate.confirmed} hint={`${rate.finalized - rate.confirmed} reverted or failed`} />
        <StatCard
          label="Success rate"
          icon={CheckCircle2}
          value={rate.rateBps === null ? "—" : formatBps(rate.rateBps)}
          hint={rate.finalized ? `Of ${rate.finalized} finalized transactions` : "No finalized transactions"}
        />
        <StatCard label="Simulations run" icon={FlaskConical} value={simulationCount} hint="All time" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ChartCard
          title="Execution volume"
          description="Executions recorded per day"
          valueLabel="Executions"
          data={activity.map((d) => ({
            label: d.day.slice(5),
            value: d.total,
            details: [
              ["Confirmed", String(d.confirmed)],
              ["Reverted/failed", String(d.reverted)],
              ["Pending/expired", String(d.other)],
            ],
          }))}
          emptyDescription="No executions in this range."
        />
        <ChartCard title="Strategy activity" description="Executions per strategy" valueLabel="Executions" layout="bars" data={strategyData} emptyDescription="No executions in this range." />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <SectionCard title="Gas paid" description="Sum of gasUsed × effectiveGasPrice from receipts, per network (native token)" flush>
          {gas.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="px-5 py-2.5 font-medium">Network</th>
                  <th className="px-3 py-2.5 text-right font-medium">Transactions</th>
                  <th className="px-5 py-2.5 text-right font-medium">Gas paid</th>
                </tr>
              </thead>
              <tbody>
                {gas.map((g) => (
                  <tr key={g.chainId} className="border-b border-border last:border-0">
                    <td className="px-5 py-3">{isSupportedChainId(g.chainId) && <ChainLabel chainId={g.chainId} />}</td>
                    <td className="tabular px-3 py-3 text-right">{g.txs}</td>
                    <td className="tabular px-5 py-3 text-right">
                      {formatAmount(g.wei, 18, 8)} {isSupportedChainId(g.chainId) ? CHAINS[g.chainId].nativeSymbol : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState icon={Fuel} title="No receipts yet" description="Gas paid appears once submitted transactions are mined." className="py-8" />
          )}
        </SectionCard>

        <SectionCard
          title="Simulated vs. realized profit"
          description="Confirmed executions only, pre-gas, per asset"
          actions={
            <span className="flex gap-1">
              <DataLabelBadge label="simulated" />
              <DataLabelBadge label="realized" />
            </span>
          }
          flush
        >
          {profits.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted">
                    <th className="px-5 py-2.5 font-medium">Asset</th>
                    <th className="px-3 py-2.5 text-right font-medium">Confirmed</th>
                    <th className="px-3 py-2.5 text-right font-medium">Simulated</th>
                    <th className="px-5 py-2.5 text-right font-medium">Realized</th>
                  </tr>
                </thead>
                <tbody>
                  {profits.map((p) => (
                    <tr key={`${p.chainId}-${p.symbol}`} className="border-b border-border last:border-0">
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-2">
                          {isSupportedChainId(p.chainId) && <ChainLabel chainId={p.chainId} className="text-muted" />}
                          <span className="font-medium text-foreground">{p.symbol}</span>
                        </span>
                      </td>
                      <td className="tabular px-3 py-3 text-right">{p.count}</td>
                      <td className="tabular px-3 py-3 text-right text-muted">{p.estimatedCount ? formatSigned(p.estimated, p.decimals) : "—"}</td>
                      <td className="tabular px-5 py-3 text-right font-medium text-success">{formatSigned(p.realized, p.decimals)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No confirmed executions" description="Realized profit is decoded only from confirmed receipts." className="py-8" />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
