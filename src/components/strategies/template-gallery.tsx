"use client";

import { ArrowRight, Check, LayoutTemplate, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CHAIN_LIST, CHAINS, type SupportedChainId } from "@/config/chains";
import { ChainIcon } from "@/components/shared/chain-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useProviders } from "@/hooks/queries";
import { useNetwork } from "@/hooks/use-network";
import { formatBps } from "@/lib/calculations/format";
import { cn } from "@/lib/utils";
import type { ResolvedTemplate, TemplateVariant } from "@/types/templates";

const RISK = {
  lower: { label: "Lower risk", tone: "success" },
  medium: { label: "Medium risk", tone: "warning" },
  higher: { label: "Higher risk", tone: "danger" },
} as const;

const CATEGORY = { stablecoin: "Stablecoin", "blue-chip": "Blue chip", "cross-dex": "Cross-DEX" } as const;

const href = (t: ResolvedTemplate, chainId: SupportedChainId) => `/dashboard/strategies/new?template=${t.id}&chain=${chainId}`;

function useReceiverReady() {
  const providers = useProviders();
  return (chainId: number) => providers.data?.chains.find((c) => c.chainId === chainId)?.receiver.status === "ready";
}

function NetworkChips({ t, active, ready }: { t: ResolvedTemplate; active: SupportedChainId; ready: (id: number) => boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {CHAIN_LIST.map((c) => {
        const has = t.variants.some((v) => v.chainId === c.id);
        if (!has) {
          return (
            <Tooltip key={c.id} content={`No ${c.shortName} variant for this template`}>
              <span className="inline-flex h-7 cursor-not-allowed items-center gap-1 rounded-full border border-dashed border-border px-2 text-[11px] text-subtle opacity-60">
                <ChainIcon chainId={c.id} size={14} /> {c.shortName}
              </span>
            </Tooltip>
          );
        }
        return (
          <Tooltip key={c.id} content={ready(c.id) ? "Receiver deployed — can execute" : "Estimate & simulate only until you deploy the receiver here"}>
            <Link
              href={href(t, c.id)}
              scroll={false}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors",
                active === c.id ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted hover:text-foreground",
              )}
            >
              <ChainIcon chainId={c.id} size={14} />
              {c.shortName}
              <span className={cn("size-1.5 rounded-full", ready(c.id) ? "bg-success" : "bg-border-strong")} aria-hidden />
            </Link>
          </Tooltip>
        );
      })}
    </div>
  );
}

function VariantDetails({ v }: { v: TemplateVariant }) {
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-md bg-surface-muted p-3 text-xs">
      <dt className="text-subtle">Pair</dt>
      <dd className="text-right text-foreground">
        {v.assetSymbol} ⇄ {v.intermediateSymbol}
      </dd>
      <dt className="text-subtle">Loan</dt>
      <dd className="tabular text-right text-foreground">
        {Number(v.amount).toLocaleString("en", { maximumFractionDigits: 8 })} {v.assetSymbol}
      </dd>
      <dt className="text-subtle">Leg 1</dt>
      <dd className="truncate text-right text-foreground">{v.leg1Label}</dd>
      <dt className="text-subtle">Leg 2</dt>
      <dd className="truncate text-right text-foreground">{v.leg2Label}</dd>
      <dt className="text-subtle">Slippage · min profit</dt>
      <dd className="tabular text-right text-foreground">
        {formatBps(v.slippageBps)} · {v.minProfit} {v.assetSymbol}
      </dd>
    </dl>
  );
}

/** Network-independent templates. Each has tuned variants per network; every value stays editable. */
export function TemplateGallery({ templates, selectedId }: { templates: ResolvedTemplate[]; selectedId?: string }) {
  const { chainId: appChain } = useNetwork();
  const ready = useReceiverReady();
  const [filter, setFilter] = useState<SupportedChainId | "all">("all");

  if (templates.length === 0) {
    return (
      <section id="templates" className="rounded-lg border border-dashed border-border-strong bg-surface p-5 text-sm text-muted">
        <p className="flex items-center gap-2 font-medium text-foreground">
          <LayoutTemplate className="size-4 text-primary" /> Strategy templates
        </p>
        <p className="mt-1">
          No templates are available yet. Re-run <code className="font-mono text-foreground">supabase/supabase.sql</code> in the Supabase SQL editor to install them.
        </p>
      </section>
    );
  }

  const visible = templates.filter((t) => filter === "all" || t.variants.some((v) => v.chainId === filter));

  return (
    <section id="templates" aria-labelledby="templates-heading" className="scroll-mt-24 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="templates-heading" className="flex items-center gap-2 text-[16px] font-medium tracking-[-0.02em] text-foreground">
            <LayoutTemplate className="size-4 text-primary" />
            Start from a template
          </h2>
          <p className="mt-0.5 max-w-2xl text-[13px] text-muted">
            Each template works across networks with values tuned per network. A green dot means the receiver is deployed there and the strategy can be executed;
            elsewhere you can estimate and simulate.
          </p>
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-md bg-surface-muted p-0.5 ring-1 ring-inset ring-border" role="tablist" aria-label="Filter templates by network">
          {(["all", ...CHAIN_LIST.map((c) => c.id)] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              onClick={() => setFilter(id)}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium text-muted transition-colors hover:text-foreground",
                filter === id && "bg-surface text-foreground ",
              )}
            >
              {id !== "all" && <ChainIcon chainId={id} size={14} />}
              {id === "all" ? "All" : CHAINS[id].shortName}
            </button>
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {visible.map((t) => {
          const preferred = filter !== "all" ? filter : appChain;
          const v = t.variants.find((x) => x.chainId === preferred) ?? t.variants[0]!;
          const selected = t.id === selectedId;
          const risk = RISK[t.riskLevel];
          return (
            <li key={t.id} className={cn("flex flex-col glass rounded-[20px] p-4", selected ? "border-primary ring-1 ring-primary" : "border-border")}>
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs text-muted">{CATEGORY[t.category]}</span>
                {selected ? (
                  <Badge tone="primary">
                    <Check /> Selected
                  </Badge>
                ) : (
                  <Badge tone={risk.tone}>{risk.label}</Badge>
                )}
              </div>
              <p className="mt-2 text-[16px] font-medium tracking-[-0.02em] text-foreground">{t.name}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{t.summary}</p>
              <div className="mt-3">
                <NetworkChips t={t} active={v.chainId} ready={ready} />
              </div>
              <div className="mt-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <ChainIcon chainId={v.chainId} size={14} /> {CHAINS[v.chainId].shortName} variant
                </p>
                <VariantDetails v={v} />
              </div>
              <Link href={href(t, v.chainId)} scroll={false} className="group mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-primary">
                Use on {CHAINS[v.chainId].shortName}
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Shown above the form when a template is applied. */
export function TemplateBanner({ template, chainId }: { template: ResolvedTemplate; chainId: SupportedChainId }) {
  const ready = useReceiverReady();
  return (
    <div className="space-y-3 rounded-lg border border-primary/25 bg-primary-soft/60 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">Template applied: {template.name}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">{template.rationale}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="secondary" asChild>
            <Link href="/dashboard/strategies/new#templates" scroll={false}>
              Change
            </Link>
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <Link href="/dashboard/strategies/new">Start blank</Link>
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <NetworkChips t={template} active={chainId} ready={ready} />
        <p className="flex items-start gap-1.5 text-xs text-muted">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            Starting point, not a profit promise — press <span className="font-medium text-foreground">Estimate</span> before saving.
          </span>
        </p>
      </div>
    </div>
  );
}
