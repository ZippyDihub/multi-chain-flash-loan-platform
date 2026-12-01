import { parseJson, userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { siweNonceRequestSchema } from "@/lib/validation/schemas";
import { createLinkChallenge } from "@/services/wallets/siwe";

export const POST = userRoute({ rateLimit: { name: "siwe", rule: RATE_LIMITS.auth } }, async ({ user, req }) => {
  const { address, chainId } = await parseJson(req, siweNonceRequestSchema);
  return createLinkChallenge(user.id, address, chainId);
});
