"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Loader2, Rocket, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAccount, useSendTransaction, useSwitchChain } from "wagmi";
import { CHAINS, type SupportedChainId } from "@/config/chains";
import { ErrorState } from "@/components/shared/states";
import { DataLabelBadge } from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { WalletConnectButton } from "@/components/web3/wallet-button";
import { LinkExplainer, useIsLinked, WalletLinkButton } from "@/components/web3/wallet-linker";
import { api, ApiError } from "@/lib/api/client";
import { formatAmount, formatSigned } from "@/lib/calculations/format";
import { cn } from "@/lib/utils";
import type { PrepareResponse } from "@/types/api";
import { FeeBreakdown } from "./fee-breakdown";

type Phase = "requirements" | "preparing" | "review" | "signing" | "submitting";

function Req({ done, label, children }: { done: boolean; label: string; children?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="flex items-center gap-2 text-sm text-foreground">
        {done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-border-strong" />}
        {label}
      </span>
      {!done && children}
    </li>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ExecuteDialog({ strategyId, chainId, open, onOpenChange }: { strategyId: string; chainId: SupportedChainId; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { address, isConnected, chainId: walletChain } = useAccount();
  const { linked } = useIsLinked(address);
  const { switchChain, isPending: switching } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const [phase, setPhase] = useState<Phase>("requirements");
  const [prepared, setPrepared] = useState<PrepareResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  // Offered when the latest quote or simulation says the route cannot repay; the user decides.
  const [forceOffer, setForceOffer] = useState<{ message: string; gasHint?: string } | null>(null);
  const [forceAck, setForceAck] = useState(false);

  const onRightChain = walletChain === chainId;
  const ready = isConnected && linked && onRightChain;
  const [expired, setExpired] = useState(false);

  // Flip to "expired" when the on-chain deadline of the prepared call passes.
  useEffect(() => {
    if (!prepared) return;
    const ms = new Date(prepared.execution.expires_at).getTime() - Date.now();
    const t = setTimeout(() => setExpired(true), Math.max(0, ms));
    return () => clearTimeout(t);
  }, [prepared]);

  function reset() {
    setPhase("requirements");
    setPrepared(null);
    setExpired(false);
    setError(null);
    setAck(false);
    setForceOffer(null);
    setForceAck(false);
  }

  async function prepare(force = false) {
    if (!address) return;
    setError(null);
    setPhase("preparing");
    try {
      const res = await api<PrepareResponse>("/api/executions/prepare", { body: { strategyId, walletAddress: address, ...(force ? { force: true } : {}) } });
      setExpired(false);
      setForceOffer(null);
      setForceAck(false);
      setPrepared(res);
      setPhase("review");
    } catch (e) {
      const details = e instanceof ApiError ? (e.details as { canForce?: boolean; gasHint?: string } | undefined) : undefined;
      if (details?.canForce && !force) {
        setForceOffer({ message: (e as Error).message, ...(details.gasHint ? { gasHint: details.gasHint } : {}) });
      } else {
        setError((e as Error).message);
      }
      setPhase("requirements");
    }
  }

  async function signAndSubmit() {
    if (!prepared) return;
    setError(null);
    setPhase("signing");
    let hash: `0x${string}`;
    try {
      hash = await sendTransactionAsync({
        chainId,
        to: prepared.transaction.to,
        data: prepared.transaction.data,
        gas: BigInt(prepared.transaction.gas),
        value: 0n,
      });
    } catch (e) {
      setError((e as { shortMessage?: string }).shortMessage ?? "The wallet rejected or failed to send the transaction.");
      setPhase("review");
      return;
    }
    setPhase("submitting");
    // The RPC node may not see a fresh transaction immediately; retry for ~60s.
    for (let attempt = 0; attempt < 12; attempt++) {
      try {
        await api(`/api/executions/${prepared.execution.id}/submit`, { body: { txHash: hash } });
        await qc.invalidateQueries({ queryKey: ["executions"] });
        toast.success("Transaction submitted", { description: "Tracking confirmation from the on-chain receipt." });
        onOpenChange(false);
        router.push(`/dashboard/executions/${prepared.execution.id}`);
        return;
      } catch (e) {
        const retry = e instanceof ApiError && e.code === "UNAVAILABLE";
        if (!retry) {
          setError(`${(e as Error).message} Transaction hash: ${hash}`);
          setPhase("review");
          return;
        }
        await sleep(5000);
      }
    }
    setError(`The transaction was sent (${hash}) but is not yet visible to the server's RPC node. Open Executions to check later.`);
    setPhase("review");
  }

  const ev = prepared?.evaluation;
  const sim = prepared?.execution.estimate as { simulation?: { profit?: string; gasUnits?: string } } | undefined;
  const net = ev?.breakdown.netProfit ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (phase === "signing" || phase === "submitting") return;
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent open={open} size="lg" title="Execute strategy" description={`Atomic flash-loan transaction on ${CHAINS[chainId].name}. You approve it in your wallet.`}>
        {error && <ErrorState className="mb-4" title="Execution step failed" message={error} />}

        {(phase === "requirements" || phase === "preparing") && (
          <div className="space-y-4">
            <ul className="divide-y divide-border rounded-lg border border-border px-4">
              <Req done={isConnected} label="Wallet connected">
                <WalletConnectButton />
              </Req>
              <Req done={isConnected && onRightChain} label={`Wallet on ${CHAINS[chainId].shortName}`}>
                {isConnected && (
                  <Button size="sm" variant="secondary" loading={switching} onClick={() => switchChain({ chainId })}>
                    Switch network
                  </Button>
                )}
              </Req>
              <Req done={linked} label="Wallet linked to your account">
                <WalletLinkButton />
              </Req>
            </ul>
            {isConnected && !linked && <LinkExplainer />}
            <p className="text-sm text-muted">
              Preparing re-quotes the route on the server, verifies the receiver contract and routers, and simulates the exact call from your wallet with{" "}
              <code className="font-mono text-xs">eth_call</code>. If the route is not profitable, you decide whether to stop or send it anyway.
            </p>
            {forceOffer ? (
              <div className="space-y-3 rounded-lg border border-warning/40 bg-warning-soft/60 p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <ShieldAlert className="size-4 text-warning" />
                  Not profitable right now — expected to fail on-chain
                </p>
                <p className="text-sm text-muted">{forceOffer.message}</p>
                <p className="text-sm text-muted">
                  You can still send it. The contract keeps its safety floors, so it cannot complete at a loss: it will most likely revert on-chain,
                  nothing is traded or received, and you pay only the gas.{forceOffer.gasHint ? ` ${forceOffer.gasHint}` : ""} If prices move in your favor
                  before it lands, it executes normally.
                </p>
                <label className="flex items-start gap-2.5 text-sm text-foreground">
                  <input type="checkbox" className="mt-0.5 size-4 accent-[var(--ff-danger)]" checked={forceAck} onChange={(e) => setForceAck(e.target.checked)} />
                  I understand this transaction is expected to revert and I will pay the gas for it.
                </label>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button variant="secondary" onClick={() => void prepare()} loading={phase === "preparing" && !forceAck}>
                    Re-check prices
                  </Button>
                  <Button variant="danger" disabled={!ready || !forceAck} loading={phase === "preparing" && forceAck} onClick={() => void prepare(true)}>
                    Prepare anyway
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <Button disabled={!ready} loading={phase === "preparing"} onClick={() => void prepare()}>
                  Prepare &amp; simulate
                </Button>
              </div>
            )}
          </div>
        )}

        {ev && prepared && (phase === "review" || phase === "signing" || phase === "submitting") && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-3">
                <p className="flex items-center gap-2 text-xs text-muted">
                  Simulated profit (before gas) <DataLabelBadge label="simulated" />
                </p>
                <p className="tabular mt-1 text-lg font-semibold text-foreground">
                  {sim?.simulation?.profit ? `${formatAmount(sim.simulation.profit, ev.asset.decimals)} ${ev.asset.symbol}` : "—"}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="flex items-center gap-2 text-xs text-muted">
                  Projected net (after gas) <DataLabelBadge label="estimated" />
                </p>
                <p className={cn("tabular mt-1 text-lg font-semibold", net === null ? "text-warning" : BigInt(net) > 0n ? "text-success" : "text-danger")}>
                  {net === null ? "Unavailable" : `${formatSigned(net, ev.asset.decimals)} ${ev.asset.symbol}`}
                </p>
              </div>
            </div>
            <details className="rounded-lg border border-border px-4 py-2">
              <summary className="cursor-pointer py-1 text-sm font-medium text-foreground">Full cost breakdown</summary>
              <div className="pt-2">
                <FeeBreakdown ev={ev} />
              </div>
            </details>
            {prepared.forced && (
              <p className="flex gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" />
                Prepared at your request WITHOUT a passing simulation. This transaction is expected to revert on-chain: you will pay the gas and receive
                nothing, unless prices move in your favor before it is mined.
              </p>
            )}
            {!prepared.forced && net !== null && BigInt(net) <= 0n && (
              <p className="flex gap-2 rounded-md border border-warning/30 bg-warning-soft p-3 text-sm text-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
                Estimated gas exceeds the simulated profit. Executing would likely lose money overall even if the transaction succeeds.
              </p>
            )}
            <label className="flex items-start gap-2.5 text-sm text-muted">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--ff-primary)]" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={phase !== "review"} />
              I understand prices can move before inclusion, the transaction may revert, and gas is spent either way. This is not a guarantee of profit.
            </label>
            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-subtle">
                {expired ? "This preparation expired — prepare again." : `Valid until ${new Date(prepared.execution.expires_at).toLocaleTimeString()} (on-chain deadline).`}
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={reset} disabled={phase !== "review"}>
                  Start over
                </Button>
                <Button onClick={() => void signAndSubmit()} disabled={!ack || expired || phase !== "review" || !onRightChain} loading={phase === "signing" || phase === "submitting"}>
                  {phase === "submitting" ? <Loader2 className="animate-spin" /> : <Rocket />}
                  {phase === "signing" ? "Confirm in wallet…" : phase === "submitting" ? "Verifying on-chain…" : prepared.forced ? "Send anyway" : "Sign & send"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
