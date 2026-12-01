import { cn } from "@/lib/utils";

/** Renders "24/38" as a large numerator with a small denominator, like the design reference. */
function Figure({ value }: { value: React.ReactNode }) {
  if (typeof value === "string" && /^[^/]+\/[^/]+$/.test(value)) {
    const [num, den] = value.split("/");
    return (
      <>
        {num}
        <span className="ml-0.5 text-[0.45em] font-normal tracking-normal text-muted">/{den}</span>
      </>
    );
  }
  return <>{value}</>;
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "default" | "success" | "warning" | "danger";
  className?: string;
}) {
  return (
    <div className={cn("glass group rounded-[22px] p-4 transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-white/15 sm:p-5", className)}>
      <div className="flex items-center gap-3">
        {Icon && (
          <span
            className={cn(
              "glass-raised flex size-10 shrink-0 items-center justify-center rounded-2xl sm:size-11",
              tone === "default" && "text-primary-2",
              tone === "success" && "text-success",
              tone === "warning" && "text-warning",
              tone === "danger" && "text-danger",
            )}
          >
            <Icon className="size-[18px]" />
          </span>
        )}
        <p className="text-[13px] font-medium leading-snug text-foreground sm:text-[14px]">{label}</p>
      </div>
      <div className="mt-5 flex items-end justify-between gap-3 sm:mt-6">
        <div className="numeral text-[34px] leading-none text-foreground sm:text-[40px]">
          <Figure value={value} />
        </div>
        <span aria-hidden className="mb-1 hidden grid-cols-4 gap-1 opacity-50 transition-opacity group-hover:opacity-90 sm:grid">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className={cn("size-1 rounded-full", i % 3 === 0 ? "bg-primary-2" : "bg-white/25")} />
          ))}
        </span>
      </div>
      {hint && <div className="mt-3 text-xs text-subtle">{hint}</div>}
    </div>
  );
}
