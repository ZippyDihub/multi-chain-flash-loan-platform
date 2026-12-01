"use client";

import { History, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { CHAIN_LIST, type SupportedChainId } from "@/config/chains";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useExecutions } from "@/hooks/queries";
import type { ExecutionStatus } from "@/types/database";
import { ExecutionList } from "./execution-list";

const STATUSES: ExecutionStatus[] = ["prepared", "submitted", "confirmed", "reverted", "failed", "expired"];

export function ExecutionHistory() {
  const [chain, setChain] = useState("all");
  const [status, setStatus] = useState("all");
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);

  const { data, isLoading, error, isFetching } = useExecutions({
    ...(chain !== "all" ? { chainId: Number(chain) as SupportedChainId } : {}),
    ...(status !== "all" ? { status: status as ExecutionStatus } : {}),
    ...(q ? { q } : {}),
  });

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input className="pl-9" placeholder="Strategy name or full transaction hash" value={input} onChange={(e) => setInput(e.target.value)} aria-label="Search executions" />
        </div>
        <div className="grid grid-cols-2 gap-3 md:flex">
          <Select value={chain} onValueChange={setChain}>
            <SelectTrigger className="md:w-[160px]" aria-label="Filter by network">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All networks</SelectItem>
              {CHAIN_LIST.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.shortName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="md:w-[150px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s[0]!.toUpperCase() + s.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {isLoading ? (
        <LoadingSkeleton rows={5} className="p-5" />
      ) : error ? (
        <div className="p-4">
          <ErrorState message={error.message} />
        </div>
      ) : !data?.executions.length ? (
        <EmptyState
          icon={History}
          title={chain !== "all" || status !== "all" || q ? "No matching executions" : "No executions yet"}
          description="Executions are recorded when you prepare a strategy. Their status only advances from verified on-chain data."
        />
      ) : (
        <div className={isFetching ? "opacity-70 transition-opacity" : undefined}>
          <ExecutionList executions={data.executions} />
        </div>
      )}
    </Card>
  );
}
