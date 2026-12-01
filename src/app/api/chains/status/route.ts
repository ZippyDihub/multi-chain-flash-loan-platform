import { publicRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { getAllChainConnections } from "@/services/chains/status";

export const GET = publicRoute({ rateLimit: { name: "chains-status", rule: RATE_LIMITS.read } }, async () => ({
  chains: await getAllChainConnections(),
}));
