/**
 * Verifies every configured protocol/DEX/token deployment against live chain data.
 *
 *   npm run verify:deployments        (reads the RPC URLs from .env.local)
 *
 * Chains without an RPC URL are reported as skipped (never as passing).
 * Exit code is non-zero if any check on a configured chain fails.
 */
import { createPublicClient, formatUnits, getAddress, http, isAddressEqual, type Address } from "viem";
import { CHAIN_LIST } from "../src/config/chains";
import { AAVE_V3 } from "../src/config/protocols/aave";
import { DEX_DEPLOYMENTS } from "../src/config/dex";
import { TOKENS, getWrappedNative } from "../src/config/tokens";
import { aavePoolAbi, aavePoolAddressesProviderAbi, erc20Abi, factoryGetterAbi, quoterV2Abi, v2RouterAbi } from "../src/lib/web3/abis";

// Load .env.local (if present) so the RPC URLs configured for the app are used.
// Variables already set in the shell take precedence.
try {
  process.loadEnvFile(".env.local");
} catch {
  /* no .env.local — fall back to the shell environment */
}

let failures = 0;
const ok = (msg: string) => console.log(`  ✓ ${msg}`);
const bad = (msg: string) => {
  failures++;
  console.log(`  ✗ ${msg}`);
};

async function main() {
  for (const chain of CHAIN_LIST) {
    const url = process.env[chain.rpcEnvVar] || process.env[chain.rpcFallbackEnvVar];
    console.log(`\n== ${chain.name} (${chain.id})`);
    if (!url) {
      console.log(`  - skipped: ${chain.rpcEnvVar} (and ${chain.rpcFallbackEnvVar}) not set`);
      continue;
    }
    const client = createPublicClient({ chain: chain.viemChain, transport: http(url, { timeout: 20_000 }) });
    const rpcChainId = await client.getChainId();
    if (rpcChainId !== chain.id) {
      bad(`RPC returned chain id ${rpcChainId}, expected ${chain.id}`);
      continue;
    }
    ok("RPC chain id matches");

    const hasCode = async (a: Address) => {
      const code = await client.getCode({ address: a });
      return !!code && code !== "0x";
    };

    // ---- Tokens
    for (const tk of TOKENS[chain.id]) {
      try {
        const d = await client.readContract({ address: tk.address, abi: erc20Abi, functionName: "decimals" });
        if (d === tk.decimals) ok(`token ${tk.symbol} decimals=${d}`);
        else bad(`token ${tk.symbol} decimals on-chain ${d} != configured ${tk.decimals}`);
      } catch (e) {
        bad(`token ${tk.symbol} decimals() failed: ${(e as Error).message.split("\n")[0]}`);
      }
    }

    // ---- Aave V3
    const aave = AAVE_V3[chain.id];
    let reserves: readonly Address[] = [];
    if (!aave) console.log("  - Aave V3 not configured");
    else {
      if (await hasCode(aave.poolAddressesProvider)) ok("Aave PoolAddressesProvider has code");
      else bad("Aave PoolAddressesProvider has no code");
      const pool = await client.readContract({
        address: aave.poolAddressesProvider,
        abi: aavePoolAddressesProviderAbi,
        functionName: "getPool",
      });
      if (isAddressEqual(pool, aave.pool)) ok(`provider.getPool() == ${pool}`);
      else bad(`provider.getPool() returned ${pool}, configured ${aave.pool}`);
      const premium = await client.readContract({ address: pool, abi: aavePoolAbi, functionName: "FLASHLOAN_PREMIUM_TOTAL" });
      ok(`FLASHLOAN_PREMIUM_TOTAL = ${premium} (bps of 10000)`);
      reserves = await client.readContract({ address: pool, abi: aavePoolAbi, functionName: "getReservesList" });
      ok(`${reserves.length} reserves listed`);
      for (const tk of TOKENS[chain.id]) {
        if (!reserves.some((r) => isAddressEqual(r, tk.address))) {
          console.log(`  · ${tk.symbol} is not an Aave reserve on this chain`);
          continue;
        }
        const rd = await client.readContract({ address: pool, abi: aavePoolAbi, functionName: "getReserveData", args: [tk.address] });
        const cfg = rd.configuration.data;
        const bit = (n: bigint) => ((cfg >> n) & 1n) === 1n;
        const liq = await client.readContract({ address: tk.address, abi: erc20Abi, functionName: "balanceOf", args: [rd.aTokenAddress] });
        console.log(
          `  · ${tk.symbol}: active=${bit(56n)} frozen=${bit(57n)} paused=${bit(60n)} flashLoanEnabled=${bit(63n)} liquidity=${formatUnits(liq, tk.decimals)}`,
        );
      }
    }

    // ---- DEXes
    const weth = getWrappedNative(chain.id);
    const usdc = TOKENS[chain.id].find((x) => x.symbol === "USDC")!;
    for (const dex of DEX_DEPLOYMENTS[chain.id]) {
      const label = `${dex.name}`;
      try {
        for (const [n, a] of [["factory", dex.factory], ["router", dex.router], ...(dex.kind === "v3" ? [["quoter", dex.quoter]] : [])] as [string, Address][]) {
          if (await hasCode(a)) ok(`${label} ${n} ${a} has code`);
          else bad(`${label} ${n} ${a} has no code`);
        }
        const routerFactory = await client.readContract({ address: dex.router, abi: factoryGetterAbi, functionName: "factory" });
        if (isAddressEqual(routerFactory, dex.factory)) ok(`${label} router.factory() matches`);
        else bad(`${label} router.factory() = ${routerFactory}, expected ${dex.factory}`);

        if (dex.kind === "v3") {
          const qf = await client.readContract({ address: dex.quoter, abi: factoryGetterAbi, functionName: "factory" });
          if (isAddressEqual(qf, dex.factory)) ok(`${label} quoter.factory() matches`);
          else bad(`${label} quoter.factory() = ${qf}, expected ${dex.factory}`);
          const amountIn = 10n ** BigInt(weth.decimals);
          let best = 0n;
          for (const fee of dex.feeTiers) {
            try {
              const r = await client.readContract({
                address: dex.quoter,
                abi: quoterV2Abi,
                functionName: "quoteExactInputSingle",
                args: [{ tokenIn: weth.address, tokenOut: usdc.address, amountIn, fee, sqrtPriceLimitX96: 0n }],
              });
              if (r[0] > best) best = r[0];
            } catch {
              /* pool for this tier may not exist */
            }
          }
          if (best > 0n) ok(`${label} live quote 1 ${weth.symbol} -> ${formatUnits(best, usdc.decimals)} USDC`);
          else bad(`${label} returned no quote for ${weth.symbol}/USDC on any fee tier`);
        } else {
          const amounts = await client.readContract({
            address: dex.router,
            abi: v2RouterAbi,
            functionName: "getAmountsOut",
            args: [10n ** BigInt(weth.decimals), [getAddress(weth.address), getAddress(usdc.address)]],
          });
          ok(`${label} live quote 1 ${weth.symbol} -> ${formatUnits(amounts[1]!, usdc.decimals)} USDC`);
        }
      } catch (e) {
        bad(`${label} verification error: ${(e as Error).message.split("\n")[0]}`);
      }
    }
  }
  console.log(`\n${failures === 0 ? "All configured checks passed." : `${failures} check(s) failed.`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
