import { AppError } from "@/lib/api/errors";
import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { preferencesSchema } from "@/lib/validation/schemas";

export const GET = userRoute({ rateLimit: { name: "prefs", rule: RATE_LIMITS.read } }, async ({ supabase, user }) => {
  const { data, error } = await supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle();
  if (error) throw new AppError("INTERNAL", "Loading preferences failed.");
  return { preferences: data };
});

export const PUT = userRoute({ rateLimit: { name: "prefs-write", rule: RATE_LIMITS.write } }, async ({ supabase, user, req }) => {
  const p = await parseJson(req, preferencesSchema);
  const { data, error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: user.id, default_chain_id: p.defaultChainId, slippage_bps: p.slippageBps, min_profit_bps: p.minProfitBps })
    .select("*")
    .single();
  if (error) throw new AppError("INTERNAL", "Saving preferences failed.");
  return { preferences: data };
});
