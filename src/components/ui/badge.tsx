import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-medium [&_svg]:size-3",
  {
    variants: {
      tone: {
        neutral: "bg-white/[0.05] text-muted ring-1 ring-inset ring-white/10",
        primary: "bg-primary-soft text-primary-2 ring-1 ring-inset ring-primary/25",
        success: "bg-success-soft text-success ring-1 ring-inset ring-success/20",
        warning: "bg-warning-soft text-warning ring-1 ring-inset ring-warning/20",
        danger: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/20",
        info: "bg-info-soft text-info ring-1 ring-inset ring-info/20",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, tone, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}
