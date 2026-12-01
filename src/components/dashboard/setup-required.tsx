import { Database, KeyRound } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

/** Shown instead of the dashboard when Supabase credentials have not been provided. */
export function SetupRequired() {
  const vars = [
    ["NEXT_PUBLIC_SUPABASE_URL", "Project URL (Settings → API)"],
    ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "Publishable key (or legacy anon key as NEXT_PUBLIC_SUPABASE_ANON_KEY)"],
    ["SUPABASE_SECRET_KEY", "Secret key, server only (or legacy SUPABASE_SERVICE_ROLE_KEY)"],
  ];
  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-xl glass rounded-[20px] p-6 shadow-sm sm:p-8">
        <Logo />
        <div className="mt-6 flex size-11 items-center justify-center rounded-xl bg-warning-soft text-warning">
          <Database className="size-5" />
        </div>
        <h1 className="mt-4 text-xl font-medium tracking-[-0.025em] text-foreground">Connect your Supabase project</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The dashboard needs Supabase for accounts and persistence. Add these values to <code className="font-mono text-foreground">.env.local</code>, run{" "}
          <code className="font-mono text-foreground">supabase/supabase.sql</code> in the Supabase SQL editor, then restart the dev server.
        </p>
        <ul className="mt-5 divide-y divide-border rounded-lg border border-border">
          {vars.map(([k, v]) => (
            <li key={k} className="flex items-start gap-3 px-4 py-3">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-subtle" />
              <div className="min-w-0">
                <p className="break-all font-mono text-[13px] text-foreground">{k}</p>
                <p className="text-xs text-muted">{v}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/docs#configuration">Configuration guide</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
