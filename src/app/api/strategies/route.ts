import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { strategyInputSchema } from "@/lib/validation/schemas";
import { createStrategy, listStrategies } from "@/services/strategies";

export const GET = userRoute({ rateLimit: { name: "strategies-read", rule: RATE_LIMITS.read } }, async ({ supabase, req }) => ({
  strategies: await listStrategies(supabase, { includeArchived: req.nextUrl.searchParams.get("archived") === "1" }),
}));

export const POST = userRoute({ rateLimit: { name: "strategies-write", rule: RATE_LIMITS.write } }, async ({ supabase, user, req }) => {
  const input = await parseJson(req, strategyInputSchema);
  return { strategy: await createStrategy(supabase, user.id, input) };
});
