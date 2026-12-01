import {
  ArrowDownUp,
  ArrowRight,
  BadgeCheck,
  Calculator,
  CircleDollarSign,
  Eye,
  FileSearch,
  FlaskConical,
  History,
  KeyRound,
  Landmark,
  Layers,
  Lock,
  Radar,
  Repeat2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { CHAIN_LIST } from "@/config/chains";
import { DEX_DEPLOYMENTS } from "@/config/dex";
import { AAVE_V3 } from "@/config/protocols/aave";
import { ChainIcon } from "@/components/shared/chain-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Networks />
      <Features />
      <Security />
      <Risks />
      <FinalCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,var(--ff-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--ff-border)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,#000_40%,transparent_100%)] opacity-60"
      />
      <div className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-4 pb-16 pt-14 sm:px-6 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-24">
        <div>
          <Badge tone="primary" className="mb-5">
            <ShieldCheck />
            Non-custodial · Four verified networks
          </Badge>
          <h1 className="text-[38px] font-normal leading-[1.02] tracking-[-0.045em] text-foreground sm:text-[54px] lg:text-[66px]">
            Flash-loan strategies, <span className="text-primary">verified before you sign.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Borrow from Aave V3, route through verified DEX pools and repay in a single transaction. FlashForge shows live liquidity, fees, gas and
            projected net outcome — and simulates the exact call before your wallet ever asks for a signature.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/dashboard">
                Open dashboard
                <ArrowRight />
              </Link>
            </Button>
            <Button size="lg" variant="secondary" asChild>
              <Link href="/docs">Read the documentation</Link>
            </Button>
          </div>
          <p className="mt-6 text-xs text-subtle">No custody, no seed phrases, no hidden fees. Every transaction is approved in your own wallet.</p>
        </div>
        <RoutePreview />
      </div>
    </section>
  );
}

/** Illustrative anatomy of a FlashForge transaction (structure only — no fabricated figures). */
function RoutePreview() {
  const steps = [
    { icon: Landmark, title: "Borrow", detail: "Aave V3 flashLoanSimple", note: "Premium read live from the pool" },
    { icon: ArrowDownUp, title: "Swap leg 1", detail: "Asset → intermediate on DEX A", note: "Minimum output enforced on-chain" },
    { icon: Repeat2, title: "Swap leg 2", detail: "Intermediate → asset on DEX B", note: "Minimum output enforced on-chain" },
    { icon: BadgeCheck, title: "Repay & settle", detail: "Repay amount + premium", note: "Reverts unless minimum profit is met" },
  ];
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[36px] bg-primary/15 blur-3xl" aria-hidden />
      <div className="glass-hero relative rounded-[26px]">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div>
            <p className="text-sm font-medium text-foreground">Transaction anatomy</p>
            <p className="text-xs text-muted">One atomic transaction — all or nothing</p>
          </div>
          <Badge tone="neutral">Illustrative</Badge>
        </div>
        <ol className="space-y-0 px-5 py-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-4 pb-5 last:pb-0">
              {i < steps.length - 1 && <span className="absolute left-[17px] top-10 h-[calc(100%-36px)] w-px bg-border" aria-hidden />}
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-primary-soft text-primary">
                <s.icon className="size-4" />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-medium text-foreground">
                  <span className="mr-2 text-subtle tabular">0{i + 1}</span>
                  {s.title}
                </p>
                <p className="text-sm text-muted">{s.detail}</p>
                <p className="mt-0.5 text-xs text-subtle">{s.note}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="relative z-10 border-t border-white/10 px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-subtle">Net outcome</p>
          <p className="mt-1.5 font-mono text-[13px] leading-relaxed text-foreground">
            proceeds − borrowed − premium − gas = <span className="text-primary">net</span>
          </p>
          <p className="mt-1 text-xs text-muted">Live values appear in the dashboard, labeled as quoted, simulated or realized.</p>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-end md:gap-12">
      <div>
        <p className="pill inline-flex px-3 py-1 text-[12px] text-muted">{eyebrow}</p>
        <h2 className="mt-4 text-[30px] font-normal leading-[1.08] tracking-[-0.035em] text-foreground sm:text-[42px]">{title}</h2>
      </div>
      <p className="max-w-md text-[15px] leading-relaxed text-muted md:justify-self-end">{description}</p>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { title: "Inspect liquidity", body: "See which assets Aave V3 lets you flash-borrow on each network, with live reserve liquidity and the current premium." },
    { title: "Find or design a route", body: "Scan two-leg routes across verified pools, or build your own strategy with explicit slippage and minimum-profit limits." },
    { title: "Simulate exactly", body: "Every leg is quoted at one block. With the receiver deployed, the exact call is simulated from your wallet via eth_call." },
    { title: "Sign and verify", body: "You approve the transaction in your wallet. Status is confirmed only from the on-chain receipt and decoded events." },
  ];
  return (
    <section id="how-it-works" className="relative scroll-mt-20 py-24">
      <div className="hairline absolute inset-x-0 top-0 mx-auto h-px max-w-[1200px]" aria-hidden />
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <SectionHeading
          eyebrow="How it works"
          title="Borrow, trade and repay — in one transaction"
          description="A flash loan must be repaid within the same transaction. If the route cannot repay the loan plus premium, everything reverts and only gas is spent."
        />
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="glass rounded-[20px] p-5 ">
              <span className="numeral text-[44px] leading-none text-foreground/90">0{i + 1}</span>
              <h3 className="mt-4 text-[16px] font-medium tracking-[-0.02em] text-foreground">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Networks() {
  return (
    <section id="networks" className="relative scroll-mt-20 py-24">
      <div className="hairline absolute inset-x-0 top-0 mx-auto h-px max-w-[1200px]" aria-hidden />
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <SectionHeading
          eyebrow="Supported networks"
          title="Exactly four networks. Each one verified."
          description="Integrations are enabled per network only after contract bytecode and factory linkage are verified on-chain. No custom networks or RPC endpoints."
        />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CHAIN_LIST.map((c) => (
            <div key={c.id} className="glass rounded-[20px] p-5  transition-shadow hover:shadow-md">
              <div className="flex items-center gap-3">
                <ChainIcon chainId={c.id} size={32} />
                <div>
                  <p className="text-[16px] font-medium tracking-[-0.02em] text-foreground">{c.name}</p>
                  <p className="text-xs text-muted">Chain ID {c.id}</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2 text-sm">
                {AAVE_V3[c.id] && (
                  <li className="flex items-center gap-2 text-foreground">
                    <Landmark className="size-3.5 text-primary" />
                    Aave V3 flash loans
                  </li>
                )}
                {DEX_DEPLOYMENTS[c.id].map((d) => (
                  <li key={d.id} className="flex items-center gap-2 text-muted">
                    <ArrowDownUp className="size-3.5 text-subtle" />
                    {d.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  const items = [
    { icon: Layers, title: "Strategy builder", body: "Guided, validated two-leg strategies with exact base-unit arithmetic and token-decimal awareness." },
    { icon: CircleDollarSign, title: "Live liquidity checks", body: "Reserve status, flash-loan flags and available liquidity read directly from Aave V3 pools." },
    { icon: Radar, title: "Quote scanning", body: "QuoterV2 and router quotes across fee tiers, pinned to a single block for consistent comparisons." },
    { icon: Calculator, title: "Honest cost model", body: "Premium, pool fees, slippage floors and gas converted to the borrowed asset — or marked unavailable." },
    { icon: FlaskConical, title: "On-chain simulation", body: "eth_call and eth_estimateGas of the exact transaction from your linked wallet before you sign." },
    { icon: History, title: "Verified history", body: "Execution status derived from receipts, with gas paid, decoded events and explorer links." },
  ];
  return (
    <section className="relative py-24">
      <div className="hairline absolute inset-x-0 top-0 mx-auto h-px max-w-[1200px]" aria-hidden />
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <SectionHeading eyebrow="Platform" title="Everything a careful operator needs" description="Built for clarity: every number tells you where it came from." />
        <div className="mt-12 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {items.map((f) => (
            <div key={f.title} className="bg-[var(--ff-background)]/80 p-6 transition-colors hover:bg-white/[0.03]">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <f.icon className="size-[18px]" />
              </span>
              <h3 className="mt-4 text-[16px] font-medium tracking-[-0.02em] text-foreground">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Security() {
  const points = [
    { icon: KeyRound, title: "Your keys stay yours", body: "FlashForge never asks for seed phrases or private keys. Wallets are linked with a signed EIP-4361 message — no approvals, no transfers." },
    { icon: Lock, title: "Allowlisted execution", body: "The receiver contract only calls owner-approved routers and tokens, encodes swaps itself and accepts no arbitrary calldata or delegatecall." },
    { icon: ShieldCheck, title: "Callback validation", body: "Only the Aave Pool may call back, only for transactions this contract initiated, and only with the exact parameters it committed to." },
    { icon: Eye, title: "No withdrawal backdoor", body: "Profit is paid to the caller in the same transaction. The contract keeps no balance and has no owner sweep function." },
    { icon: FileSearch, title: "Server-verified records", body: "Executions are recorded only after the transaction hash is matched on-chain to the exact prepared call and sender." },
    { icon: BadgeCheck, title: "Row Level Security", body: "Strategies, preferences and history are isolated per user in Supabase Postgres with RLS on every table." },
  ];
  return (
    <section id="security" className="relative scroll-mt-20 py-24">
      <div className="hairline absolute inset-x-0 top-0 mx-auto h-px max-w-[1200px]" aria-hidden />
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <SectionHeading eyebrow="Security" title="Non-custodial by design" description="Security is treated as a product feature, from contract callbacks to database policies." />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {points.map((p) => (
            <div key={p.title} className="flex gap-4 glass rounded-[20px] p-5 ">
              <p.icon className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <h3 className="text-[16px] font-medium tracking-[-0.02em] text-foreground">{p.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{p.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Risks() {
  const risks = [
    "Price differences between pools are usually smaller than fees and gas; most routes are unprofitable most of the time.",
    "Quotes and simulations reflect state at a specific block. Prices can move before your transaction is mined.",
    "Competing bots and MEV searchers may capture the same opportunity first, causing your transaction to revert.",
    "A reverted transaction still costs gas. FlashForge cannot refund gas spent on failed transactions.",
    "Smart contracts can contain bugs. The FlashForge contracts have been statically analyzed but not externally audited.",
    "Nothing on this site is financial advice. You are responsible for every transaction you sign.",
  ];
  return (
    <section id="risks" className="relative scroll-mt-20 py-24">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="pill inline-flex px-3 py-1 text-[12px] text-muted">Risk disclosure</p>
          <h2 className="mt-4 text-[30px] font-normal leading-[1.08] tracking-[-0.035em] text-foreground sm:text-[40px]">Honest limitations</h2>
          <p className="mt-3 text-base leading-relaxed text-muted">
            A detected price difference is not proof that a profitable transaction can execute. FlashForge never labels a route profitable when the costs
            it can measure exceed the proceeds — and never promises profit.
          </p>
        </div>
        <ul className="grid gap-3">
          {risks.map((r) => (
            <li key={r} className="flex gap-3 glass rounded-[20px] p-4 text-sm leading-relaxed text-foreground ">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
              {r}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="glass-hero rounded-[30px] px-6 pb-20 pt-12 sm:px-12">
          <div className="relative z-10 grid gap-8 md:grid-cols-[minmax(0,1.2fr)_auto] md:items-end">
            <div>
              <p className="pill inline-flex px-3 py-1 text-[12px] text-muted">Get started</p>
              <h2 className="mt-4 text-[32px] font-normal leading-[1.05] tracking-[-0.035em] text-foreground sm:text-[46px]">Start with live data, not promises.</h2>
              <p className="mt-4 max-w-xl text-[15px] text-muted">Create an account, connect your wallet and inspect real flash-loan liquidity on four networks.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button size="lg" asChild>
                <Link href="/signup">Create free account</Link>
              </Button>
              <Button size="lg" variant="secondary" asChild>
                <Link href="/docs">Documentation</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
