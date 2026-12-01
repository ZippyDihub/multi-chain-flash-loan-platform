import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { simulateRequestSchema } from "@/lib/validation/schemas";
import { simulateStrategy } from "@/services/strategies/simulate";

/** Re-quotes and (when possible) eth_call-simulates the strategy. Never sends a transaction. */
export const POST = userRoute<{ id: string }>({ rateLimit: { name: "simulate", rule: RATE_LIMITS.simulate } }, async ({ supabase, user, params, req }) => {
  const { walletAddress } = await parseJson(req, simulateRequestSchema);
  return simulateStrategy(supabase, user.id, params.id, walletAddress);
});
