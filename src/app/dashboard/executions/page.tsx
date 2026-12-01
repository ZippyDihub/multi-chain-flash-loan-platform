import type { Metadata } from "next";
import { ExecutionHistory } from "@/components/executions/execution-history";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";

export const metadata: Metadata = { title: "Executions" };

export default function ExecutionsPage() {
  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Executions"
        description="Every prepared and submitted transaction. Submitted is not confirmed — status changes only when the server reads the on-chain receipt."
      />
      <ExecutionHistory />
    </PageTransition>
  );
}
