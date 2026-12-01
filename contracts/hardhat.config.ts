import "dotenv/config";
import "@nomicfoundation/hardhat-toolbox";
import type { HardhatUserConfig } from "hardhat/config";

/**
 * Secrets are read from the environment only (contracts/.env, never committed).
 *   DEPLOYER_PRIVATE_KEY  – only needed for a deployment you have decided to make
 *   ETHEREUM_RPC_URL / POLYGON_RPC_URL / BNB_CHAIN_RPC_URL / ARBITRUM_RPC_URL
 *   ETHERSCAN_API_KEY     – optional, for source verification (Etherscan V2 multichain key)
 *
 * All four networks are always declared so `npm run deploy:<network>` resolves;
 * scripts/deploy.ts stops with a clear message if that network's RPC URL or the
 * deployer key is missing, before any connection is attempted.
 */
const accounts = process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [];
const UNSET = "http://rpc-url-not-set.invalid";
const net = (url: string | undefined, chainId: number) => ({ url: url && url.trim() ? url.trim() : UNSET, chainId, accounts });

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 500 }, evmVersion: "paris" },
  },
  networks: {
    hardhat: {},
    ethereum: net(process.env.ETHEREUM_RPC_URL, 1),
    polygon: net(process.env.POLYGON_RPC_URL, 137),
    bnb: net(process.env.BNB_CHAIN_RPC_URL, 56),
    arbitrum: net(process.env.ARBITRUM_RPC_URL, 42161),
  },
  etherscan: { apiKey: process.env.ETHERSCAN_API_KEY ?? "" },
};

export default config;
