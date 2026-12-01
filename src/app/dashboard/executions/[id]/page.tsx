import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExecutionDetail } from "@/components/executions/execution-detail";
import { PageTransition } from "@/components/shared/page-transition";
import { AppError } from "@/lib/api/errors";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getExecutionEvents, refreshExecution } from "@/services/executions";

export const metadata: Metadata = { title: "Execution" };

export default async function ExecutionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login");
  const execution = await refreshExecution(auth.supabase, id).catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const events = await getExecutionEvents(auth.supabase, execution.id);
  return (
    <PageTransition>
      <ExecutionDetail initial={{ execution, events }} />
    </PageTransition>
  );
}
