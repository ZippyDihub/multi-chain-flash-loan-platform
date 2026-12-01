import "server-only";
import type { Address } from "viem";
import { AppError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { serialize } from "@/lib/serialize";
import { getSupabaseAdminClient, type UserClient } from "@/lib/supabase/server";
import { buildGasEstimate, evaluateRoute, quoteFixedRoute, type RouteEvaluation } from "@/services/arbitrage/engine";
import { buildCallParams, getReceiverStatus, simulateOnChain } from "@/services/executions/receiver";
import { requireVerifiedToken } from "@/services/tokens";
import type { Json, SimulationOutcome, StrategySimulationRow } from "@/types/database";
import { getStrategy, isWalletLinked, strategyToRoute } from "./index";

export interface SimulationResult {
  method: "quote" | "eth_call";
  outcome: SimulationOutcome;
  evaluation: RouteEvaluation | null;
  onChain: { status: "simulated"; profit: bigint; gasUnits: bigint } | { status: "reverted"; reason: string; errorName?: string } | { status: "skipped"; reason: string };
  error?: string;
}

/**
 * Simulates a saved strategy:
 *  1. Live quotes for both legs at one block + Aave premium + liquidity + gas model.
 *  2. If the receiver contract is deployed and a linked wallet is supplied,
 *     an eth_call/eth_estimateGas of executeArbitrage from that wallet.
 * The result is persisted server-side (users cannot write simulation rows).
 */
export async function simulateStrategy(
  supabase: UserClient,
  userId: string,
  strategyId: string,
  walletAddress?: Address,
): Promise<{ result: SimulationResult; record: StrategySimulationRow | null }> {
  const strategy = await getStrategy(supabase, strategyId);
  const route = strategyToRoute(strategy);
  if (walletAddress && !(await isWalletLinked(supabase, walletAddress))) {
    throw new AppError("FORBIDDEN", "This wallet is not linked to your account. Link it in Settings first.");
  }

  let result: SimulationResult;
  try {
    const { ctx, evaluation } = await quoteFixedRoute(route);
    result = { method: "quote", outcome: evaluation.breakdown.verdict === "profitable" ? "profitable" : "unprofitable", evaluation, onChain: { status: "skipped", reason: "" } };
    if (evaluation.breakdown.verdict === "indeterminate") result.outcome = "unavailable";

    const receiver = await getReceiverStatus(route.chainId, ctx.dexes);
    if (receiver.status !== "ready") {
      result.onChain = { status: "skipped", reason: receiver.reason };
    } else if (!walletAddress) {
      result.onChain = { status: "skipped", reason: "Connect and link a wallet to run an on-chain simulation." };
    } else {
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 300);
      const sim = await simulateOnChain(route.chainId, receiver.address, walletAddress, buildCallParams(evaluation, route.minProfit, deadline));
      result.method = "eth_call";
      if (sim.ok) {
        // Re-evaluate with the real gas estimate.
        const gas = buildGasEstimate(ctx, sim.gasUnits, "eth_estimateGas");
        const intermediate = await requireVerifiedToken(route.chainId, route.intermediate);
        result.evaluation = evaluateRoute(ctx, intermediate, evaluation.leg1, evaluation.leg2, {
          slippageBps: route.slippageBps,
          minProfit: route.minProfit,
          blockNumber: evaluation.blockNumber,
          quotedAt: evaluation.quotedAt,
          gas,
        });
        result.onChain = { status: "simulated", profit: sim.profit, gasUnits: sim.gasUnits };
        const v = result.evaluation.breakdown.verdict;
        result.outcome = v === "profitable" ? "profitable" : v === "indeterminate" ? "unavailable" : "unprofitable";
      } else {
        result.onChain = { status: "reverted", reason: sim.reason, ...(sim.errorName ? { errorName: sim.errorName } : {}) };
        result.outcome = "unprofitable";
      }
    }
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    const outcome: SimulationOutcome = e.code === "UNAVAILABLE" || e.code === "NOT_CONFIGURED" ? "unavailable" : "error";
    result = { method: "quote", outcome, evaluation: null, onChain: { status: "skipped", reason: e.message }, error: e.message };
  }

  const admin = getSupabaseAdminClient();
  let record: StrategySimulationRow | null = null;
  if (admin) {
    const net = result.evaluation?.breakdown.netProfit;
    const { data, error } = await admin
      .from("strategy_simulations")
      .insert({
        strategy_id: strategy.id,
        user_id: userId,
        chain_id: strategy.chain_id,
        block_number: result.evaluation ? result.evaluation.blockNumber.toString() : null,
        outcome: result.outcome,
        method: result.method,
        net_profit_raw: net === null || net === undefined ? null : net.toString(),
        result: serialize(result) as unknown as Json,
      })
      .select("*")
      .single();
    if (error) logger.warn("failed to persist simulation", { strategyId, code: error.code });
    else record = data;
  }
  return { result, record };
}
