import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageTransition } from "@/components/shared/page-transition";
import { StrategyDetail } from "@/components/strategies/strategy-detail";
import { AppError } from "@/lib/api/errors";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getStrategy, getStrategySimulations } from "@/services/strategies";

export const metadata: Metadata = { title: "Strategy" };

export default async function StrategyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login");
  const strategy = await getStrategy(auth.supabase, id).catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const [simulations, executions] = await Promise.all([
    getStrategySimulations(auth.supabase, strategy.id, 15),
    auth.supabase.from("executions").select("*").eq("strategy_id", strategy.id).order("created_at", { ascending: false }).limit(25),
  ]);
  return (
    <PageTransition>
      <Suspense>
        <StrategyDetail strategy={strategy} simulations={simulations} executions={executions.data ?? []} />
      </Suspense>
    </PageTransition>
  );
}
