import type { Metadata } from "next";
import { OpportunityBadgeLegend, OpportunityScanner } from "@/components/opportunities/opportunity-scanner";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";

export const metadata: Metadata = { title: "Opportunities" };

export default function OpportunitiesPage() {
  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Opportunities"
        description="Quote every verified pool pair for a flash-loanable asset at a single block. Results include the live Aave premium, pool fees, slippage floors and estimated gas."
        actions={<OpportunityBadgeLegend />}
      />
      <OpportunityScanner />
    </PageTransition>
  );
}
