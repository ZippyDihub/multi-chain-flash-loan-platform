import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
      <div className="flex min-w-0 flex-col px-4 py-6 sm:px-8">
        <Link href="/" className="self-start" aria-label="FlashForge home">
          <Logo />
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
        <p className="text-center text-xs text-subtle">FlashForge never asks for seed phrases or private keys.</p>
      </div>
      <aside className="glass-hero relative m-4 hidden overflow-hidden rounded-[30px] lg:flex lg:flex-col lg:justify-center lg:px-12">
        <div aria-hidden className="absolute -right-24 -top-24 size-80 rounded-full bg-primary-soft blur-3xl" />
        <div className="relative">
          <p className="pill inline-flex px-3 py-1 text-[12px] text-muted">Non-custodial by design</p>
          <h2 className="mt-4 text-[30px] font-normal leading-[1.08] tracking-[-0.035em] text-foreground sm:text-[40px]">Your account stores strategies. Your wallet signs transactions.</h2>
          <ul className="mt-8 space-y-4 text-sm text-muted">
            {[
              "Account sign-in and wallet connection are separate — a wallet is never proof of identity here.",
              "Link wallets with a one-time signed message; no approvals or transfers.",
              "Every transaction is simulated server-side and approved by you in your wallet.",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
