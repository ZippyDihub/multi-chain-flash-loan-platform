import "server-only";
import { isAddressEqual, type Address } from "viem";
import type { SupportedChainId } from "@/config/chains";
import { AAVE_V3 } from "@/config/protocols/aave";
import { AppError } from "@/lib/api/errors";
import { cached } from "@/lib/cache";
import { aavePoolAbi, aavePoolAddressesProviderAbi, erc20Abi } from "@/lib/web3/abis";
import { getPublicClient, hasRpc, toRpcError } from "@/lib/web3/server-client";
import { getVerifiedTokens } from "@/services/tokens";

export type ProviderStatus =
  | {
      status: "verified";
      chainId: SupportedChainId;
      provider: "aave-v3";
      pool: Address;
      poolAddressesProvider: Address;
      premiumBps: bigint;
      source: string;
      checkedAt: string;
    }
  | {
      status: "unsupported" | "not_configured" | "failed";
      chainId: SupportedChainId;
      provider: "aave-v3";
      reason: string;
      checkedAt: string;
    };

/**
 * Verifies the Aave V3 deployment on a chain:
 *  1. PoolAddressesProvider has bytecode,
 *  2. provider.getPool() equals the address-book Pool,
 *  3. Pool has bytecode, and
 *  4. reads the live FLASHLOAN_PREMIUM_TOTAL.
 */
export function getAaveStatus(chainId: SupportedChainId): Promise<ProviderStatus> {
  const checkedAt = () => new Date().toISOString();
  const cfg = AAVE_V3[chainId];
  if (!cfg) {
    return Promise.resolve({ status: "unsupported", chainId, provider: "aave-v3", reason: "Aave V3 is not deployed on this network.", checkedAt: checkedAt() });
  }
  if (!hasRpc(chainId)) {
    return Promise.resolve({ status: "not_configured", chainId, provider: "aave-v3", reason: "RPC endpoint not configured.", checkedAt: checkedAt() });
  }
  return cached(`aave:${chainId}`, 5 * 60_000, async (): Promise<ProviderStatus> => {
    const client = getPublicClient(chainId);
    try {
      const [providerCode, pool] = await Promise.all([
        client.getCode({ address: cfg.poolAddressesProvider }),
        client.readContract({ address: cfg.poolAddressesProvider, abi: aavePoolAddressesProviderAbi, functionName: "getPool" }),
      ]);
      if (!providerCode || providerCode === "0x") {
        return { status: "failed", chainId, provider: "aave-v3", reason: "PoolAddressesProvider has no bytecode.", checkedAt: checkedAt() };
      }
      if (!isAddressEqual(pool, cfg.pool)) {
        return { status: "failed", chainId, provider: "aave-v3", reason: "provider.getPool() does not match the trusted address book.", checkedAt: checkedAt() };
      }
      const [poolCode, premium] = await Promise.all([
        client.getCode({ address: pool }),
        client.readContract({ address: pool, abi: aavePoolAbi, functionName: "FLASHLOAN_PREMIUM_TOTAL" }),
      ]);
      if (!poolCode || poolCode === "0x") {
        return { status: "failed", chainId, provider: "aave-v3", reason: "Pool has no bytecode.", checkedAt: checkedAt() };
      }
      return {
        status: "verified",
        chainId,
        provider: "aave-v3",
        pool,
        poolAddressesProvider: cfg.poolAddressesProvider,
        premiumBps: BigInt(premium),
        source: cfg.source,
        checkedAt: checkedAt(),
      };
    } catch (e) {
      // Not cached as a success: errors thrown out of `cached` are not stored.
      throw toRpcError(e, "Aave V3 verification failed");
    }
  });
}

export async function requireVerifiedAave(chainId: SupportedChainId) {
  const s = await getAaveStatus(chainId);
  if (s.status !== "verified") throw new AppError(s.status === "not_configured" ? "NOT_CONFIGURED" : "UNAVAILABLE", `Aave V3 unavailable: ${s.reason}`);
  return s;
}

export interface FlashLoanAsset {
  chainId: SupportedChainId;
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  isReserve: boolean;
  active: boolean;
  frozen: boolean;
  paused: boolean;
  flashLoanEnabled: boolean;
  /** Underlying balance held by the reserve's aToken (base units). */
  availableLiquidity: bigint | null;
  aToken: Address | null;
  eligible: boolean;
  reason?: string;
}

const bit = (cfg: bigint, n: bigint) => ((cfg >> n) & 1n) === 1n;

/**
 * Live flash-loan eligibility and liquidity for every curated token on a chain.
 * Eligibility mirrors Aave's `validateFlashloanSimple`: reserve must be active,
 * not paused, and flash-loan enabled. (Frozen reserves can still be flash-loaned.)
 */
export function getFlashLoanAssets(chainId: SupportedChainId): Promise<FlashLoanAsset[]> {
  return cached(`aave-assets:${chainId}`, 30_000, async () => {
    const status = await requireVerifiedAave(chainId);
    const client = getPublicClient(chainId);
    const tokens = await getVerifiedTokens(chainId);
    try {
      const reserves = await client.readContract({ address: status.pool, abi: aavePoolAbi, functionName: "getReservesList" });
      const isReserve = (a: Address) => reserves.some((r) => isAddressEqual(r, a));
      const reserveTokens = tokens.filter((t) => isReserve(t.address));
      const data = await client.multicall({
        contracts: reserveTokens.map((t) => ({
          address: status.pool,
          abi: aavePoolAbi,
          functionName: "getReserveData" as const,
          args: [t.address] as const,
        })),
        allowFailure: true,
      });
      const aTokens = data.map((d) => (d.status === "success" ? d.result.aTokenAddress : null));
      const balances = await client.multicall({
        contracts: reserveTokens.map((t, i) => ({
          address: t.address,
          abi: erc20Abi,
          functionName: "balanceOf" as const,
          args: [aTokens[i] ?? "0x0000000000000000000000000000000000000000"] as const,
        })),
        allowFailure: true,
      });

      return tokens.map((t): FlashLoanAsset => {
        const base = { chainId, address: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals };
        const idx = reserveTokens.findIndex((r) => r.address === t.address);
        if (!t.verified) {
          return { ...base, isReserve: idx >= 0, active: false, frozen: false, paused: false, flashLoanEnabled: false, availableLiquidity: null, aToken: null, eligible: false, reason: `Token verification failed: ${t.issue}` };
        }
        if (idx < 0) {
          return { ...base, isReserve: false, active: false, frozen: false, paused: false, flashLoanEnabled: false, availableLiquidity: null, aToken: null, eligible: false, reason: "Not an Aave V3 reserve on this network." };
        }
        const d = data[idx]!;
        const bal = balances[idx]!;
        if (d.status !== "success") {
          return { ...base, isReserve: true, active: false, frozen: false, paused: false, flashLoanEnabled: false, availableLiquidity: null, aToken: null, eligible: false, reason: "Reserve data unavailable." };
        }
        const cfg = d.result.configuration.data;
        const active = bit(cfg, 56n);
        const frozen = bit(cfg, 57n);
        const paused = bit(cfg, 60n);
        const flashLoanEnabled = bit(cfg, 63n);
        const liquidity = bal.status === "success" ? bal.result : null;
        let reason: string | undefined;
        if (!active) reason = "Reserve is not active.";
        else if (paused) reason = "Reserve is paused.";
        else if (!flashLoanEnabled) reason = "Flash loans are disabled for this reserve.";
        else if (liquidity === null) reason = "Liquidity could not be read.";
        else if (liquidity === 0n) reason = "No available liquidity.";
        return {
          ...base,
          isReserve: true,
          active,
          frozen,
          paused,
          flashLoanEnabled,
          availableLiquidity: liquidity,
          aToken: d.result.aTokenAddress,
          eligible: !reason,
          ...(reason ? { reason } : {}),
        };
      });
    } catch (e) {
      throw toRpcError(e, "Reading Aave reserves failed");
    }
  });
}

export interface AvailabilityCheck {
  asset: FlashLoanAsset;
  amount: bigint;
  premiumBps: bigint;
  available: boolean;
  reason?: string;
}

export async function checkFlashLoanAvailability(chainId: SupportedChainId, asset: Address, amount: bigint): Promise<AvailabilityCheck> {
  const [status, assets] = await Promise.all([requireVerifiedAave(chainId), getFlashLoanAssets(chainId)]);
  const a = assets.find((x) => isAddressEqual(x.address, asset));
  if (!a) throw new AppError("VALIDATION_FAILED", "Asset is not in the supported token list for this network.");
  let reason = a.reason;
  if (!reason && a.availableLiquidity !== null && amount > a.availableLiquidity) reason = "Requested amount exceeds available reserve liquidity.";
  if (!reason && amount <= 0n) reason = "Amount must be greater than zero.";
  return { asset: a, amount, premiumBps: status.premiumBps, available: !reason, ...(reason ? { reason } : {}) };
}
