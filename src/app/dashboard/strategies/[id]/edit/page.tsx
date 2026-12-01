import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";
import { StrategyForm } from "@/components/strategies/strategy-form";
import { AppError } from "@/lib/api/errors";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getStrategy, strategyToInput } from "@/services/strategies";
import { formatUnits } from "viem";

export const metadata: Metadata = { title: "Edit Strategy" };

export default async function EditStrategyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login");
  const strategy = await getStrategy(auth.supabase, id).catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const defaults = strategyToInput(strategy, (raw, decimals) => formatUnits(BigInt(raw), decimals));
  return (
    <PageTransition className="space-y-6">
      <PageHeader title="Edit strategy" description={strategy.name} />
      <StrategyForm mode="edit" strategyId={strategy.id} defaults={defaults} />
    </PageTransition>
  );
}
