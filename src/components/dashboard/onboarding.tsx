"use client";

import { CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import { useAccount } from "wagmi";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { WalletConnectButton } from "@/components/web3/wallet-button";
import { cn } from "@/lib/utils";

/** First-run guide. Completion states reflect real wallet / database state only. */
export function Onboarding({ linkedWallets, strategies }: { linkedWallets: number; strategies: number }) {
  const { isConnected } = useAccount();
  const steps = [
    {
      done: isConnected,
      title: "Connect a wallet",
      body: "Use a browser wallet on one of the four supported networks. Connecting never sends a transaction.",
      action: <WalletConnectButton />,
    },
    {
      done: linkedWallets > 0,
      title: "Link it to your account",
      body: "Sign a one-time message so FlashForge can attribute transactions to you. No approvals or transfers.",
      action: (
        <Button size="sm" variant="secondary" asChild>
          <Link href="/dashboard/settings#wallets">Link wallet</Link>
        </Button>
      ),
    },
    {
      done: false,
      title: "Inspect live liquidity",
      body: "See which assets Aave V3 can flash-lend right now and scan routes across verified pools.",
      action: (
        <Button size="sm" variant="secondary" asChild>
          <Link href="/dashboard/opportunities">Explore opportunities</Link>
        </Button>
      ),
    },
    {
      done: strategies > 0,
      title: "Create a strategy",
      body: "Pick a curated template or choose an asset, two pools, slippage and a minimum profit. Then simulate it against live quotes.",
      action: (
        <Button size="sm" asChild>
          <Link href="/dashboard/strategies/new#templates">Start from a template</Link>
        </Button>
      ),
    },
  ];
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border bg-[linear-gradient(180deg,var(--ff-primary-soft),transparent)] px-5 py-5 sm:px-6">
        <h2 className="text-lg font-medium tracking-[-0.02em] text-foreground">Get started with FlashForge</h2>
        <p className="mt-1 text-sm text-muted">Four steps from a new account to a simulated strategy. Nothing here moves funds.</p>
      </div>
      <ol className="grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-y-0 xl:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className={cn("flex flex-col gap-3 p-5 sm:p-6 md:border-border", i % 2 === 0 && "md:border-r", i < 2 && "md:border-b xl:border-b-0", i < 3 && "xl:border-r")}>
            <div className="flex items-center gap-2">
              {s.done ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5 text-border-strong" />}
              <span className="text-xs font-medium text-subtle">Step {i + 1}</span>
            </div>
            <div>
              <h3 className="text-[16px] font-medium tracking-[-0.02em] text-foreground">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
            <div className="mt-auto pt-1">{s.action}</div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
