import type { Metadata } from "next";
import Link from "next/link";
import { CHAIN_LIST } from "@/config/chains";
import { DEX_DEPLOYMENTS } from "@/config/dex";
import { AAVE_V3 } from "@/config/protocols/aave";
import { TOKENS } from "@/config/tokens";
import { ChainIcon } from "@/components/shared/chain-icon";
import { Badge } from "@/components/ui/badge";
import { formatFeeTier } from "@/lib/calculations/format";
import { FIELD_GUIDE, FIELD_ORDER } from "@/components/strategies/field-guide";
import { FieldGuideBody } from "@/components/strategies/field-help";
import { GAS_MODEL_DOC } from "./gas-model";

export const metadata: Metadata = { title: "Documentation" };

const TOC = [
  ["basics", "Flash loan basics"],
  ["chains", "Supported networks"],
  ["providers", "Providers & assets"],
  ["fields", "Strategy fields explained"],
  ["templates", "Strategy templates"],
  ["simulation", "How simulation works"],
  ["execution", "How execution works"],
  ["status", "Implemented vs. not supported"],
  ["risks", "Risks, fees & limitations"],
  ["configuration", "Environment configuration"],
  ["troubleshooting", "Troubleshooting"],
] as const;

export default function DocsPage() {
  return (
    <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[220px_1fr] lg:py-16">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-subtle">On this page</p>
        <nav aria-label="Documentation sections" className="mt-3">
          <ul className="flex flex-wrap gap-1 lg:flex-col">
            {TOC.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-md px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-white/[0.06] hover:text-foreground">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <article className="min-w-0 max-w-3xl">
        <Badge tone="primary">Documentation</Badge>
        <h1 className="mt-4 text-[34px] font-normal tracking-[-0.035em] text-foreground sm:text-[42px]">FlashForge documentation</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          What FlashForge does, how its numbers are produced, and what it deliberately does not do.
        </p>

        <Section id="basics" title="Flash loan basics">
          <P>
            A flash loan lets a smart contract borrow assets without collateral, provided the full amount plus a premium is returned before the same
            transaction ends. If repayment fails, the entire transaction reverts as if it never happened — except that the gas you paid is still spent.
          </P>
          <P>
            FlashForge strategies are two-leg cycles: borrow asset <Code>A</Code> from Aave V3, swap <Code>A → B</Code> on one DEX pool, swap{" "}
            <Code>B → A</Code> on a different pool, then repay <Code>amount + premium</Code>. Whatever remains above the repayment is profit, paid to the
            wallet that sent the transaction.
          </P>
        </Section>

        <Section id="chains" title="Supported networks">
          <P>FlashForge supports exactly these four networks. There is no custom network, RPC or chain ID configuration in the product.</P>
          <div className="mt-4 overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-white/[0.04] text-left text-xs text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Network</th>
                  <th className="px-4 py-2.5 font-medium">Chain ID</th>
                  <th className="px-4 py-2.5 font-medium">Native gas token</th>
                  <th className="px-4 py-2.5 font-medium">RPC variables (primary / backup)</th>
                </tr>
              </thead>
              <tbody>
                {CHAIN_LIST.map((c) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-2">
                        <ChainIcon chainId={c.id} size={18} />
                        {c.name}
                      </span>
                    </td>
                    <td className="tabular px-4 py-2.5">{c.id}</td>
                    <td className="px-4 py-2.5">{c.nativeSymbol}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">
                      {c.rpcEnvVar}
                      <br />
                      <span className="text-subtle">{c.rpcFallbackEnvVar}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="providers" title="Providers & assets">
          <P>
            <strong className="font-medium text-foreground">Flash-loan provider:</strong> Aave V3 on all four networks, using{" "}
            <Code>flashLoanSimple</Code>. Addresses come from the official{" "}
            <a className="text-primary hover:underline" href="https://github.com/bgd-labs/aave-address-book" target="_blank" rel="noopener noreferrer">
              Aave address book
            </a>
            ; at runtime the Pool is re-derived from <Code>PoolAddressesProvider.getPool()</Code> and must have bytecode. The premium is read live from{" "}
            <Code>FLASHLOAN_PREMIUM_TOTAL()</Code> — it is never hard-coded.
          </P>
          <P>
            <strong className="font-medium text-foreground">Assets:</strong> a curated token list per network. Each token&apos;s decimals are re-read
            on-chain, and flash-loan eligibility (reserve active, not paused, flash loans enabled) plus available liquidity come from the Aave pool.
          </P>
          <div className="mt-4 space-y-3">
            {CHAIN_LIST.map((c) => (
              <div key={c.id} className="rounded-lg border border-border p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <ChainIcon chainId={c.id} size={18} /> {c.name}
                </p>
                <p className="mt-2 text-sm text-muted">
                  <span className="text-foreground">Aave V3 pool:</span> <span className="break-all font-mono text-xs">{AAVE_V3[c.id]?.pool}</span>
                </p>
                <p className="mt-1 text-sm text-muted">
                  <span className="text-foreground">DEXes:</span>{" "}
                  {DEX_DEPLOYMENTS[c.id]
                    .map((d) => `${d.name}${d.kind === "v3" ? ` (${d.feeTiers.map(formatFeeTier).join(", ")})` : ` (${formatFeeTier(d.lpFee)} LP fee)`}`)
                    .join(" · ")}
                </p>
                <p className="mt-1 text-sm text-muted">
                  <span className="text-foreground">Tokens:</span> {TOKENS[c.id].map((t) => t.symbol).join(", ")}
                </p>
              </div>
            ))}
          </div>
        </Section>

        <Section id="fields" title="Strategy fields explained">
          <P>Every field in the strategy builder, what it does, how to pick a value, and what happens when you go higher or lower.</P>
          <div className="mt-4 space-y-3">
            {FIELD_ORDER.map((f) => (
              <div key={f} className="rounded-lg border border-border p-4">
                <p className="text-sm font-medium text-foreground">{FIELD_GUIDE[f].title}</p>
                <p className="mt-0.5 text-sm text-muted">{FIELD_GUIDE[f].short}</p>
                <div className="mt-2">
                  <FieldGuideBody field={f} />
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="templates" title="Strategy templates">
          <P>
            Templates are curated, network-independent strategy patterns (stablecoin loop, blue-chip fee-tier spread, cross-DEX spread). Each has a variant
            per network with values tuned for that network&apos;s liquidity and gas costs. Tokens are referenced by symbol and resolved to verified addresses
            per network, so a template keeps working when you enable more networks.
          </P>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>Pick a template on Create Strategy. Switching network in the builder loads that network&apos;s variant; every field stays editable.</li>
            <li>A network is <strong className="font-medium text-foreground">execution ready</strong> once the FlashForge receiver is deployed there and <Code>FLASHFORGE_RECEIVER_&lt;NETWORK&gt;</Code> is set. Elsewhere you can still estimate and simulate.</li>
            <li>Operators edit templates in <Code>supabase/supabase.sql</Code> (each column is documented there) and re-run the file.</li>
            <li>Templates were chosen from live scans as the smallest-loss route per pair. They are starting points, not profit promises — always press Estimate.</li>
          </ul>
        </Section>

        <Section id="simulation" title="How simulation works">
          <P>Simulation runs on the server. It has two levels, and the result always says which one produced it.</P>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>
              <strong className="font-medium text-foreground">Quote-based (Estimated).</strong> Leg 1 and leg 2 are quoted at the same block through
              Uniswap-style <Code>QuoterV2.quoteExactInputSingle</Code> or V2 <Code>getAmountsOut</Code>. The Aave premium is applied with Aave&apos;s
              exact rounding, slippage floors are computed, and gas is estimated with the approximate model below, priced via{" "}
              <Code>eth_gasPrice</Code> and converted into the borrowed asset with a live DEX quote.
            </li>
            <li>
              <strong className="font-medium text-foreground">On-chain (Simulated).</strong> When the FlashForge receiver is deployed on the network and
              you have linked a wallet, the exact <Code>executeArbitrage</Code> call is executed with <Code>eth_call</Code> from your wallet address,
              and gas comes from <Code>eth_estimateGas</Code>. A revert here (for example <Code>InsufficientProfit</Code>) is reported verbatim.
            </li>
          </ol>
          <GAS_MODEL_DOC />
          <P>
            All token arithmetic uses integer base units (<Code>bigint</Code>); nothing is converted to floating point. If any input — gas price,
            conversion rate, quote — is unavailable, the affected figure is shown as unavailable instead of being guessed.
          </P>
        </Section>

        <Section id="execution" title="How execution works">
          <ol className="mt-1 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>You link your wallet once by signing a one-time EIP-4361 message (no transaction, no approval).</li>
            <li>
              <strong className="font-medium text-foreground">Prepare:</strong> the server re-quotes, verifies the receiver contract (bytecode, Aave
              pool binding, not paused, routers approved), simulates from your wallet and records a <em>prepared</em> execution valid for 3 minutes.
            </li>
            <li>
              <strong className="font-medium text-foreground">Sign:</strong> your wallet shows the transaction; nothing is sent unless you approve it.
            </li>
            <li>
              <strong className="font-medium text-foreground">Submit:</strong> the server fetches the transaction by hash and checks that sender,
              receiver and calldata exactly match the prepared call before marking it <em>submitted</em>.
            </li>
            <li>
              <strong className="font-medium text-foreground">Verify:</strong> status becomes <em>confirmed</em> or <em>reverted</em> only from the
              transaction receipt. Realized profit is decoded from the contract&apos;s <Code>ArbitrageExecuted</Code> event; gas paid is{" "}
              <Code>gasUsed × effectiveGasPrice</Code>.
            </li>
          </ol>
        </Section>

        <Section id="status" title="Implemented vs. not supported">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <StatusList
              tone="success"
              title="Implemented"
              items={[
                "Aave V3 flashLoanSimple on four networks",
                "Uniswap V3, PancakeSwap V3 (single-hop exact input)",
                "SushiSwap V2, PancakeSwap V2 (direct pairs)",
                "Live liquidity, premium, quotes and gas price",
                "Opportunity scanning across verified pools",
                "Strategy CRUD, simulation history",
                "Wallet linking (EIP-4361) and verified execution tracking",
              ]}
            />
            <StatusList
              tone="warning"
              title="Not supported"
              items={[
                "Multi-asset flashLoan() or other flash-loan providers",
                "Multi-hop routes, aggregators or arbitrary calldata",
                "Networks other than the four listed",
                "Automated or scheduled execution (every tx is user-signed)",
                "Fiat (USD) valuation of profits",
                "Private mempool / MEV-protected submission",
              ]}
            />
          </div>
        </Section>

        <Section id="risks" title="Risks, fees & limitations">
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>Fees you pay: the Aave premium (read live), DEX pool fees (embedded in quotes) and network gas. FlashForge charges no platform fee.</li>
            <li>Markets move between quote, simulation and inclusion; slippage limits protect each leg but can cause reverts.</li>
            <li>MEV bots compete for the same spreads. Public-mempool transactions can be front-run, causing reverts.</li>
            <li>Reverted transactions still consume gas.</li>
            <li>The receiver contract is unaudited. Review it before deploying and consider a multisig owner.</li>
            <li>Rate limits are per server instance; multi-instance deployments need a shared limiter.</li>
          </ul>
        </Section>

        <Section id="configuration" title="Environment configuration">
          <P>
            Copy <Code>.env.example</Code> to <Code>.env.local</Code> and fill in values. Secrets are never sent to the browser; only{" "}
            <Code>NEXT_PUBLIC_*</Code> values are public.
          </P>
          <pre className="mt-3 overflow-x-auto glass rounded-[20px]-muted p-4 font-mono text-xs leading-relaxed text-foreground">{`NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   # or NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SECRET_KEY=sb_secret_...                         # server only
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=...                  # optional
ETHEREUM_RPC_URL=...  POLYGON_RPC_URL=...  BNB_CHAIN_RPC_URL=...  ARBITRUM_RPC_URL=...
POLYGON_RPC_URL_FALLBACK=https://polygon-bor-rpc.publicnode.com   # optional backup per network
FLASHFORGE_RECEIVER_ARBITRUM=0x...                        # after you deploy the contract`}</pre>
          <P>
            See the project README for the Supabase setup (supabase/supabase.sql), authentication settings and contract deployment.
          </P>
        </Section>

        <Section id="troubleshooting" title="Troubleshooting">
          <dl className="space-y-4 text-sm">
            <Faq q="“RPC endpoint not configured”">Set the network&apos;s RPC variable in .env.local and restart the server.</Faq>
            <Faq q="“Execution unavailable: No receiver contract configured”">
              Deploy the receiver (see README → Contracts) and set <Code>FLASHFORGE_RECEIVER_&lt;NETWORK&gt;</Code>. Quotes and estimates work without it.
            </Faq>
            <Faq q="“This wallet is not linked to your account”">Open Settings → Wallets and sign the link message with the connected wallet.</Faq>
            <Faq q="Simulation reverted with InsufficientProfit">
              At the current block the route cannot repay the loan plus premium and your minimum profit. This is the normal outcome for most routes.
            </Faq>
            <Faq q="Wallet shows “Wrong network”">Use the network selector to switch to one of the four supported networks.</Faq>
          </dl>
          <p className="mt-6 text-sm text-muted">
            Ready to try it? <Link href="/dashboard" className="text-primary hover:underline">Open the dashboard</Link>.
          </p>
        </Section>
      </article>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border pt-8 mt-10 first-of-type:mt-10">
      <h2 className="text-xl font-medium tracking-[-0.025em] text-foreground">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-sm leading-relaxed text-muted first:mt-0">{children}</p>;
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[12.5px] text-foreground ring-1 ring-inset ring-border">{children}</code>;
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-medium text-foreground">{q}</dt>
      <dd className="mt-1 text-muted">{children}</dd>
    </div>
  );
}

function StatusList({ title, items, tone }: { title: string; items: string[]; tone: "success" | "warning" }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <Badge tone={tone}>{title}</Badge>
      <ul className="mt-3 space-y-1.5 text-sm text-muted">
        {items.map((i) => (
          <li key={i}>• {i}</li>
        ))}
      </ul>
    </div>
  );
}
