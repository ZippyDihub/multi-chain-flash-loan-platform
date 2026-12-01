import { BarChart3, BookOpen, Compass, History, Layers, LayoutDashboard, PlusCircle, Settings, ShieldCheck } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Match nested routes as active. */
  prefix?: boolean;
  exact?: boolean;
}

export const MAIN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/opportunities", label: "Opportunities", icon: Compass, prefix: true },
  { href: "/dashboard/strategies/new", label: "Create Strategy", icon: PlusCircle, exact: true },
  { href: "/dashboard/strategies", label: "My Strategies", icon: Layers, prefix: true },
  { href: "/dashboard/executions", label: "Executions", icon: History, prefix: true },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3, prefix: true },
];

export const SECONDARY_NAV: NavItem[] = [
  { href: "/docs", label: "Documentation", icon: BookOpen, prefix: true },
  { href: "/dashboard/settings", label: "Settings", icon: Settings, prefix: true },
];

export const ADMIN_NAV: NavItem = { href: "/dashboard/diagnostics", label: "Diagnostics", icon: ShieldCheck, prefix: true };

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  if (item.href === "/dashboard/strategies") {
    // "My Strategies" should not light up on the create page.
    return pathname.startsWith(item.href) && pathname !== "/dashboard/strategies/new";
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export const PAGE_TITLES: { match: RegExp; title: string }[] = [
  { match: /^\/dashboard$/, title: "Overview" },
  { match: /^\/dashboard\/opportunities/, title: "Opportunities" },
  { match: /^\/dashboard\/strategies\/new/, title: "Create Strategy" },
  { match: /^\/dashboard\/strategies\/[^/]+\/edit/, title: "Edit Strategy" },
  { match: /^\/dashboard\/strategies\/[^/]+/, title: "Strategy" },
  { match: /^\/dashboard\/strategies/, title: "My Strategies" },
  { match: /^\/dashboard\/executions\/[^/]+/, title: "Execution" },
  { match: /^\/dashboard\/executions/, title: "Executions" },
  { match: /^\/dashboard\/analytics/, title: "Analytics" },
  { match: /^\/dashboard\/settings/, title: "Settings" },
  { match: /^\/dashboard\/diagnostics/, title: "Diagnostics" },
];
