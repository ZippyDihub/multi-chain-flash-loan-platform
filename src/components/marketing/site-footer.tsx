import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.06]">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            Non-custodial tooling for designing, simulating and executing flash-loan strategies. Software only — not financial advice.
          </p>
        </div>
        <FooterCol title="Product" links={[["Dashboard", "/dashboard"], ["Opportunities", "/dashboard/opportunities"], ["Create strategy", "/dashboard/strategies/new"]]} />
        <FooterCol title="Resources" links={[["Documentation", "/docs"], ["Risks & limitations", "/docs#risks"], ["Troubleshooting", "/docs#troubleshooting"]]} />
        <FooterCol title="Account" links={[["Sign in", "/login"], ["Create account", "/signup"], ["Settings", "/dashboard/settings"]]} />
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-[1200px] px-4 py-5 text-xs text-subtle sm:px-6">
          Flash loans and DEX trading carry substantial risk, including total loss of gas spent on failed transactions. Simulations are not guarantees.
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-sm font-medium text-foreground">{title}</p>
      <ul className="mt-3 space-y-2">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href} className="text-sm text-muted transition-colors hover:text-foreground">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
