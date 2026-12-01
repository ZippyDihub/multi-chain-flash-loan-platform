"use client";

import { AlertTriangle } from "lucide-react";
import { useAccount, useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/button";
import { CHAINS, isSupportedChainId } from "@/config/chains";
import { useNetwork } from "@/hooks/use-network";

/** Shown when the connected wallet is on a network FlashForge does not support. */
export function WrongNetworkBanner() {
  const { isConnected, chainId } = useAccount();
  const { chainId: appChain } = useNetwork();
  const { switchChain, isPending } = useSwitchChain();
  if (!isConnected || chainId === undefined || isSupportedChainId(chainId)) return null;
  return (
    <div role="alert" className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-[1256px] flex-col gap-3 rounded-2xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm sm:w-[calc(100%-4rem)] sm:flex-row sm:items-center sm:justify-between">
      <span className="flex items-center gap-2 text-foreground">
        <AlertTriangle className="size-4 shrink-0 text-warning" />
        Your wallet is connected to an unsupported network (chain {chainId}). FlashForge supports Ethereum, Polygon, BNB Chain and Arbitrum only.
      </span>
      <Button size="sm" variant="secondary" loading={isPending} onClick={() => switchChain({ chainId: appChain })}>
        Switch to {CHAINS[appChain].shortName}
      </Button>
    </div>
  );
}
