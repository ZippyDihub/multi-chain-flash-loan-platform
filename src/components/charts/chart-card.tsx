"use client";

import { BarChart3, Table2 } from "lucide-react";
import { useId, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState } from "@/components/shared/states";
import { cn } from "@/lib/utils";

export interface BarDatum {
  label: string;
  value: number;
  /** Extra rows shown in the tooltip and table (already formatted). */
  details?: [string, string][];
}

/**
 * Single-series column/bar chart. Values here are COUNTS only (never token
 * amounts), so plain numbers are safe. Includes a hover tooltip and a table
 * view for accessibility.
 */
export function ChartCard({
  title,
  description,
  data,
  valueLabel,
  layout = "columns",
  emptyTitle = "Not enough data yet",
  emptyDescription,
  className,
}: {
  title: string;
  description?: string;
  data: BarDatum[];
  valueLabel: string;
  layout?: "columns" | "bars";
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const gradId = useId().replace(/:/g, "");
  const hasData = data.some((d) => d.value > 0);
  const horizontal = layout === "bars";
  const height = horizontal ? Math.max(160, data.length * 36 + 24) : 240;

  return (
    <SectionCard
      title={title}
      description={description}
      className={className}
      actions={
        hasData ? (
          <div className="inline-flex gap-0.5 rounded-full border border-border-strong p-0.5" role="group" aria-label="Chart view">
            {(["chart", "table"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                aria-pressed={view === v}
                aria-label={v === "chart" ? "Chart view" : "Table view"}
                className={cn("flex size-7 items-center justify-center rounded-full text-subtle transition-colors", view === v && "bg-white/[0.08] text-foreground")}
              >
                {v === "chart" ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
              </button>
            ))}
          </div>
        ) : undefined
      }
    >
      {!hasData ? (
        <EmptyState icon={BarChart3} title={emptyTitle} description={emptyDescription} className="py-8" />
      ) : view === "table" ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">{horizontal ? "Item" : "Period"}</th>
                <th className="py-2 pr-3 text-right font-medium">{valueLabel}</th>
                {data[0]?.details?.map(([k]) => (
                  <th key={k} className="py-2 pr-3 text-right font-medium">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.label} className="border-b border-border last:border-0">
                  <td className="py-2 pr-3 text-foreground">{d.label}</td>
                  <td className="tabular py-2 pr-3 text-right">{d.value}</td>
                  {d.details?.map(([k, v]) => (
                    <td key={k} className="tabular py-2 pr-3 text-right text-muted">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ height }} className="-ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap="28%">
              <defs>
                {/* Accent ramp: lavender at the data-end fading into violet at the baseline. */}
                <linearGradient id={`${gradId}-v`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--ff-primary-2)" />
                  <stop offset="100%" stopColor="var(--ff-primary)" stopOpacity={0.55} />
                </linearGradient>
                <linearGradient id={`${gradId}-h`} x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="var(--ff-primary-2)" />
                  <stop offset="100%" stopColor="var(--ff-primary)" stopOpacity={0.55} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgb(255 255 255 / 0.05)" strokeWidth={1} vertical={horizontal} horizontal={!horizontal} />
              {horizontal ? (
                <>
                  <XAxis type="number" dataKey="value" domain={[0, "dataMax"]} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--ff-subtle)", fontSize: 12 }} />
                  <YAxis type="category" dataKey="label" width={150} tickLine={false} axisLine={false} tick={{ fill: "var(--ff-muted)", fontSize: 12 }} />
                </>
              ) : (
                <>
                  <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "rgb(255 255 255 / 0.08)" }} tick={{ fill: "var(--ff-subtle)", fontSize: 12 }} minTickGap={12} />
                  <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} tick={{ fill: "var(--ff-subtle)", fontSize: 12 }} />
                </>
              )}
              <Tooltip cursor={{ fill: "rgb(255 255 255 / 0.04)" }} content={<ChartTooltip valueLabel={valueLabel} />} />
              <Bar
                dataKey="value"
                name={valueLabel}
                fill={`url(#${gradId}-${horizontal ? "h" : "v"})`}
                maxBarSize={horizontal ? 18 : 22}
                radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]}
                isAnimationActive={!horizontal}
                animationDuration={500}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </SectionCard>
  );
}

interface TooltipPayload {
  payload?: BarDatum;
}

function ChartTooltip({ active, payload, valueLabel }: { active?: boolean; payload?: TooltipPayload[]; valueLabel: string }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div className="min-w-[160px] glass rounded-[20px] px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-foreground">{d.label}</p>
      <div className="mt-1.5 flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-muted">
          <span className="size-2 rounded-sm bg-primary" aria-hidden />
          {valueLabel}
        </span>
        <span className="tabular font-medium text-foreground">{d.value}</span>
      </div>
      {d.details?.map(([k, v]) => (
        <div key={k} className="mt-1 flex justify-between gap-4 text-muted">
          <span>{k}</span>
          <span className="tabular text-foreground">{v}</span>
        </div>
      ))}
    </div>
  );
}
