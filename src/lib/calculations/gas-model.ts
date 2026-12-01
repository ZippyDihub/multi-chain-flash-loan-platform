/**
 * Gas model used for QUOTE-BASED estimates (before an on-chain simulation is
 * possible). These are engineering approximations, always labeled
 * "approximate" in the UI. Once the FlashForge receiver is deployed and a
 * wallet is linked, simulations use `eth_estimateGas` instead.
 *
 *  - flashLoanOverhead: Aave flashLoanSimple + receiver bookkeeping,
 *    approvals and repayment transfer.
 *  - v3RouterOverhead: router entry + token transfers added on top of the
 *    pool-level swap gas that QuoterV2 reports.
 *  - v2Swap: full V2 swap through the router (V2 routers report no gas).
 */
export const GAS_MODEL = {
  flashLoanOverhead: 180_000n,
  v3RouterOverhead: 35_000n,
  v2Swap: 110_000n,
} as const;
