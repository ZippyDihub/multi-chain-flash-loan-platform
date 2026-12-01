"use client";

import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NetworkSelector } from "@/components/web3/network-selector";
import { WalletConnectButton } from "@/components/web3/wallet-button";
import { WrongNetworkBanner } from "@/components/web3/wrong-network-banner";
import { LogoMark } from "./logo";
import { MobileSidebar } from "./mobile-sidebar";
import { PAGE_TITLES } from "./nav";
import { AppSidebar } from "./sidebar";
import { UserMenu } from "./user-menu";

const COLLAPSE_KEY = "ff:sidebar-collapsed";

export function AppShell({
  children,
  email,
  displayName,
  isAdmin,
}: {
  children: React.ReactNode;
  email: string | null;
  displayName: string | null;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  // Compact icon rail by default (the reference layout); expanded state is remembered per browser.
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const title = PAGE_TITLES.find((p) => p.match.test(pathname))?.title ?? "Dashboard";

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate persisted UI preference
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) !== "0");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        window.localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* storage unavailable */
      }
      return !c;
    });
  };

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:shadow-md">
        Skip to content
      </a>
      <AppSidebar collapsed={collapsed} onToggle={toggle} isAdmin={isAdmin} />
      <MobileSidebar open={mobileOpen} onOpenChange={setMobileOpen} isAdmin={isAdmin} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 bg-[var(--ff-background)]/70 backdrop-blur-xl lg:pt-4">
          <div className="mx-auto flex h-[72px] w-full max-w-[1320px] items-center gap-2 px-4 sm:gap-3 sm:px-8">
            <button
              type="button"
              className="glass-raised -ml-1 flex size-10 items-center justify-center rounded-2xl text-muted hover:text-foreground lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </button>
            <LogoMark size={36} className="rounded-xl lg:hidden" />
            <UserMenu email={email} displayName={displayName} variant="chip" />
            <span className="mx-1 hidden h-8 w-px bg-border-strong sm:block" aria-hidden />
            <p className="hidden min-w-0 flex-1 truncate text-[14px] text-subtle sm:block">
              <span className="text-subtle">FlashForge</span>
              <span className="mx-2 text-subtle/60">/</span>
              <span className="text-foreground">{title}</span>
            </p>
            <span className="flex-1 sm:hidden" />
            <NetworkSelector compact />
            <WalletConnectButton compact />
          </div>
          <div className="hairline mx-auto h-px w-full max-w-[1320px]" aria-hidden />
        </header>
        <WrongNetworkBanner />
        <main id="main" className="flex-1">
          <div className="mx-auto w-full max-w-[1320px] px-4 py-7 sm:px-8 sm:py-10">{children}</div>
        </main>
      </div>
    </div>
  );
}
