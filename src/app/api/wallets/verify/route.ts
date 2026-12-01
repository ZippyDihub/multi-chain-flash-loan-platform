import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { siweVerifySchema } from "@/lib/validation/schemas";
import { verifyLinkChallenge } from "@/services/wallets/siwe";

export const POST = userRoute({ rateLimit: { name: "siwe", rule: RATE_LIMITS.auth } }, async ({ user, req }) => {
  const { message, signature } = await parseJson(req, siweVerifySchema);
  return { wallet: await verifyLinkChallenge(user.id, message, signature as `0x${string}`) };
});
