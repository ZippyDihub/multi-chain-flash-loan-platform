import { AppError } from "@/lib/api/errors";
import { parseQuery, publicRoute } from "@/lib/api/route";
import { parseAmountInput } from "@/lib/calculations/format";
import { aavePremium } from "@/lib/calculations";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { availabilityQuerySchema } from "@/lib/validation/schemas";
import { checkFlashLoanAvailability } from "@/services/flash-loans/aave";
import { requireVerifiedToken } from "@/services/tokens";

export const GET = publicRoute({ rateLimit: { name: "availability", rule: RATE_LIMITS.quote } }, async ({ req }) => {
  const q = parseQuery(req, availabilityQuerySchema);
  const token = await requireVerifiedToken(q.chainId, q.asset);
  const amount = parseAmountInput(q.amount, token.decimals);
  if (amount === null) throw new AppError("VALIDATION_FAILED", `Amount must have at most ${token.decimals} decimals.`);
  const r = await checkFlashLoanAvailability(q.chainId, token.address, amount);
  return { ...r, premium: aavePremium(amount, r.premiumBps), checkedAt: new Date().toISOString() };
});
