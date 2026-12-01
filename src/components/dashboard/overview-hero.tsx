"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { CHAINS, isSupportedChainId } from "@/config/chains";
import { ChainIcon } from "@/components/shared/chain-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { useAssets, useChainStatus, useProviders } from "@/hooks/queries";
import { useNetwork } from "@/hooks/use-network";
import { formatAmount, formatBps } from "@/lib/calculations/format";
import { cn, formatRelative } from "@/lib/utils";

type Tab = "networks" | "liquidity" | "activity";

/**
 * Hero glass card with pill tabs (design reference: score card). Every figure is
 * live data: RPC connectivity, Aave reserves on the selected network, and the
 * user's own saved activity.
 */
export function OverviewHero({ strategies, simulated, executions, confirmed }: { strategies: number; simulated: number; executions: number; confirmed: number }) {
  const [tab, setTab] = useState<Tab>("networks");
  const { chainId } = useNetwork();
  const status = useChainStatus();
  const assets = useAssets(chainId);
  const providers = useProviders();

  const online = status.data?.chains.filter((c) => c.status === "online").length ?? 0;
  const lastChecked = status.data?.chains[0]?.checkedAt;
  const ready = (id: number) => providers.data?.chains.find((c) => c.chainId === id)?.receiver.status === "ready";
  const eligible = assets.data?.assets.filter((a) => a.eligible) ?? [];
  const deepest = [...eligible]
    .filter((a) => a.availableLiquidity)
    .sort((a, b) => (BigInt(b.availableLiquidity!) * 10n ** BigInt(18 - b.decimals) > BigInt(a.availableLiquidity!) * 10n ** BigInt(18 - a.decimals) ? 1 : -1))
    .slice(0, 3);

  const tabs: { id: Tab; label: string }[] = [
    { id: "networks", label: "Network health" },
    { id: "liquidity", label: "Flash liquidity" },
    { id: "activity", label: "Your activity" },
  ];

  return (
    <div className="glass flex h-full flex-col rounded-[26px] p-5 sm:p-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Overview focus">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "pill h-9 px-4 text-[13px] transition-colors",
              tab === t.id ? "border-white/35 bg-white/[0.06] text-foreground" : "text-subtle hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="glass-hero mt-5 flex min-h-[240px] flex-1 flex-col rounded-[22px] p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 flex flex-1 flex-col"
          >
            {tab === "networks" && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span className="numeral text-[72px] leading-[0.85] text-foreground sm:text-[88px]">{status.isLoading ? "–" : online}</span>
                    <span className="mt-2 rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-muted">of 4 online</span>
                  </div>
                  <div className="text-right">
                    <p className="text-[15px] text-foreground">{lastChecked ? formatRelative(lastChecked) : "—"}</p>
                    <p className="text-[11px] text-subtle">Checked</p>
                  </div>
                </div>
                <div className="mt-auto grid grid-cols-2 gap-2 pt-8 sm:grid-cols-4">
                  {(status.data?.chains ?? []).map((c) =>
                    isSupportedChainId(c.chainId) ? (
                      <div key={c.chainId} className="flex items-center gap-2 rounded-2xl bg-black/20 px-3 py-2 ring-1 ring-inset ring-white/10 backdrop-blur">
                        <ChainIcon chainId={c.chainId} size={18} />
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] text-foreground">{CHAINS[c.chainId].shortName}</span>
                          <span className={cn("block text-[10.5px]", c.status === "online" ? (ready(c.chainId) ? "text-success" : "text-muted") : "text-danger")}>
                            {c.status !== "online" ? "Offline" : ready(c.chainId) ? "Execution ready" : "Estimate only"}
                          </span>
                        </span>
                      </div>
                    ) : null,
                  )}
                  {status.isLoading && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-11 rounded-2xl" />)}
                </div>
              </>
            )}

            {tab === "liquidity" && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span className="numeral text-[72px] leading-[0.85] text-foreground sm:text-[88px]">{assets.isLoading ? "–" : eligible.length}</span>
                    <span className="mt-2 rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-muted">assets lendable</span>
                  </div>
                  <div className="text-right">
                    <p className="text-[15px] text-foreground">
                      {assets.data?.provider.status === "verified" ? formatBps(BigInt(assets.data.provider.premiumBps)) : "—"}
                    </p>
                    <p className="text-[11px] text-subtle">Aave premium · {CHAINS[chainId].shortName}</p>
                  </div>
                </div>
                <div className="mt-auto grid gap-2 pt-8 sm:grid-cols-3">
                  {deepest.map((a) => (
                    <div key={a.address} className="rounded-2xl bg-black/20 px-3 py-2 ring-1 ring-inset ring-white/10 backdrop-blur">
                      <span className="block text-[12px] text-foreground">{a.symbol}</span>
                      <span className="tabular block text-[11px] text-muted">{formatAmount(a.availableLiquidity!, a.decimals, 0)} available</span>
                    </div>
                  ))}
                  {assets.isLoading && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-11 rounded-2xl" />)}
                </div>
              </>
            )}

            {tab === "activity" && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span className="numeral text-[72px] leading-[0.85] text-foreground sm:text-[88px]">{strategies}</span>
                    <span className="mt-2 rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-muted">strategies</span>
                  </div>
                  <div className="text-right">
                    <p className="text-[15px] text-foreground">{simulated} simulated</p>
                    <p className="text-[11px] text-subtle">Saved routes</p>
                  </div>
                </div>
                <div className="mt-auto grid grid-cols-2 gap-2 pt-8">
                  <div className="rounded-2xl bg-black/20 px-3 py-2 ring-1 ring-inset ring-white/10 backdrop-blur">
                    <span className="block text-[12px] text-foreground">{executions} executions</span>
                    <span className="block text-[11px] text-muted">Prepared, sent and finalized</span>
                  </div>
                  <div className="rounded-2xl bg-black/20 px-3 py-2 ring-1 ring-inset ring-white/10 backdrop-blur">
                    <span className="block text-[12px] text-foreground">{confirmed} confirmed</span>
                    <span className="block text-[11px] text-muted">Verified from receipts</span>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
