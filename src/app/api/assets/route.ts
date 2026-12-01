import { z } from "zod";
import { publicRoute, parseQuery } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { chainIdSchema } from "@/lib/validation/schemas";
import { getAaveStatus, getFlashLoanAssets } from "@/services/flash-loans/aave";

/** Curated tokens with live Aave V3 flash-loan eligibility and reserve liquidity. */
export const GET = publicRoute({ rateLimit: { name: "assets", rule: RATE_LIMITS.quote } }, async ({ req }) => {
  const { chainId } = parseQuery(req, z.object({ chainId: chainIdSchema }));
  const provider = await getAaveStatus(chainId);
  if (provider.status !== "verified") return { chainId, provider, assets: [], fetchedAt: new Date().toISOString() };
  return { chainId, provider, assets: await getFlashLoanAssets(chainId), fetchedAt: new Date().toISOString() };
});
