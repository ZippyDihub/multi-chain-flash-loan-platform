"use client";

import { useMutation } from "@tanstack/react-query";
import { ArrowUpDown, ChevronRight, Info, Radar, RefreshCw, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CHAINS } from "@/config/chains";
import { DEX_DEPLOYMENTS } from "@/config/dex";
import { TokenSelector } from "@/components/forms/token-selector";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState, ErrorState, LoadingSkeleton, UnavailableState } from "@/components/shared/states";
import { FeeBreakdown, ProfitSummary, RouteLine, VerdictBadge } from "@/components/strategies/fee-breakdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAssets, usePreferences } from "@/hooks/queries";
import { useNetwork } from "@/hooks/use-network";
import { api, ApiError } from "@/lib/api/client";
import { formatAmount, formatBps, formatPpm, formatSigned, parseAmountInput } from "@/lib/calculations/format";
import { cn } from "@/lib/utils";
import type { RouteEvaluationJson, ScanResponse } from "@/types/api";
import { QuoteFreshness, useIsStale } from "./quote-freshness";

type SortKey = "net" | "gross" | "gas";

const cmp = (a: bigint, b: bigint) => (a > b ? -1 : a < b ? 1 : 0);

function netOrGross(r: RouteEvaluationJson) {
  return BigInt(r.breakdown.netProfit ?? r.breakdown.grossProfit);
}

export function OpportunityScanner() {
  const { chainId } = useNetwork();
  const assets = useAssets(chainId);
  const prefs = usePreferences();
  const [asset, setAsset] = useState<string>();
  const [amount, setAmount] = useState("");
  const [slippageBps, setSlippageBps] = useState<number | null>(null);
  const [dexIds, setDexIds] = useState<string[]>(() => DEX_DEPLOYMENTS[chainId].map((d) => d.id));
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("net");
  const [selected, setSelected] = useState<RouteEvaluationJson | null>(null);

  const slippage = slippageBps ?? prefs.data?.preferences?.slippage_bps ?? 50;

  // Reset chain-specific inputs when the network changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset dependent form state on network change
    setAsset(undefined);
    setDexIds(DEX_DEPLOYMENTS[chainId].map((d) => d.id));
  }, [chainId]);

  const eligible = useMemo(() => (assets.data?.assets ?? []).filter((a) => a.eligible), [assets.data]);
  const assetInfo = eligible.find((a) => a.address === asset);
  const parsed = assetInfo ? parseAmountInput(amount, assetInfo.decimals) : null;
  const exceeds = parsed !== null && assetInfo?.availableLiquidity ? parsed > BigInt(assetInfo.availableLiquidity) : false;

  // Live monitoring toggle (declared before the mutation so errors can switch it off).
  const [live, setLive] = useState(false);
  const scan = useMutation({
    mutationFn: () => api<ScanResponse>("/api/opportunities/scan", { body: { chainId, asset, amount: amount.trim(), slippageBps: slippage, dexIds } }),
    onError: () => setLive(false),
  });

  const stale = useIsStale(scan.data?.quotedAt);
  const routes = useMemo(() => {
    const list = scan.data?.routes ?? [];
    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter((r) => [r.intermediate.symbol, r.leg1.dexName, r.leg2.dexName].some((s) => s.toLowerCase().includes(q)))
      : list;
    return [...filtered].sort((a, b) => {
      if (sort === "gross") return cmp(BigInt(a.breakdown.grossProfit), BigInt(b.breakdown.grossProfit));
      if (sort === "gas") {
        const ga = a.gas.gasCostInAsset.available ? BigInt(a.gas.gasCostInAsset.value) : 2n ** 255n;
        const gb = b.gas.gasCostInAsset.available ? BigInt(b.gas.gasCostInAsset.value) : 2n ** 255n;
        return cmp(gb, ga);
      }
      return cmp(netOrGross(a), netOrGross(b));
    });
  }, [scan.data, search, sort]);

  const canScan = Boolean(asset && parsed && parsed > 0n && !exceeds && dexIds.length > 0);
  const profitable = scan.data?.routes.filter((r) => r.breakdown.verdict === "profitable").length ?? 0;

  // Route closest to break-even: largest (price gap − costs).
  const closest = useMemo(() => {
    let best: RouteEvaluationJson | null = null;
    let bestMargin: bigint | null = null;
    for (const r of scan.data?.routes ?? []) {
      if (!r.economics) continue;
      const m = BigInt(r.economics.priceGapPpm) - BigInt(r.economics.breakEvenPpm);
      if (bestMargin === null || m > bestMargin) {
        best = r;
        bestMargin = m;
      }
    }
    return best && bestMargin !== null ? { route: best, marginPpm: bestMargin } : null;
  }, [scan.data]);

  // Live monitoring: re-scan every 20 s while enabled (3 scans/min, within the rate limit).
  const { mutate: runScan, isPending: scanning } = scan;
  const scanningRef = useRef(false);
  useEffect(() => {
    scanningRef.current = scanning;
  }, [scanning]);
  useEffect(() => {
    if (!live || !canScan) return;
    const t = setInterval(() => {
      if (!scanningRef.current) runScan();
    }, 20_000);
    return () => clearInterval(t);
  }, [live, canScan, runScan]);
  const lastProfitable = useRef(0);
  useEffect(() => {
    if (live && profitable > 0 && lastProfitable.current === 0) {
      toast.success("Profitable route detected", { description: "A route turned positive at the latest block. Open it and simulate before acting — spreads close fast." });
    }
    lastProfitable.current = profitable;
  }, [profitable, live]);

  return (
    <div className="space-y-6">
      <SectionCard title="Scan parameters" description={`Two-leg cyclic routes on ${CHAINS[chainId].name}. Change network from the header.`}>
        {assets.isLoading ? (
          <LoadingSkeleton rows={2} />
        ) : assets.error ? (
          <ErrorState title="Assets unavailable" message={assets.error.message} />
        ) : assets.data?.provider.status !== "verified" ? (
          <UnavailableState title="Flash loans unavailable on this network" message={assets.data && "reason" in assets.data.provider ? assets.data.provider.reason : "Asset data unavailable."} />
        ) : (
          <form
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[1.3fr_1fr_0.7fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              if (canScan) scan.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="scan-asset">Flash-loan asset</Label>
              <TokenSelector
                id="scan-asset"
                value={asset}
                onChange={setAsset}
                options={(assets.data?.assets ?? []).map((a) => ({
                  address: a.address,
                  symbol: a.symbol,
                  name: a.name,
                  decimals: a.decimals,
                  liquidity: a.availableLiquidity,
                  disabled: !a.eligible,
                  ...(a.eligible ? {} : { note: "Not flash-loanable" }),
                }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="scan-amount">Amount{assetInfo ? ` (${assetInfo.symbol})` : ""}</Label>
              <Input
                id="scan-amount"
                inputMode="decimal"
                placeholder="e.g. 10"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={(amount !== "" && parsed === null) || exceeds || undefined}
              />
              {assetInfo?.availableLiquidity && (
                <p className={cn("text-xs", exceeds ? "text-danger" : "text-subtle")}>
                  {exceeds ? "Exceeds" : "Available"}: {formatAmount(assetInfo.availableLiquidity, assetInfo.decimals, 2)} {assetInfo.symbol}
                </p>
              )}
              {amount !== "" && parsed === null && assetInfo && <p className="text-xs text-danger">Enter a number with at most {assetInfo.decimals} decimals.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="scan-slippage">Slippage</Label>
              <Select value={String(slippage)} onValueChange={(v) => setSlippageBps(Number(v))}>
                <SelectTrigger id="scan-slippage">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[10, 30, 50, 100, 200].map((b) => (
                    <SelectItem key={b} value={String(b)}>
                      {formatBps(b)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full xl:w-auto" disabled={!canScan} loading={scan.isPending}>
                <Radar />
                Scan routes
              </Button>
            </div>
            <fieldset className="md:col-span-2 xl:col-span-4">
              <legend className="mb-2 text-[13px] font-medium text-foreground">DEX pools</legend>
              <div className="flex flex-wrap gap-2">
                {DEX_DEPLOYMENTS[chainId].map((d) => {
                  const on = dexIds.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setDexIds((ids) => (on ? ids.filter((x) => x !== d.id) : [...ids, d.id]))}
                      className={cn(
                        "h-8 rounded-full border px-3 text-[13px] font-medium transition-colors",
                        on ? "border-primary/30 bg-primary-soft text-primary" : "border-border bg-surface text-muted hover:text-foreground",
                      )}
                    >
                      {d.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </form>
        )}
      </SectionCard>

      {scan.error && (
        <ErrorState
          title="Scan failed"
          message={scan.error.message}
          action={
            scan.error instanceof ApiError && scan.error.code === "RATE_LIMITED" ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => scan.mutate()}>
                Retry
              </Button>
            )
          }
        />
      )}

      {scan.isPending && !scan.data && (
        <SectionCard title="Scanning…" description="Fetching quotes from every verified pool at one block">
          <LoadingSkeleton rows={5} />
        </SectionCard>
      )}

      {scan.data && (
        <SectionCard
          title={`${routes.length} route${routes.length === 1 ? "" : "s"}`}
          description={`${profitable} profitable at quoted prices after estimated costs · ${scan.data.quotesFailed} pool quotes unavailable`}
          actions={<QuoteFreshness quotedAt={scan.data.quotedAt} blockNumber={scan.data.blockNumber} />}
          flush
        >
          {closest && (
            <div className={cn("border-b border-border px-5 py-3 text-sm", closest.marginPpm > 0n ? "bg-success-soft/60" : "bg-surface-muted")}>
              {closest.marginPpm > 0n ? (
                <span className="text-foreground">
                  <span className="font-medium">A route clears its fees:</span> price gap {formatPpm(closest.route.economics.priceGapPpm, true)} vs. costs{" "}
                  {formatPpm(closest.route.economics.breakEvenPpm)} (before gas). Open it and simulate.
                </span>
              ) : (
                <span className="text-muted">
                  <span className="font-medium text-foreground">Closest to break-even:</span> {closest.route.intermediate.symbol} via {closest.route.leg1.dexName} →{" "}
                  {closest.route.leg2.dexName} —{" "}
                  {BigInt(closest.route.economics.priceGapPpm) > 0n
                    ? `the pools differ by ${formatPpm(closest.route.economics.priceGapPpm, true)}, but fees cost ${formatPpm(closest.route.economics.breakEvenPpm)}.`
                    : `no favorable gap right now (${formatPpm(closest.route.economics.priceGapPpm, true)} after price impact) and fees cost ${formatPpm(closest.route.economics.breakEvenPpm)}.`}{" "}
                  It needs another {formatPpm(-closest.marginPpm)} of price gap to break even before gas.
                </span>
              )}
            </div>
          )}
          <div className="flex flex-col gap-3 border-b border-border px-5 py-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <Input className="pl-9" placeholder="Filter by token or DEX" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Filter routes" />
            </div>
            <div className="flex items-center gap-2">
              <ArrowUpDown className="size-4 text-subtle" aria-hidden />
              <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                <SelectTrigger className="w-[170px]" aria-label="Sort routes">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="net">Net result</SelectItem>
                  <SelectItem value="gross">Gross result</SelectItem>
                  <SelectItem value="gas">Lowest gas</SelectItem>
                </SelectContent>
              </Select>
              <label className="flex items-center gap-2 whitespace-nowrap text-sm text-muted" title="Re-scan every 20 seconds and notify when a route turns positive">
                <Switch checked={live} onCheckedChange={setLive} disabled={!canScan} aria-label="Live monitoring" />
                Live {live && scan.isPending ? "…" : ""}
              </label>
              {stale && !live && (
                <Button size="sm" variant="secondary" onClick={() => scan.mutate()} loading={scan.isPending}>
                  <RefreshCw />
                  Rescan
                </Button>
              )}
            </div>
          </div>
          {routes.length === 0 ? (
            <EmptyState icon={Radar} title="No routes" description="No pool pair returned quotes for both legs. Try a different asset, amount or DEX selection." />
          ) : (
            <ul className={cn("divide-y divide-border transition-opacity", stale && "opacity-60")}>
              {routes.map((r, i) => (
                <RouteRow key={`${r.intermediate.address}-${r.leg1.dexId}-${r.leg1.fee}-${r.leg2.dexId}-${r.leg2.fee}-${i}`} r={r} onOpen={() => setSelected(r)} />
              ))}
            </ul>
          )}
          <p className="flex items-start gap-2 border-t border-border px-5 py-3 text-xs text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Why most routes are negative: a route only profits when the price gap between its two pools is larger than both pool fees plus the Aave
              premium (and gas). In liquid markets, arbitrage bots close larger gaps within a block, so positive routes are rare and short-lived — use{" "}
              <span className="font-medium text-foreground">Live</span> monitoring to catch them. Even then, prices can move before your transaction lands.
            </span>
          </p>
        </SectionCard>
      )}

      {!scan.data && !scan.isPending && !scan.error && assets.data?.provider.status === "verified" && (
        <EmptyState
          icon={Radar}
          title="Run your first scan"
          description="Choose a flash-loanable asset and amount. FlashForge quotes every verified pool at a single block and nets out the Aave premium and estimated gas."
          className="rounded-lg border border-dashed border-border-strong bg-surface"
        />
      )}

      <Dialog open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent open={selected !== null} title="Route details" description={selected ? <RouteLine ev={selected} /> : undefined} size="lg">
          {selected && (
            <div className="space-y-5">
              <ProfitSummary ev={selected} />
              <FeeBreakdown ev={selected} />
              <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
                <Button variant="secondary" onClick={() => setSelected(null)}>
                  Close
                </Button>
                <Button asChild>
                  <Link href={strategyPrefillHref(selected, amount)}>
                    <Save />
                    Save as strategy
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function strategyPrefillHref(r: RouteEvaluationJson, amount: string) {
  const p = new URLSearchParams({
    chainId: String(r.chainId),
    asset: r.asset.address,
    intermediate: r.intermediate.address,
    amount: amount.trim(),
    leg1Dex: r.leg1.dexId,
    leg1Fee: String(r.leg1.fee),
    leg2Dex: r.leg2.dexId,
    leg2Fee: String(r.leg2.fee),
    slippageBps: String(r.slippageBps),
  });
  return `/dashboard/strategies/new?${p}`;
}

function RouteRow({ r, onOpen }: { r: RouteEvaluationJson; onOpen: () => void }) {
  const b = r.breakdown;
  const a = r.asset;
  const gas = r.gas.gasCostInAsset;
  return (
    <li>
      <button type="button" onClick={onOpen} className="group grid w-full gap-3 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.035] md:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,0.75fr))_auto] md:items-center">
        <div className="min-w-0">
          <RouteLine ev={r} />
        </div>
        {r.economics ? (
          <Metric
            label="Gap / needed"
            value={`${formatPpm(r.economics.priceGapPpm, true)} / ${formatPpm(r.economics.breakEvenPpm)}`}
            tone={BigInt(r.economics.priceGapPpm) > BigInt(r.economics.breakEvenPpm) ? "success" : undefined}
          />
        ) : (
          <Metric label="Gap / needed" value="—" />
        )}
        <Metric label="Gross" value={`${formatSigned(b.grossProfit, a.decimals)}`} tone={BigInt(b.grossProfit) > 0n ? "success" : "danger"} />
        <Metric label="Est. gas" value={gas.available ? `−${formatAmount(gas.value, a.decimals)}` : "n/a"} />
        <Metric
          label={`Net (${a.symbol})`}
          value={b.netProfit === null ? "Unavailable" : formatSigned(b.netProfit, a.decimals)}
          tone={b.netProfit === null ? undefined : BigInt(b.netProfit) > 0n ? "success" : "danger"}
          strong
        />
        <div className="flex items-center justify-between gap-2 md:justify-end">
          <VerdictBadge verdict={b.verdict} />
          <ChevronRight className="size-4 text-subtle group-hover:text-foreground" />
        </div>
      </button>
    </li>
  );
}

function Metric({ label, value, tone, strong }: { label: string; value: string; tone?: "success" | "danger"; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 md:block md:text-right">
      <span className="text-xs text-subtle md:block">{label}</span>
      <span className={cn("tabular text-sm", strong && "font-semibold", tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-foreground")}>{value}</span>
    </div>
  );
}

export function OpportunityBadgeLegend() {
  return (
    <div className="flex flex-wrap gap-2 text-xs text-muted">
      <Badge tone="success" dot>
        Profitable at quote
      </Badge>
      <Badge tone="warning" dot>
        Gas unknown
      </Badge>
      <Badge tone="danger" dot>
        Unprofitable
      </Badge>
    </div>
  );
}
