import { parseQuery, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { executionListQuerySchema } from "@/lib/validation/schemas";
import { listExecutions, refreshPending } from "@/services/executions";

export const GET = userRoute({ rateLimit: { name: "executions-read", rule: RATE_LIMITS.read } }, async ({ supabase, req }) => {
  const q = parseQuery(req, executionListQuerySchema);
  const rows = await listExecutions(supabase, {
    limit: q.limit,
    ...(q.chainId ? { chainId: q.chainId } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.q ? { q: q.q } : {}),
  });
  return { executions: await refreshPending(supabase, rows) };
});
