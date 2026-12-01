/**
 * Exports the reviewed app configuration (Aave provider, DEX routers, tokens)
 * to contracts/deploy-config.json so that contract deployment and the web app
 * share a single source of truth.
 *
 *   npm run contracts:config
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { CHAIN_LIST } from "../src/config/chains";
import { AAVE_V3 } from "../src/config/protocols/aave";
import { DEX_DEPLOYMENTS, ROUTER_KIND } from "../src/config/dex";
import { TOKENS } from "../src/config/tokens";

const out: Record<string, unknown> = {};
for (const c of CHAIN_LIST) {
  const aave = AAVE_V3[c.id];
  if (!aave) continue;
  out[String(c.id)] = {
    network: c.key,
    name: c.name,
    poolAddressesProvider: aave.poolAddressesProvider,
    pool: aave.pool,
    routers: DEX_DEPLOYMENTS[c.id].map((d) => ({ id: d.id, name: d.name, address: d.router, kind: ROUTER_KIND[d.kind] })),
    tokens: TOKENS[c.id].map((t) => ({ symbol: t.symbol, address: t.address, decimals: t.decimals })),
  };
}
const path = resolve(import.meta.dirname, "../contracts/deploy-config.json");
writeFileSync(path, JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${path}`);
