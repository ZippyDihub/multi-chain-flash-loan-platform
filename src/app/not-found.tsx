import Link from "next/link";
import { LogoMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-start justify-center px-6 sm:px-16">
      <LogoMark size={40} />
      <p className="numeral mt-8 text-[96px] leading-none text-foreground/90">404</p>
      <h1 className="mt-4 text-[28px] font-normal tracking-[-0.03em] text-foreground">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">The page may have moved, or you may not have access to it.</p>
      <div className="mt-6 flex gap-2">
        <Button asChild>
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
        <Button variant="secondary" asChild>
          <Link href="/">Home</Link>
        </Button>
      </div>
    </div>
  );
}
