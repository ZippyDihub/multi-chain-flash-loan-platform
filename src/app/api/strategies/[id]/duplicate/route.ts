import { userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { duplicateStrategy } from "@/services/strategies";

export const POST = userRoute<{ id: string }>({ rateLimit: { name: "strategies-write", rule: RATE_LIMITS.write } }, async ({ supabase, user, params }) => ({
  strategy: await duplicateStrategy(supabase, user.id, params.id),
}));
