"use client";

import { Coins } from "lucide-react";
import { CHAINS } from "@/config/chains";
import { StatCard } from "@/components/shared/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAssets } from "@/hooks/queries";
import { useNetwork } from "@/hooks/use-network";

export function AssetsStat() {
  const { chainId } = useNetwork();
  const { data, isLoading, error } = useAssets(chainId);
  const eligible = data?.assets.filter((a) => a.eligible).length;
  return (
    <StatCard
      label="Flash-loanable assets"
      icon={Coins}
      value={isLoading ? <Skeleton className="h-8 w-16" /> : error || data?.provider.status !== "verified" ? "—" : `${eligible}/${data.assets.length}`}
      hint={error ? "Unavailable" : data?.provider.status !== "verified" && data ? "Aave V3 unavailable" : `Curated tokens on ${CHAINS[chainId].shortName}`}
    />
  );
}
