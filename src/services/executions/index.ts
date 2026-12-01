import "server-only";
import {
  encodeFunctionData,
  getAddress,
  isAddressEqual,
  keccak256,
  parseEventLogs,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError,
  type Address,
  type Hex,
} from "viem";
import { z } from "zod";
import { CHAINS, type SupportedChainId } from "@/config/chains";
import { AppError } from "@/lib/api/errors";
import { formatAmount } from "@/lib/calculations/format";
import { logger } from "@/lib/logger";
import { serialize } from "@/lib/serialize";
import { getSupabaseAdminClient, type UserClient } from "@/lib/supabase/server";
import { flashForgeArbitrageAbi } from "@/lib/web3/abis";
import { getPublicClient } from "@/lib/web3/server-client";
import { quoteFixedRoute } from "@/services/arbitrage/engine";
import { getStrategy, isWalletLinked, strategyToRoute } from "@/services/strategies";
import type { ExecutionEventType, ExecutionRow, Json } from "@/types/database";
import { buildCallParams, describeRevert, requireReadyReceiver, simulateOnChain } from "./receiver";

const EXECUTION_TTL_SECONDS = 180;
/** A submitted tx that never appears on-chain within this window is marked failed (dropped). */
const DROPPED_AFTER_MS = 30 * 60_000;

function requireAdmin() {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new AppError("NOT_CONFIGURED", "SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is required to record verified executions.");
  }
  return admin;
}

async function addEvent(executionId: string, userId: string, type: ExecutionEventType, message: string, data?: unknown) {
  const admin = requireAdmin();
  const { error } = await admin
    .from("execution_events")
    .insert({ execution_id: executionId, user_id: userId, type, message, data: data === undefined ? null : (serialize(data) as Json) });
  if (error) logger.warn("failed to write execution event", { executionId, code: error.code });
}

async function getExecution(supabase: UserClient, id: string): Promise<ExecutionRow> {
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND", "Execution not found.");
  const { data, error } = await supabase.from("executions").select("*").eq("id", id).maybeSingle();
  if (error) throw new AppError("INTERNAL", "Loading execution failed.");
  if (!data) throw new AppError("NOT_FOUND", "Execution not found.");
  return data;
}

export async function getExecutionEvents(supabase: UserClient, id: string) {
  const { data, error } = await supabase.from("execution_events").select("*").eq("execution_id", id).order("created_at", { ascending: true });
  if (error) throw new AppError("INTERNAL", "Loading execution events failed.");
  return data;
}

export interface ListExecutionsQuery {
  chainId?: SupportedChainId;
  status?: ExecutionRow["status"];
  q?: string;
  limit: number;
}

export async function listExecutions(supabase: UserClient, query: ListExecutionsQuery): Promise<ExecutionRow[]> {
  let q = supabase.from("executions").select("*").order("created_at", { ascending: false }).limit(query.limit);
  if (query.chainId) q = q.eq("chain_id", query.chainId);
  if (query.status) q = q.eq("status", query.status);
  if (query.q) {
    if (/^0x[0-9a-fA-F]{64}$/.test(query.q)) q = q.eq("tx_hash", query.q.toLowerCase());
    else q = q.ilike("strategy_name", `%${query.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
  }
  const { data, error } = await q;
  if (error) throw new AppError("INTERNAL", "Loading executions failed.");
  return data;
}

/**
 * Prepares an execution: re-quotes server-side, verifies the receiver and
 * routers on-chain, simulates the exact call from the user's linked wallet,
 * and records a `prepared` execution. Returns unsigned transaction fields —
 * the user must still approve the transaction in their wallet.
 */
/**
 * Prepares an execution: re-quotes server-side, verifies the receiver and
 * routers on-chain, simulates the exact call from the user's linked wallet,
 * and records a `prepared` execution. Returns unsigned transaction fields —
 * the user must still approve the transaction in their wallet.
 *
 * `force`: the user explicitly chose to send even though the latest quote or the
 * on-chain simulation says the route cannot repay. Only these MARKET checks are
 * overridable — wallet link, receiver and router verification always apply, and
 * the on-chain safety floors (per-leg minimum outputs, minimum profit) are kept,
 * so such a transaction reverts on-chain and costs only gas; it can never
 * complete at a loss of the borrowed funds.
 */
export async function prepareExecution(supabase: UserClient, userId: string, strategyId: string, wallet: Address, opts: { force?: boolean } = {}) {
  const admin = requireAdmin();
  const strategy = await getStrategy(supabase, strategyId);
  if (!(await isWalletLinked(supabase, wallet))) {
    throw new AppError("FORBIDDEN", "This wallet is not linked to your account. Link it in Settings first.");
  }
  const route = strategyToRoute(strategy);
  const { ctx, evaluation } = await quoteFixedRoute(route);
  const receiver = await requireReadyReceiver(route.chainId, ctx.dexes);
  for (const leg of [evaluation.leg1, evaluation.leg2]) {
    const r = receiver.routers.find((x) => isAddressEqual(x.router, leg.router));
    if (!r?.approved) throw new AppError("UNAVAILABLE", `${leg.dexName} router is not approved on the receiver contract.`);
  }

  const b = evaluation.breakdown;
  const sym = evaluation.asset.symbol;
  const fmt = (v: bigint) => `${formatAmount(v, evaluation.asset.decimals)} ${sym}`;
  const gasHint = evaluation.gas.gasCostWei.available ? ` Sending anyway costs about ${formatAmount(BigInt(evaluation.gas.gasCostWei.value), 18, 4)} ${CHAINS[route.chainId].nativeSymbol} in gas.` : "";
  if (b.wouldRevert && !opts.force) {
    // The fresh quote already shows the route cannot repay; skip the (certain-to-revert) eth_call.
    throw new AppError(
      "UNAVAILABLE",
      `Not executable at current prices: leg 2 would return ${fmt(b.leg2Out)}, but repaying the loan + Aave premium (${fmt(b.repayment)}) plus your minimum profit (${fmt(b.minProfit)}) needs ${fmt(b.repayment + b.minProfit)} — short by ${fmt(b.repayment + b.minProfit - b.leg2Out)}. Nothing was sent.`,
      { errorName: "UnprofitableAtQuote", canForce: true, expectedOutcome: "revert", gasHint: gasHint.trim() },
    );
  }

  const deadline = BigInt(Math.floor(Date.now() / 1000) + EXECUTION_TTL_SECONDS);
  const params = buildCallParams(evaluation, route.minProfit, deadline);
  const sim = await simulateOnChain(route.chainId, receiver.address, wallet, params);
  if (!sim.ok && !opts.force) {
    throw new AppError("UNAVAILABLE", `On-chain simulation reverted: ${sim.reason}`, {
      errorName: sim.errorName,
      canForce: true,
      expectedOutcome: "revert",
      gasHint: gasHint.trim(),
    });
  }
  const forced = !sim.ok;

  const data = encodeFunctionData({ abi: flashForgeArbitrageAbi, functionName: "executeArbitrage", args: [params] });
  // eth_estimateGas is impossible for a reverting call: use the route's gas model with headroom.
  const modeled = (evaluation.gas.gasUnits * 150n) / 100n;
  const gasLimit = sim.ok ? (sim.gasUnits * 125n) / 100n : modeled > 600_000n ? modeled : 600_000n;

  const estimate = serialize({
    evaluation,
    simulation: sim.ok ? { profit: sim.profit, gasUnits: sim.gasUnits, blockNumber: sim.blockNumber } : null,
    forced,
    ...(forced ? { forcedReason: sim.reason, expectedOutcome: "revert" } : {}),
    params,
    gasLimit,
  });
  const { data: row, error } = await admin
    .from("executions")
    .insert({
      user_id: userId,
      strategy_id: strategy.id,
      strategy_name: strategy.name,
      chain_id: strategy.chain_id,
      receiver_address: receiver.address.toLowerCase(),
      wallet_address: wallet.toLowerCase(),
      status: "prepared",
      calldata_hash: keccak256(data),
      asset_address: strategy.asset_address,
      asset_symbol: strategy.asset_symbol,
      asset_decimals: strategy.asset_decimals,
      intermediate_symbol: strategy.intermediate_symbol,
      amount_raw: strategy.amount_raw,
      estimated_net_profit_raw: evaluation.breakdown.netProfit?.toString() ?? null,
      strategy_snapshot: serialize(route) as unknown as Json,
      estimate: estimate as unknown as Json,
      expires_at: new Date(Number(deadline) * 1000).toISOString(),
    })
    .select("*")
    .single();
  if (error) throw new AppError("INTERNAL", "Recording the prepared execution failed.");
  if (sim.ok) {
    await addEvent(row.id, userId, "prepared", "Execution prepared and simulated successfully via eth_call.", {
      simulatedProfit: sim.profit,
      gasUnits: sim.gasUnits,
      block: sim.blockNumber,
    });
  } else {
    await addEvent(
      row.id,
      userId,
      "prepared",
      `Prepared at the user's explicit request despite a failing simulation — expected to revert on-chain (gas only). Simulation said: ${sim.reason}`,
      { forced: true, errorName: sim.errorName, gasLimit },
    );
  }

  return {
    execution: row,
    evaluation,
    forced,
    transaction: { chainId: route.chainId, to: receiver.address, data, gas: gasLimit, value: 0n },
  };
}

/**
 * Records a wallet-submitted transaction after verifying, on-chain, that the
 * hash refers to the exact prepared call (same sender, receiver and calldata).
 */
export async function submitExecution(supabase: UserClient, userId: string, id: string, txHash: Hex) {
  const admin = requireAdmin();
  const ex = await getExecution(supabase, id);
  // "expired" is accepted too: a transaction signed before the deadline may only reach
  // this endpoint after the record was marked expired (RPC propagation retries). The
  // on-chain checks below still require the exact prepared call; if it was mined after
  // the deadline the contract reverts and the receipt marks it "reverted".
  if (ex.status !== "prepared" && ex.status !== "expired") throw new AppError("CONFLICT", `Execution is already ${ex.status}.`);
  const client = getPublicClient(ex.chain_id as SupportedChainId);

  let tx;
  try {
    tx = await client.getTransaction({ hash: txHash });
  } catch (e) {
    if (e instanceof TransactionNotFoundError) {
      throw new AppError("UNAVAILABLE", "Transaction is not yet visible to the RPC node. Retrying shortly.", { retry: true });
    }
    throw new AppError("RPC_ERROR", "Could not fetch the transaction.");
  }
  if (!tx.to || !isAddressEqual(tx.to, getAddress(ex.receiver_address))) throw new AppError("VALIDATION_FAILED", "Transaction was not sent to the FlashForge receiver.");
  if (!isAddressEqual(tx.from, getAddress(ex.wallet_address))) throw new AppError("VALIDATION_FAILED", "Transaction sender does not match the prepared wallet.");
  if (keccak256(tx.input) !== ex.calldata_hash) throw new AppError("VALIDATION_FAILED", "Transaction calldata does not match the prepared execution.");
  if (tx.chainId !== undefined && tx.chainId !== ex.chain_id) throw new AppError("VALIDATION_FAILED", "Transaction chain does not match.");

  const { error } = await admin
    .from("executions")
    .update({ status: "submitted", tx_hash: txHash, submitted_at: new Date().toISOString(), finalized_at: null })
    .eq("id", ex.id)
    .in("status", ["prepared", "expired"]);
  if (error) {
    if (error.code === "23505") throw new AppError("CONFLICT", "This transaction hash is already recorded.");
    throw new AppError("INTERNAL", "Recording the submission failed.");
  }
  await addEvent(ex.id, userId, "submitted", "Transaction found on-chain and matched the prepared call. Awaiting receipt.", { txHash });
  return refreshExecution(supabase, ex.id);
}

/**
 * Advances an execution's status from verified chain data only:
 *  prepared → expired (deadline passed, nothing submitted)
 *  submitted → confirmed | reverted (receipt) | failed (dropped)
 */
export async function refreshExecution(supabase: UserClient, id: string): Promise<ExecutionRow> {
  const ex = await getExecution(supabase, id);
  const admin = getSupabaseAdminClient();
  if (!admin) return ex;

  if (ex.status === "prepared") {
    if (new Date(ex.expires_at).getTime() < Date.now()) {
      await admin.from("executions").update({ status: "expired", finalized_at: new Date().toISOString() }).eq("id", ex.id).eq("status", "prepared");
      await addEvent(ex.id, ex.user_id, "expired", "Prepared execution expired before a transaction was submitted.");
      return getExecution(supabase, id);
    }
    return ex;
  }
  if (ex.status !== "submitted" || !ex.tx_hash) return ex;

  const chainId = ex.chain_id as SupportedChainId;
  const client = getPublicClient(chainId);
  const hash = ex.tx_hash as Hex;
  let receipt;
  try {
    receipt = await client.getTransactionReceipt({ hash });
  } catch (e) {
    if (!(e instanceof TransactionReceiptNotFoundError)) {
      logger.warn("receipt lookup failed", { id, error: e });
      return ex;
    }
    const age = Date.now() - new Date(ex.submitted_at ?? ex.created_at).getTime();
    if (age > DROPPED_AFTER_MS) {
      const stillKnown = await client.getTransaction({ hash }).then(() => true, () => false);
      if (!stillKnown) {
        await admin.from("executions").update({ status: "failed", failure_reason: "Transaction was dropped from the mempool.", finalized_at: new Date().toISOString() }).eq("id", ex.id).eq("status", "submitted");
        await addEvent(ex.id, ex.user_id, "failed", "Transaction no longer known to the node (dropped or replaced).");
        return getExecution(supabase, id);
      }
    }
    return ex;
  }

  const gasCost = receipt.gasUsed * receipt.effectiveGasPrice;
  const common = {
    block_number: receipt.blockNumber.toString(),
    gas_used: receipt.gasUsed.toString(),
    effective_gas_price: receipt.effectiveGasPrice.toString(),
    gas_cost_wei: gasCost.toString(),
    finalized_at: new Date().toISOString(),
  };

  if (receipt.status === "success") {
    const logs = parseEventLogs({
      abi: flashForgeArbitrageAbi,
      eventName: "ArbitrageExecuted",
      logs: receipt.logs.filter((l) => isAddressEqual(l.address, getAddress(ex.receiver_address))),
    });
    const evt = logs[0];
    await admin
      .from("executions")
      .update({ ...common, status: "confirmed", realized_profit_raw: evt ? evt.args.profit.toString() : null })
      .eq("id", ex.id)
      .eq("status", "submitted");
    await addEvent(
      ex.id,
      ex.user_id,
      "confirmed",
      evt ? "Receipt confirmed. ArbitrageExecuted event decoded from the receiver." : "Receipt confirmed, but no ArbitrageExecuted event was found.",
      evt ? { block: receipt.blockNumber, gasUsed: receipt.gasUsed, ...evt.args } : { block: receipt.blockNumber },
    );
  } else {
    // Best-effort reason: replay the call against the parent block's state.
    let reason = "Transaction reverted on-chain.";
    try {
      const tx = await client.getTransaction({ hash });
      await client.call({ account: tx.from, to: tx.to!, data: tx.input, blockNumber: receipt.blockNumber - 1n });
    } catch (e) {
      const d = describeRevert(e);
      reason = `Transaction reverted. Replay at block ${receipt.blockNumber - 1n} suggests: ${d.reason}`;
    }
    await admin.from("executions").update({ ...common, status: "reverted", failure_reason: reason }).eq("id", ex.id).eq("status", "submitted");
    await addEvent(ex.id, ex.user_id, "reverted", reason, { block: receipt.blockNumber, gasUsed: receipt.gasUsed });
  }
  return getExecution(supabase, id);
}

/**
 * Brings pending rows in a list up to date from chain data (receipts / expiry),
 * so list views do not show a stale "submitted" status. Capped per call to keep
 * list requests cheap; the detail page refreshes individually.
 */
export async function refreshPending(supabase: UserClient, rows: ExecutionRow[], max = 5): Promise<ExecutionRow[]> {
  const pending = rows.filter((r) => r.status === "submitted" || r.status === "prepared").slice(0, max);
  if (!pending.length) return rows;
  const updated = await Promise.all(pending.map((r) => refreshExecution(supabase, r.id).catch(() => r)));
  const byId = new Map(updated.map((r) => [r.id, r]));
  return rows.map((r) => byId.get(r.id) ?? r);
}
