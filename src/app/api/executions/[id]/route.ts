import { userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { getExecutionEvents, refreshExecution } from "@/services/executions";

/** Returns the execution after refreshing its status from on-chain data. */
export const GET = userRoute<{ id: string }>({ rateLimit: { name: "executions-read", rule: RATE_LIMITS.read } }, async ({ supabase, params }) => {
  const execution = await refreshExecution(supabase, params.id);
  return { execution, events: await getExecutionEvents(supabase, execution.id) };
});
