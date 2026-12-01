/**
 * Pure aggregation over persisted execution records. Token amounts are summed
 * as bigint and only within the same unit (chain + asset, or chain native gas).
 */
import type { ExecutionRow } from "@/types/database";

const FINAL_STATUSES = ["confirmed", "reverted", "failed"] as const;

export function inRange(rows: ExecutionRow[], days: number | null, now = Date.now()): ExecutionRow[] {
  if (days === null) return rows;
  const from = now - days * 86_400_000;
  return rows.filter((r) => new Date(r.created_at).getTime() >= from);
}

export function successRate(rows: ExecutionRow[]): { confirmed: number; finalized: number; rateBps: number | null } {
  const finalized = rows.filter((r) => (FINAL_STATUSES as readonly string[]).includes(r.status));
  const confirmed = finalized.filter((r) => r.status === "confirmed").length;
  return { confirmed, finalized: finalized.length, rateBps: finalized.length ? Math.round((confirmed / finalized.length) * 10_000) : null };
}

function dayKey(iso: string) {
  return iso.slice(0, 10);
}

/** Executions per UTC day for the last `days` days (zero-filled). */
export function dailyActivity(rows: ExecutionRow[], days: number, now = Date.now()) {
  const out: { day: string; total: number; confirmed: number; reverted: number; other: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
    out.push({ day, total: 0, confirmed: 0, reverted: 0, other: 0 });
  }
  const idx = new Map(out.map((d, i) => [d.day, i]));
  for (const r of rows) {
    const i = idx.get(dayKey(r.created_at));
    if (i === undefined) continue;
    const d = out[i]!;
    d.total++;
    if (r.status === "confirmed") d.confirmed++;
    else if (r.status === "reverted" || r.status === "failed") d.reverted++;
    else d.other++;
  }
  return out;
}

export function byStrategy(rows: ExecutionRow[]) {
  const m = new Map<string, { name: string; total: number; confirmed: number }>();
  for (const r of rows) {
    const k = r.strategy_id ?? `deleted:${r.strategy_name}`;
    const e = m.get(k) ?? { name: r.strategy_name, total: 0, confirmed: 0 };
    e.total++;
    if (r.status === "confirmed") e.confirmed++;
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** Gas actually paid (from receipts), summed per chain in native wei. */
export function gasByChain(rows: ExecutionRow[]) {
  const m = new Map<number, { chainId: number; wei: bigint; txs: number }>();
  for (const r of rows) {
    if (!r.gas_cost_wei) continue;
    const e = m.get(r.chain_id) ?? { chainId: r.chain_id, wei: 0n, txs: 0 };
    e.wei += BigInt(r.gas_cost_wei);
    e.txs++;
    m.set(r.chain_id, e);
  }
  return [...m.values()];
}

/** Pre-gas profit returned by the eth_call simulation at prepare time (same basis as realized profit). */
export function simulatedProfit(r: ExecutionRow): bigint | null {
  const est = r.estimate as { simulation?: { profit?: unknown } } | null;
  const p = est?.simulation?.profit;
  return typeof p === "string" && /^\d+$/.test(p) ? BigInt(p) : null;
}

/**
 * Realized profit (decoded from ArbitrageExecuted, before gas) and the simulated
 * pre-gas profit for the same executions, per chain + asset.
 */
export function profitByAsset(rows: ExecutionRow[]) {
  const m = new Map<string, { chainId: number; symbol: string; decimals: number; realized: bigint; estimated: bigint; count: number; estimatedCount: number }>();
  for (const r of rows) {
    if (r.status !== "confirmed" || r.realized_profit_raw === null) continue;
    const k = `${r.chain_id}:${r.asset_address}`;
    const e = m.get(k) ?? { chainId: r.chain_id, symbol: r.asset_symbol, decimals: r.asset_decimals, realized: 0n, estimated: 0n, count: 0, estimatedCount: 0 };
    e.realized += BigInt(r.realized_profit_raw);
    e.count++;
    const simulated = simulatedProfit(r);
    if (simulated !== null) {
      e.estimated += simulated;
      e.estimatedCount++;
    }
    m.set(k, e);
  }
  return [...m.values()];
}
