import { NextResponse } from "next/server";
import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { strategyInputSchema, strategyPatchSchema } from "@/lib/validation/schemas";
import { deleteStrategy, getStrategy, getStrategySimulations, setArchived, updateStrategy } from "@/services/strategies";

type P = { id: string };

export const GET = userRoute<P>({ rateLimit: { name: "strategies-read", rule: RATE_LIMITS.read } }, async ({ supabase, params }) => {
  const strategy = await getStrategy(supabase, params.id);
  return { strategy, simulations: await getStrategySimulations(supabase, strategy.id) };
});

/** Full update of the strategy configuration. */
export const PUT = userRoute<P>({ rateLimit: { name: "strategies-write", rule: RATE_LIMITS.write } }, async ({ supabase, params, req }) => {
  const input = await parseJson(req, strategyInputSchema);
  return { strategy: await updateStrategy(supabase, params.id, input) };
});

/** Partial update — currently only archiving. */
export const PATCH = userRoute<P>({ rateLimit: { name: "strategies-write", rule: RATE_LIMITS.write } }, async ({ supabase, params, req }) => {
  const { archived } = await parseJson(req, strategyPatchSchema);
  return { strategy: await setArchived(supabase, params.id, archived) };
});

export const DELETE = userRoute<P>({ rateLimit: { name: "strategies-write", rule: RATE_LIMITS.write } }, async ({ supabase, params }) => {
  await deleteStrategy(supabase, params.id);
  return new NextResponse(null, { status: 204 });
});
