"use client";

import { Check, ChevronDown } from "lucide-react";
import { useAccount, useSwitchChain } from "wagmi";
import { toast } from "sonner";
import { CHAIN_LIST, CHAINS, type SupportedChainId } from "@/config/chains";
import { ChainIcon } from "@/components/shared/chain-icon";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useNetwork } from "@/hooks/use-network";
import { cn } from "@/lib/utils";

/**
 * Selects among the four supported networks only. There is intentionally no
 * way to add networks or RPC endpoints. If a wallet is connected, switching
 * also asks the wallet to switch (the user approves in the wallet).
 */
export function NetworkSelector({ compact }: { compact?: boolean }) {
  const { chainId, setChainId } = useNetwork();
  const { isConnected, chainId: walletChainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();

  async function select(id: SupportedChainId) {
    setChainId(id);
    if (isConnected && walletChainId !== id) {
      try {
        await switchChainAsync({ chainId: id });
      } catch (e) {
        const msg = (e as { shortMessage?: string }).shortMessage ?? "The wallet did not switch networks.";
        toast.message("Wallet network unchanged", { description: msg });
      }
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Network: ${CHAINS[chainId].name}. Change network`}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-white/[0.04] px-3 text-sm font-medium text-foreground backdrop-blur transition-colors hover:border-white/25 hover:bg-white/[0.08]"
        >
          <ChainIcon chainId={chainId} size={18} />
          <span className={cn(compact && "hidden sm:inline")}>{CHAINS[chainId].shortName}</span>
          <ChevronDown className="size-3.5 text-subtle" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Supported networks</DropdownMenuLabel>
        {CHAIN_LIST.map((c) => (
          <DropdownMenuItem key={c.id} onSelect={() => void select(c.id)}>
            <ChainIcon chainId={c.id} size={20} />
            <span className="flex-1">{c.name}</span>
            {c.id === chainId && <Check className="!text-primary-2" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
