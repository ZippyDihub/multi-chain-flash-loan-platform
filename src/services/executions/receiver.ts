import "server-only";
import { BaseError, ContractFunctionRevertedError, isAddressEqual, type Address } from "viem";
import { CHAINS, type SupportedChainId } from "@/config/chains";
import { ROUTER_KIND, type DexDeployment } from "@/config/dex";
import { AppError } from "@/lib/api/errors";
import { cached } from "@/lib/cache";
import { getReceiverConfig } from "@/lib/env.server";
import { flashForgeArbitrageAbi } from "@/lib/web3/abis";
import { getPublicClient, hasRpc, toRpcError } from "@/lib/web3/server-client";
import { getAaveStatus } from "@/services/flash-loans/aave";
import type { RouteEvaluation } from "@/services/arbitrage/engine";

export type ReceiverStatus =
  | { status: "ready"; chainId: SupportedChainId; address: Address; routers: { router: Address; approved: boolean }[]; checkedAt: string }
  | { status: "not_deployed" | "invalid" | "failed" | "paused" | "not_configured"; chainId: SupportedChainId; address?: Address; reason: string; checkedAt: string };

/**
 * Verifies the operator-deployed FlashForge receiver on a chain: bytecode
 * exists, it is bound to the verified Aave Pool, and it is not paused.
 */
export function getReceiverStatus(chainId: SupportedChainId, dexes: readonly DexDeployment[] = []): Promise<ReceiverStatus> {
  const checkedAt = new Date().toISOString();
  const cfg = getReceiverConfig(chainId);
  if (cfg.status === "missing") {
    return Promise.resolve({ status: "not_deployed", chainId, reason: `No receiver contract configured (${CHAINS[chainId].receiverEnvVar}).`, checkedAt });
  }
  if (cfg.status === "invalid") {
    return Promise.resolve({ status: "invalid", chainId, reason: `${CHAINS[chainId].receiverEnvVar} is not a valid address.`, checkedAt });
  }
  if (!hasRpc(chainId)) return Promise.resolve({ status: "not_configured", chainId, address: cfg.address, reason: "RPC endpoint not configured.", checkedAt });

  return cached(`receiver:${chainId}:${dexes.map((d) => d.router).join(",")}`, 60_000, async (): Promise<ReceiverStatus> => {
    const client = getPublicClient(chainId);
    const address = cfg.address;
    try {
      const code = await client.getCode({ address });
      if (!code || code === "0x") return { status: "failed", chainId, address, reason: "No contract bytecode at the configured receiver address.", checkedAt };
      const aave = await getAaveStatus(chainId);
      if (aave.status !== "verified") return { status: "failed", chainId, address, reason: `Aave V3 unavailable: ${aave.reason}`, checkedAt };
      const [pool, paused, ...kinds] = await Promise.all([
        client.readContract({ address, abi: flashForgeArbitrageAbi, functionName: "POOL" }),
        client.readContract({ address, abi: flashForgeArbitrageAbi, functionName: "paused" }),
        ...dexes.map((d) => client.readContract({ address, abi: flashForgeArbitrageAbi, functionName: "routerKind", args: [d.router] })),
      ]);
      if (!isAddressEqual(pool as Address, aave.pool)) return { status: "failed", chainId, address, reason: "Receiver is not bound to the verified Aave V3 Pool.", checkedAt };
      if (paused) return { status: "paused", chainId, address, reason: "Receiver contract is paused by its owner.", checkedAt };
      return {
        status: "ready",
        chainId,
        address,
        routers: dexes.map((d, i) => ({ router: d.router, approved: Number(kinds[i]) === ROUTER_KIND[d.kind] })),
        checkedAt,
      };
    } catch (e) {
      throw toRpcError(e, "Receiver verification failed");
    }
  });
}

export interface ArbitrageCallParams {
  asset: Address;
  amount: bigint;
  intermediate: Address;
  leg1: { router: Address; fee: number; minAmountOut: bigint };
  leg2: { router: Address; fee: number; minAmountOut: bigint };
  minProfit: bigint;
  deadline: bigint;
}

/** Builds contract call parameters from a server-side route evaluation (never from client input). */
export function buildCallParams(ev: RouteEvaluation, minProfit: bigint, deadline: bigint): ArbitrageCallParams {
  const atLeastOne = (v: bigint) => (v > 0n ? v : 1n);
  return {
    asset: ev.asset.address,
    amount: ev.breakdown.amount,
    intermediate: ev.intermediate.address,
    leg1: { router: ev.leg1.router, fee: ev.leg1.fee, minAmountOut: atLeastOne(ev.breakdown.leg1MinOut) },
    leg2: { router: ev.leg2.router, fee: ev.leg2.fee, minAmountOut: atLeastOne(ev.breakdown.leg2MinOut) },
    minProfit,
    deadline,
  };
}

export type OnChainSimulation =
  | { ok: true; profit: bigint; gasUnits: bigint; blockNumber: bigint }
  | { ok: false; reason: string; errorName?: string };

/**
 * Simulates executeArbitrage from the user's wallet via eth_call and
 * eth_estimateGas. A revert here means the transaction would fail on-chain at
 * the current state (e.g. InsufficientProfit) — no transaction is sent.
 */
export async function simulateOnChain(
  chainId: SupportedChainId,
  receiver: Address,
  from: Address,
  params: ArbitrageCallParams,
): Promise<OnChainSimulation> {
  const client = getPublicClient(chainId);
  try {
    const blockNumber = await client.getBlockNumber();
    const { result } = await client.simulateContract({
      address: receiver,
      abi: flashForgeArbitrageAbi,
      functionName: "executeArbitrage",
      args: [params],
      account: from,
      blockNumber,
    });
    const gasUnits = await client.estimateContractGas({
      address: receiver,
      abi: flashForgeArbitrageAbi,
      functionName: "executeArbitrage",
      args: [params],
      account: from,
    });
    return { ok: true, profit: result, gasUnits, blockNumber };
  } catch (e) {
    return describeRevert(e);
  }
}

const FRIENDLY: Record<string, string> = {
  InsufficientProfit: "Proceeds would not cover the flash-loan repayment plus the minimum profit.",
  InsufficientOutput: "A swap leg would return less than its minimum output (slippage limit).",
  RouterNotApproved: "A router in this route is not approved on the receiver contract.",
  TokenNotApproved: "A token in this route is not approved on the receiver contract.",
  DeadlineExpired: "The execution deadline has passed.",
  EnforcedPause: "The receiver contract is paused.",
  InvalidFee: "Invalid fee tier for the router kind.",
  InvalidAmount: "Invalid amount or minimum output.",
};

/** Plain-language explanations for common string reverts from DEX routers and token contracts. */
const STRING_REASONS: [RegExp, string][] = [
  [/too little received|insufficient_output_amount/i, "A swap would return less than its minimum output. At current prices the route cannot cover the flash-loan repayment plus your minimum profit (or the price moved beyond your slippage tolerance)."],
  [/^STF$|transfer_from_failed|transferfrom failed/i, "A token transfer into the router failed (allowance or balance). Check that the token and router are approved on the receiver contract."],
  [/transaction too old|expired/i, "The swap deadline passed before execution."],
];

export function describeRevert(e: unknown): { ok: false; reason: string; errorName?: string } {
  if (e instanceof BaseError) {
    const revert = e.walk((err) => err instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      // Error(string) / Panic(uint256): show the decoded reason, not the error type.
      const text =
        name === "Error" || name === "Panic" ? String(revert.data?.args?.[0] ?? revert.reason ?? "") : name ? "" : (revert.reason ?? "");
      if (text) {
        const friendly = STRING_REASONS.find(([re]) => re.test(text))?.[1];
        return { ok: false, errorName: text, reason: friendly ? `${friendly} (router said: "${text}")` : `Reverted: ${text}` };
      }
      if (name) return { ok: false, errorName: name, reason: FRIENDLY[name] ?? `Reverted with ${name}.` };
    }
    return { ok: false, reason: e.shortMessage.replace(/https?:\/\/\S+/g, "[rpc]") };
  }
  return { ok: false, reason: "Simulation failed for an unknown reason." };
}

export async function requireReadyReceiver(chainId: SupportedChainId, dexes: readonly DexDeployment[]) {
  const s = await getReceiverStatus(chainId, dexes);
  if (s.status !== "ready") throw new AppError("UNAVAILABLE", `Execution unavailable: ${s.reason}`);
  return s;
}
