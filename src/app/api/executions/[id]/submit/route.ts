import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { submitRequestSchema } from "@/lib/validation/schemas";
import { submitExecution } from "@/services/executions";

/** Associates a wallet-broadcast tx hash with a prepared execution after on-chain verification. */
export const POST = userRoute<{ id: string }>({ rateLimit: { name: "submit", rule: RATE_LIMITS.write } }, async ({ supabase, user, params, req }) => {
  const { txHash } = await parseJson(req, submitRequestSchema);
  return { execution: await submitExecution(supabase, user.id, params.id, txHash) };
});
