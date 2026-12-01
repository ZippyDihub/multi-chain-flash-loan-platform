/**
 * DEX deployment registry.
 *
 * Two integration kinds are supported, matching the receiver contract:
 *  - "v3": Uniswap-V3-style concentrated liquidity. Quotes come from QuoterV2
 *          (`quoteExactInputSingle`), swaps go through a router exposing the
 *          SwapRouter02 `exactInputSingle` struct (no deadline field).
 *  - "v2": Uniswap-V2-style constant product. Quotes come from the router's
 *          `getAmountsOut`, swaps through `swapExactTokensForTokens`.
 *
 * A DEX is only offered on a chain when it is listed here AND the runtime
 * verification (bytecode present + router/quoter `factory()` linkage) passes.
 * `scripts/verify-deployments.ts` performs the same checks from the CLI.
 */
import type { Address } from "viem";
import type { SupportedChainId } from "../chains";

export type DexId = "uniswap-v3" | "pancakeswap-v3" | "sushiswap-v2" | "pancakeswap-v2";
export type DexKind = "v3" | "v2";

/** Must match FlashForgeArbitrage.RouterKind in the Solidity contract. */
export const ROUTER_KIND: Record<DexKind, number> = { v2: 1, v3: 2 };

interface DexBase {
  id: DexId;
  name: string;
  chainId: SupportedChainId;
  factory: Address;
  router: Address;
  source: string;
}

export interface V3DexDeployment extends DexBase {
  kind: "v3";
  quoter: Address;
  feeTiers: readonly number[];
}

export interface V2DexDeployment extends DexBase {
  kind: "v2";
  /** LP fee in hundredths of a bip (3000 = 0.30%), for display only. */
  lpFee: number;
}

export type DexDeployment = V3DexDeployment | V2DexDeployment;

const UNI_DOCS = "https://developers.uniswap.org/docs/protocols/v3/deployments";
const UNI_SDK = "https://github.com/Uniswap/sdks/blob/main/sdks/sdk-core/src/addresses.ts";
const PANCAKE_DOCS = "https://developer.pancakeswap.finance/contracts/v3/addresses";
const PANCAKE_V2_DOCS = "https://developer.pancakeswap.finance/contracts/v2/addresses";
const SUSHI_DOCS = "https://docs.sushi.com/contracts/cpamm";

const UNI_FEES = [100, 500, 3000, 10000] as const;
const PANCAKE_FEES = [100, 500, 2500, 10000] as const;

const uniV3Default = (chainId: SupportedChainId): V3DexDeployment => ({
  id: "uniswap-v3",
  name: "Uniswap V3",
  kind: "v3",
  chainId,
  factory: "0x1F98431c8aD98523631AE4a59f267346ea31F984",
  quoter: "0x61fFE014bA17989E743c5F6cB21bF9697530B21e",
  router: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45",
  feeTiers: UNI_FEES,
  source: UNI_DOCS,
});

const PANCAKE_SMART_ROUTER: Partial<Record<SupportedChainId, Address>> = {
  1: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
  56: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
  42161: "0x32226588378236Fd0c7c4053999F88aC0e5cAc77",
};

const pancakeV3 = (chainId: 1 | 56 | 42161): V3DexDeployment => ({
  id: "pancakeswap-v3",
  name: "PancakeSwap V3",
  kind: "v3",
  chainId,
  factory: "0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865",
  quoter: "0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997",
  router: PANCAKE_SMART_ROUTER[chainId]!,
  feeTiers: PANCAKE_FEES,
  source: PANCAKE_DOCS,
});

const sushiV2 = (chainId: SupportedChainId, router: Address, factory: Address): V2DexDeployment => ({
  id: "sushiswap-v2",
  name: "SushiSwap V2",
  kind: "v2",
  chainId,
  router,
  factory,
  lpFee: 3000,
  source: SUSHI_DOCS,
});

const SUSHI_ROUTER_ALT: Address = "0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506";
const SUSHI_FACTORY_ALT: Address = "0xc35DADB65012eC5796536bD9864eD8773aBc74C4";

export const DEX_DEPLOYMENTS: Record<SupportedChainId, readonly DexDeployment[]> = {
  1: [
    uniV3Default(1),
    pancakeV3(1),
    sushiV2(1, "0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F", "0xC0AEe478e3658e2610c5F7A4A2E1777cE9e4f2Ac"),
  ],
  137: [uniV3Default(137), sushiV2(137, SUSHI_ROUTER_ALT, SUSHI_FACTORY_ALT)],
  56: [
    pancakeV3(56),
    {
      id: "uniswap-v3",
      name: "Uniswap V3",
      kind: "v3",
      chainId: 56,
      factory: "0xdB1d10011AD0Ff90774D0C6Bb92e5C5c8b4461F7",
      quoter: "0x78D78E420Da98ad378D7799bE8f4AF69033EB077",
      router: "0xB971eF87ede563556b2ED4b1C0b0019111Dd85d2",
      feeTiers: UNI_FEES,
      source: UNI_SDK,
    },
    {
      id: "pancakeswap-v2",
      name: "PancakeSwap V2",
      kind: "v2",
      chainId: 56,
      router: "0x10ED43C718714eb63d5aA57B78B54704E256024E",
      factory: "0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73",
      lpFee: 2500,
      source: PANCAKE_V2_DOCS,
    },
  ],
  42161: [
    uniV3Default(42161),
    pancakeV3(42161),
    sushiV2(42161, SUSHI_ROUTER_ALT, SUSHI_FACTORY_ALT),
  ],
};

export function getDex(chainId: SupportedChainId, id: string): DexDeployment | undefined {
  return DEX_DEPLOYMENTS[chainId].find((d) => d.id === id);
}

export const DEX_IDS: readonly DexId[] = ["uniswap-v3", "pancakeswap-v3", "sushiswap-v2", "pancakeswap-v2"];
