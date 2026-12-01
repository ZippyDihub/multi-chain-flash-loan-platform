import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";
import { StrategyForm } from "@/components/strategies/strategy-form";
import { TemplateBanner, TemplateGallery } from "@/components/strategies/template-gallery";
import { parseChainId } from "@/config/chains";
import { getDex } from "@/config/dex";
import { findToken } from "@/config/tokens";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { decimalAmountSchema, slippageBpsSchema } from "@/lib/validation/schemas";
import { getTemplate, listTemplates } from "@/services/strategies/templates";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Create Strategy" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Builds safe form defaults from an opportunity "Save as strategy" link. Unknown values are dropped. */
function prefillFrom(sp: SP) {
  const chainId = parseChainId(one(sp.chainId));
  if (!chainId) return undefined;
  const asset = findToken(chainId, one(sp.asset) ?? "");
  const intermediate = findToken(chainId, one(sp.intermediate) ?? "");
  const legOf = (dexKey: string, feeKey: string) => {
    const dex = getDex(chainId, one(sp[dexKey]) ?? "");
    if (!dex) return undefined;
    const fee = Number(one(sp[feeKey]));
    if (dex.kind === "v3") return dex.feeTiers.includes(fee) ? { dex: dex.id, fee } : undefined;
    return { dex: dex.id, fee: 0 };
  };
  const leg1 = legOf("leg1Dex", "leg1Fee");
  const leg2 = legOf("leg2Dex", "leg2Fee");
  const amount = decimalAmountSchema.safeParse(one(sp.amount));
  const slippage = slippageBpsSchema.safeParse(one(sp.slippageBps));
  return {
    chainId,
    ...(asset ? { assetAddress: asset.address } : {}),
    ...(intermediate ? { intermediateAddress: intermediate.address } : {}),
    ...(leg1 ? { leg1 } : {}),
    ...(leg2 ? { leg2 } : {}),
    ...(amount.success ? { amount: amount.data } : {}),
    ...(slippage.success ? { slippageBps: slippage.data } : {}),
    ...(asset && intermediate && leg1 && leg2 ? { name: `${asset.symbol}/${intermediate.symbol} ${getDex(chainId, leg1.dex)!.name} → ${getDex(chainId, leg2.dex)!.name}`.slice(0, 80) } : {}),
  };
}

export default async function NewStrategyPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login?next=/dashboard/strategies/new");

  const templateId = one(sp.template);
  const [templates, template] = await Promise.all([
    listTemplates(auth.supabase),
    templateId ? getTemplate(auth.supabase, templateId) : Promise.resolve(null),
  ]);
  // Pick the requested network's variant, else the user's default network, else the first variant.
  const requested = parseChainId(one(sp.chain));
  const { data: prefs } = await auth.supabase.from("user_preferences").select("default_chain_id").eq("user_id", auth.user.id).maybeSingle();
  const variant = template
    ? (template.variants.find((v) => v.chainId === requested) ??
      template.variants.find((v) => v.chainId === prefs?.default_chain_id) ??
      template.variants[0]!)
    : null;
  const prefill = template ? undefined : prefillFrom(sp);
  const defaults = variant ? variant.defaults : prefill;

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Create strategy"
        description="Start from a curated template or build from scratch. Estimates use live on-chain quotes; nothing is executed from this page."
      />
      {template ? (
        <TemplateBanner template={template} chainId={variant!.chainId} />
      ) : (
        !prefill && <TemplateGallery templates={templates} />
      )}
      {!template && !prefill && templates.length > 0 && (
        <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.06em] text-subtle">
          <span className="h-px flex-1 bg-border" />
          or build from scratch
          <span className="h-px flex-1 bg-border" />
        </div>
      )}
      <StrategyForm
        key={template ? `${template.id}:${variant!.chainId}` : prefill ? "prefill" : "blank"}
        mode="create"
        {...(defaults ? { defaults } : {})}
        {...(template ? { template } : {})}
      />
    </PageTransition>
  );
}
