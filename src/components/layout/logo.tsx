import { cn } from "@/lib/utils";

/** FlashForge mark: a violet glass tile with a forward "flash" stroke. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("accent-fill inline-flex shrink-0 items-center justify-center rounded-[30%]", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none">
        <path d="M13.9 2.5 5.5 13.2h5.5l-2.1 8.3 8.6-10.9H12l1.9-8.1Z" fill="#fff" />
      </svg>
    </span>
  );
}

export function Logo({ className, collapsed }: { className?: string; collapsed?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!collapsed && <span className="text-[16px] font-semibold tracking-[-0.03em] text-foreground">FlashForge</span>}
    </span>
  );
}
