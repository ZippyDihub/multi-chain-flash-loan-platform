import { z } from "zod";
import { parseQuery, publicRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { chainIdSchema } from "@/lib/validation/schemas";
import { requireVerifiedAave } from "@/services/flash-loans/aave";

/** Live Aave V3 FLASHLOAN_PREMIUM_TOTAL (bps of 10,000). */
export const GET = publicRoute({ rateLimit: { name: "premium", rule: RATE_LIMITS.quote } }, async ({ req }) => {
  const { chainId } = parseQuery(req, z.object({ chainId: chainIdSchema }));
  const s = await requireVerifiedAave(chainId);
  return { chainId, provider: "aave-v3", pool: s.pool, premiumBps: s.premiumBps, source: "Pool.FLASHLOAN_PREMIUM_TOTAL()", checkedAt: s.checkedAt };
});
