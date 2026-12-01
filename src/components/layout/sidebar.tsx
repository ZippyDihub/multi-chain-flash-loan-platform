"use client";

import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { LogoMark } from "./logo";
import { ADMIN_NAV, MAIN_NAV, SECONDARY_NAV, isActive, type NavItem } from "./nav";

function NavLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = isActive(item, pathname);
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "group relative flex h-11 items-center gap-3 rounded-2xl px-3 text-[14px] transition-colors",
        active ? "text-foreground" : "text-subtle hover:text-foreground",
        collapsed && "mx-auto w-11 justify-center px-0",
      )}
    >
      {active && (
        <motion.span
          layoutId={collapsed ? "rail-active" : "sidebar-active"}
          className="glass-raised absolute inset-0 rounded-2xl"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
          aria-hidden
        />
      )}
      <item.icon className={cn("relative size-[19px] shrink-0 transition-colors", active ? "text-foreground" : "text-subtle group-hover:text-foreground")} />
      {!collapsed && <span className={cn("relative truncate", active && "font-medium")}>{item.label}</span>}
    </Link>
  );
  return collapsed ? (
    <Tooltip content={item.label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

function Divider({ collapsed }: { collapsed?: boolean }) {
  return <div className={cn("hairline my-3 h-px", collapsed ? "mx-auto w-9" : "mx-3")} aria-hidden />;
}

export function SidebarNav({ collapsed, isAdmin, onNavigate }: { collapsed?: boolean; isAdmin?: boolean; onNavigate?: () => void }) {
  const overview = MAIN_NAV.slice(0, 2);
  const build = MAIN_NAV.slice(2);
  const groups: { label: string; items: NavItem[] }[] = [
    { label: "Markets", items: overview },
    { label: "Strategies", items: build },
    { label: "Resources", items: [...SECONDARY_NAV, ...(isAdmin ? [ADMIN_NAV] : [])] },
  ];
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col overflow-y-auto px-3 py-2 scrollbar-thin">
      {groups.map((g, i) => (
        <div key={g.label}>
          {i > 0 && <Divider collapsed={collapsed} />}
          {!collapsed && <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-[0.12em] text-subtle/80">{g.label}</p>}
          <ul className="space-y-1">
            {g.items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} collapsed={collapsed} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Floating glass rail (collapsed) or panel (expanded) for desktop. */
export function AppSidebar({ collapsed, onToggle, isAdmin }: { collapsed: boolean; onToggle: () => void; isAdmin: boolean }) {
  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 84 : 248 }}
      transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
      className="glass sticky top-4 m-4 mr-0 hidden h-[calc(100dvh-2rem)] shrink-0 flex-col rounded-[28px] lg:flex"
    >
      <div className={cn("flex h-20 items-center", collapsed ? "justify-center" : "px-5")}>
        <Link href="/dashboard" aria-label="FlashForge overview" className="inline-flex items-center gap-2.5">
          <LogoMark size={44} className="rounded-2xl" />
          {!collapsed && <span className="text-[16px] font-semibold tracking-[-0.03em] text-foreground">FlashForge</span>}
        </Link>
      </div>
      <Divider collapsed={collapsed} />
      <SidebarNav collapsed={collapsed} isAdmin={isAdmin} />
      <div className="p-3">
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "flex h-10 w-full items-center gap-3 rounded-2xl px-3 text-[13px] text-subtle transition-colors hover:bg-white/[0.05] hover:text-foreground",
            collapsed && "justify-center px-0",
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="size-[18px]" /> : <ChevronsLeft className="size-[18px]" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </motion.aside>
  );
}
