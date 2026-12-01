/**
 * Aave V3 deployments for the supported chains.
 *
 * Source of truth: bgd-labs/aave-address-book (AaveV3Ethereum.sol, AaveV3Polygon.sol,
 * AaveV3BNB.sol, AaveV3Arbitrum.sol). At runtime the pool address is additionally
 * re-derived from `PoolAddressesProvider.getPool()` and both addresses must have
 * deployed bytecode before the provider is reported as available.
 */
import type { Address } from "viem";
import type { SupportedChainId } from "../chains";

export interface AaveV3Deployment {
  poolAddressesProvider: Address;
  pool: Address;
  source: string;
}

const ADDRESS_BOOK = "https://github.com/bgd-labs/aave-address-book/blob/main/src";

export const AAVE_V3: Record<SupportedChainId, AaveV3Deployment | null> = {
  1: {
    poolAddressesProvider: "0x2f39d218133AFaB8F2B819B1066c7E434Ad94E9e",
    pool: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2",
    source: `${ADDRESS_BOOK}/AaveV3Ethereum.sol`,
  },
  137: {
    poolAddressesProvider: "0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb",
    pool: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    source: `${ADDRESS_BOOK}/AaveV3Polygon.sol`,
  },
  56: {
    poolAddressesProvider: "0xff75B6da14FfbbfD355Daf7a2731456b3562Ba6D",
    pool: "0x6807dc923806fE8Fd134338EABCA509979a7e0cB",
    source: `${ADDRESS_BOOK}/AaveV3BNB.sol`,
  },
  42161: {
    poolAddressesProvider: "0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb",
    pool: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    source: `${ADDRESS_BOOK}/AaveV3Arbitrum.sol`,
  },
};
