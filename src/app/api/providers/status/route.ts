import { publicRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { getProviderOverview } from "@/services/providers/overview";

/** Per-chain verification of Aave V3, DEX integrations and the FlashForge receiver. */
export const GET = publicRoute({ rateLimit: { name: "providers-status", rule: RATE_LIMITS.read } }, async () => ({
  chains: await getProviderOverview(),
}));
