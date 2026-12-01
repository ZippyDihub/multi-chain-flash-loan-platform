/**
 * Verifies a deployed FlashForgeArbitrage on the block explorer, using the
 * record written by deploy.ts (deployments/<network>.json).
 *
 *   npm run verify:polygon   (or verify:ethereum / verify:bnb / verify:arbitrum)
 *
 * Needs ETHERSCAN_API_KEY (an Etherscan V2 key works for all four networks).
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import hre, { network } from "hardhat";
import { resolveNetwork, type DeploymentRecord } from "./networks";

async function main() {
  const net = resolveNetwork(network.name);
  if (!process.env.ETHERSCAN_API_KEY) throw new Error("ETHERSCAN_API_KEY is not set in contracts/.env.");
  const file = resolve(__dirname, `../deployments/${net.name}.json`);
  if (!existsSync(file)) throw new Error(`No deployments/${net.name}.json found. Deploy first with npm run deploy:${net.name}.`);
  const d = JSON.parse(readFileSync(file, "utf8")) as DeploymentRecord;
  await hre.run("verify:verify", { address: d.address, constructorArguments: [d.poolAddressesProvider, d.deployer] });
  console.log(`Verified: ${net.explorer}/address/${d.address}#code`);
}

main().catch((e) => {
  console.error(`\nVerification stopped: ${(e as Error).message}`);
  process.exitCode = 1;
});
