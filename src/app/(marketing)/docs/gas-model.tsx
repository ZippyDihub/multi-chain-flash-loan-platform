import { GAS_MODEL } from "@/lib/calculations/gas-model";

/** Renders the approximate gas model constants used for quote-based estimates. */
export function GAS_MODEL_DOC() {
  const rows: [string, bigint, string][] = [
    ["Flash-loan overhead", GAS_MODEL.flashLoanOverhead, "Aave flashLoanSimple, receiver checks, approvals, repayment"],
    ["V3 router overhead", GAS_MODEL.v3RouterOverhead, "Added to the pool gas reported by QuoterV2"],
    ["V2 swap", GAS_MODEL.v2Swap, "Full swap through a V2 router (no gas reported by getAmountsOut)"],
  ];
  return (
    <div className="mt-4 overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[480px] text-sm">
        <caption className="border-b border-border bg-warning-soft/60 px-4 py-2 text-left text-xs text-muted">
          Approximate gas model (quote-based estimates only)
        </caption>
        <tbody>
          {rows.map(([name, gas, note]) => (
            <tr key={name} className="border-t border-border first:border-t-0">
              <td className="px-4 py-2.5 font-medium text-foreground">{name}</td>
              <td className="tabular px-4 py-2.5 font-mono text-xs">{gas.toLocaleString("en")} gas</td>
              <td className="px-4 py-2.5 text-muted">{note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
