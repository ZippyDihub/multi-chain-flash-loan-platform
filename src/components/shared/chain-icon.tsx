import { CHAINS, type SupportedChainId } from "@/config/chains";
import { cn } from "@/lib/utils";

const GLYPH: Record<SupportedChainId, string> = { 1: "E", 137: "P", 56: "B", 42161: "A" };

/** Neutral network mark: a small tinted disc with the network initial (no third-party logos). */
export function ChainIcon({ chainId, size = 20, className }: { chainId: SupportedChainId; size?: number; className?: string }) {
  const c = CHAINS[chainId];
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, background: c.color, fontSize: Math.round(size * 0.48) }}
    >
      {GLYPH[chainId]}
    </span>
  );
}

export function ChainLabel({ chainId, className }: { chainId: SupportedChainId; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <ChainIcon chainId={chainId} size={18} />
      <span className="truncate">{CHAINS[chainId].shortName}</span>
    </span>
  );
}
