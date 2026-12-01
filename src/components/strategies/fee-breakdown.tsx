import { AlertTriangle, ArrowRight, Info } from "lucide-react";
import { CHAINS, isSupportedChainId } from "@/config/chains";
import { DataLabelBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { formatAmount, formatBps, formatFeeTier, formatGwei, formatPpm, formatSigned } from "@/lib/calculations/format";
import { cn } from "@/lib/utils";
import type { RouteEvaluationJson } from "@/types/api";

type Avail = { available: true; value: string; source: string } | { available: false; reason: string };

function verdictTone(v: RouteEvaluationJson["breakdown"]["verdict"]) {
  return v === "profitable" ? "success" : v === "indeterminate" ? "warning" : "danger";
}

export function VerdictBadge({ verdict }: { verdict: RouteEvaluationJson["breakdown"]["verdict"] }) {
  const label = verdict === "profitable" ? "Profitable at quote" : verdict === "indeterminate" ? "Gas unknown" : "Unprofitable";
  return (
    <Badge tone={verdictTone(verdict)} dot>
      {label}
    </Badge>
  );
}

export function RouteLine({ ev, className }: { ev: RouteEvaluationJson; className?: string }) {
  return (
    <span className={cn("flex flex-wrap items-center gap-1.5 text-sm", className)}>
      <span className="font-medium text-foreground">{ev.asset.symbol}</span>
      <ArrowRight className="size-3.5 text-subtle" />
      <span className="font-medium text-foreground">{ev.intermediate.symbol}</span>
      <ArrowRight className="size-3.5 text-subtle" />
      <span className="font-medium text-foreground">{ev.asset.symbol}</span>
      <span className="text-muted">
        via {ev.leg1.dexName} {ev.leg1.kind === "v3" && formatFeeTier(ev.leg1.fee)} · {ev.leg2.dexName} {ev.leg2.kind === "v3" && formatFeeTier(ev.leg2.fee)}
      </span>
    </span>
  );
}

function Line({ label, value, hint, strong, tone, badge }: { label: string; value: React.ReactNode; hint?: string; strong?: boolean; tone?: "success" | "danger"; badge?: React.ReactNode }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2", strong && "border-t border-border pt-3")}>
      <span className={cn("flex items-center gap-1.5 text-sm", strong ? "font-medium text-foreground" : "text-muted")}>
        {label}
        {hint && (
          <Tooltip content={hint}>
            <button type="button" aria-label={`About ${label}`} className="text-subtle hover:text-foreground">
              <Info className="size-3.5" />
            </button>
          </Tooltip>
        )}
        {badge}
      </span>
      <span className={cn("tabular text-right text-sm", strong ? "font-semibold" : "text-foreground", tone === "success" && "text-success", tone === "danger" && "text-danger")}>
        {value}
      </span>
    </div>
  );
}

function availText(a: Avail, fmt: (v: string) => string) {
  return a.available ? fmt(a.value) : <span className="text-warning">Unavailable</span>;
}

/** Complete, labeled cost breakdown for a quoted route. */
export function FeeBreakdown({ ev, gasLabel }: { ev: RouteEvaluationJson; gasLabel?: "approximate" | "simulated" }) {
  const b = ev.breakdown;
  const a = ev.asset;
  const fmt = (v: string) => `${formatAmount(v, a.decimals)} ${a.symbol}`;
  const native = isSupportedChainId(ev.chainId) ? CHAINS[ev.chainId].nativeSymbol : "native";
  const gasCostWei = ev.gas.gasCostWei as Avail;
  const gasInAsset = ev.gas.gasCostInAsset as Avail;
  const gasPrice = ev.gas.gasPriceWei as Avail;
  const label = gasLabel ?? (ev.gas.gasUnitsSource === "eth_estimateGas" ? "simulated" : "approximate");
  const net = b.netProfit;

  return (
    <div>
      <Line label="Borrowed (flash loan)" value={fmt(b.amount)} />
      <Line label="Aave premium" hint={`FLASHLOAN_PREMIUM_TOTAL = ${formatBps(BigInt(ev.premiumBps))}, read live from the pool`} value={fmt(b.premium)} />
      <Line label="Repayment due" value={fmt(b.repayment)} />
      <Line
        label={`Leg 1 output (${ev.intermediate.symbol})`}
        badge={<DataLabelBadge label="live" />}
        hint={`${ev.leg1.source}. Pool fee ${formatFeeTier(ev.leg1.lpFee)} is included in the quote.`}
        value={`${formatAmount(b.leg1Out, ev.intermediate.decimals)} ${ev.intermediate.symbol}`}
      />
      <Line
        label="Leg 2 output (proceeds)"
        badge={<DataLabelBadge label="live" />}
        hint={`${ev.leg2.source}. Pool fee ${formatFeeTier(ev.leg2.lpFee)} is included in the quote.`}
        value={fmt(b.leg2Out)}
      />
      <Line label="Gross result (before gas)" value={formatSigned(b.grossProfit, a.decimals) + ` ${a.symbol}`} tone={BigInt(b.grossProfit) > 0n ? "success" : "danger"} />
      <Line
        label="Estimated gas"
        badge={<DataLabelBadge label={label} />}
        hint={`${Number(ev.gas.gasUnits).toLocaleString("en")} gas units (${ev.gas.gasUnitsSource === "eth_estimateGas" ? "eth_estimateGas" : "quote-based model"}) × ${gasPrice.available ? `${formatGwei(BigInt(gasPrice.value))} gwei` : "unknown gas price"}`}
        value={
          <span className="flex flex-col items-end">
            <span>{availText(gasInAsset, (v) => `−${fmt(v)}`)}</span>
            <span className="text-xs text-subtle">{availText(gasCostWei, (v) => `${formatAmount(v, 18, 6)} ${native}`)}</span>
          </span>
        }
      />
      <Line
        strong
        label="Projected net result"
        badge={<DataLabelBadge label="estimated" />}
        value={net === null ? <span className="text-warning">Unavailable</span> : `${formatSigned(net, a.decimals)} ${a.symbol}`}
        tone={net === null ? undefined : BigInt(net) > 0n ? "success" : "danger"}
      />
      {ev.economics && <WhyThisResult ev={ev} />}
      <div className="mt-3 grid gap-3 rounded-2xl bg-white/[0.03] p-4 text-xs text-muted ring-1 ring-inset ring-white/[0.06] sm:grid-cols-2">
        <div>
          <p className="text-subtle">Slippage tolerance</p>
          <p className="tabular text-foreground">{formatBps(ev.slippageBps)}</p>
        </div>
        <div>
          <p className="text-subtle">Worst case within slippage</p>
          <p className="tabular text-foreground">{b.worstCaseNetProfit === null ? "Unavailable" : `${formatSigned(b.worstCaseNetProfit, a.decimals)} ${a.symbol}`}</p>
        </div>
        <div>
          <p className="text-subtle">Leg 1 minimum out</p>
          <p className="tabular text-foreground">
            {formatAmount(b.leg1MinOut, ev.intermediate.decimals)} {ev.intermediate.symbol}
          </p>
        </div>
        <div>
          <p className="text-subtle">Leg 2 minimum out (on-chain floor)</p>
          <p className="tabular text-foreground">{fmt(b.leg2MinOut)}</p>
        </div>
      </div>
      {ev.warnings.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {ev.warnings.map((w) => (
            <li key={w} className="flex gap-2 text-xs text-muted">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
              {w}
            </li>
          ))}
        </ul>
      )}
      {b.wouldRevert && (
        <p className="mt-3 rounded-2xl border border-danger/25 bg-danger-soft p-3 text-xs text-foreground">
          At these quotes the receiver contract would revert: proceeds do not cover repayment plus the minimum profit.
        </p>
      )}
    </div>
  );
}

/** Headline net figure with provenance — a hero glass card with the violet glow floor. */
export function ProfitSummary({ ev }: { ev: RouteEvaluationJson }) {
  const net = ev.breakdown.netProfit;
  const a = ev.asset;
  const label = net === null ? "Unavailable" : `${formatSigned(net, a.decimals)}`;
  return (
    <div className="glass-hero rounded-[22px] px-6 pb-14 pt-6">
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">Projected net result</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={cn("numeral text-[46px] leading-none sm:text-[56px]", net === null ? "text-warning" : BigInt(net) > 0n ? "text-foreground" : "text-foreground/90")}>
              {label}
            </span>
            {net !== null && <span className="text-lg font-light text-muted">{a.symbol}</span>}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <VerdictBadge verdict={ev.breakdown.verdict} />
          <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] text-muted">Block {Number(ev.blockNumber).toLocaleString("en")}</span>
        </div>
      </div>
      <p className="relative z-10 mt-4 text-[13px] font-medium text-foreground/80">Estimated — not a guarantee</p>
    </div>
  );
}

/** Explains the result as "price gap between the pools" vs. "fees that must be covered". */
function WhyThisResult({ ev }: { ev: RouteEvaluationJson }) {
  const e = ev.economics;
  const gap = BigInt(e.priceGapPpm);
  const need = BigInt(e.breakEvenPpm);
  const clears = gap > need;
  // Bar: how much of the required gap the current gap covers (0–100%).
  const coverage = need > 0n ? Number(((gap < 0n ? 0n : gap) * 1000n) / need) / 10 : 100;
  return (
    <div className="glass-raised mt-4 rounded-2xl p-4">
      <p className="text-xs font-medium text-foreground">Why this result</p>
      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="text-subtle">Price gap (after price impact)</p>
          <p className={cn("tabular text-sm font-semibold", gap > 0n ? "text-foreground" : "text-danger")}>{formatPpm(gap, true)}</p>
        </div>
        <div>
          <p className="text-subtle">Pool fees (both swaps)</p>
          <p className="tabular text-sm text-foreground">{formatPpm(e.swapFeesPpm)}</p>
        </div>
        <div>
          <p className="text-subtle">Aave premium</p>
          <p className="tabular text-sm text-foreground">{formatPpm(e.premiumPpm)}</p>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`Price gap covers ${Math.min(100, coverage).toFixed(0)}% of the costs`}>
        <div className={cn("h-full rounded-full", clears ? "bg-success" : "accent-fill")} style={{ width: `${Math.max(2, Math.min(100, coverage))}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {clears
          ? `The gap exceeds the ${formatPpm(need)} of fees by ${formatPpm(gap - need)} — then gas still has to be covered.`
          : gap <= 0n
            ? `Negative gap: the pools are priced the wrong way for this direction, or the loan is large enough that price impact in thin pools eats the spread — try a smaller amount or deeper pools.`
            : `The pools differ by ${formatPpm(gap)}, but fees cost ${formatPpm(need)}. The gap must widen by another ${formatPpm(need - gap)} before this route breaks even (before gas).`}
      </p>
    </div>
  );
}

