/**
 * Curated token registry per supported chain.
 *
 * Addresses are canonical deployments for each network. `decimals` here is the
 * EXPECTED value; services re-read `decimals()` on-chain and refuse to operate
 * on a token whose on-chain decimals differ (see services/tokens).
 *
 * Flash-loan eligibility is NOT declared here — it is read live from the Aave V3
 * pool (`getReservesList` + reserve configuration flags).
 */
import type { Address } from "viem";
import type { SupportedChainId } from "./chains";

export interface TokenConfig {
  chainId: SupportedChainId;
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  /** True for the wrapped native asset (used for gas-cost conversion). */
  isWrappedNative?: boolean;
}

const t = (
  chainId: SupportedChainId,
  symbol: string,
  name: string,
  address: Address,
  decimals: number,
  isWrappedNative = false,
): TokenConfig => ({ chainId, symbol, name, address, decimals, ...(isWrappedNative ? { isWrappedNative } : {}) });

export const TOKENS: Record<SupportedChainId, readonly TokenConfig[]> = {
  1: [
    t(1, "WETH", "Wrapped Ether", "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", 18, true),
    t(1, "USDC", "USD Coin", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", 6),
    t(1, "USDT", "Tether USD", "0xdAC17F958D2ee523a2206206994597C13D831ec7", 6),
    t(1, "DAI", "Dai Stablecoin", "0x6B175474E89094C44Da98b954EedeAC495271d0F", 18),
    t(1, "WBTC", "Wrapped BTC", "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", 8),
  ],
  137: [
    t(137, "WPOL", "Wrapped POL", "0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270", 18, true),
    t(137, "WETH", "Wrapped Ether", "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619", 18),
    t(137, "USDC", "USD Coin", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", 6),
    t(137, "USDC.e", "Bridged USD Coin", "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174", 6),
    t(137, "USDT", "Tether USD", "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", 6),
    t(137, "DAI", "Dai Stablecoin", "0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063", 18),
    t(137, "WBTC", "Wrapped BTC", "0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6", 8),
  ],
  56: [
    t(56, "WBNB", "Wrapped BNB", "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", 18, true),
    t(56, "USDT", "Tether USD (BSC)", "0x55d398326f99059fF775485246999027B3197955", 18),
    t(56, "USDC", "USD Coin (BSC)", "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", 18),
    t(56, "BTCB", "Bitcoin BEP2", "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", 18),
    t(56, "ETH", "Binance-Peg Ethereum", "0x2170Ed0880ac9A755fd29B2688956BD959F933F8", 18),
    t(56, "FDUSD", "First Digital USD", "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409", 18),
  ],
  42161: [
    t(42161, "WETH", "Wrapped Ether", "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", 18, true),
    t(42161, "USDC", "USD Coin", "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", 6),
    t(42161, "USDT", "Tether USD", "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", 6),
    t(42161, "DAI", "Dai Stablecoin", "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1", 18),
    t(42161, "WBTC", "Wrapped BTC", "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", 8),
    t(42161, "ARB", "Arbitrum", "0x912CE59144191C1204E64559FE8253a0e49E6548", 18),
  ],
};

export function findToken(chainId: SupportedChainId, address: string): TokenConfig | undefined {
  const a = address.toLowerCase();
  return TOKENS[chainId].find((tk) => tk.address.toLowerCase() === a);
}

export function findTokenBySymbol(chainId: SupportedChainId, symbol: string): TokenConfig | undefined {
  return TOKENS[chainId].find((tk) => tk.symbol === symbol);
}

export function getWrappedNative(chainId: SupportedChainId): TokenConfig {
  const w = TOKENS[chainId].find((tk) => tk.isWrappedNative);
  if (!w) throw new Error(`No wrapped native token configured for chain ${chainId}`);
  return w;
}
