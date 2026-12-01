"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { AlertTriangle, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChainIcon } from "@/components/shared/chain-icon";
import { isSupportedChainId } from "@/config/chains";

/**
 * Wallet connection control. Shows the real connection state only — no
 * balances and no simulated connection. Unsupported networks get a clear
 * recovery action (open the network switcher).
 */
export function WalletConnectButton({ compact }: { compact?: boolean }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, openAccountModal, openChainModal, openConnectModal, mounted }) => {
        const ready = mounted;
        if (!ready) return <div className="h-10 w-[140px] rounded-full bg-white/[0.04]" aria-hidden />;
        if (!account || !chain) {
          return (
            <Button size="sm" className="h-10 px-4" onClick={openConnectModal}>
              <Wallet />
              <span className={compact ? "hidden sm:inline" : undefined}>Connect wallet</span>
            </Button>
          );
        }
        if (chain.unsupported || !isSupportedChainId(chain.id)) {
          return (
            <Button size="sm" variant="danger" className="h-10 px-4" onClick={openChainModal}>
              <AlertTriangle />
              <span>Wrong network</span>
            </Button>
          );
        }
        return (
          <button
            type="button"
            onClick={openAccountModal}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-white/[0.04] pl-2 pr-3.5 text-sm font-medium text-foreground backdrop-blur transition-colors hover:border-white/25 hover:bg-white/[0.08]"
            aria-label={`Wallet ${account.address} connected. Open account menu`}
          >
            <ChainIcon chainId={chain.id} size={18} />
            <span className="font-mono text-[13px]">{account.displayName}</span>
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}
