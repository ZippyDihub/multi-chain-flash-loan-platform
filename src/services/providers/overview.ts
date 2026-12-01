import "server-only";
import { CHAIN_LIST, type SupportedChainId } from "@/config/chains";
import { AppError } from "@/lib/api/errors";
import { getAaveStatus, type ProviderStatus } from "@/services/flash-loans/aave";
import { getReceiverStatus, type ReceiverStatus } from "@/services/executions/receiver";
import { getDexStatuses } from "@/services/quotes/dex-status";

const reasonOf = (e: unknown) => (e instanceof AppError ? e.message : "Verification failed.");

export interface ProviderOverview {
  chainId: SupportedChainId;
  aave: ProviderStatus;
  dexes: {
    id: string;
    name: string;
    kind: "v2" | "v3";
    router: string;
    factory: string;
    quoter?: string;
    feeTiers?: readonly number[];
    lpFee?: number;
    source: string;
    verified: boolean;
    reason?: string;
    checkedAt: string;
  }[];
  receiver: ReceiverStatus;
}

async function getChainProviderOverview(chainId: SupportedChainId): Promise<ProviderOverview> {
  const now = () => new Date().toISOString();
  const [aave, dexes] = await Promise.all([
    getAaveStatus(chainId).catch(
      (e): ProviderStatus => ({ status: "failed", chainId, provider: "aave-v3", reason: reasonOf(e), checkedAt: now() }),
    ),
    getDexStatuses(chainId).catch(() => []),
  ]);
  const verified = dexes.filter((d) => d.verified).map((d) => d.dex);
  const receiver = await getReceiverStatus(chainId, verified).catch(
    (e): ReceiverStatus => ({ status: "failed", chainId, reason: reasonOf(e), checkedAt: now() }),
  );
  return {
    chainId,
    aave,
    dexes: dexes.map((d) => ({
      id: d.dex.id,
      name: d.dex.name,
      kind: d.dex.kind,
      router: d.dex.router,
      factory: d.dex.factory,
      ...(d.dex.kind === "v3" ? { quoter: d.dex.quoter, feeTiers: d.dex.feeTiers } : { lpFee: d.dex.lpFee }),
      source: d.dex.source,
      verified: d.verified,
      ...(d.reason ? { reason: d.reason } : {}),
      checkedAt: d.checkedAt,
    })),
    receiver,
  };
}

export function getProviderOverview(): Promise<ProviderOverview[]> {
  return Promise.all(CHAIN_LIST.map((c) => getChainProviderOverview(c.id)));
}
