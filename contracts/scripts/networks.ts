/** Per-network settings shared by the deploy and verify scripts. */
export const NETWORKS = {
  ethereum: { chainId: 1, label: "Ethereum Mainnet", rpcEnv: "ETHEREUM_RPC_URL", receiverEnv: "FLASHFORGE_RECEIVER_ETHEREUM", native: "ETH", explorer: "https://etherscan.io" },
  polygon: { chainId: 137, label: "Polygon PoS", rpcEnv: "POLYGON_RPC_URL", receiverEnv: "FLASHFORGE_RECEIVER_POLYGON", native: "POL", explorer: "https://polygonscan.com" },
  bnb: { chainId: 56, label: "BNB Smart Chain", rpcEnv: "BNB_CHAIN_RPC_URL", receiverEnv: "FLASHFORGE_RECEIVER_BNB", native: "BNB", explorer: "https://bscscan.com" },
  arbitrum: { chainId: 42161, label: "Arbitrum One", rpcEnv: "ARBITRUM_RPC_URL", receiverEnv: "FLASHFORGE_RECEIVER_ARBITRUM", native: "ETH", explorer: "https://arbiscan.io" },
} as const;

export type NetworkName = keyof typeof NETWORKS;

export function resolveNetwork(name: string) {
  if (!(name in NETWORKS)) {
    throw new Error(`"${name}" is not a FlashForge network. Use one of: ${Object.keys(NETWORKS).join(", ")}.`);
  }
  const n = NETWORKS[name as NetworkName];
  const rpc = process.env[n.rpcEnv];
  if (!rpc || !rpc.trim()) throw new Error(`${n.rpcEnv} is not set. Add it to contracts/.env and run again.`);
  return { name: name as NetworkName, ...n };
}

export type DeploymentRecord = {
  network: NetworkName;
  chainId: number;
  address: string;
  poolAddressesProvider: string;
  deployer: string;
  owner: string;
  deployTxHash: string;
  blockNumber: number | null;
  routers: { id: string; address: string; kind: number }[];
  tokens: { symbol: string; address: string }[];
  deployedAt: string;
};
