"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatAmount } from "@/lib/calculations/format";

export interface TokenOption {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  liquidity?: string | null;
  disabled?: boolean;
  note?: string;
}

/** Token picker restricted to the curated, verified token list for a network. */
export function TokenSelector({
  id,
  value,
  onChange,
  options,
  placeholder = "Select token",
  invalid,
  disabled,
}: {
  id?: string;
  value: string | undefined;
  onChange: (address: string) => void;
  options: TokenOption[];
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <Select value={value ?? ""} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} aria-invalid={invalid || undefined}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((t) => (
          <SelectItem key={t.address} value={t.address} disabled={t.disabled}>
            <span className="flex w-full items-center justify-between gap-3">
              <span>
                <span className="font-medium">{t.symbol}</span> <span className="text-muted">{t.name}</span>
              </span>
              {t.liquidity ? (
                <span className="tabular text-xs text-subtle">{formatAmount(t.liquidity, t.decimals, 2)} avail.</span>
              ) : t.note ? (
                <span className="text-xs text-subtle">{t.note}</span>
              ) : null}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
