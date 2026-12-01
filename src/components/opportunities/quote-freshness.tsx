"use client";

import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";

const STALE_AFTER_SECONDS = 30;

/** Live age of a quote batch. Quotes older than 30s are flagged stale. */
export function QuoteFreshness({ quotedAt, blockNumber }: { quotedAt: string; blockNumber: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const age = Math.max(0, Math.floor((now - new Date(quotedAt).getTime()) / 1000));
  const stale = age > STALE_AFTER_SECONDS;
  return (
    <Badge tone={stale ? "warning" : "success"} aria-live="polite">
      <Clock />
      {stale ? `Stale · ${age}s old` : `Fresh · ${age}s`} · block {Number(blockNumber).toLocaleString("en")}
    </Badge>
  );
}

export function useIsStale(quotedAt: string | undefined) {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (!quotedAt) return;
    const check = () => setStale(Date.now() - new Date(quotedAt).getTime() > STALE_AFTER_SECONDS * 1000);
    check();
    const t = setInterval(check, 1000);
    return () => clearInterval(t);
  }, [quotedAt]);
  return stale;
}
