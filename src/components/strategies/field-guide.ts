/**
 * Plain-language explanation of every strategy-builder field. Shared by the
 * builder (inline "How to choose" help) and the documentation page.
 */
export type FieldKey =
  | "name"
  | "description"
  | "network"
  | "asset"
  | "amount"
  | "intermediate"
  | "dex"
  | "feeTier"
  | "slippage"
  | "minProfit";

export interface FieldGuideEntry {
  title: string;
  /** One-sentence explanation shown under the field. */
  short: string;
  /** What the field controls. */
  what: string;
  /** How to pick a value. */
  choose: string[];
  /** Effect of a higher / lower value (omitted for non-numeric fields). */
  higher?: string;
  lower?: string;
  /** Typical starting values. */
  typical?: string;
}

export const FIELD_GUIDE: Record<FieldKey, FieldGuideEntry> = {
  name: {
    title: "Strategy name",
    short: "A label for your list and execution history. It does not affect execution.",
    what: "Only used to identify the strategy in FlashForge.",
    choose: ["Include the pair, network and DEXes, e.g. “USDC/USDT · Arbitrum · Pancake→Uniswap”."],
  },
  description: {
    title: "Notes",
    short: "Private notes for yourself. Optional.",
    what: "Free text stored with the strategy; only you can see it.",
    choose: ["Write down why you chose this route and under which market conditions you plan to run it."],
  },
  network: {
    title: "Network",
    short: "The blockchain where the flash loan and both swaps happen, all in one transaction.",
    what: "Decides gas cost, which tokens and DEXes are available, and whether execution is possible (the receiver contract must be deployed on that network).",
    choose: [
      "Ethereum: deepest liquidity but expensive gas, so it needs larger spreads and a higher minimum profit.",
      "Polygon, BNB Chain, Arbitrum: cheap gas, so smaller opportunities can still cover costs.",
      "Execution only works on networks where you deployed the FlashForge receiver; elsewhere you can still estimate and simulate.",
      "With a template applied, switching network loads that network’s variant of the template.",
    ],
  },
  asset: {
    title: "Borrowed asset",
    short: "The token borrowed from Aave and returned in the same transaction. Profit is paid in it.",
    what: "Aave V3 lends this token without collateral for one transaction and charges a premium (read live, currently about 0.05% of the amount).",
    choose: [
      "Only tokens with flash loans enabled and enough reserve liquidity can be selected.",
      "Stablecoins (USDC, USDT, DAI): almost no price risk, very small spreads.",
      "Blue chips (WETH, WBTC, WBNB, WPOL): larger spreads, but more volatile and more price impact.",
    ],
  },
  amount: {
    title: "Loan amount",
    short: "How much to borrow. Bigger loans multiply the spread but also the price impact.",
    what: "The size of the flash loan and of the first swap. The premium is charged on it; gas is roughly fixed per transaction.",
    choose: [
      "Start small, press Estimate, then increase step by step while the projected net result keeps improving.",
      "Stay well below about 1–2% of the pools’ liquidity; beyond that, price impact quickly erases any spread.",
      "Must not exceed the Aave reserve liquidity shown under the field.",
    ],
    higher: "Profit from a spread grows with size, but price impact grows faster and the premium grows linearly. Too large → guaranteed loss.",
    lower: "Less price impact, but the fixed gas cost becomes a bigger share — tiny loans rarely cover gas, especially on Ethereum.",
    typical: "Stablecoins: 5,000–50,000. WETH: 1–10. WPOL: 500–5,000. WBNB: 5–20.",
  },
  intermediate: {
    title: "Intermediate token",
    short: "The token you hold between the two swaps (asset → intermediate → asset).",
    what: "Leg 1 sells the borrowed asset for this token; leg 2 sells it back. A spread only exists if this pair is priced differently on the two pools you pick.",
    choose: [
      "Pick a token with deep pools against the borrowed asset on BOTH legs.",
      "Stable ⇄ stable (USDC ⇄ USDT): lowest risk, smallest spreads.",
      "Blue chip ⇄ stable (WETH ⇄ USDC): the most liquid pairs on every network.",
    ],
  },
  dex: {
    title: "DEX (leg 1 / leg 2)",
    short: "The exchange used for each swap. Only exchanges verified on this network are listed.",
    what: "Leg 1 buys the intermediate token, leg 2 sells it back. The two legs must use different pools.",
    choose: [
      "Same DEX on both legs with different fee tiers: captures gaps between pools of one exchange.",
      "Two different DEXes: captures gaps between exchanges (V2 pools often lag V3 pools).",
      "Avoid DEXes with thin liquidity for your pair — the estimate will show a large loss.",
    ],
  },
  feeTier: {
    title: "Pool fee tier",
    short: "Which pool of the DEX to use. The fee is paid on every swap and is already included in quotes.",
    what: "Uniswap-V3-style DEXes run several pools per pair with different fees (0.01%, 0.05%, 0.3%/0.25%, 1%). V2 DEXes have one fixed fee.",
    choose: [
      "Stable pairs: 0.01%. Major pairs (WETH/USDC): 0.05%. Other pairs: 0.3%. 1% only for exotic pairs.",
      "The most liquid tier for a pair is usually the best — a cheap fee in a thin pool still loses on price impact.",
    ],
    higher: "Each swap costs more, so the spread has to be larger. These pools can lag the market, which is sometimes where spreads appear.",
    lower: "Cheaper swaps, but the pool may hold less liquidity for some pairs.",
    typical: "0.01% for stables, 0.05% for majors.",
  },
  slippage: {
    title: "Slippage tolerance",
    short: "How much worse than the quote each swap may execute before the transaction reverts.",
    what: "Sets the minimum output of each leg (quote × (1 − slippage)). It protects you if the price moves between estimate and inclusion in a block.",
    choose: [
      "Stablecoin pairs: 0.05–0.1%. Major pairs: 0.3–0.5%. Never more than you are prepared to lose on a swap.",
      "If simulations often revert with InsufficientOutput, the market is moving; raise slightly or reduce the amount.",
    ],
    higher: "More likely to execute, but accepts worse prices and gives MEV bots more room to front-run you.",
    lower: "Better price protection, but more transactions revert (gas is still spent).",
    typical: "0.1% (stables), 0.3% (majors).",
  },
  minProfit: {
    title: "Minimum profit",
    short: "The contract reverts unless proceeds cover loan + premium + this amount (in the borrowed asset).",
    what: "An on-chain safety floor checked after both swaps. It is measured before gas, which you pay separately in the network’s native token.",
    choose: [
      "Set it to at least your expected gas cost converted into the borrowed asset, so a successful run is profitable overall.",
      "Ethereum needs a higher floor (expensive gas); Polygon, BNB Chain and Arbitrum can use small floors.",
    ],
    higher: "Only executes clearly profitable spreads — fewer, safer trades, more reverts.",
    lower: "Executes more often, but can succeed at break-even and still lose the gas. 0 means “just repay the loan”.",
    typical: "Ethereum: ≈10 USDC or 0.005 WETH. L2s/sidechains: 0.5–2 USDC or the equivalent.",
  },
};

export const FIELD_ORDER: FieldKey[] = ["name", "description", "network", "asset", "amount", "intermediate", "dex", "feeTier", "slippage", "minProfit"];
