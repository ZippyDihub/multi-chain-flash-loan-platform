import { AppError } from "@/lib/api/errors";
import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { profileSchema } from "@/lib/validation/schemas";

export const GET = userRoute({ rateLimit: { name: "profile", rule: RATE_LIMITS.read } }, async ({ supabase, user }) => {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) throw new AppError("INTERNAL", "Loading profile failed.");
  return { profile: data, email: user.email ?? null };
});

export const PATCH = userRoute({ rateLimit: { name: "profile-write", rule: RATE_LIMITS.write } }, async ({ supabase, user, req }) => {
  const { displayName } = await parseJson(req, profileSchema);
  const { data, error } = await supabase.from("profiles").update({ display_name: displayName }).eq("id", user.id).select("*").single();
  if (error) throw new AppError("INTERNAL", "Saving profile failed.");
  return { profile: data };
});
