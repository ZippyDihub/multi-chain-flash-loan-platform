/**
 * Display formatting for base-unit bigint amounts. Uses string manipulation
 * only (via viem's formatUnits) — never floating point.
 */
import { formatUnits, parseUnits } from "viem";

/** Formats base units for display, trimming to `maxFractionDigits` (truncating, not rounding). */
export function formatAmount(value: bigint | string, decimals: number, maxFractionDigits = 6): string {
  const v = typeof value === "string" ? BigInt(value) : value;
  const negative = v < 0n;
  const s = formatUnits(negative ? -v : v, decimals);
  const [whole, frac = ""] = s.split(".");
  const wholeGrouped = (whole ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const trimmed = frac.slice(0, maxFractionDigits).replace(/0+$/, "");
  const out = trimmed ? `${wholeGrouped}.${trimmed}` : wholeGrouped;
  // Show "<0.000001" instead of "0" for tiny non-zero values.
  if (out === "0" && v !== 0n) return `${negative ? "-" : ""}<0.${"0".repeat(Math.max(0, maxFractionDigits - 1))}1`;
  return negative ? `-${out}` : out;
}

export function formatSigned(value: bigint | string, decimals: number, maxFractionDigits = 6): string {
  const v = typeof value === "string" ? BigInt(value) : value;
  const s = formatAmount(v, decimals, maxFractionDigits);
  return v > 0n ? `+${s}` : s;
}

/** Parses a user-entered decimal string into base units. Returns null when invalid. */
export function parseAmountInput(input: string, decimals: number): bigint | null {
  const s = input.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const frac = s.split(".")[1];
  if (frac && frac.length > decimals) return null;
  try {
    return parseUnits(s, decimals);
  } catch {
    return null;
  }
}

/** Fee tier in hundredths of a bip to a percentage label, e.g. 3000 -> "0.3%". */
export function formatFeeTier(fee: number): string {
  const whole = Math.trunc(fee / 10_000);
  const rem = fee % 10_000;
  const frac = rem.toString().padStart(4, "0").replace(/0+$/, "");
  return `${whole}${frac ? `.${frac}` : ""}%`;
}

export function formatBps(bps: number | bigint): string {
  const n = typeof bps === "bigint" ? bps : BigInt(bps);
  const whole = n / 100n;
  const rem = n % 100n;
  const frac = rem.toString().padStart(2, "0").replace(/0+$/, "");
  return `${whole}${frac ? `.${frac}` : ""}%`;
}

export function shortenAddress(address: string, chars = 4): string {
  if (address.length < 2 + chars * 2) return address;
  return `${address.slice(0, 2 + chars)}…${address.slice(-chars)}`;
}

export function formatGwei(wei: bigint): string {
  return formatAmount(wei, 9, 3);
}

/** Signed parts-per-million to a percentage label with up to 3 decimals, e.g. 2150n -> "+0.215%". */
export function formatPpm(ppm: bigint | string, signed = false): string {
  const v = typeof ppm === "string" ? BigInt(ppm) : ppm;
  const neg = v < 0n;
  const abs = neg ? -v : v;
  // ppm -> percent with 3 decimals: 1% = 10_000 ppm
  const whole = abs / 10_000n;
  const frac = ((abs % 10_000n) / 10n).toString().padStart(3, "0").replace(/0+$/, "");
  const body = `${whole}${frac ? `.${frac}` : ""}%`;
  return neg ? `-${body}` : signed && v > 0n ? `+${body}` : body;
}
