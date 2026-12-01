"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Link2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useAccount, useSignMessage } from "wagmi";
import { isSupportedChainId } from "@/config/chains";
import { Button } from "@/components/ui/button";
import { qk, useWallets } from "@/hooks/queries";
import { api } from "@/lib/api/client";

export function useIsLinked(address: string | undefined) {
  const wallets = useWallets();
  const linked = Boolean(address && wallets.data?.wallets.some((w) => w.address === address.toLowerCase()));
  return { linked, loading: wallets.isLoading, error: wallets.error };
}

/**
 * Links the connected wallet to the signed-in account via a server-issued,
 * single-use EIP-4361 challenge. Signing costs nothing and authorizes nothing.
 */
export function WalletLinkButton({ onLinked, size = "sm" }: { onLinked?: () => void; size?: "sm" | "md" }) {
  const { address, chainId, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  if (!isConnected || !address) return null;
  if (!chainId || !isSupportedChainId(chainId)) {
    return (
      <Button size={size} variant="secondary" disabled>
        Switch to a supported network to link
      </Button>
    );
  }

  const addr = address;
  async function link() {
    setBusy(true);
    try {
      const { message } = await api<{ message: string; expiresAt: string }>("/api/wallets/challenge", { body: { address: addr, chainId } });
      let signature: `0x${string}`;
      try {
        signature = await signMessageAsync({ message });
      } catch (e) {
        toast.message("Signature request cancelled", { description: (e as { shortMessage?: string }).shortMessage ?? "No wallet was linked." });
        return;
      }
      await api("/api/wallets/verify", { body: { message, signature } });
      await qc.invalidateQueries({ queryKey: qk.wallets });
      toast.success("Wallet linked", { description: `${addr.slice(0, 6)}…${addr.slice(-4)} is now linked to your account.` });
      onLinked?.();
    } catch (e) {
      toast.error("Wallet linking failed", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size={size} onClick={() => void link()} loading={busy}>
      <Link2 />
      Link connected wallet
    </Button>
  );
}

export function LinkExplainer() {
  return (
    <p className="flex gap-2 text-xs text-muted">
      <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" />
      You&apos;ll sign a plain-text message containing a one-time nonce. It cannot move funds or grant token approvals.
    </p>
  );
}
