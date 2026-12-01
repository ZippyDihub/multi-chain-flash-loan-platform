import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";
import { ErrorState } from "@/components/shared/states";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login");
  const [executions, sims] = await Promise.all([
    auth.supabase.from("executions").select("*").order("created_at", { ascending: false }).limit(1000),
    auth.supabase.from("strategy_simulations").select("id", { count: "exact", head: true }),
  ]);
  return (
    <PageTransition className="space-y-6">
      <PageHeader title="Analytics" description="Built only from your persisted executions and verified receipts. Estimated and realized figures are always labeled separately." />
      {executions.error ? (
        <ErrorState message="Could not load executions. Confirm supabase/supabase.sql has been run in your Supabase SQL editor." />
      ) : (
        <AnalyticsView executions={executions.data} simulationCount={sims.count ?? 0} />
      )}
    </PageTransition>
  );
}
