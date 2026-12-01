"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { SupportedChainId } from "@/config/chains";
import { api } from "@/lib/api/client";
import type {
  AssetsResponse,
  ChainStatusResponse,
  ExecutionResponse,
  ExecutionsResponse,
  PreferencesResponse,
  ProvidersResponse,
  StrategiesResponse,
  WalletsResponse,
} from "@/types/api";
import type { ExecutionStatus } from "@/types/database";

export const qk = {
  chainStatus: ["chain-status"] as const,
  providers: ["providers"] as const,
  assets: (chainId: number) => ["assets", chainId] as const,
  strategies: (archived: boolean) => ["strategies", archived] as const,
  strategy: (id: string) => ["strategy", id] as const,
  executions: (f: object) => ["executions", f] as const,
  execution: (id: string) => ["execution", id] as const,
  wallets: ["wallets"] as const,
  preferences: ["preferences"] as const,
};

export function useChainStatus() {
  return useQuery({ queryKey: qk.chainStatus, queryFn: () => api<ChainStatusResponse>("/api/chains/status"), refetchInterval: 30_000 });
}

export function useProviders() {
  return useQuery({ queryKey: qk.providers, queryFn: () => api<ProvidersResponse>("/api/providers/status"), staleTime: 60_000 });
}

export function useAssets(chainId: SupportedChainId) {
  return useQuery({
    queryKey: qk.assets(chainId),
    queryFn: () => api<AssetsResponse>(`/api/assets?chainId=${chainId}`),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useStrategies(archived = false) {
  return useQuery({ queryKey: qk.strategies(archived), queryFn: () => api<StrategiesResponse>(`/api/strategies${archived ? "?archived=1" : ""}`) });
}

export interface ExecutionFilters {
  chainId?: SupportedChainId;
  status?: ExecutionStatus;
  q?: string;
}

export function useExecutions(f: ExecutionFilters = {}) {
  const params = new URLSearchParams();
  if (f.chainId) params.set("chainId", String(f.chainId));
  if (f.status) params.set("status", f.status);
  if (f.q) params.set("q", f.q);
  params.set("limit", "100");
  return useQuery({
    queryKey: qk.executions(f),
    queryFn: () => api<ExecutionsResponse>(`/api/executions?${params}`),
    placeholderData: keepPreviousData,
  });
}

/** Polls while the execution is awaiting on-chain confirmation. */
export function useExecution(id: string, initial?: ExecutionResponse) {
  return useQuery({
    queryKey: qk.execution(id),
    queryFn: () => api<ExecutionResponse>(`/api/executions/${id}`),
    initialData: initial,
    refetchInterval: (q) => {
      const s = q.state.data?.execution.status;
      return s === "submitted" || s === "prepared" ? 6_000 : false;
    },
  });
}

export function useWallets() {
  return useQuery({ queryKey: qk.wallets, queryFn: () => api<WalletsResponse>("/api/wallets") });
}

export function usePreferences() {
  return useQuery({ queryKey: qk.preferences, queryFn: () => api<PreferencesResponse>("/api/preferences") });
}
