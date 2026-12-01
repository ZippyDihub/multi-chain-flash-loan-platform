/**
 * FlashForge supported-chain allowlist.
 *
 * This is the single source of truth for which networks the application
 * supports. It is intentionally a closed, compile-time list: there is no
 * runtime or user-facing way to add networks, chain IDs, or RPC endpoints.
 */
import { arbitrum, bsc, mainnet, polygon, type Chain } from "viem/chains";

export const SUPPORTED_CHAIN_IDS = [1, 137, 56, 42161] as const;
export type SupportedChainId = (typeof SUPPORTED_CHAIN_IDS)[number];

export type ChainKey = "ethereum" | "polygon" | "bnb" | "arbitrum";

export interface ChainConfig {
  id: SupportedChainId;
  key: ChainKey;
  name: string;
  shortName: string;
  /** viem chain definition (used for formatting, multicall3, explorers). */
  viemChain: Chain;
  nativeSymbol: string;
  /** Name of the server-side env variable that holds this chain's RPC URL. */
  rpcEnvVar: "ETHEREUM_RPC_URL" | "POLYGON_RPC_URL" | "BNB_CHAIN_RPC_URL" | "ARBITRUM_RPC_URL";
  /** Optional secondary RPC used automatically when the primary fails. */
  rpcFallbackEnvVar:
    | "ETHEREUM_RPC_URL_FALLBACK"
    | "POLYGON_RPC_URL_FALLBACK"
    | "BNB_CHAIN_RPC_URL_FALLBACK"
    | "ARBITRUM_RPC_URL_FALLBACK";
  /** Env variable holding the deployed FlashForge receiver contract, if any. */
  receiverEnvVar:
    | "FLASHFORGE_RECEIVER_ETHEREUM"
    | "FLASHFORGE_RECEIVER_POLYGON"
    | "FLASHFORGE_RECEIVER_BNB"
    | "FLASHFORGE_RECEIVER_ARBITRUM";
  explorerUrl: string;
  explorerName: string;
  /** Brand-neutral indicator color used only for small network dots. */
  color: string;
}

export const CHAINS: Record<SupportedChainId, ChainConfig> = {
  1: {
    id: 1,
    key: "ethereum",
    name: "Ethereum Mainnet",
    shortName: "Ethereum",
    viemChain: mainnet,
    nativeSymbol: "ETH",
    rpcEnvVar: "ETHEREUM_RPC_URL",
    rpcFallbackEnvVar: "ETHEREUM_RPC_URL_FALLBACK",
    receiverEnvVar: "FLASHFORGE_RECEIVER_ETHEREUM",
    explorerUrl: "https://etherscan.io",
    explorerName: "Etherscan",
    color: "#627EEA",
  },
  137: {
    id: 137,
    key: "polygon",
    name: "Polygon PoS",
    shortName: "Polygon",
    viemChain: polygon,
    nativeSymbol: "POL",
    rpcEnvVar: "POLYGON_RPC_URL",
    rpcFallbackEnvVar: "POLYGON_RPC_URL_FALLBACK",
    receiverEnvVar: "FLASHFORGE_RECEIVER_POLYGON",
    explorerUrl: "https://polygonscan.com",
    explorerName: "PolygonScan",
    color: "#8247E5",
  },
  56: {
    id: 56,
    key: "bnb",
    name: "BNB Smart Chain",
    shortName: "BNB Chain",
    viemChain: bsc,
    nativeSymbol: "BNB",
    rpcEnvVar: "BNB_CHAIN_RPC_URL",
    rpcFallbackEnvVar: "BNB_CHAIN_RPC_URL_FALLBACK",
    receiverEnvVar: "FLASHFORGE_RECEIVER_BNB",
    explorerUrl: "https://bscscan.com",
    explorerName: "BscScan",
    color: "#F0B90B",
  },
  42161: {
    id: 42161,
    key: "arbitrum",
    name: "Arbitrum One",
    shortName: "Arbitrum",
    viemChain: arbitrum,
    nativeSymbol: "ETH",
    rpcEnvVar: "ARBITRUM_RPC_URL",
    rpcFallbackEnvVar: "ARBITRUM_RPC_URL_FALLBACK",
    receiverEnvVar: "FLASHFORGE_RECEIVER_ARBITRUM",
    explorerUrl: "https://arbiscan.io",
    explorerName: "Arbiscan",
    color: "#28A0F0",
  },
};

export const CHAIN_LIST: readonly ChainConfig[] = SUPPORTED_CHAIN_IDS.map((id) => CHAINS[id]);

export function isSupportedChainId(value: unknown): value is SupportedChainId {
  return typeof value === "number" && (SUPPORTED_CHAIN_IDS as readonly number[]).includes(value);
}

/** Parses a chain id from untrusted input (query string, JSON). Returns null when unsupported. */
export function parseChainId(value: unknown): SupportedChainId | null {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return isSupportedChainId(n) ? n : null;
}

export function explorerTxUrl(chainId: SupportedChainId, hash: string): string {
  return `${CHAINS[chainId].explorerUrl}/tx/${hash}`;
}

export function explorerAddressUrl(chainId: SupportedChainId, address: string): string {
  return `${CHAINS[chainId].explorerUrl}/address/${address}`;
}
