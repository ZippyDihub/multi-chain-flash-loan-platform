import { AppError } from "@/lib/api/errors";
import { parseJson, publicRoute } from "@/lib/api/route";
import { parseAmountInput } from "@/lib/calculations/format";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { scanRequestSchema } from "@/lib/validation/schemas";
import { scanOpportunities } from "@/services/arbitrage/engine";
import { requireVerifiedToken } from "@/services/tokens";

/** Scans two-leg cyclic routes for a flash-loanable asset using live quotes pinned to one block. */
export const POST = publicRoute({ rateLimit: { name: "scan", rule: RATE_LIMITS.scan } }, async ({ req }) => {
  const body = await parseJson(req, scanRequestSchema);
  const asset = await requireVerifiedToken(body.chainId, body.asset);
  const amount = parseAmountInput(body.amount, asset.decimals);
  if (!amount) throw new AppError("VALIDATION_FAILED", `Amount must be positive with at most ${asset.decimals} decimals.`);
  return scanOpportunities({
    chainId: body.chainId,
    asset: asset.address,
    amount,
    slippageBps: body.slippageBps,
    ...(body.intermediates ? { intermediates: body.intermediates } : {}),
    ...(body.dexIds ? { dexIds: body.dexIds } : {}),
  });
});
