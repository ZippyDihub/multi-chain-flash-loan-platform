import { userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { listWalletLinks } from "@/services/wallets/siwe";

export const GET = userRoute({ rateLimit: { name: "wallets", rule: RATE_LIMITS.read } }, async ({ supabase }) => ({
  wallets: await listWalletLinks(supabase),
}));
