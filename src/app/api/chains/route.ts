import { CHAIN_LIST } from "@/config/chains";
import { publicRoute } from "@/lib/api/route";

/** The fixed four-network allowlist. Not user-configurable. */
export const GET = publicRoute({}, async () => ({
  chains: CHAIN_LIST.map((c) => ({
    id: c.id,
    key: c.key,
    name: c.name,
    shortName: c.shortName,
    nativeSymbol: c.nativeSymbol,
    explorerUrl: c.explorerUrl,
  })),
}));
