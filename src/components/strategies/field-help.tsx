import { ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import { FIELD_GUIDE, type FieldKey } from "./field-guide";

/** Full explanation for one field (used inline and on the docs page). */
export function FieldGuideBody({ field }: { field: FieldKey }) {
  const g = FIELD_GUIDE[field];
  return (
    <div className="space-y-2 text-xs leading-relaxed text-muted">
      <p>{g.what}</p>
      <ul className="list-disc space-y-1 pl-4">
        {g.choose.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {(g.higher || g.lower) && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {g.higher && (
            <p className="rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-inset ring-white/[0.08]">
              <span className="mb-0.5 flex items-center gap-1 font-medium text-foreground">
                <TrendingUp className="size-3.5 text-primary" /> Higher value
              </span>
              {g.higher}
            </p>
          )}
          {g.lower && (
            <p className="rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-inset ring-white/[0.08]">
              <span className="mb-0.5 flex items-center gap-1 font-medium text-foreground">
                <TrendingDown className="size-3.5 text-primary" /> Lower value
              </span>
              {g.lower}
            </p>
          )}
        </div>
      )}
      {g.typical && (
        <p>
          <span className="font-medium text-foreground">Typical: </span>
          {g.typical}
        </p>
      )}
    </div>
  );
}

/** One-line explanation under a field plus an expandable "How to choose" guide. */
export function FieldHelp({ field }: { field: FieldKey }) {
  const g = FIELD_GUIDE[field];
  return (
    <details className="group text-xs">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-2 text-subtle [&::-webkit-details-marker]:hidden">
        <span>{g.short}</span>
        <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-primary">
          How to choose
          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="mt-2 rounded-2xl bg-white/[0.025] p-3.5 ring-1 ring-inset ring-white/[0.06]">
        <FieldGuideBody field={field} />
      </div>
    </details>
  );
}
