"use client";

import { RefreshCw } from "lucide-react";
import { CHAINS, isSupportedChainId } from "@/config/chains";
import { ChainIcon } from "@/components/shared/chain-icon";
import { SectionCard } from "@/components/shared/section-card";
import { ErrorState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useChainStatus } from "@/hooks/queries";

const TONE = { online: "success", offline: "danger", mismatch: "danger", not_configured: "warning" } as const;
const LABEL = { online: "Online", offline: "Offline", mismatch: "Chain mismatch", not_configured: "No RPC" } as const;

/** Live RPC connectivity for the four supported networks. */
export function ConnectionStatus() {
  const { data, isLoading, error, refetch, isFetching } = useChainStatus();
  return (
    <SectionCard
      title="Network status"
      description="Primary and backup RPC, refreshed every 30s"
      actions={
        <Button variant="ghost" size="icon-sm" onClick={() => void refetch()} aria-label="Refresh network status">
          <RefreshCw className={isFetching ? "animate-spin" : undefined} />
        </Button>
      }
      flush
    >
      {error ? (
        <div className="p-4">
          <ErrorState message={error.message} />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {(isLoading ? Object.values(CHAINS).map((c) => ({ chainId: c.id, status: "loading" as const })) : (data?.chains ?? [])).map((c) => {
            if (!isSupportedChainId(c.chainId)) return null;
            return (
              <li key={c.chainId} className="flex items-center gap-3 px-6 py-3.5">
                <ChainIcon chainId={c.chainId} size={26} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{CHAINS[c.chainId].name}</p>
                  {c.status === "loading" ? (
                    <Skeleton className="mt-1 h-3 w-24" />
                  ) : c.status === "online" ? (
                    <p className="tabular truncate text-xs text-muted">Block {Number(c.blockNumber).toLocaleString("en")}</p>
                  ) : (
                    <p className="text-xs text-muted">{c.reason}</p>
                  )}
                  {c.status !== "loading" && c.endpoints.length > 0 && (
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-subtle">
                      {c.endpoints.map((e) => (
                        <span key={e.role} className="inline-flex items-center gap-1">
                          <span className={`size-1.5 rounded-full ${e.status === "online" ? "bg-success" : e.status === "mismatch" ? "bg-danger" : "bg-warning"}`} aria-hidden />
                          {e.role === "primary" ? "Primary" : "Backup"} {e.status === "online" ? `${e.latencyMs} ms` : e.status === "mismatch" ? "wrong chain" : "down"}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                {c.status !== "loading" &&
                  (c.status === "online" && c.usingFallback ? (
                    <Badge tone="warning" dot>
                      On backup
                    </Badge>
                  ) : (
                    <Badge tone={TONE[c.status]} dot>
                      {LABEL[c.status]}
                    </Badge>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
