import type { Metadata } from "next";
import Link from "next/link";
import { LayoutTemplate, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";
import { StrategyList } from "@/components/strategies/strategy-list";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "My Strategies" };

export default function StrategiesPage() {
  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="My strategies"
        description="Saved routes, their latest simulation and status. Only you can see these."
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link href="/dashboard/strategies/new#templates">
                <LayoutTemplate />
                Browse templates
              </Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/strategies/new">
                <Plus />
                New strategy
              </Link>
            </Button>
          </>
        }
      />
      <StrategyList />
    </PageTransition>
  );
}
