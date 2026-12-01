"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, LogOut, Unlink, Wallet, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useAccount } from "wagmi";
import { CHAIN_LIST, CHAINS, isSupportedChainId } from "@/config/chains";
import { FormField, PasswordField } from "@/components/auth/form-field";
import { AddressDisplay } from "@/components/shared/address-display";
import { ChainIcon, ChainLabel } from "@/components/shared/chain-icon";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WalletConnectButton } from "@/components/web3/wallet-button";
import { LinkExplainer, WalletLinkButton } from "@/components/web3/wallet-linker";
import { qk, usePreferences, useWallets } from "@/hooks/queries";
import { useNetwork } from "@/hooks/use-network";
import { api } from "@/lib/api/client";
import { formatBps } from "@/lib/calculations/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { passwordSchema, preferencesSchema } from "@/lib/validation/schemas";
import type { WalletLinkRow } from "@/types/database";

const NAV = [
  ["profile", "Profile"],
  ["security", "Account security"],
  ["wallets", "Wallets"],
  ["preferences", "Preferences"],
  ["application", "Application"],
] as const;

export function SettingsView({ email, displayName }: { email: string; displayName: string | null }) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Settings sections" className="lg:sticky lg:top-24 lg:self-start">
        <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:pb-0">
          {NAV.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="pill block whitespace-nowrap px-4 py-2 text-[13px] text-subtle transition-colors hover:border-white/30 hover:text-foreground">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 space-y-6">
        <ProfileSection email={email} displayName={displayName} />
        <SecuritySection email={email} />
        <WalletsSection />
        <PreferencesSection />
        <ApplicationSection />
      </div>
    </div>
  );
}

function ProfileSection({ email, displayName }: { email: string; displayName: string | null }) {
  const router = useRouter();
  const schema = z.object({ displayName: z.string().trim().max(60, "Maximum 60 characters") });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { displayName: displayName ?? "" } });
  const onSubmit = form.handleSubmit(async ({ displayName: name }) => {
    try {
      await api("/api/profile", { method: "PATCH", body: { displayName: name || null } });
      toast.success("Profile saved");
      form.reset({ displayName: name });
      router.refresh();
    } catch (e) {
      toast.error("Could not save profile", { description: (e as Error).message });
    }
  });
  return (
    <section id="profile" className="scroll-mt-24">
      <SectionCard title="Profile" description="How you appear in FlashForge">
        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Display name" placeholder="Optional" {...form.register("displayName")} error={form.formState.errors.displayName?.message} />
          <FormField label="Email" value={email} readOnly disabled hint="Managed by your Supabase account" />
          <div className="sm:col-span-2">
            <Button type="submit" loading={form.formState.isSubmitting} disabled={!form.formState.isDirty}>
              Save profile
            </Button>
          </div>
        </form>
      </SectionCard>
    </section>
  );
}

function SecuritySection({ email }: { email: string }) {
  const router = useRouter();
  const schema = z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });
  const supabase = getSupabaseBrowserClient();

  const onSubmit = form.handleSubmit(async ({ password }) => {
    if (!supabase) return;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return void toast.error("Password not updated", { description: error.message });
    toast.success("Password updated");
    form.reset();
  });

  async function signOutEverywhere() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) return void toast.error("Sign-out failed", { description: error.message });
    router.replace("/login");
    router.refresh();
  }

  return (
    <section id="security" className="scroll-mt-24">
      <SectionCard title="Account security" description={`Signed in as ${email}`}>
        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <PasswordField label="New password" autoComplete="new-password" hint="At least 10 characters, including a letter and a number." {...form.register("password")} error={form.formState.errors.password?.message} />
          <PasswordField label="Confirm new password" autoComplete="new-password" {...form.register("confirm")} error={form.formState.errors.confirm?.message} />
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" loading={form.formState.isSubmitting}>
              Update password
            </Button>
            <Button type="button" variant="secondary" onClick={() => void signOutEverywhere()}>
              <LogOut />
              Sign out of all sessions
            </Button>
          </div>
        </form>
      </SectionCard>
    </section>
  );
}

function WalletsSection() {
  const { data, isLoading, error } = useWallets();
  const { address, isConnected } = useAccount();
  const qc = useQueryClient();
  const [unlink, setUnlink] = useState<WalletLinkRow | null>(null);
  const connectedLinked = address && data?.wallets.some((w) => w.address === address.toLowerCase());

  return (
    <section id="wallets" className="scroll-mt-24">
      <SectionCard
        title="Wallets"
        description="Linked wallets can prepare executions. Linking proves control with a signed message; it never grants approvals."
        actions={!isConnected ? <WalletConnectButton /> : !connectedLinked ? <WalletLinkButton /> : <Badge tone="success">Connected wallet linked</Badge>}
        flush
      >
        {isConnected && !connectedLinked && (
          <div className="border-b border-border px-5 py-3">
            <LinkExplainer />
          </div>
        )}
        {isLoading ? (
          <LoadingSkeleton rows={2} className="p-5" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} />
          </div>
        ) : !data?.wallets.length ? (
          <EmptyState icon={Wallet} title="No linked wallets" description="Connect a wallet, then link it to run on-chain simulations and execute strategies." />
        ) : (
          <ul className="divide-y divide-border">
            {data.wallets.map((w) => (
              <li key={w.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <AddressDisplay value={w.address} chainId={isSupportedChainId(w.verified_chain_id) ? w.verified_chain_id : undefined} chars={6} />
                  <p className="text-xs text-muted">
                    Verified {formatDateTime(w.verified_at)}
                    {isSupportedChainId(w.verified_chain_id) ? ` on ${CHAINS[w.verified_chain_id].shortName}` : ""}
                    {address?.toLowerCase() === w.address && " · currently connected"}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setUnlink(w)}>
                  <Unlink />
                  Unlink
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <ConfirmDialog
        open={unlink !== null}
        onOpenChange={(o) => !o && setUnlink(null)}
        title="Unlink wallet?"
        description="You will need to sign a new link message before preparing executions from this wallet."
        confirmLabel="Unlink"
        onConfirm={async () => {
          if (!unlink) return;
          try {
            await api(`/api/wallets/${unlink.id}`, { method: "DELETE" });
            await qc.invalidateQueries({ queryKey: qk.wallets });
            toast.success("Wallet unlinked");
          } catch (e) {
            toast.error("Could not unlink", { description: (e as Error).message });
          }
        }}
      />
    </section>
  );
}

type PrefsIn = z.input<typeof preferencesSchema>;
type PrefsOut = z.output<typeof preferencesSchema>;

function PreferencesSection() {
  const { data, isLoading, error } = usePreferences();
  const { setChainId } = useNetwork();
  const qc = useQueryClient();
  const form = useForm<PrefsIn, unknown, PrefsOut>({ resolver: zodResolver(preferencesSchema), defaultValues: { defaultChainId: 1, slippageBps: 50, minProfitBps: 0 } });

  useEffect(() => {
    const p = data?.preferences;
    if (p) form.reset({ defaultChainId: p.default_chain_id, slippageBps: p.slippage_bps, minProfitBps: p.min_profit_bps });
  }, [data, form]);

  const save = useMutation({
    mutationFn: (v: PrefsOut) => api("/api/preferences", { method: "PUT", body: v }),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: qk.preferences });
      if (isSupportedChainId(v.defaultChainId)) setChainId(v.defaultChainId);
      toast.success("Preferences saved");
    },
    onError: (e) => toast.error("Could not save preferences", { description: (e as Error).message }),
  });

  return (
    <section id="preferences" className="scroll-mt-24">
      <SectionCard title="Preferences" description="Defaults for new strategies and scans. The network list is fixed to the four supported networks.">
        {isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorState message={error.message} />
        ) : (
          <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid grid-cols-1 gap-4 sm:grid-cols-3" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="pref-chain">Default network</Label>
              <Controller
                control={form.control}
                name="defaultChainId"
                render={({ field }) => (
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                    <SelectTrigger id="pref-chain">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CHAIN_LIST.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          <span className="inline-flex items-center gap-2">
                            <ChainIcon chainId={c.id} size={16} /> {c.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pref-slippage">Default slippage</Label>
              <Controller
                control={form.control}
                name="slippageBps"
                render={({ field }) => (
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                    <SelectTrigger id="pref-slippage">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[5, 10, 30, 50, 100, 200, 500].map((b) => (
                        <SelectItem key={b} value={String(b)}>
                          {formatBps(b)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pref-minprofit">Default minimum profit</Label>
              <Controller
                control={form.control}
                name="minProfitBps"
                render={({ field }) => (
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                    <SelectTrigger id="pref-minprofit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[0, 1, 5, 10, 25, 50, 100].map((b) => (
                        <SelectItem key={b} value={String(b)}>
                          {b === 0 ? "Break-even (0%)" : `${formatBps(b)} of loan`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" loading={save.isPending}>
                Save preferences
              </Button>
            </div>
          </form>
        )}
      </SectionCard>
    </section>
  );
}

interface ReadyResponse {
  ready: boolean;
  supabase: string;
  supabaseServerKey: boolean;
  walletConnect: boolean;
  rpcConfigured: Record<string, boolean>;
  rpcFallbackConfigured?: Record<string, boolean>;
}

function ConfigStatus({ ok }: { ok: boolean | undefined }) {
  if (ok === undefined) return <span className="text-subtle">…</span>;
  return ok ? <CheckCircle2 className="size-4 text-success" aria-label="Configured" /> : <XCircle className="size-4 text-warning" aria-label="Not configured" />;
}

function ApplicationSection() {
  const router = useRouter();
  const { data } = useQuery({
    queryKey: ["ready"],
    queryFn: async () => (await fetch("/api/ready", { cache: "no-store" })).json() as Promise<ReadyResponse>,
  });
  const rows: [string, React.ReactNode][] = [
    ["Supabase", <ConfigStatus key="s" ok={data ? data.supabase === "reachable" : undefined} />],
    ["Server key (verified records)", <ConfigStatus key="k" ok={data?.supabaseServerKey} />],
    ["WalletConnect", <ConfigStatus key="w" ok={data?.walletConnect} />],
    ...CHAIN_LIST.map((c): [string, React.ReactNode] => [`${c.shortName} RPC`, <ConfigStatus key={c.id} ok={data?.rpcConfigured[String(c.id)]} />]),
    ...CHAIN_LIST.map((c): [string, React.ReactNode] => [
      `${c.shortName} backup RPC (optional)`,
      <ConfigStatus key={`fb-${c.id}`} ok={data ? Boolean(data.rpcFallbackConfigured?.[String(c.id)]) : undefined} />,
    ]),
  ];
  const supabase = getSupabaseBrowserClient();
  return (
    <section id="application" className="scroll-mt-24">
      <SectionCard title="Application" description="FlashForge v0.1.0 · configuration status (values are never shown)" flush>
        <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 border-border px-5 py-2.5 text-sm sm:border-b">
              <dt className="text-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="text-xs text-muted">
            Supported networks: {CHAIN_LIST.map((c) => <ChainLabel key={c.id} chainId={c.id} className="mr-3 align-middle" />)}
          </p>
          <Button
            variant="secondary"
            onClick={async () => {
              await supabase?.auth.signOut();
              router.replace("/login");
              router.refresh();
            }}
          >
            <LogOut />
            Sign out
          </Button>
        </div>
      </SectionCard>
    </section>
  );
}
