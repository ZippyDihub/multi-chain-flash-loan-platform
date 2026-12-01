/**
 * Deploys FlashForgeArbitrage to ONE network and configures its router/token allowlists.
 *
 * THIS SPENDS REAL GAS. Run one network at a time:
 *
 *   npm run deploy:polygon     (or deploy:ethereum / deploy:bnb / deploy:arbitrum)
 *
 * Needs in contracts/.env: DEPLOYER_PRIVATE_KEY and that network's RPC URL.
 * Optional: OWNER_ADDRESS (multisig recommended), ETHERSCAN_API_KEY (auto-verify).
 *
 * Before sending anything it prints the network, deployer, balance and estimated
 * deployment cost, then asks you to type the network name to confirm.
 * (For non-interactive use, set CONFIRM_DEPLOY=yes.)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import hre, { ethers, network } from "hardhat";
import deployConfig from "../deploy-config.json";
import { resolveNetwork, type DeploymentRecord } from "./networks";

type ChainCfg = {
  name: string;
  poolAddressesProvider: string;
  routers: { id: string; name: string; address: string; kind: number }[];
  tokens: { symbol: string; address: string }[];
};

async function confirm(expected: string): Promise<boolean> {
  if (process.env.CONFIRM_DEPLOY === "yes") return true;
  if (!process.stdin.isTTY) {
    console.log("No interactive terminal. Re-run in a terminal, or set CONFIRM_DEPLOY=yes.");
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`\nType "${expected}" to deploy, anything else to cancel: `);
  rl.close();
  return answer.trim() === expected;
}

async function main() {
  if (network.name === "hardhat" || network.name === "localhost") {
    throw new Error("Choose a network, e.g. `npm run deploy:polygon`.");
  }
  const net = resolveNetwork(network.name);
  if (!process.env.DEPLOYER_PRIVATE_KEY) throw new Error("DEPLOYER_PRIVATE_KEY is not set in contracts/.env.");

  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId !== net.chainId) throw new Error(`RPC for ${net.label} returned chain ${chainId}; expected ${net.chainId}. Check ${net.rpcEnv}.`);
  const cfg = (deployConfig as Record<string, ChainCfg>)[String(chainId)];
  if (!cfg) throw new Error(`No deploy-config entry for chain ${chainId}. Run \`npm run contracts:config\` from the project root.`);

  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("DEPLOYER_PRIVATE_KEY is not set in contracts/.env.");
  const owner = process.env.OWNER_ADDRESS?.trim() || deployer.address;
  if (!ethers.isAddress(owner)) throw new Error("OWNER_ADDRESS is not a valid address.");

  const factory = await ethers.getContractFactory("FlashForgeArbitrage");
  const [balance, feeData, deployGas] = await Promise.all([
    ethers.provider.getBalance(deployer.address),
    ethers.provider.getFeeData(),
    ethers.provider.estimateGas(await factory.getDeployTransaction(cfg.poolAddressesProvider, deployer.address)),
  ]);
  const gasPrice = feeData.maxFeePerGas ?? feeData.gasPrice ?? 0n;
  // ~55k gas per allowlist transaction (router/token) on top of the deployment itself.
  const configGas = BigInt(cfg.routers.length + cfg.tokens.length) * 55_000n;
  const estimate = (deployGas + configGas) * gasPrice;

  console.log(`\n=== FlashForge deployment: ${net.label} (chain ${chainId}) ===`);
  console.log(`Deployer:        ${deployer.address}`);
  console.log(`Balance:         ${ethers.formatEther(balance)} ${net.native}`);
  console.log(`Owner:           ${owner}${owner === deployer.address ? " (deployer)" : " (two-step transfer after deploy)"}`);
  console.log(`Aave provider:   ${cfg.poolAddressesProvider}`);
  console.log(`Routers:         ${cfg.routers.map((r) => r.name).join(", ")}`);
  console.log(`Tokens:          ${cfg.tokens.map((t) => t.symbol).join(", ")}`);
  console.log(`Est. total cost: ~${ethers.formatEther(estimate)} ${net.native} (upper bound at current max fee; actual is usually lower)`);

  if (balance === 0n) throw new Error(`Deployer has no ${net.native}. Fund it first.`);
  if (balance < estimate) console.log(`\nWARNING: balance may be too low for the estimated cost.`);

  if (!(await confirm(net.name))) {
    console.log("Cancelled. Nothing was sent.");
    return;
  }

  console.log("\nDeploying…");
  const arb = await factory.deploy(cfg.poolAddressesProvider, deployer.address);
  const deployTx = arb.deploymentTransaction();
  await arb.waitForDeployment();
  const address = await arb.getAddress();
  const receipt = deployTx ? await deployTx.wait() : null;
  console.log(`FlashForgeArbitrage: ${address}`);
  console.log(`  ${net.explorer}/address/${address}`);

  for (const r of cfg.routers) {
    await (await arb.setRouter(r.address, r.kind)).wait();
    console.log(`  approved router ${r.name} (${r.address})`);
  }
  for (const t of cfg.tokens) {
    await (await arb.setToken(t.address, true)).wait();
    console.log(`  approved token  ${t.symbol} (${t.address})`);
  }
  if (owner.toLowerCase() !== deployer.address.toLowerCase()) {
    await (await arb.transferOwnership(owner)).wait();
    console.log(`Ownership transfer to ${owner} started — that address must call acceptOwnership().`);
  }

  const record: DeploymentRecord = {
    network: net.name,
    chainId,
    address,
    poolAddressesProvider: cfg.poolAddressesProvider,
    deployer: deployer.address,
    owner,
    deployTxHash: deployTx?.hash ?? "",
    blockNumber: receipt?.blockNumber ?? null,
    routers: cfg.routers.map(({ id, address: a, kind }) => ({ id, address: a, kind })),
    tokens: cfg.tokens,
    deployedAt: new Date().toISOString(),
  };
  const dir = resolve(__dirname, "../deployments");
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, `${net.name}.json`), JSON.stringify(record, null, 2) + "\n");
  console.log(`\nSaved deployments/${net.name}.json`);

  if (process.env.ETHERSCAN_API_KEY) {
    console.log("Verifying source on the block explorer (waiting for indexing)…");
    await new Promise((r) => setTimeout(r, 30_000));
    try {
      await hre.run("verify:verify", { address, constructorArguments: [cfg.poolAddressesProvider, deployer.address] });
    } catch (e) {
      console.log(`Verification did not complete: ${(e as Error).message.split("\n")[0]}`);
      console.log(`Retry later with: npm run verify:${net.name}`);
    }
  } else {
    console.log(`Source verification skipped (no ETHERSCAN_API_KEY). Later: npm run verify:${net.name}`);
  }

  console.log(`\nDone. Add this line to the app's .env.local and restart npm run dev:\n\n  ${net.receiverEnv}=${address}\n`);
}

main().catch((e) => {
  console.error(`\nDeployment stopped: ${(e as Error).message}`);
  process.exitCode = 1;
});
