import { userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { listTemplates } from "@/services/strategies/templates";

/** Curated strategy templates (validated against the reviewed chain/token/DEX config). */
export const GET = userRoute({ rateLimit: { name: "templates", rule: RATE_LIMITS.read } }, async ({ supabase }) => ({
  templates: await listTemplates(supabase),
}));
