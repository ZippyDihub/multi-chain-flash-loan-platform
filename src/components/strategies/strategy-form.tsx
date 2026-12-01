"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, Calculator, FlaskConical, Info, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { CHAIN_LIST, CHAINS, isSupportedChainId, type SupportedChainId } from "@/config/chains";
import { DEX_DEPLOYMENTS, getDex, type DexId } from "@/config/dex";
import { TOKENS } from "@/config/tokens";
import { FormField } from "@/components/auth/form-field";
import { TokenSelector } from "@/components/forms/token-selector";
import { ChainIcon } from "@/components/shared/chain-icon";
import { SectionCard } from "@/components/shared/section-card";
import { ErrorState, UnavailableState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { qk, useAssets, usePreferences, useProviders } from "@/hooks/queries";
import { api } from "@/lib/api/client";
import { formatAmount, formatBps, formatFeeTier, parseAmountInput } from "@/lib/calculations/format";
import { strategyInputSchema } from "@/lib/validation/schemas";
import type { RouteEvaluationJson, StrategyResponse } from "@/types/api";
import type { ResolvedTemplate } from "@/types/templates";
import { FeeBreakdown, ProfitSummary } from "./fee-breakdown";
import { FieldHelp } from "./field-help";

type FormIn = z.input<typeof strategyInputSchema>;
type FormOut = z.output<typeof strategyInputSchema>;

export interface StrategyFormProps {
  mode: "create" | "edit";
  strategyId?: string;
  defaults?: Partial<FormIn>;
  /** When a template is applied: switching network loads that network's variant. */
  template?: ResolvedTemplate;
}

function Step({ n, title, description, children }: { n: number; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="glass rounded-[20px]">
      <header className="flex items-start gap-3 border-b border-border px-5 py-4">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{n}</span>
        <div>
          <h2 className="text-[16px] font-medium tracking-[-0.02em] text-foreground">{title}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{description}</p>
        </div>
      </header>
      <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p className="text-xs text-danger" role="alert">
      {message}
    </p>
  ) : null;
}

export function StrategyForm({ mode, strategyId, defaults, template }: StrategyFormProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const prefs = usePreferences();
  const providers = useProviders();

  const form = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(strategyInputSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      description: "",
      chainId: 1,
      assetAddress: "",
      intermediateAddress: "",
      amount: "",
      leg1: { dex: "uniswap-v3", fee: 500 },
      leg2: { dex: "sushiswap-v2", fee: 0 },
      slippageBps: 50,
      minProfit: "0",
      ...defaults,
    },
  });
  const { register, control, setValue, formState, handleSubmit, getValues } = form;
  const errors = formState.errors;

  // Apply saved preferences to a brand-new strategy (only when not prefilled).
  useEffect(() => {
    const p = prefs.data?.preferences;
    if (!p || mode !== "create" || defaults?.slippageBps !== undefined || formState.dirtyFields.slippageBps) return;
    setValue("slippageBps", p.slippage_bps);
  }, [prefs.data, mode, defaults?.slippageBps, formState.dirtyFields.slippageBps, setValue]);

  const chainRaw = useWatch({ control, name: "chainId" });
  const chainId: SupportedChainId = isSupportedChainId(Number(chainRaw)) ? (Number(chainRaw) as SupportedChainId) : 1;
  const assetAddress = useWatch({ control, name: "assetAddress" });
  const amount = useWatch({ control, name: "amount" });
  const leg1 = useWatch({ control, name: "leg1" });
  const leg2 = useWatch({ control, name: "leg2" });
  const minProfit = useWatch({ control, name: "minProfit" });
  const assets = useAssets(chainId);

  const assetInfo = assets.data?.assets.find((a) => a.address.toLowerCase() === String(assetAddress).toLowerCase());
  const parsedAmount = assetInfo ? parseAmountInput(String(amount ?? ""), assetInfo.decimals) : null;
  const premiumBps = assets.data?.provider.status === "verified" ? BigInt(assets.data.provider.premiumBps) : null;
  const dexStatus = providers.data?.chains.find((c) => c.chainId === chainId)?.dexes;
  const verifiedDex = (id: string) => dexStatus?.find((d) => d.id === id)?.verified;

  const receiverReady = (id: number) => providers.data?.chains.find((c) => c.chainId === id)?.receiver.status === "ready";
  const activeVariant = template?.variants.find((v) => v.chainId === chainId);

  const intermediateOptions = useMemo(
    () =>
      TOKENS[chainId]
        .filter((t) => t.address.toLowerCase() !== String(assetAddress).toLowerCase())
        .map((t) => ({ address: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals })),
    [chainId, assetAddress],
  );

  function onChainChange(id: SupportedChainId) {
    const variant = template?.variants.find((v) => v.chainId === id);
    if (variant) {
      // Template applied: load this network's tuned variant (all fields stay editable).
      form.reset(variant.defaults, { keepDefaultValues: true });
      setValue("chainId", id, { shouldDirty: true });
      return;
    }
    setValue("chainId", id, { shouldDirty: true });
    setValue("assetAddress", "", { shouldDirty: true });
    setValue("intermediateAddress", "", { shouldDirty: true });
    const dexes = DEX_DEPLOYMENTS[id];
    const first = dexes[0]!;
    const second = dexes[1] ?? first;
    setValue("leg1", { dex: first.id, fee: first.kind === "v3" ? (first.feeTiers[1] ?? first.feeTiers[0]!) : 0 }, { shouldDirty: true });
    setValue("leg2", { dex: second.id, fee: second.kind === "v3" ? (second.feeTiers[2] ?? second.feeTiers[0]!) : 0 }, { shouldDirty: true });
  }

  function onDexChange(leg: "leg1" | "leg2", id: DexId) {
    const d = getDex(chainId, id);
    if (!d) return;
    setValue(leg, { dex: id, fee: d.kind === "v3" ? (d.feeTiers.includes(Number(getValues(leg).fee)) ? Number(getValues(leg).fee) : d.feeTiers[1]!) : 0 }, { shouldDirty: true, shouldValidate: true });
  }

  const preview = useMutation({
    mutationFn: (values: FormOut) => api<{ evaluation: RouteEvaluationJson }>("/api/strategies/preview", { body: values }),
  });

  const save = useMutation({
    mutationFn: (values: FormOut) =>
      mode === "create"
        ? api<StrategyResponse>("/api/strategies", { body: values })
        : api<StrategyResponse>(`/api/strategies/${strategyId}`, { method: "PUT", body: values }),
  });

  const submit = (andSimulate: boolean) =>
    handleSubmit(async (values) => {
      try {
        const { strategy } = await save.mutateAsync(values);
        await qc.invalidateQueries({ queryKey: ["strategies"] });
        await qc.invalidateQueries({ queryKey: qk.strategy(strategy.id) });
        toast.success(mode === "create" ? "Strategy saved" : "Strategy updated");
        router.push(`/dashboard/strategies/${strategy.id}${andSimulate ? "?simulate=1" : ""}`);
        router.refresh();
      } catch (e) {
        toast.error("Could not save strategy", { description: (e as Error).message });
      }
    });

  const runPreview = handleSubmit((values) => preview.mutate(values));
  const dexOptions = DEX_DEPLOYMENTS[chainId];

  return (
    <form className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]" onSubmit={submit(false)} noValidate>
      <div className="min-w-0 space-y-6">
        <Step n={1} title="Name your strategy" description="Shown in your strategy list and execution history.">
          <div className="space-y-1.5 sm:col-span-2">
            <FormField label="Strategy name" placeholder="e.g. WETH/USDC Uniswap → Sushi" {...register("name")} error={errors.name?.message} />
            <FieldHelp field="name" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="description">Notes (optional)</Label>
            <Textarea id="description" rows={2} placeholder="Why this route, when to run it…" {...register("description")} />
            <FieldHelp field="description" />
          </div>
        </Step>

        <Step n={2} title="Flash loan" description="Borrowed from Aave V3 with flashLoanSimple. Only reserves with flash loans enabled can be selected.">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Network</Label>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="radiogroup" aria-label="Network">
              {CHAIN_LIST.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={chainId === c.id}
                  onClick={() => onChainChange(c.id)}
                  className={`flex items-center gap-2 rounded-md border px-3 py-2.5 text-left text-sm transition-colors ${
                    chainId === c.id ? "border-primary bg-primary-soft text-foreground ring-1 ring-primary" : "border-border bg-surface text-muted hover:border-border-strong"
                  }`}
                >
                  <ChainIcon chainId={c.id} size={20} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.shortName}</span>
                    <span className="flex items-center gap-1 truncate text-[11px] text-subtle">
                      <span className={`size-1.5 shrink-0 rounded-full ${receiverReady(c.id) ? "bg-success" : "bg-border-strong"}`} aria-hidden />
                      {template && !template.variants.some((v) => v.chainId === c.id) ? "No template" : receiverReady(c.id) ? "Executable" : "Estimate only"}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {template && (
              <p className="rounded-md bg-primary-soft/60 px-3 py-2 text-xs text-muted">
                {activeVariant ? (
                  <>
                    <span className="font-medium text-foreground">{template.name} · {CHAINS[chainId].shortName}:</span> {activeVariant.note ?? "Tuned values for this network loaded."}
                  </>
                ) : (
                  <>This template has no {CHAINS[chainId].shortName} variant yet — fill in the fields yourself or pick another network.</>
                )}
              </p>
            )}
            <FieldHelp field="network" />
          </div>
          {assets.data && assets.data.provider.status !== "verified" && (
            <UnavailableState className="sm:col-span-2" title={`Aave V3 unavailable on ${CHAINS[chainId].shortName}`} message={assets.data.provider.reason} />
          )}
          {assets.error && <ErrorState className="sm:col-span-2" title="Could not load assets" message={assets.error.message} />}
          <div className="space-y-1.5">
            <Label htmlFor="asset">Borrowed asset</Label>
            <Controller
              control={control}
              name="assetAddress"
              render={({ field }) => (
                <TokenSelector
                  id="asset"
                  value={field.value || undefined}
                  onChange={(v) => {
                    field.onChange(v);
                    if (String(getValues("intermediateAddress")).toLowerCase() === v.toLowerCase()) setValue("intermediateAddress", "");
                  }}
                  invalid={Boolean(errors.assetAddress)}
                  disabled={assets.isLoading}
                  placeholder={assets.isLoading ? "Loading live reserves…" : "Select asset"}
                  options={(assets.data?.assets ?? []).map((a) => ({
                    address: a.address,
                    symbol: a.symbol,
                    name: a.name,
                    decimals: a.decimals,
                    liquidity: a.availableLiquidity,
                    disabled: !a.eligible,
                    ...(a.eligible ? {} : { note: a.reason ?? "Unavailable" }),
                  }))}
                />
              )}
            />
            <FieldError message={errors.assetAddress?.message} />
            <FieldHelp field="asset" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="amount">Loan amount{assetInfo ? ` (${assetInfo.symbol})` : ""}</Label>
            <Input id="amount" inputMode="decimal" placeholder="0.0" {...register("amount")} aria-invalid={errors.amount ? true : undefined} />
            {errors.amount ? (
              <FieldError message={errors.amount.message} />
            ) : assetInfo?.availableLiquidity ? (
              <p className="text-xs text-subtle">
                Reserve liquidity: {formatAmount(assetInfo.availableLiquidity, assetInfo.decimals, 2)} {assetInfo.symbol}
                {parsedAmount !== null && parsedAmount > BigInt(assetInfo.availableLiquidity) && <span className="text-danger"> — amount exceeds liquidity</span>}
              </p>
            ) : null}
            <FieldHelp field="amount" />
          </div>
          {premiumBps !== null && parsedAmount && assetInfo && (
            <p className="flex items-center gap-2 rounded-md bg-surface-muted px-3 py-2 text-xs text-muted sm:col-span-2">
              <Calculator className="size-3.5" />
              Aave premium {formatBps(premiumBps)} ≈{" "}
              <span className="tabular text-foreground">
                {formatAmount((parsedAmount * premiumBps + 5000n) / 10000n, assetInfo.decimals)} {assetInfo.symbol}
              </span>
              (live)
            </p>
          )}
        </Step>

        <Step n={3} title="Route" description="Leg 1 swaps the borrowed asset into the intermediate token; leg 2 swaps it back. Only verified pools are executable.">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="intermediate">Intermediate token</Label>
            <Controller
              control={control}
              name="intermediateAddress"
              render={({ field }) => (
                <TokenSelector id="intermediate" value={field.value || undefined} onChange={field.onChange} options={intermediateOptions} invalid={Boolean(errors.intermediateAddress)} />
              )}
            />
            <FieldError message={errors.intermediateAddress?.message} />
            <FieldHelp field="intermediate" />
          </div>
          {(["leg1", "leg2"] as const).map((leg) => {
            const current = leg === "leg1" ? leg1 : leg2;
            const dex = getDex(chainId, String(current?.dex));
            return (
              <div key={leg} className="space-y-3 rounded-md border border-border p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <ArrowDownUp className="size-4 text-primary" />
                  {leg === "leg1" ? "Leg 1 — sell borrowed asset" : "Leg 2 — buy back borrowed asset"}
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor={`${leg}-dex`}>DEX</Label>
                  <Select value={String(current?.dex)} onValueChange={(v) => onDexChange(leg, v as DexId)}>
                    <SelectTrigger id={`${leg}-dex`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {dexOptions.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                          {verifiedDex(d.id) === false ? " (unverified)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${leg}-fee`}>Pool fee tier</Label>
                  {dex?.kind === "v3" ? (
                    <Select value={String(current?.fee)} onValueChange={(v) => setValue(`${leg}.fee`, Number(v), { shouldDirty: true, shouldValidate: true })}>
                      <SelectTrigger id={`${leg}-fee`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {dex.feeTiers.map((f) => (
                          <SelectItem key={f} value={String(f)}>
                            {formatFeeTier(f)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input id={`${leg}-fee`} disabled value={dex ? `${formatFeeTier(dex.lpFee)} (fixed V2 LP fee)` : "—"} readOnly />
                  )}
                </div>
                <FieldError message={(leg === "leg2" ? errors.leg2?.message : undefined) ?? errors[leg]?.dex?.message ?? errors[leg]?.fee?.message} />
              </div>
            );
          })}
          <div className="space-y-2 sm:col-span-2">
            <FieldHelp field="dex" />
            <FieldHelp field="feeTier" />
          </div>
        </Step>

        <Step n={4} title="Risk limits" description="Enforced on-chain by the receiver contract: per-leg minimum outputs and a minimum profit, or the transaction reverts.">
          <div className="space-y-1.5">
            <Label htmlFor="slippage">Slippage tolerance</Label>
            <Controller
              control={control}
              name="slippageBps"
              render={({ field }) => (
                <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                  <SelectTrigger id="slippage">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[5, 10, 30, 50, 100, 200, 500].map((b) => (
                      <SelectItem key={b} value={String(b)}>
                        {formatBps(b)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldHelp field="slippage" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="minProfit">Minimum profit{assetInfo ? ` (${assetInfo.symbol})` : ""}</Label>
            <Input id="minProfit" inputMode="decimal" {...register("minProfit")} aria-invalid={errors.minProfit ? true : undefined} />
            {errors.minProfit ? (
              <FieldError message={errors.minProfit.message} />
            ) : (
              <FieldHelp field="minProfit" />
            )}
            {prefs.data?.preferences && prefs.data.preferences.min_profit_bps > 0 && parsedAmount && assetInfo && minProfit === "0" && (
              <button
                type="button"
                className="text-xs font-medium text-primary hover:underline"
                onClick={() =>
                  setValue("minProfit", formatAmount((parsedAmount * BigInt(prefs.data!.preferences!.min_profit_bps) + 9999n) / 10000n, assetInfo.decimals, assetInfo.decimals).replace(/,/g, ""), {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                Use my default ({formatBps(prefs.data.preferences.min_profit_bps)} of amount)
              </button>
            )}
          </div>
        </Step>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <SectionCard
          title="Estimate"
          description="Live quotes at one block. Nothing is saved or sent."
          actions={
            <Button type="button" size="sm" variant="secondary" onClick={() => void runPreview()} loading={preview.isPending}>
              <Calculator />
              {preview.data ? "Refresh" : "Estimate"}
            </Button>
          }
        >
          {preview.error ? (
            <ErrorState title="Estimate unavailable" message={preview.error.message} />
          ) : preview.data ? (
            <div className="space-y-4">
              <ProfitSummary ev={preview.data.evaluation} />
              <FeeBreakdown ev={preview.data.evaluation} />
            </div>
          ) : (
            <p className="flex gap-2 text-sm text-muted">
              <Info className="mt-0.5 size-4 shrink-0 text-subtle" />
              Fill in the route and press Estimate to see the premium, quoted outputs, gas and projected net result.
            </p>
          )}
        </SectionCard>
        <div className="flex flex-col gap-2 glass rounded-[20px] p-4 ">
          <Button type="button" onClick={() => void submit(true)()} loading={save.isPending}>
            <FlaskConical />
            Save &amp; simulate
          </Button>
          <Button type="submit" variant="secondary" loading={save.isPending}>
            <Save />
            {mode === "create" ? "Save strategy" : "Save changes"}
          </Button>
          <p className="text-xs text-subtle">Transactions are prepared from the strategy page and always require your wallet approval.</p>
        </div>
      </aside>
    </form>
  );
}
