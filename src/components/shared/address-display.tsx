import { ExternalLink } from "lucide-react";
import { explorerAddressUrl, explorerTxUrl, type SupportedChainId } from "@/config/chains";
import { shortenAddress } from "@/lib/calculations/format";
import { cn } from "@/lib/utils";
import { CopyButton } from "./copy-button";

export function AddressDisplay({
  value,
  chainId,
  kind = "address",
  chars = 4,
  className,
}: {
  value: string;
  chainId?: SupportedChainId;
  kind?: "address" | "tx";
  chars?: number;
  className?: string;
}) {
  const href = chainId ? (kind === "tx" ? explorerTxUrl(chainId, value) : explorerAddressUrl(chainId, value)) : undefined;
  return (
    <span className={cn("inline-flex items-center gap-0.5 font-mono text-[13px] text-foreground", className)}>
      <span title={value}>{shortenAddress(value, chars)}</span>
      <CopyButton value={value} label={`Copy ${kind === "tx" ? "transaction hash" : "address"}`} />
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open in block explorer"
          className="inline-flex size-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-white/[0.06] hover:text-foreground"
        >
          <ExternalLink className="size-3.5" />
        </a>
      )}
    </span>
  );
}
