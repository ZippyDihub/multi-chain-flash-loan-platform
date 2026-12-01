"use client";

import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { CHAINS, type SupportedChainId } from "@/config/chains";
import { SectionCard } from "@/components/shared/section-card";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { useProviders } from "@/hooks/queries";
import { useNetwork } from "@/hooks/use-network";
import { formatBps } from "@/lib/calculations/format";
import { cn } from "@/lib/utils";

function Row({ ok, warn, label, detail }: { ok: boolean; warn?: boolean; label: string; detail: string }) {
  const Icon = ok ? CheckCircle2 : warn ? CircleSlash : XCircle;
  return (
    <li className="flex items-start gap-3 px-5 py-3">
      <Icon className={cn("mt-0.5 size-4 shrink-0", ok ? "text-success" : warn ? "text-warning" : "text-danger")} />
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
    </li>
  );
}

/** What live data is available on the selected network, and why not when it isn't. */
export function LiveDataPanel({ chainId: forced }: { chainId?: SupportedChainId }) {
  const { chainId: selected } = useNetwork();
  const chainId = forced ?? selected;
  const { data, isLoading, error } = useProviders();
  const row = data?.chains.find((c) => c.chainId === chainId);

  return (
    <SectionCard title="Live data availability" description={CHAINS[chainId].name} flush>
      {isLoading ? (
        <LoadingSkeleton rows={3} className="p-5" />
      ) : error ? (
        <div className="p-4">
          <ErrorState message={error.message} />
        </div>
      ) : row ? (
        <ul className="divide-y divide-border">
          <Row
            ok={row.aave.status === "verified"}
            warn={row.aave.status === "not_configured"}
            label="Aave V3 flash loans"
            detail={row.aave.status === "verified" ? `Verified · premium ${formatBps(BigInt(row.aave.premiumBps))}` : row.aave.reason}
          />
          {row.dexes.map((d) => (
            <Row key={d.id} ok={d.verified} warn={d.reason === "RPC endpoint not configured."} label={d.name} detail={d.verified ? "Router, factory and quoter verified on-chain" : (d.reason ?? "Not verified")} />
          ))}
          <Row
            ok={row.receiver.status === "ready"}
            warn={row.receiver.status === "not_deployed" || row.receiver.status === "not_configured"}
            label="FlashForge receiver"
            detail={row.receiver.status === "ready" ? "Deployed, bound to Aave pool, active" : row.receiver.reason}
          />
        </ul>
      ) : null}
    </SectionCard>
  );
}
