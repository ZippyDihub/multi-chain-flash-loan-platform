import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { prepareRequestSchema } from "@/lib/validation/schemas";
import { prepareExecution } from "@/services/executions";

/**
 * Builds and simulates the transaction server-side. Returns unsigned
 * transaction fields; the user must approve it in their own wallet.
 */
export const POST = userRoute({ rateLimit: { name: "prepare", rule: RATE_LIMITS.prepare } }, async ({ supabase, user, req }) => {
  const body = await parseJson(req, prepareRequestSchema);
  return prepareExecution(supabase, user.id, body.strategyId, body.walletAddress, { force: body.force === true });
});
