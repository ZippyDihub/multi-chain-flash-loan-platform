import "server-only";
import { CHAINS, isSupportedChainId, type SupportedChainId } from "@/config/chains";
import { getDex, type DexId } from "@/config/dex";
import { findTokenBySymbol } from "@/config/tokens";
import { formatFeeTier, parseAmountInput } from "@/lib/calculations/format";
import { logger } from "@/lib/logger";
import type { UserClient } from "@/lib/supabase/server";
import type { StrategyTemplateRow, StrategyTemplateVariantRow } from "@/types/database";
import type { ResolvedTemplate, TemplateVariant } from "@/types/templates";

function legLabel(chainId: SupportedChainId, dexId: string, fee: number): string | null {
  const dex = getDex(chainId, dexId);
  if (!dex) return null;
  if (dex.kind === "v3") return dex.feeTiers.includes(fee) ? `${dex.name} ${formatFeeTier(fee)}` : null;
  return fee === 0 ? `${dex.name} (${formatFeeTier(dex.lpFee)} fixed)` : null;
}

/**
 * Resolves a variant against the reviewed configuration for its network:
 * token symbols → verified addresses/decimals, DEX + fee tier must exist there,
 * amounts must be representable in the token's decimals. Anything that does not
 * match returns a reason and the variant is hidden (never guessed).
 */
function resolveVariant(t: StrategyTemplateRow, v: StrategyTemplateVariantRow): TemplateVariant | string {
  if (!isSupportedChainId(v.chain_id)) return "unsupported network";
  const chainId = v.chain_id;
  const asset = findTokenBySymbol(chainId, v.asset_symbol);
  const inter = findTokenBySymbol(chainId, v.intermediate_symbol);
  if (!asset) return `unknown asset ${v.asset_symbol}`;
  if (!inter) return `unknown intermediate ${v.intermediate_symbol}`;
  const leg1Label = legLabel(chainId, v.leg1_dex, v.leg1_fee);
  const leg2Label = legLabel(chainId, v.leg2_dex, v.leg2_fee);
  if (!leg1Label) return `leg 1 ${v.leg1_dex}:${v.leg1_fee} not available`;
  if (!leg2Label) return `leg 2 ${v.leg2_dex}:${v.leg2_fee} not available`;
  const amount = parseAmountInput(v.amount, asset.decimals);
  const minProfit = parseAmountInput(v.min_profit, asset.decimals);
  if (!amount) return "invalid amount";
  if (minProfit === null) return "invalid min_profit";
  return {
    chainId,
    assetSymbol: asset.symbol,
    intermediateSymbol: inter.symbol,
    amount: v.amount,
    minProfit: v.min_profit,
    slippageBps: v.slippage_bps,
    leg1Label,
    leg2Label,
    note: v.note,
    defaults: {
      name: `${t.name} · ${CHAINS[chainId].shortName}`.slice(0, 80),
      description: t.summary,
      chainId,
      assetAddress: asset.address,
      intermediateAddress: inter.address,
      amount: v.amount,
      leg1: { dex: v.leg1_dex as DexId, fee: v.leg1_fee },
      leg2: { dex: v.leg2_dex as DexId, fee: v.leg2_fee },
      slippageBps: v.slippage_bps,
      minProfit: v.min_profit,
    },
  };
}

const CHAIN_ORDER: SupportedChainId[] = [137, 1, 56, 42161];

export async function listTemplates(supabase: UserClient): Promise<ResolvedTemplate[]> {
  const [templates, variants] = await Promise.all([
    supabase.from("strategy_templates").select("*").eq("active", true).order("sort_order", { ascending: true }),
    supabase.from("strategy_template_variants").select("*"),
  ]);
  if (templates.error || variants.error) {
    // Tables missing (supabase.sql not re-run yet) or a transient error: show no templates, never fake ones.
    logger.warn("loading strategy templates failed", { code: templates.error?.code ?? variants.error?.code });
    return [];
  }
  const out: ResolvedTemplate[] = [];
  for (const t of templates.data) {
    const resolved: TemplateVariant[] = [];
    for (const v of variants.data.filter((x) => x.template_id === t.id)) {
      const r = resolveVariant(t, v);
      if (typeof r === "string") logger.warn("hiding template variant that does not match the app config", { template: t.id, chainId: v.chain_id, reason: r });
      else resolved.push(r);
    }
    resolved.sort((a, b) => CHAIN_ORDER.indexOf(a.chainId) - CHAIN_ORDER.indexOf(b.chainId));
    if (resolved.length) {
      out.push({ id: t.id, name: t.name, summary: t.summary, rationale: t.rationale, category: t.category, riskLevel: t.risk_level, variants: resolved });
    }
  }
  return out;
}

export async function getTemplate(supabase: UserClient, id: string): Promise<ResolvedTemplate | null> {
  if (!/^[a-z0-9-]{3,64}$/.test(id)) return null;
  return (await listTemplates(supabase)).find((t) => t.id === id) ?? null;
}
