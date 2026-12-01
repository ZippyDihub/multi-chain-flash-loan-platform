import "server-only";
import { getAddress, type Address } from "viem";
import { z } from "zod";
import type { SupportedChainId } from "@/config/chains";
import { getDex } from "@/config/dex";
import { findToken } from "@/config/tokens";
import { AppError } from "@/lib/api/errors";
import { parseAmountInput } from "@/lib/calculations/format";
import type { UserClient } from "@/lib/supabase/server";
import { strategyInputSchema } from "@/lib/validation/schemas";
import type { StrategyRow, StrategySimulationRow } from "@/types/database";

type ParsedStrategyInput = z.output<typeof strategyInputSchema>;

/** Validates a strategy against the reviewed config and converts amounts to base units. */
export function toStrategyRecord(input: ParsedStrategyInput) {
  const chainId = input.chainId;
  const asset = findToken(chainId, input.assetAddress);
  const intermediate = findToken(chainId, input.intermediateAddress);
  if (!asset) throw new AppError("VALIDATION_FAILED", "Borrowed asset is not supported on this network.");
  if (!intermediate) throw new AppError("VALIDATION_FAILED", "Intermediate token is not supported on this network.");

  for (const [label, leg] of [["Leg 1", input.leg1], ["Leg 2", input.leg2]] as const) {
    const dex = getDex(chainId, leg.dex);
    if (!dex) throw new AppError("VALIDATION_FAILED", `${label}: DEX not available on this network.`);
    if (dex.kind === "v3" && !dex.feeTiers.includes(leg.fee)) throw new AppError("VALIDATION_FAILED", `${label}: unsupported fee tier.`);
    if (dex.kind === "v2" && leg.fee !== 0) throw new AppError("VALIDATION_FAILED", `${label}: V2 pools take no fee tier (use 0).`);
  }
  const amount = parseAmountInput(input.amount, asset.decimals);
  if (amount === null || amount === 0n) throw new AppError("VALIDATION_FAILED", `Amount must be a positive number with at most ${asset.decimals} decimals.`);
  const minProfit = parseAmountInput(input.minProfit, asset.decimals);
  if (minProfit === null) throw new AppError("VALIDATION_FAILED", `Minimum profit must have at most ${asset.decimals} decimals.`);

  return {
    name: input.name,
    description: input.description ?? null,
    chain_id: chainId,
    asset_address: asset.address.toLowerCase(),
    asset_symbol: asset.symbol,
    asset_decimals: asset.decimals,
    intermediate_address: intermediate.address.toLowerCase(),
    intermediate_symbol: intermediate.symbol,
    intermediate_decimals: intermediate.decimals,
    amount_raw: amount.toString(),
    leg1_dex: input.leg1.dex,
    leg1_fee: input.leg1.fee,
    leg2_dex: input.leg2.dex,
    leg2_fee: input.leg2.fee,
    slippage_bps: input.slippageBps,
    min_profit_raw: minProfit.toString(),
  };
}

function dbError(e: { message: string; code?: string } | null, context: string): never {
  throw new AppError("INTERNAL", `${context} failed${e?.code ? ` (${e.code})` : ""}.`);
}

export type StrategyWithSimulation = StrategyRow & { last_simulation: StrategySimulationRow | null };

export async function listStrategies(supabase: UserClient, opts: { includeArchived?: boolean } = {}): Promise<StrategyWithSimulation[]> {
  let q = supabase.from("saved_strategies").select("*").order("updated_at", { ascending: false }).limit(200);
  if (!opts.includeArchived) q = q.eq("archived", false);
  const { data, error } = await q;
  if (error) dbError(error, "Loading strategies");
  const ids = data.map((s) => s.id);
  const latest = new Map<string, StrategySimulationRow>();
  if (ids.length) {
    const { data: sims, error: simErr } = await supabase
      .from("strategy_simulations")
      .select("*")
      .in("strategy_id", ids)
      .order("created_at", { ascending: false })
      .limit(500);
    if (simErr) dbError(simErr, "Loading simulations");
    for (const s of sims) if (!latest.has(s.strategy_id)) latest.set(s.strategy_id, s);
  }
  return data.map((s) => ({ ...s, last_simulation: latest.get(s.id) ?? null }));
}

export async function getStrategy(supabase: UserClient, id: string): Promise<StrategyRow> {
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND", "Strategy not found.");
  const { data, error } = await supabase.from("saved_strategies").select("*").eq("id", id).maybeSingle();
  if (error) dbError(error, "Loading strategy");
  if (!data) throw new AppError("NOT_FOUND", "Strategy not found.");
  return data;
}

export async function getStrategySimulations(supabase: UserClient, id: string, limit = 10) {
  const { data, error } = await supabase
    .from("strategy_simulations")
    .select("*")
    .eq("strategy_id", id)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) dbError(error, "Loading simulations");
  return data;
}

export async function createStrategy(supabase: UserClient, userId: string, input: ParsedStrategyInput): Promise<StrategyRow> {
  const record = toStrategyRecord(input);
  const { data, error } = await supabase.from("saved_strategies").insert({ ...record, user_id: userId }).select("*").single();
  if (error) dbError(error, "Saving strategy");
  return data;
}

export async function updateStrategy(supabase: UserClient, id: string, input: ParsedStrategyInput): Promise<StrategyRow> {
  await getStrategy(supabase, id);
  const record = toStrategyRecord(input);
  const { data, error } = await supabase.from("saved_strategies").update(record).eq("id", id).select("*").single();
  if (error) dbError(error, "Updating strategy");
  return data;
}

export async function setArchived(supabase: UserClient, id: string, archived: boolean): Promise<StrategyRow> {
  await getStrategy(supabase, id);
  const { data, error } = await supabase.from("saved_strategies").update({ archived }).eq("id", id).select("*").single();
  if (error) dbError(error, "Updating strategy");
  return data;
}

export async function deleteStrategy(supabase: UserClient, id: string): Promise<void> {
  await getStrategy(supabase, id);
  const { error } = await supabase.from("saved_strategies").delete().eq("id", id);
  if (error) dbError(error, "Deleting strategy");
}

export async function duplicateStrategy(supabase: UserClient, userId: string, id: string): Promise<StrategyRow> {
  const s = await getStrategy(supabase, id);
  const { id: _id, created_at: _c, updated_at: _u, user_id: _uid, ...rest } = s;
  const name = `${s.name} (copy)`.slice(0, 80);
  const { data, error } = await supabase.from("saved_strategies").insert({ ...rest, name, archived: false, user_id: userId }).select("*").single();
  if (error) dbError(error, "Duplicating strategy");
  return data;
}

/** Strategy row → fixed-route params for the arbitrage engine. */
export function strategyToRoute(s: StrategyRow) {
  return {
    chainId: s.chain_id as SupportedChainId,
    asset: getAddress(s.asset_address) as Address,
    intermediate: getAddress(s.intermediate_address) as Address,
    amount: BigInt(s.amount_raw),
    leg1: { dex: s.leg1_dex, fee: s.leg1_fee },
    leg2: { dex: s.leg2_dex, fee: s.leg2_fee },
    slippageBps: s.slippage_bps,
    minProfit: BigInt(s.min_profit_raw),
  };
}

/** Converts a strategy row back into the form-input shape (for editing). */
export function strategyToInput(s: StrategyRow, formatter: (raw: string, decimals: number) => string) {
  return {
    name: s.name,
    description: s.description ?? "",
    chainId: s.chain_id,
    assetAddress: getAddress(s.asset_address),
    intermediateAddress: getAddress(s.intermediate_address),
    amount: formatter(s.amount_raw, s.asset_decimals),
    leg1: { dex: s.leg1_dex, fee: s.leg1_fee },
    leg2: { dex: s.leg2_dex, fee: s.leg2_fee },
    slippageBps: s.slippage_bps,
    minProfit: formatter(s.min_profit_raw, s.asset_decimals),
  };
}

export async function isWalletLinked(supabase: UserClient, address: string): Promise<boolean> {
  const { data, error } = await supabase.from("wallet_links").select("id").eq("address", address.toLowerCase()).maybeSingle();
  if (error) dbError(error, "Checking wallet link");
  return Boolean(data);
}
