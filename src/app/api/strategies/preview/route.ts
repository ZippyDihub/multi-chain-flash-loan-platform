import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { strategyInputSchema } from "@/lib/validation/schemas";
import { quoteFixedRoute } from "@/services/arbitrage/engine";
import { strategyToRoute, toStrategyRecord } from "@/services/strategies";

/** Quote-based estimate for an unsaved strategy configuration (nothing is persisted). */
export const POST = userRoute({ rateLimit: { name: "simulate", rule: RATE_LIMITS.simulate } }, async ({ req }) => {
  const input = await parseJson(req, strategyInputSchema);
  const record = toStrategyRecord(input);
  const route = strategyToRoute({ ...record, id: "preview", user_id: "", archived: false, created_at: "", updated_at: "" });
  const { evaluation } = await quoteFixedRoute(route);
  return { evaluation };
});
